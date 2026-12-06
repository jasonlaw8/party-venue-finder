-- Marketplace records: requests, invitations, proposals, conversations,
-- selections, bookings and share links.

-- ---------------------------------------------------------------------------
-- Requests
-- ---------------------------------------------------------------------------

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references auth.users (id),
  -- open -> selected -> booked -> completed | cancelled
  -- open -> withdrawn | closed_elsewhere | expired
  status text not null default 'open'
    check (status in ('open', 'selected', 'booked', 'completed', 'cancelled', 'withdrawn', 'closed_elsewhere', 'expired')),
  kind text not null check (kind in ('meal', 'activity', 'either')),
  occasion text not null check (length(occasion) between 2 and 120),

  -- Where
  service_area_id uuid not null references public.service_areas (id),
  place_id uuid not null references public.area_places (id),
  area_label text not null,
  lat double precision not null,
  lng double precision not null,
  radius_km double precision not null check (radius_km between 1 and 100),
  time_zone text not null,

  -- Who
  headcount_min integer not null check (headcount_min between 1 and 2000),
  headcount_max integer not null check (headcount_max between 1 and 2000),
  includes_minors boolean not null default false,
  -- For activities: how many take part (the rest watch).
  participants integer check (participants is null or participants between 1 and 2000),

  -- When
  duration_minutes integer not null check (duration_minutes between 30 and 720),
  dates_flexible boolean not null default false,
  flexibility_note text check (flexibility_note is null or length(flexibility_note) <= 300),

  -- Money
  budget_type text not null default 'none' check (budget_type in ('none', 'total', 'per_person')),
  budget_cents bigint check (budget_cents is null or budget_cents between 0 and 100000000),
  budget_strict boolean not null default false,
  payer text not null check (payer in ('organizer', 'guests', 'split')),

  -- Dining and event details
  seating text not null default 'any' check (seating in ('any', 'one_table', 'adjacent_tables', 'standing')),
  privacy text not null default 'shared_ok' check (privacy in ('shared_ok', 'semi_private', 'private_room')),
  privacy_required boolean not null default false,
  service_style text not null default 'any'
    check (service_style in ('any', 'order_from_menu', 'family_style', 'plated', 'buffet', 'appetizers')),
  separate_checks boolean not null default false,
  -- Group-level only, e.g. "two vegetarians, one gluten-free". Released to
  -- invited venues; never to analytics or public pages.
  dietary_notes text check (dietary_notes is null or length(dietary_notes) <= 600),
  activity_notes text check (activity_notes is null or length(activity_notes) <= 600),
  -- [{ "key": "wheelchair_access", "level": "must" | "prefer" }]
  requirements jsonb not null default '[]'::jsonb,
  notes text check (notes is null or length(notes) <= 1500),

  -- Lifecycle
  revision_no integer not null default 1,
  response_deadline_at timestamptz not null,
  published_at timestamptz not null default now(),
  waves_sent integer not null default 0,
  last_wave_at timestamptz,
  closed_at timestamptz,
  closed_reason text,

  -- Attribution and hygiene
  source text check (source is null or length(source) <= 80),
  referred_by_location_id uuid references public.locations (id),
  is_test boolean not null default false,
  is_spam boolean not null default false,
  idempotency_key text not null check (length(idempotency_key) between 8 and 80),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  check (headcount_max >= headcount_min),
  check (participants is null or participants <= headcount_max),
  check (budget_type = 'none' or budget_cents is not null),
  unique (organizer_id, idempotency_key)
);

create index requests_organizer_idx on public.requests (organizer_id, created_at desc);
create index requests_status_deadline_idx on public.requests (status, response_deadline_at);

create trigger requests_touch before update on public.requests
  for each row execute function private.touch_updated_at();

-- A full copy of the brief each time it materially changes.
create table public.request_revisions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  revision_no integer not null,
  snapshot jsonb not null,
  changed_fields text[] not null default '{}',
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique (request_id, revision_no)
);

-- Each option is a venue-local date and start time, plus the UTC instant.
create table public.request_date_options (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  local_date date not null,
  start_time time not null,
  starts_at timestamptz not null,
  position integer not null default 0,
  removed_at timestamptz
);

create index request_date_options_request_idx on public.request_date_options (request_id) where removed_at is null;

-- A venue invited to respond to a request.
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  space_id uuid references public.spaces (id) on delete set null,
  wave integer not null,
  status text not null default 'invited'
    check (status in ('invited', 'viewed', 'snoozed', 'passed', 'proposed', 'closed')),
  reasons jsonb not null default '[]'::jsonb,
  -- Must-have requirements the venue has to answer before it can propose.
  needs_verification text[] not null default '{}',
  score numeric not null default 0,
  pass_reason text check (pass_reason is null or length(pass_reason) <= 300),
  snoozed_until timestamptz,
  invited_at timestamptz not null default now(),
  viewed_at timestamptz,
  responded_at timestamptz,
  unique (request_id, location_id)
);

create index invitations_location_idx on public.invitations (location_id, status, invited_at desc);

-- Why each venue was or was not invited. Staff-only.
create table public.match_log (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.requests (id) on delete cascade,
  wave integer not null,
  location_id uuid not null references public.locations (id) on delete cascade,
  space_id uuid,
  eligible boolean not null,
  invited boolean not null default false,
  reasons jsonb not null default '[]'::jsonb,
  exclusions jsonb not null default '[]'::jsonb,
  score numeric,
  created_at timestamptz not null default now()
);

create index match_log_request_idx on public.match_log (request_id, wave);

-- ---------------------------------------------------------------------------
-- Proposals
-- ---------------------------------------------------------------------------

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  location_id uuid not null references public.locations (id),
  invitation_id uuid not null references public.invitations (id),
  label text not null default 'Offer' check (length(label) between 1 and 80),
  -- submitted: live and selectable.  selected: chosen, awaiting the venue.
  -- booked: confirmed.  declined: venue could not honour the selection.
  -- closed: another venue was booked or the request ended.
  -- voided: removed by staff (spam). Voided proposals never count for quota.
  status text not null default 'submitted'
    check (status in ('submitted', 'selected', 'booked', 'withdrawn', 'expired', 'declined', 'closed', 'voided')),
  current_version_id uuid,
  current_version_no integer not null default 0,
  -- Set when the organizer materially edits the request. The offer cannot be
  -- accepted until the venue reconfirms or revises it.
  needs_reconfirmation boolean not null default false,
  status_reason text,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index proposals_request_idx on public.proposals (request_id, status);
create index proposals_location_idx on public.proposals (location_id, status);

create trigger proposals_touch before update on public.proposals
  for each row execute function private.touch_updated_at();

-- Every published version is immutable (enforced by trigger below).
create table public.proposal_versions (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  version_no integer not null,
  request_revision_no integer not null,
  space_id uuid not null references public.spaces (id),
  space_name text not null,
  space_kind text not null,

  -- When: venue-local wall time plus UTC instants.
  date_option_id uuid references public.request_date_options (id),
  is_alternative_date boolean not null default false,
  local_date date not null,
  start_time time not null,
  end_time time not null,
  time_zone text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,

  -- Who
  headcount_min integer not null,
  headcount_max integer not null,
  -- The guest count the headline price and the deposit are based on.
  headcount_basis integer not null,

  -- Money: `quote_input` is what staff typed; `quote` is the calculated
  -- snapshot shown to the organizer. All amounts are integer cents.
  currency text not null default 'USD' check (currency = 'USD'),
  price_type text not null check (price_type in ('fixed_total', 'committed_minimum', 'estimate', 'guest_pay')),
  quote_input jsonb not null,
  quote jsonb not null,
  total_cents bigint not null check (total_cents >= 0),
  due_now_cents bigint not null check (due_now_cents >= 0),
  payer text not null check (payer in ('organizer', 'guests', 'split')),

  -- Terms
  seating text check (seating is null or length(seating) <= 300),
  service_style text check (service_style is null or length(service_style) <= 300),
  inclusions text check (inclusions is null or length(inclusions) <= 2000),
  bar_rules text check (bar_rules is null or length(bar_rules) <= 1000),
  check_rules text check (check_rules is null or length(check_rules) <= 1000),
  guarantee text check (guarantee is null or length(guarantee) <= 1000),
  cancellation_terms text not null check (length(cancellation_terms) between 3 and 4000),
  venue_note text check (venue_note is null or length(venue_note) <= 2000),
  -- [{ "label": "Dinner menu", "url": "https://..." }]
  links jsonb not null default '[]'::jsonb,
  -- Answers to must-have requirements: { "wheelchair_access": true }
  verified_requirements jsonb not null default '{}'::jsonb,

  -- Availability and deadlines (three separate clocks)
  availability_status text not null check (availability_status in ('confirmed', 'hold', 'pending_recheck')),
  availability_as_of timestamptz not null default now(),
  hold_until timestamptz,
  expires_at timestamptz not null,
  final_headcount_days integer not null default 3 check (final_headcount_days between 0 and 60),

  -- Hand-off after selection
  handoff_url text check (private.is_safe_url(handoff_url)),
  handoff_instructions text check (handoff_instructions is null or length(handoff_instructions) <= 1000),
  event_contact_name text check (event_contact_name is null or length(event_contact_name) <= 120),
  event_contact_phone text check (event_contact_phone is null or length(event_contact_phone) <= 40),

  idempotency_key text not null check (length(idempotency_key) between 8 and 80),
  created_by uuid not null references auth.users (id),
  published_at timestamptz not null default now(),

  unique (proposal_id, version_no),
  unique (created_by, idempotency_key),
  check (headcount_max >= headcount_min),
  check (headcount_basis between headcount_min and headcount_max),
  check (ends_at > starts_at),
  check (due_now_cents <= greatest(total_cents, due_now_cents)),
  check (availability_status <> 'hold' or hold_until is not null)
);

create index proposal_versions_proposal_idx on public.proposal_versions (proposal_id, version_no desc);

alter table public.proposals
  add constraint proposals_current_version_fk
  foreign key (current_version_id) references public.proposal_versions (id) deferrable initially deferred;

create or replace function private.block_version_changes()
returns trigger
language plpgsql
as $$
begin
  raise exception using errcode = 'P0001', message = 'version_immutable';
end;
$$;

create trigger proposal_versions_immutable
  before update on public.proposal_versions
  for each row execute function private.block_version_changes();

-- One row per calculated line of a version, for reporting and audits.
create table public.proposal_price_lines (
  id bigint generated always as identity primary key,
  version_id uuid not null references public.proposal_versions (id) on delete cascade,
  position integer not null,
  kind text not null,
  label text not null,
  payer text not null check (payer in ('organizer', 'guests')),
  quantity numeric,
  unit_cents bigint,
  amount_cents bigint not null,
  is_variable boolean not null default false
);

create index proposal_price_lines_version_idx on public.proposal_price_lines (version_id, position);

create trigger proposal_price_lines_immutable
  before update on public.proposal_price_lines
  for each row execute function private.block_version_changes();

-- ---------------------------------------------------------------------------
-- Conversations: one private thread per request and venue
-- ---------------------------------------------------------------------------

create table public.threads (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  created_at timestamptz not null default now(),
  organizer_read_at timestamptz,
  venue_read_at timestamptz,
  unique (request_id, location_id)
);

create table public.messages (
  id uuid primary key,
  thread_id uuid not null references public.threads (id) on delete cascade,
  sender_role text not null check (sender_role in ('organizer', 'venue')),
  sender_id uuid not null references auth.users (id),
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index messages_thread_idx on public.messages (thread_id, created_at);

-- Files a venue attaches (menus, floor plans, photos). The bytes live in the
-- private `attachments` storage bucket under `<location_id>/<file>`.
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  proposal_id uuid references public.proposals (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (length(file_name) between 1 and 200),
  mime_type text not null check (mime_type in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp')),
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create index attachments_proposal_idx on public.attachments (proposal_id);

-- ---------------------------------------------------------------------------
-- Selection and booking
-- ---------------------------------------------------------------------------

create table public.selections (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  proposal_id uuid not null references public.proposals (id),
  version_id uuid not null references public.proposal_versions (id),
  organizer_id uuid not null references auth.users (id),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'declined', 'expired', 'withdrawn', 'cancelled')),
  terms_accepted_at timestamptz not null default now(),
  contact_shared boolean not null default true,
  contact_name text not null,
  contact_phone text,
  confirm_by timestamptz not null,
  resolved_at timestamptz,
  resolution_reason text,
  created_at timestamptz not null default now()
);

-- At most one live selection per request: concurrent selections cannot both win.
create unique index selections_one_active_idx on public.selections (request_id)
  where status in ('pending', 'confirmed');
create index selections_pending_idx on public.selections (status, confirm_by);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  request_id uuid not null references public.requests (id),
  selection_id uuid not null unique references public.selections (id),
  proposal_id uuid not null references public.proposals (id),
  version_id uuid not null references public.proposal_versions (id),
  location_id uuid not null references public.locations (id),
  organizer_id uuid not null references auth.users (id),
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled', 'completed', 'no_show')),

  -- Current agreed details. They start as a copy of the accepted version and
  -- only change through an accepted booking change.
  headcount integer not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  total_cents bigint not null,
  change_seq integer not null default 0,
  -- The accepted offer, frozen forever.
  terms_snapshot jsonb not null,
  final_headcount_due_at timestamptz,

  -- How the venue finalised it
  venue_reference text check (venue_reference is null or length(venue_reference) <= 120),
  confirmed_by uuid references auth.users (id),
  confirmed_at timestamptz not null default now(),
  -- Deposit status is separate from booking status.
  deposit_status text not null check (deposit_status in ('not_required', 'waived', 'collected_by_venue')),
  -- How the venue verified an externally collected payment.
  payment_verification text check (payment_verification in ('not_applicable', 'card_processor_record', 'reservation_system_record', 'cash_or_check_received', 'signed_agreement')),
  payment_note text check (payment_note is null or length(payment_note) <= 500),

  -- Cancellation and refunds (the venue manages any refund itself)
  cancelled_at timestamptz,
  cancelled_by_role text check (cancelled_by_role in ('organizer', 'venue', 'admin')),
  cancel_reason text check (cancel_reason is null or length(cancel_reason) <= 500),
  refund_status text not null default 'not_applicable'
    check (refund_status in ('not_applicable', 'venue_managed_pending', 'refund_confirmed', 'no_refund_due')),
  refund_note text check (refund_note is null or length(refund_note) <= 500),

  outcome_recorded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index bookings_location_idx on public.bookings (location_id, starts_at);
create index bookings_organizer_idx on public.bookings (organizer_id);

create trigger bookings_touch before update on public.bookings
  for each row execute function private.touch_updated_at();

-- A change to a confirmed booking needs the other side's consent.
create table public.booking_changes (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  seq integer not null,
  proposed_by_role text not null check (proposed_by_role in ('organizer', 'venue')),
  proposed_by uuid not null references auth.users (id),
  new_headcount integer check (new_headcount is null or new_headcount between 1 and 5000),
  new_local_date date,
  new_start_time time,
  new_end_time time,
  new_total_cents bigint check (new_total_cents is null or new_total_cents >= 0),
  note text not null check (length(btrim(note)) between 1 and 1000),
  status text not null default 'proposed' check (status in ('proposed', 'accepted', 'rejected', 'withdrawn')),
  responded_by uuid references auth.users (id),
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (booking_id, seq)
);

create unique index booking_changes_one_open_idx on public.booking_changes (booking_id) where status = 'proposed';

-- Read-only shortlist links for a co-host. Only a hash of the token is stored.
create table public.shares (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  token_hash text not null unique,
  label text check (label is null or length(label) <= 80),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_viewed_at timestamptz,
  view_count integer not null default 0
);

create index shares_request_idx on public.shares (request_id);
