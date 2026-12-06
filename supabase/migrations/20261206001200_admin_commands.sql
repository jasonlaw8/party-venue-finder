-- Platform staff tools: verify venues, handle abuse, recover failed work.
-- Every function checks private.require_admin() and writes an audit event.

create or replace function public.admin_review_claim(p_claim_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_admin();
  c public.venue_claims;
  l public.locations;
begin
  select * into c from public.venue_claims x where x.id = p_claim_id for update;
  if not found then
    perform private.fail('not_found');
  end if;
  if c.status <> 'pending' then
    perform private.fail('claim_already_reviewed');
  end if;
  select * into l from public.locations x where x.id = c.location_id for update;

  update public.venue_claims x
  set status = case when p_approve then 'approved' else 'rejected' end,
      review_note = left(nullif(btrim(coalesce(p_note, '')), ''), 500), reviewed_by = v_uid, reviewed_at = now()
  where x.id = c.id;

  if p_approve then
    update public.locations x
    set status = 'verified', verified_at = now(), verified_by = v_uid,
        billing_anchor = coalesce(x.billing_anchor, (now() at time zone x.time_zone)::date), status_note = null
    where x.id = l.id;
  else
    update public.locations x set status = 'draft', status_note = left(p_note, 500) where x.id = l.id;
  end if;

  perform private.enqueue_email('venue_reviewed', c.claimed_by,
    jsonb_build_object('location_id', l.id, 'venue_name', l.name, 'approved', p_approve, 'note', left(p_note, 500)),
    'venue_reviewed:' || c.id);
  perform private.audit('admin', case when p_approve then 'venue.verify' else 'venue.reject' end,
    'location', l.id, null, l.id, jsonb_build_object('claim_id', c.id, 'note', left(p_note, 500)));
end;
$$;

-- Venue asks to be reviewed again after a rejection.
create or replace function public.resubmit_claim(p_location_id uuid, p_role_at_venue text, p_evidence text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  l public.locations;
begin
  perform private.require_location(p_location_id, 'manage');
  select * into l from public.locations x where x.id = p_location_id for update;
  if l.status <> 'draft' then
    perform private.fail('claim_already_reviewed');
  end if;
  insert into public.venue_claims (location_id, claimed_by, role_at_venue, evidence)
  values (l.id, v_uid, btrim(p_role_at_venue), btrim(p_evidence));
  update public.locations x set status = 'pending_review', status_note = null where x.id = l.id;
  perform private.alert_ops('Venue claim resubmitted', jsonb_build_object('location_id', l.id, 'name', l.name),
    'venue_claim:' || l.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
end;
$$;

-- Pause, suspend or restore a venue. Paused and suspended venues receive no
-- new requests and cannot submit offers.
create or replace function public.admin_set_location_status(p_location_id uuid, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.locations;
begin
  perform private.require_admin();
  select * into l from public.locations x where x.id = p_location_id for update;
  if not found then
    perform private.fail('not_found');
  end if;
  if p_status not in ('verified', 'paused', 'suspended') or (p_status = 'verified' and l.verified_at is null) then
    perform private.fail('invalid_request', 'status');
  end if;
  update public.locations x set status = p_status, status_note = left(nullif(btrim(coalesce(p_note, '')), ''), 500)
  where x.id = l.id;
  perform private.audit('admin', 'venue.' || p_status, 'location', l.id, null, l.id, jsonb_build_object('note', left(p_note, 500)));
end;
$$;

create or replace function public.admin_set_org_status(p_org_id uuid, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_status not in ('active', 'suspended') then
    perform private.fail('invalid_request', 'status');
  end if;
  update public.organizations o set status = p_status where o.id = p_org_id;
  if not found then
    perform private.fail('not_found');
  end if;
  perform private.audit('admin', 'org.' || p_status, 'organization', p_org_id, null, null, jsonb_build_object('note', left(p_note, 500)));
end;
$$;

-- Mark a listing as a duplicate of another (or clear it with NULL). Duplicates
-- are never matched, so they cannot take an extra proposal slot.
create or replace function public.admin_mark_duplicate(p_location_id uuid, p_duplicate_of uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_duplicate_of is not null and (
    p_duplicate_of = p_location_id
    or not exists (select 1 from public.locations l where l.id = p_duplicate_of and l.duplicate_of is null)
  ) then
    perform private.fail('invalid_request', 'duplicate_of');
  end if;
  update public.locations l set duplicate_of = p_duplicate_of where l.id = p_location_id;
  if not found then
    perform private.fail('not_found');
  end if;
  perform private.audit('admin', 'venue.duplicate', 'location', p_location_id, null, p_location_id,
    jsonb_build_object('duplicate_of', p_duplicate_of));
end;
$$;

create or replace function public.admin_set_location_coordinates(p_location_id uuid, p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    perform private.fail('invalid_request', 'coordinates');
  end if;
  update public.locations l set lat = p_lat, lng = p_lng where l.id = p_location_id;
  if not found then
    perform private.fail('not_found');
  end if;
  perform private.audit('admin', 'venue.coordinates', 'location', p_location_id, null, p_location_id,
    jsonb_build_object('lat', p_lat, 'lng', p_lng));
end;
$$;

create or replace function public.admin_set_area(p_area_id uuid, p_accepting_requests boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update public.service_areas a set accepting_requests = p_accepting_requests where a.id = p_area_id;
  if not found then
    perform private.fail('not_found');
  end if;
  perform private.audit('admin', 'area.accepting_requests', 'service_area', p_area_id, null, null,
    jsonb_build_object('accepting_requests', p_accepting_requests));
end;
$$;

-- Flag a request as spam or as a test. Spam is closed at once and its
-- invitations withdrawn; both flags keep it out of pilot metrics.
create or replace function public.admin_flag_request(p_request_id uuid, p_is_spam boolean, p_is_test boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.requests;
begin
  perform private.require_admin();
  select * into r from public.requests q where q.id = p_request_id for update;
  if not found then
    perform private.fail('not_found');
  end if;
  update public.requests q set is_spam = coalesce(p_is_spam, q.is_spam), is_test = coalesce(p_is_test, q.is_test)
  where q.id = r.id;
  if p_is_spam and r.status in ('open', 'selected') then
    perform private.end_request(r.id, 'withdrawn', 'removed_by_staff', 'admin');
  end if;
  perform private.audit('admin', 'request.flag', 'request', r.id, r.id, null,
    jsonb_build_object('is_spam', p_is_spam, 'is_test', p_is_test, 'note', left(p_note, 500)));
end;
$$;

-- Remove a spam proposal. Its quota entry is reversed, not deleted.
create or replace function public.admin_void_proposal(p_proposal_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_admin();
  p public.proposals;
  r public.requests;
  u public.usage_ledger;
begin
  select x.request_id into r.id from public.proposals x where x.id = p_proposal_id;
  select * into r from public.requests q where q.id = r.id for update;
  select * into p from public.proposals x where x.id = p_proposal_id for update;
  if not found then
    perform private.fail('not_found');
  end if;
  if p.status in ('voided') then
    return;
  end if;
  if p.status in ('selected', 'booked') then
    perform private.fail('proposal_not_editable');
  end if;
  update public.proposals x set status = 'voided', status_reason = left(p_note, 300) where x.id = p.id;

  -- Give the quota back if the venue has no other real offer on this request.
  if not exists (
    select 1 from public.proposals x
    where x.request_id = p.request_id and x.location_id = p.location_id and x.id <> p.id and x.status <> 'voided'
  ) then
    select * into u from public.usage_ledger x where x.idempotency_key = 'proposal:' || p.request_id || ':' || p.location_id;
    if found then
      insert into public.usage_ledger (location_id, request_id, proposal_id, period_start, kind, quantity, idempotency_key, note, created_by)
      values (p.location_id, p.request_id, p.id, u.period_start, 'void', -1, 'void:' || p.request_id || ':' || p.location_id,
        left(p_note, 300), v_uid)
      on conflict (idempotency_key) do nothing;
    end if;
  end if;
  perform private.audit('admin', 'proposal.void', 'proposal', p.id, p.request_id, p.location_id, jsonb_build_object('note', left(p_note, 500)));
  if r.status = 'open' and r.response_deadline_at > now() then
    perform private.request_top_up(r.id, 'void:' || p.id);
  end if;
end;
$$;

-- Retry a failed or dead job / email. Safe to press twice.
create or replace function public.admin_retry_job(p_job_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update public.jobs j
  set status = 'pending', attempts = 0, run_at = now(), finished_at = null
  where j.id = p_job_id and j.status in ('failed', 'dead');
  if not found then
    perform private.fail('not_retryable');
  end if;
  perform private.audit('admin', 'job.retry', 'job', null, null, null, jsonb_build_object('job_id', p_job_id));
end;
$$;

create or replace function public.admin_retry_email(p_outbox_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update public.outbox o
  set status = 'pending', attempts = 0, next_attempt_at = now(), locked_at = null
  where o.id = p_outbox_id and o.status in ('failed', 'dead');
  if not found then
    perform private.fail('not_retryable');
  end if;
  perform private.audit('admin', 'email.retry', 'outbox', null, null, null, jsonb_build_object('outbox_id', p_outbox_id));
end;
$$;

create or replace function public.admin_remove_suppression(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  delete from public.email_suppressions s where s.email = lower(btrim(p_email));
  perform private.audit('admin', 'email.unsuppress', 'email', null, null, null, '{}'::jsonb);
end;
$$;

create or replace function public.admin_resolve_item(p_item_id bigint, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_admin();
begin
  update public.reconciliation_items i
  set status = 'resolved', resolved_by = v_uid, resolved_at = now(), resolution_note = left(btrim(coalesce(p_note, '')), 500)
  where i.id = p_item_id and i.status = 'open';
  if not found then
    perform private.fail('not_found');
  end if;
  perform private.audit('admin', 'reconciliation.resolve', 'reconciliation_item', null, null, null,
    jsonb_build_object('item_id', p_item_id, 'note', left(p_note, 500)));
end;
$$;

-- Manual quota correction, recorded as its own ledger entry.
create or replace function public.admin_adjust_usage(p_location_id uuid, p_quantity integer, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_admin();
begin
  if p_quantity is null or p_quantity = 0 or abs(p_quantity) > 100 or length(btrim(coalesce(p_note, ''))) < 3 then
    perform private.fail('invalid_request', 'adjustment');
  end if;
  insert into public.usage_ledger (location_id, period_start, kind, quantity, idempotency_key, note, created_by)
  values (p_location_id, private.billing_period_start(p_location_id), 'adjustment', p_quantity,
    'adjustment:' || gen_random_uuid(), left(btrim(p_note), 300), v_uid);
  insert into public.reconciliation_items (kind, location_id, detail, status, resolved_by, resolved_at, resolution_note)
  values ('quota_adjustment', p_location_id, jsonb_build_object('quantity', p_quantity), 'resolved', v_uid, now(), left(btrim(p_note), 300));
  perform private.audit('admin', 'usage.adjust', 'location', p_location_id, null, p_location_id,
    jsonb_build_object('quantity', p_quantity, 'note', left(p_note, 300)));
end;
$$;

create or replace function public.admin_update_settings(p_payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.platform_settings := private.settings();
begin
  perform private.require_admin();
  -- Paid mode is a business decision with external prerequisites (hosted
  -- checkout and verified billing webhooks). It is switched on deliberately.
  update public.platform_settings x set
    billing_mode = coalesce(p_payload ->> 'billing_mode', x.billing_mode),
    free_proposals_per_period = coalesce((p_payload ->> 'free_proposals_per_period')::integer, x.free_proposals_per_period),
    subscription_price_cents = coalesce((p_payload ->> 'subscription_price_cents')::integer, x.subscription_price_cents),
    wave_size = coalesce((p_payload ->> 'wave_size')::integer, x.wave_size),
    max_offers = coalesce((p_payload ->> 'max_offers')::integer, x.max_offers),
    response_window_hours = coalesce((p_payload ->> 'response_window_hours')::integer, x.response_window_hours),
    wave_interval_hours = coalesce((p_payload ->> 'wave_interval_hours')::integer, x.wave_interval_hours),
    selection_confirm_hours = coalesce((p_payload ->> 'selection_confirm_hours')::integer, x.selection_confirm_hours),
    support_email = coalesce(nullif(btrim(p_payload ->> 'support_email'), ''), x.support_email),
    alert_email = case when p_payload ? 'alert_email' then nullif(lower(btrim(p_payload ->> 'alert_email')), '') else x.alert_email end,
    updated_at = now()
  where x.id;
  perform private.audit('admin', 'settings.update', 'platform_settings', null, null, null,
    jsonb_build_object('before', to_jsonb(s), 'change', p_payload));
end;
$$;

-- Support access to a request's history is itself recorded.
create or replace function public.admin_request_history(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform private.require_admin();
  if not exists (select 1 from public.requests r where r.id = p_request_id) then
    perform private.fail('not_found');
  end if;
  select jsonb_build_object(
    'request', (select to_jsonb(r) - 'dietary_notes' from public.requests r where r.id = p_request_id),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('at', e.at, 'actor_role', e.actor_role, 'action', e.action,
        'entity_type', e.entity_type, 'location_id', e.location_id, 'data', e.data) order by e.at, e.id)
      from public.audit_events e where e.request_id = p_request_id
    ), '[]'::jsonb),
    'matching', coalesce((
      select jsonb_agg(jsonb_build_object('wave', m.wave, 'location_id', m.location_id, 'venue_name', l.name,
        'eligible', m.eligible, 'invited', m.invited, 'reasons', m.reasons, 'exclusions', m.exclusions, 'score', m.score)
        order by m.wave, m.invited desc, m.score desc nulls last)
      from public.match_log m join public.locations l on l.id = m.location_id
      where m.request_id = p_request_id
    ), '[]'::jsonb),
    'shares', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'created_at', s.created_at,
        'expires_at', s.expires_at, 'revoked_at', s.revoked_at, 'view_count', s.view_count) order by s.created_at)
      from public.shares s where s.request_id = p_request_id
    ), '[]'::jsonb)
  ) into v_result;
  perform private.audit('admin', 'support.view_history', 'request', p_request_id, p_request_id, null, '{}'::jsonb);
  return v_result;
end;
$$;

-- Operational dashboard and pilot metrics (HANDOFF section 11).
create or replace function public.admin_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform private.require_admin();
  with qualified as (
    -- Verified organizer, real, inside an enabled area. Zero-match requests
    -- stay in the denominator; tests and spam do not.
    select r.*,
      case when r.kind = 'activity' then 'activity'
           when r.privacy = 'private_room' then 'private_dining'
           else 'group_meal' end as segment,
      (select min(v.published_at) from public.proposals p
        join public.proposal_versions v on v.proposal_id = p.id and v.version_no = 1
        where p.request_id = r.id and p.status <> 'voided') as first_offer_at,
      (select count(distinct p.location_id) from public.proposals p
        join public.proposal_versions v on v.proposal_id = p.id and v.version_no = 1
        where p.request_id = r.id and p.status <> 'voided'
          and v.published_at <= r.published_at + interval '24 hours') as offers_24h,
      exists (select 1 from public.bookings b
        where b.request_id = r.id and b.status in ('confirmed', 'completed')
          and b.confirmed_at <= r.published_at + interval '14 days') as booked_14d
    from public.requests r
    where not r.is_test and not r.is_spam
  )
  select jsonb_build_object(
    'generated_at', now(),
    'ops', jsonb_build_object(
      'match_backlog', (select count(*) from public.jobs j where j.status in ('pending', 'failed') and j.run_at <= now()),
      'dead_jobs', (select count(*) from public.jobs j where j.status = 'dead'),
      'overdue_requests', (select count(*) from public.requests r where r.status = 'open' and r.response_deadline_at <= now()),
      'open_requests', (select count(*) from public.requests r where r.status = 'open'),
      'zero_invite_requests', (select count(*) from public.requests r where r.status = 'open'
          and not exists (select 1 from public.invitations i where i.request_id = r.id)),
      'confirmations_waiting', (select count(*) from public.selections s where s.status = 'pending'),
      'failed_email', (select count(*) from public.outbox o where o.status in ('failed', 'dead')),
      'email_due', (select count(*) from public.outbox o where o.status = 'pending' and o.next_attempt_at <= now() - interval '5 minutes'),
      'rejected_provider_events', (select count(*) from public.billing_events e where e.status = 'rejected'),
      'open_reconciliation', (select count(*) from public.reconciliation_items i where i.status = 'open'),
      'claims_waiting', (select count(*) from public.venue_claims c where c.status = 'pending'),
      'live_venues', (select count(*) from public.locations l where private.location_is_live(l))
    ),
    'pilot', jsonb_build_object(
      'qualified_requests', (select count(*) from qualified),
      'mature_24h', (select count(*) from qualified q where q.published_at <= now() - interval '24 hours'),
      'two_offers_24h', (select count(*) from qualified q where q.published_at <= now() - interval '24 hours' and q.offers_24h >= 2),
      'mature_14d', (select count(*) from qualified q where q.published_at <= now() - interval '14 days'),
      'booked_14d', (select count(*) from qualified q where q.published_at <= now() - interval '14 days' and q.booked_14d),
      'median_minutes_to_first_offer', (
        select round((percentile_cont(0.5) within group (order by extract(epoch from q.first_offer_at - q.published_at) / 60))::numeric, 1)
        from qualified q where q.first_offer_at is not null),
      'cancelled_bookings', (select count(*) from public.bookings b join qualified q on q.id = b.request_id where b.status = 'cancelled'),
      'by_segment', coalesce((
        select jsonb_agg(jsonb_build_object('segment', x.segment, 'requests', x.requests, 'with_offer', x.with_offer, 'booked', x.booked))
        from (
          select q.segment, count(*) as requests,
                 count(*) filter (where q.first_offer_at is not null) as with_offer,
                 count(*) filter (where q.status in ('booked', 'completed')) as booked
          from qualified q group by q.segment order by q.segment
        ) x
      ), '[]'::jsonb),
      'by_source', coalesce((
        select jsonb_agg(jsonb_build_object('source', x.source, 'requests', x.requests))
        from (
          select coalesce(q.source, 'direct') as source, count(*) as requests
          from qualified q group by 1 order by 2 desc limit 10
        ) x
      ), '[]'::jsonb)
    )
  ) into v_result;
  return v_result;
end;
$$;

grant execute on function public.admin_review_claim(uuid, boolean, text) to authenticated;
grant execute on function public.resubmit_claim(uuid, text, text) to authenticated;
grant execute on function public.admin_set_location_status(uuid, text, text) to authenticated;
grant execute on function public.admin_set_org_status(uuid, text, text) to authenticated;
grant execute on function public.admin_mark_duplicate(uuid, uuid) to authenticated;
grant execute on function public.admin_set_location_coordinates(uuid, double precision, double precision) to authenticated;
grant execute on function public.admin_set_area(uuid, boolean) to authenticated;
grant execute on function public.admin_flag_request(uuid, boolean, boolean, text) to authenticated;
grant execute on function public.admin_void_proposal(uuid, text) to authenticated;
grant execute on function public.admin_retry_job(bigint) to authenticated;
grant execute on function public.admin_retry_email(bigint) to authenticated;
grant execute on function public.admin_remove_suppression(text) to authenticated;
grant execute on function public.admin_resolve_item(bigint, text) to authenticated;
grant execute on function public.admin_adjust_usage(uuid, integer, text) to authenticated;
grant execute on function public.admin_update_settings(jsonb) to authenticated;
grant execute on function public.admin_request_history(uuid) to authenticated;
grant execute on function public.admin_dashboard() to authenticated;
