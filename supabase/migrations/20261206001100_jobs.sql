-- The job runner: matching waves, deadline sweeps, the email outbox API and
-- billing-event intake.
--
-- Two things drive it:
--   1. pg_cron (when available, i.e. on Supabase) calls private.tick() every
--      minute, so matching and expiry never depend on web traffic.
--   2. The web app calls public.job_tick(secret) and the outbox functions to
--      send email. It authenticates with JOB_SECRET, which can run only the
--      functions in this file.

alter table public.locations add column if not exists subscription_event_at timestamptz;

-- ---------------------------------------------------------------------------
-- Job execution with bounded retries
-- ---------------------------------------------------------------------------

create or replace function private.run_job(j public.jobs)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request_id uuid := (j.payload ->> 'request_id')::uuid;
begin
  if v_request_id is null then
    raise exception 'job % has no request_id', j.id;
  end if;
  if j.kind = 'dispatch_wave' then
    perform private.dispatch_wave(v_request_id);
  elsif j.kind = 'wave_check' then
    -- Thin coverage before the deadline: invite more venues.
    if exists (
      select 1 from public.requests r
      where r.id = v_request_id and r.status = 'open' and r.response_deadline_at > now()
    ) and private.live_offer_count(v_request_id) < (private.settings()).max_offers then
      perform private.dispatch_wave(v_request_id);
    end if;
  else
    raise exception 'unknown job kind %', j.kind;
  end if;
end;
$$;

create or replace function private.run_due_jobs(p_limit integer default 25)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  j public.jobs;
  v_done integer := 0;
  v_failed integer := 0;
  v_error text;
  v_attempts integer;
begin
  for j in
    select * from public.jobs x
    where x.status in ('pending', 'failed') and x.run_at <= now()
    order by x.run_at
    limit p_limit
    for update skip locked
  loop
    begin
      perform private.run_job(j);
      update public.jobs x
      set status = 'done', attempts = x.attempts + 1, finished_at = now(), last_error = null
      where x.id = j.id;
      v_done := v_done + 1;
    exception when others then
      get stacked diagnostics v_error = message_text;
      v_attempts := j.attempts + 1;
      update public.jobs x
      set attempts = v_attempts,
          last_error = left(v_error, 1000),
          status = case when v_attempts >= x.max_attempts then 'dead' else 'failed' end,
          -- 1, 2, 4, 8... minutes
          run_at = now() + make_interval(mins => power(2, v_attempts - 1)::integer),
          finished_at = case when v_attempts >= x.max_attempts then now() else null end
      where x.id = j.id;
      v_failed := v_failed + 1;
      if v_attempts >= j.max_attempts then
        perform private.alert_ops('Background job failed permanently',
          jsonb_build_object('job_id', j.id, 'kind', j.kind, 'error', left(v_error, 300)), 'job_dead:' || j.id);
      end if;
    end;
  end loop;
  return jsonb_build_object('done', v_done, 'failed', v_failed);
end;
$$;

-- ---------------------------------------------------------------------------
-- Deadline sweeps
-- ---------------------------------------------------------------------------

create or replace function private.sweep()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_offers integer := 0;
  v_selections integer := 0;
  v_requests integer := 0;
begin
  -- Snoozed opportunities wake up.
  update public.invitations i set status = 'viewed', snoozed_until = null
  where i.status = 'snoozed' and i.snoozed_until <= now();

  -- Offers past their expiry can no longer be accepted.
  for v_row in
    update public.proposals p set status = 'expired', status_reason = 'offer_expired'
    where p.status = 'submitted'
      and exists (select 1 from public.proposal_versions v where v.id = p.current_version_id and v.expires_at <= now())
    returning p.id, p.request_id, p.location_id
  loop
    v_offers := v_offers + 1;
    perform private.enqueue_location_email(v_row.location_id, 'propose', 'offer_expired',
      jsonb_build_object('request_id', v_row.request_id, 'proposal_id', v_row.id, 'location_id', v_row.location_id,
        'occasion', (select r.occasion from public.requests r where r.id = v_row.request_id)),
      'offer_expired:' || v_row.id, false);
    perform private.audit('system', 'proposal.expire', 'proposal', v_row.id, v_row.request_id, v_row.location_id, '{}'::jsonb);
  end loop;

  -- Selections the venue never confirmed: the request goes back on the market.
  for v_row in
    select s.id, s.request_id, s.proposal_id, p.location_id, r.organizer_id, r.occasion
    from public.selections s
    join public.proposals p on p.id = s.proposal_id
    join public.requests r on r.id = s.request_id
    where s.status = 'pending' and s.confirm_by <= now()
  loop
    perform private.release_selection(v_row.id, 'expired', 'confirmation_deadline_passed', 'submitted', 'system');
    v_selections := v_selections + 1;
    perform private.enqueue_email('selection_released', v_row.organizer_id,
      jsonb_build_object('request_id', v_row.request_id, 'proposal_id', v_row.proposal_id, 'occasion', v_row.occasion,
        'reason', 'confirmation_deadline_passed', 'to', 'organizer'),
      'selection_released:' || v_row.id);
    perform private.enqueue_location_email(v_row.location_id, 'confirm', 'selection_released',
      jsonb_build_object('request_id', v_row.request_id, 'proposal_id', v_row.proposal_id, 'location_id', v_row.location_id,
        'occasion', v_row.occasion, 'reason', 'confirmation_deadline_passed'),
      'selection_released:' || v_row.id || ':venue');
  end loop;

  -- Requests past their deadline with nothing left to choose from.
  for v_row in
    select r.id, r.organizer_id, r.occasion
    from public.requests r
    where r.status = 'open' and r.response_deadline_at <= now()
      and not exists (select 1 from public.proposals p where p.request_id = r.id and p.status = 'submitted')
    for update of r skip locked
  loop
    update public.invitations i set status = 'closed'
    where i.request_id = v_row.id and i.status in ('invited', 'viewed', 'snoozed', 'proposed');
    update public.requests r set status = 'expired', closed_at = now(), closed_reason = 'deadline_passed' where r.id = v_row.id;
    v_requests := v_requests + 1;
    perform private.enqueue_email('request_expired', v_row.organizer_id,
      jsonb_build_object('request_id', v_row.id, 'occasion', v_row.occasion), 'request_expired:' || v_row.id || ':' || to_char(now(), 'YYYYMMDD'));
    perform private.audit('system', 'request.expired', 'request', v_row.id, v_row.id, null, '{}'::jsonb);
  end loop;

  -- A worker that died mid-send must not strand an email.
  update public.outbox o set status = 'failed', locked_at = null, last_error = 'worker timed out'
  where o.status = 'sending' and o.locked_at < now() - interval '10 minutes';

  return jsonb_build_object('offers_expired', v_offers, 'selections_expired', v_selections, 'requests_expired', v_requests);
end;
$$;

create or replace function private.tick()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sweep jsonb;
  v_jobs jsonb;
begin
  v_sweep := private.sweep();
  v_jobs := private.run_due_jobs(25);
  return jsonb_build_object(
    'sweep', v_sweep,
    'jobs', v_jobs,
    'email_due', (select count(*) from public.outbox o where o.status in ('pending', 'failed') and o.next_attempt_at <= now())
  );
end;
$$;

create or replace function public.job_tick(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_job_secret(p_secret);
  return private.tick();
end;
$$;

-- ---------------------------------------------------------------------------
-- Outbox API for the email worker
-- ---------------------------------------------------------------------------

create or replace function public.outbox_claim(p_secret text, p_limit integer default 20)
returns setof public.outbox
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_job_secret(p_secret);
  return query
  with due as (
    select o.id from public.outbox o
    where o.status in ('pending', 'failed') and o.next_attempt_at <= now()
    order by o.next_attempt_at
    limit least(greatest(coalesce(p_limit, 20), 1), 100)
    for update skip locked
  )
  update public.outbox o
  set status = 'sending', locked_at = now(), attempts = o.attempts + 1
  from due where o.id = due.id
  returning o.*;
end;
$$;

create or replace function public.outbox_complete(
  p_secret text,
  p_outbox_id bigint,
  p_ok boolean,
  p_provider text default null,
  p_provider_message_id text default null,
  p_error text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.outbox;
  v_status text;
begin
  perform private.require_job_secret(p_secret);
  select * into o from public.outbox x where x.id = p_outbox_id for update;
  -- Duplicate completion callbacks are ignored.
  if not found or o.status <> 'sending' then
    return coalesce(o.status, 'missing');
  end if;

  insert into public.delivery_attempts (outbox_id, attempt_no, ok, provider, provider_message_id, error)
  values (o.id, o.attempts, p_ok, p_provider, p_provider_message_id, left(p_error, 1000));

  if p_ok then
    v_status := 'sent';
    update public.outbox x
    set status = 'sent', sent_at = now(), locked_at = null, provider_message_id = p_provider_message_id, last_error = null
    where x.id = o.id;
  elsif o.attempts >= o.max_attempts then
    v_status := 'dead';
    update public.outbox x set status = 'dead', locked_at = null, last_error = left(p_error, 1000) where x.id = o.id;
    perform private.alert_ops('Email could not be delivered',
      jsonb_build_object('outbox_id', o.id, 'kind', o.kind, 'error', left(p_error, 300)), 'email_dead:' || o.id);
  else
    v_status := 'failed';
    update public.outbox x
    set status = 'failed', locked_at = null, last_error = left(p_error, 1000),
        next_attempt_at = now() + make_interval(mins => power(2, o.attempts)::integer)
    where x.id = o.id;
  end if;
  return v_status;
end;
$$;

-- A bounce or complaint reported by the email provider.
create or replace function public.record_email_event(p_secret text, p_email text, p_reason text, p_detail text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  perform private.require_job_secret(p_secret);
  if v_email = '' or p_reason not in ('bounce', 'complaint') then
    perform private.fail('invalid_request', 'email_event');
  end if;
  insert into public.email_suppressions (email, reason, detail)
  values (v_email, p_reason, left(p_detail, 500))
  on conflict (email) do nothing;
  update public.outbox o set status = 'suppressed'
  where o.recipient_email = v_email and o.status in ('pending', 'failed');
end;
$$;

-- ---------------------------------------------------------------------------
-- Billing events (verified by the web app before they reach this function)
-- ---------------------------------------------------------------------------

-- p_payload: { "location_id", "subscription_id", "customer_id", "status",
--              "current_period_end" }
-- Stored once per provider event id. Older events never overwrite newer state.
create or replace function public.apply_billing_event(
  p_secret text,
  p_provider_event_id text,
  p_type text,
  p_occurred_at timestamptz,
  p_payload jsonb
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id bigint;
  l public.locations;
  v_status text := p_payload ->> 'status';
  v_result text;
begin
  perform private.require_job_secret(p_secret);

  insert into public.billing_events (provider_event_id, type, occurred_at, payload)
  values (p_provider_event_id, p_type, p_occurred_at, coalesce(p_payload, '{}'::jsonb))
  on conflict (provider, provider_event_id) do nothing
  returning id into v_event_id;
  if v_event_id is null then
    return 'duplicate';
  end if;

  select * into l from public.locations x where x.id = nullif(p_payload ->> 'location_id', '')::uuid for update;
  if not found or v_status is null or v_status not in ('active', 'past_due', 'canceled') then
    update public.billing_events e set status = 'rejected', detail = 'unknown location or status' where e.id = v_event_id;
    insert into public.reconciliation_items (kind, detail)
    values ('rejected_provider_event', jsonb_build_object('provider_event_id', p_provider_event_id, 'type', p_type));
    return 'rejected';
  end if;

  if l.subscription_event_at is not null and p_occurred_at < l.subscription_event_at then
    update public.billing_events e set status = 'ignored', detail = 'older than current state' where e.id = v_event_id;
    return 'ignored';
  end if;

  update public.locations x
  set subscription_status = v_status,
      subscription_id = coalesce(p_payload ->> 'subscription_id', x.subscription_id),
      subscription_period_end = coalesce((p_payload ->> 'current_period_end')::timestamptz, x.subscription_period_end),
      subscription_event_at = p_occurred_at
  where x.id = l.id;
  update public.organizations o
  set billing_customer_id = coalesce(p_payload ->> 'customer_id', o.billing_customer_id)
  where o.id = l.org_id;

  update public.billing_events e set status = 'applied' where e.id = v_event_id;
  perform private.audit('system', 'billing.' || v_status, 'location', l.id, null, l.id,
    jsonb_build_object('provider_event_id', p_provider_event_id, 'type', p_type));
  return 'applied';
end;
$$;

grant execute on function public.job_tick(text) to anon, authenticated;
grant execute on function public.outbox_claim(text, integer) to anon, authenticated;
grant execute on function public.outbox_complete(text, bigint, boolean, text, text, text) to anon, authenticated;
grant execute on function public.record_email_event(text, text, text, text) to anon, authenticated;
grant execute on function public.apply_billing_event(text, text, text, timestamptz, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Schedule the database-side tick where pg_cron exists (Supabase).
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('pvf-tick', '* * * * *', 'select private.tick()');
  else
    raise notice 'pg_cron is not available: run job_tick from the web app or an external scheduler';
  end if;
exception when others then
  raise notice 'could not schedule pg_cron tick: %', sqlerrm;
end;
$$;
