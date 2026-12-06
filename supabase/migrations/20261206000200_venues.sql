-- Venue side: organizations, staff roles, locations, spaces, schedules and
-- reusable offer templates.

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 120),
  status text not null default 'active' check (status in ('active', 'suspended')),
  billing_customer_id text,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger organizations_touch before update on public.organizations
  for each row execute function private.touch_updated_at();

-- Roles:
--   owner   - manages access and billing, everything below.
--   manager - manages assigned locations: spaces, terms, bookings.
--   sales   - proposes and messages for assigned locations.
-- `can_confirm` and `can_manage_billing` are separate switches so that the
-- person who finalises bookings need not be the person who pays the bill.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'sales')),
  can_confirm boolean not null default false,
  can_manage_billing boolean not null default false,
  all_locations boolean not null default true,
  notify_opportunities boolean not null default true,
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);

create index memberships_user_idx on public.memberships (user_id);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (length(name) between 2 and 120),
  venue_type text not null check (venue_type in ('restaurant', 'bar_brewery', 'activity', 'event_space', 'other')),
  description text check (description is null or length(description) <= 2000),
  address_line text check (address_line is null or length(address_line) <= 200),
  city text check (city is null or length(city) <= 80),
  region text check (region is null or length(region) <= 40),
  postal_code text check (postal_code is null or length(postal_code) <= 20),
  service_area_id uuid not null references public.service_areas (id),
  place_id uuid references public.area_places (id),
  lat double precision not null,
  lng double precision not null,
  time_zone text not null,
  phone text check (phone is null or length(phone) <= 40),
  website_url text check (private.is_safe_url(website_url)),
  -- The venue's own reservation or agreement link (OpenTable, Tripleseat,
  -- SimBook, a PDF agreement, ...). Shown to the organizer after selection.
  booking_url text check (private.is_safe_url(booking_url)),
  booking_system text check (booking_system is null or length(booking_system) <= 60),
  -- draft -> pending_review -> verified. Admins may pause or suspend.
  status text not null default 'draft' check (status in ('draft', 'pending_review', 'verified', 'paused', 'suspended')),
  -- A verified venue only receives requests once it has opted in.
  opted_in boolean not null default false,
  duplicate_of uuid references public.locations (id),
  min_notice_hours integer not null default 48 check (min_notice_hours between 0 and 2160),
  age_policy text not null default 'all_ages' check (age_policy in ('all_ages', 'minors_until_evening', 'adults_only')),
  -- Tri-state facts: { "wheelchair_access": "yes" | "no" | "unknown", ... }
  features jsonb not null default '{}'::jsonb,
  default_cancellation_terms text check (default_cancellation_terms is null or length(default_cancellation_terms) <= 4000),
  referral_code text not null unique default lower(encode(extensions.gen_random_bytes(5), 'hex')),
  -- Billing
  billing_anchor date,
  subscription_status text not null default 'none' check (subscription_status in ('none', 'active', 'past_due', 'canceled')),
  subscription_id text,
  subscription_period_end timestamptz,
  verified_at timestamptz,
  verified_by uuid references auth.users (id),
  status_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index locations_org_idx on public.locations (org_id);
create index locations_match_idx on public.locations (service_area_id, status) where opted_in and duplicate_of is null;

create trigger locations_touch before update on public.locations
  for each row execute function private.touch_updated_at();

create table public.membership_locations (
  membership_id uuid not null references public.memberships (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  primary key (membership_id, location_id)
);

-- Staff invited by email. The invite is claimed when someone signs in with
-- that (verified) address, so no secret token is needed.
create table public.org_invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  role text not null check (role in ('owner', 'manager', 'sales')),
  can_confirm boolean not null default false,
  can_manage_billing boolean not null default false,
  all_locations boolean not null default true,
  location_ids uuid[] not null default '{}',
  invited_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  revoked_at timestamptz
);

create unique index org_invites_open_idx on public.org_invites (org_id, email)
  where accepted_at is null and revoked_at is null;

-- Evidence that the person signing up actually operates the venue.
create table public.venue_claims (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  claimed_by uuid not null references auth.users (id),
  role_at_venue text not null check (length(role_at_venue) between 2 and 80),
  evidence text not null check (length(evidence) between 5 and 2000),
  contact_phone text check (contact_phone is null or length(contact_phone) <= 40),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid references auth.users (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index venue_claims_status_idx on public.venue_claims (status, created_at);
create unique index venue_claims_pending_idx on public.venue_claims (location_id) where status = 'pending';

create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  kind text not null check (kind in ('shared_dining', 'semi_private', 'private_room', 'full_venue', 'activity_area')),
  description text check (description is null or length(description) <= 2000),
  seated_capacity integer check (seated_capacity is null or seated_capacity between 1 and 5000),
  standing_capacity integer check (standing_capacity is null or standing_capacity between 1 and 5000),
  -- People who can take part in the activity at once (lanes, bays, courts...).
  active_capacity integer check (active_capacity is null or active_capacity between 1 and 5000),
  min_guests integer not null default 1 check (min_guests between 1 and 5000),
  offers_meal boolean not null default true,
  offers_activity boolean not null default false,
  -- NULL means "not stated". 0 means "no minimum".
  fb_minimum_cents bigint check (fb_minimum_cents is null or fb_minimum_cents >= 0),
  room_fee_cents bigint check (room_fee_cents is null or room_fee_cents >= 0),
  features jsonb not null default '{}'::jsonb,
  -- Other spaces at the same location that can be booked together with this one.
  combinable_with uuid[] not null default '{}',
  active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (offers_meal or offers_activity)
);

create index spaces_location_idx on public.spaces (location_id) where active;

create trigger spaces_touch before update on public.spaces
  for each row execute function private.touch_updated_at();

-- When group bookings can start. `space_id` NULL applies to every space.
-- If `end_time` <= `start_time` the window runs past midnight.
create table public.service_windows (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  space_id uuid references public.spaces (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), -- 0 = Sunday
  start_time time not null,
  end_time time not null,
  label text check (label is null or length(label) <= 60)
);

create index service_windows_location_idx on public.service_windows (location_id, weekday);

create table public.blackouts (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  space_id uuid references public.spaces (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason text check (reason is null or length(reason) <= 200),
  check (end_date >= start_date)
);

create index blackouts_location_idx on public.blackouts (location_id, start_date, end_date);

-- Saved starting points for the offer composer.
create table public.offer_templates (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  space_id uuid references public.spaces (id) on delete set null,
  name text not null check (length(name) between 1 and 120),
  payload jsonb not null,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index offer_templates_location_idx on public.offer_templates (location_id) where archived_at is null;

create trigger offer_templates_touch before update on public.offer_templates
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Access helpers
-- ---------------------------------------------------------------------------

-- Capabilities, from least to most privileged:
--   view    - any member assigned to the location
--   propose - sales, manager, owner
--   manage  - manager, owner
--   confirm - owner, or anyone with can_confirm
--   billing - owner, or anyone with can_manage_billing
--   access  - owner (staff and invites)
create or replace function private.can_location(p_location_id uuid, p_capability text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.locations l
    join public.memberships m on m.org_id = l.org_id and m.user_id = auth.uid()
    join public.organizations o on o.id = l.org_id
    where l.id = p_location_id
      and (m.all_locations or m.role = 'owner' or exists (
        select 1 from public.membership_locations ml
        where ml.membership_id = m.id and ml.location_id = l.id
      ))
      and case p_capability
        when 'view' then true
        when 'propose' then true
        when 'manage' then m.role in ('owner', 'manager')
        when 'confirm' then m.role = 'owner' or m.can_confirm
        when 'billing' then m.role = 'owner' or m.can_manage_billing
        when 'access' then m.role = 'owner'
        else false
      end
  );
$$;

create or replace function private.can_org(p_org_id uuid, p_capability text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.org_id = p_org_id and m.user_id = auth.uid()
      and case p_capability
        when 'view' then true
        when 'manage' then m.role in ('owner', 'manager')
        when 'billing' then m.role = 'owner' or m.can_manage_billing
        when 'access' then m.role = 'owner'
        else false
      end
  );
$$;

create or replace function private.require_location(p_location_id uuid, p_capability text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_user();
  if not private.can_location(p_location_id, p_capability) then
    perform private.fail('not_allowed');
  end if;
end;
$$;

-- Can this location be sent requests right now?
create or replace function private.location_is_live(l public.locations)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select l.status = 'verified' and l.opted_in and l.duplicate_of is null
     and exists (select 1 from public.organizations o where o.id = l.org_id and o.status = 'active');
$$;

-- Tri-state lookup: the space's answer overrides the location's.
create or replace function private.feature_state(p_location jsonb, p_space jsonb, p_key text)
returns text
language sql
immutable
as $$
  select case
    when p_space ->> p_key in ('yes', 'no') then p_space ->> p_key
    when p_location ->> p_key in ('yes', 'no') then p_location ->> p_key
    else 'unknown'
  end;
$$;
