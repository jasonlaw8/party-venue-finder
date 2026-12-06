-- Operations: background jobs, the email outbox, usage metering, billing
-- events and the reconciliation queue.

-- ---------------------------------------------------------------------------
-- Background jobs (matching waves, deadline checks)
-- ---------------------------------------------------------------------------

create table public.jobs (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('dispatch_wave', 'wave_check')),
  payload jsonb not null default '{}'::jsonb,
  -- A job with the same dedupe key is only ever queued once.
  dedupe_key text not null unique,
  status text not null default 'pending' check (status in ('pending', 'done', 'failed', 'dead')),
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  run_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index jobs_due_idx on public.jobs (run_at) where status in ('pending', 'failed');

-- ---------------------------------------------------------------------------
-- Transactional outbox for email
-- ---------------------------------------------------------------------------

create table public.outbox (
  id bigint generated always as identity primary key,
  kind text not null,
  recipient_user_id uuid references auth.users (id) on delete set null,
  recipient_email text not null,
  -- Data the template needs (ids, names, deadlines). No card or payment data.
  payload jsonb not null default '{}'::jsonb,
  -- The same event is never emailed twice to the same person.
  dedupe_key text not null unique,
  urgent boolean not null default true,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'failed', 'dead', 'suppressed')),
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  sent_at timestamptz,
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now()
);

create index outbox_due_idx on public.outbox (next_attempt_at) where status in ('pending', 'failed');
create index outbox_status_idx on public.outbox (status, created_at desc);

create table public.delivery_attempts (
  id bigint generated always as identity primary key,
  outbox_id bigint not null references public.outbox (id) on delete cascade,
  attempt_no integer not null,
  ok boolean not null,
  provider text,
  provider_message_id text,
  error text,
  created_at timestamptz not null default now()
);

create index delivery_attempts_outbox_idx on public.delivery_attempts (outbox_id);

-- Addresses that bounced or complained. We never email them again.
create table public.email_suppressions (
  email text primary key check (email = lower(email)),
  reason text not null check (reason in ('bounce', 'complaint', 'manual')),
  detail text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Usage metering and billing
-- ---------------------------------------------------------------------------

-- One +1 entry the first time a location submits a proposal for a request.
-- Revisions, passes and duplicate deliveries never add entries. Voiding spam
-- adds a -1 entry rather than deleting history.
create table public.usage_ledger (
  id bigint generated always as identity primary key,
  location_id uuid not null references public.locations (id) on delete cascade,
  request_id uuid references public.requests (id) on delete set null,
  proposal_id uuid references public.proposals (id) on delete set null,
  period_start date not null,
  kind text not null check (kind in ('proposal', 'void', 'adjustment')),
  quantity integer not null,
  idempotency_key text not null unique,
  note text,
  created_by uuid,
  created_at timestamptz not null default now()
);

create index usage_ledger_period_idx on public.usage_ledger (location_id, period_start);

-- Every billing-provider webhook, stored once by provider event id so that
-- duplicates and out-of-order deliveries are harmless.
create table public.billing_events (
  id bigint generated always as identity primary key,
  provider text not null default 'stripe',
  provider_event_id text not null,
  type text not null,
  occurred_at timestamptz not null,
  payload jsonb not null,
  status text not null default 'received' check (status in ('received', 'applied', 'ignored', 'rejected')),
  detail text,
  received_at timestamptz not null default now(),
  unique (provider, provider_event_id)
);

-- Things a person must look at: late confirmations, rejected provider events,
-- unexpected quota changes.
create table public.reconciliation_items (
  id bigint generated always as identity primary key,
  kind text not null,
  request_id uuid references public.requests (id) on delete set null,
  location_id uuid references public.locations (id) on delete set null,
  detail jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolved_by uuid references auth.users (id),
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz not null default now()
);

create index reconciliation_items_open_idx on public.reconciliation_items (created_at) where status = 'open';

-- ---------------------------------------------------------------------------
-- Secrets used by the web app's job runner
-- ---------------------------------------------------------------------------

-- Only a SHA-256 hash is stored. The web app holds the secret itself in the
-- JOB_SECRET environment variable and can run nothing except the job functions.
create table private.app_secrets (
  name text primary key,
  secret_hash text not null,
  updated_at timestamptz not null default now()
);

create or replace function private.require_job_secret(p_secret text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_secret is null or length(p_secret) < 24 or not exists (
    select 1 from private.app_secrets s
    where s.name = 'job_runner' and s.secret_hash = private.sha256_hex(p_secret)
  ) then
    perform private.fail('not_allowed');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Enqueue helpers
-- ---------------------------------------------------------------------------

create or replace function private.enqueue_job(p_kind text, p_payload jsonb, p_dedupe_key text, p_run_at timestamptz default now())
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.jobs (kind, payload, dedupe_key, run_at)
  values (p_kind, p_payload, p_dedupe_key, coalesce(p_run_at, now()))
  on conflict (dedupe_key) do nothing;
$$;

-- Queue one email. Honors suppressions and the recipient's preferences for
-- non-urgent mail. Safe to call twice: the dedupe key makes it a no-op.
create or replace function private.enqueue_email(
  p_kind text,
  p_user_id uuid,
  p_payload jsonb,
  p_dedupe_key text,
  p_urgent boolean default true,
  p_email text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(nullif(btrim(coalesce(p_email, '')), ''));
  v_prefs jsonb := '{}'::jsonb;
  v_category text;
  v_status text := 'pending';
begin
  if p_user_id is not null then
    select coalesce(v_email, p.email), p.notification_prefs into v_email, v_prefs
    from public.profiles p where p.id = p_user_id;
  end if;
  if v_email is null or v_email = '' then
    return;
  end if;

  if not p_urgent then
    v_category := case
      when p_kind in ('opportunity_new') then 'opportunities'
      when p_kind in ('message_new') then 'messages'
      else 'updates'
    end;
    if v_prefs ->> v_category = 'off' then
      return;
    end if;
  end if;

  if exists (select 1 from public.email_suppressions s where s.email = v_email) then
    v_status := 'suppressed';
  end if;

  insert into public.outbox (kind, recipient_user_id, recipient_email, payload, dedupe_key, urgent, status, next_attempt_at)
  values (
    p_kind, p_user_id, v_email, coalesce(p_payload, '{}'::jsonb), p_dedupe_key, p_urgent, v_status,
    -- Everything is sent on the next run. "Urgent" only decides whether the
    -- recipient's notification preferences can switch the email off.
    now()
  )
  on conflict (dedupe_key) do nothing;
end;
$$;

-- Email every staff member of a location who has a given capability.
create or replace function private.enqueue_location_email(
  p_location_id uuid,
  p_capability text,
  p_kind text,
  p_payload jsonb,
  p_dedupe_prefix text,
  p_urgent boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member record;
begin
  for v_member in
    select m.user_id
    from public.locations l
    join public.memberships m on m.org_id = l.org_id
    where l.id = p_location_id
      and (m.all_locations or m.role = 'owner' or exists (
        select 1 from public.membership_locations ml where ml.membership_id = m.id and ml.location_id = l.id
      ))
      and case p_capability
        when 'confirm' then m.role = 'owner' or m.can_confirm
        when 'manage' then m.role in ('owner', 'manager')
        else true
      end
      and (p_kind <> 'opportunity_new' or m.notify_opportunities)
  loop
    perform private.enqueue_email(p_kind, v_member.user_id, p_payload, p_dedupe_prefix || ':' || v_member.user_id, p_urgent);
  end loop;
end;
$$;

create or replace function private.alert_ops(p_subject text, p_detail jsonb, p_dedupe_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := (private.settings()).alert_email;
begin
  if v_email is not null then
    perform private.enqueue_email('ops_alert', null, jsonb_build_object('subject', p_subject, 'detail', p_detail), p_dedupe_key, true, v_email);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Billing periods and quota
-- ---------------------------------------------------------------------------

-- A location's billing period starts on the monthly anniversary of its anchor
-- date (the day it was verified), in the venue's own time zone.
create or replace function private.billing_period_start(p_location_id uuid, p_at timestamptz default now())
returns date
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_anchor date;
  v_tz text;
  v_today date;
  v_months integer;
  v_start date;
begin
  select coalesce(l.billing_anchor, l.created_at::date), l.time_zone into v_anchor, v_tz
  from public.locations l where l.id = p_location_id;
  if v_anchor is null then
    return null;
  end if;
  v_today := (p_at at time zone v_tz)::date;
  if v_today < v_anchor then
    return v_anchor;
  end if;
  -- Count calendar months, then step back one if this month's anniversary has
  -- not arrived yet. Adding months clamps to the month's last day, so a venue
  -- anchored on the 31st renews on 28 February, 31 March, 30 April and so on.
  v_months := ((extract(year from v_today) - extract(year from v_anchor)) * 12
    + extract(month from v_today) - extract(month from v_anchor))::integer;
  v_start := (v_anchor + make_interval(months => v_months))::date;
  if v_start > v_today then
    v_start := (v_anchor + make_interval(months => v_months - 1))::date;
  end if;
  return v_start;
end;
$$;

create or replace function private.usage_in_period(p_location_id uuid, p_at timestamptz default now())
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(u.quantity), 0)::integer
  from public.usage_ledger u
  where u.location_id = p_location_id
    and u.period_start = private.billing_period_start(p_location_id, p_at);
$$;
