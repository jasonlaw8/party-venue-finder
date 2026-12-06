-- Party Venue Finder: foundation
-- Schemas, privilege defaults, shared helpers, profiles, platform settings,
-- service areas and the audit trail.

create extension if not exists pgcrypto with schema extensions;

-- `private` holds helper functions and secrets. It is NOT exposed through the
-- Data API, so nothing in it can be called directly from a browser.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, anon, service_role;

-- Nothing in `public` is reachable unless a migration grants it explicitly.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
-- Postgres lets everyone execute a new function by default, and that default
-- can only be removed globally (a per-schema revoke is silently ignored).
alter default privileges revoke execute on functions from public;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Raise an error the app can recognise. `p_code` is a stable machine code;
-- the app maps it to a friendly sentence.
create or replace function private.fail(p_code text, p_detail text default null)
returns void
language plpgsql
as $$
begin
  raise exception using
    errcode = 'P0001',
    message = p_code,
    detail = coalesce(p_detail, '');
end;
$$;

create or replace function private.haversine_km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision
language sql
immutable
as $$
  select 2 * 6371 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  )));
$$;

create or replace function private.sha256_hex(p_value text)
returns text
language sql
immutable
as $$
  select encode(extensions.digest(convert_to(p_value, 'utf8'), 'sha256'), 'hex');
$$;

-- URL-safe random token with `p_bytes` of entropy.
create or replace function private.random_token(p_bytes integer default 32)
returns text
language sql
volatile
as $$
  select translate(rtrim(encode(extensions.gen_random_bytes(p_bytes), 'base64'), '='), '+/' || chr(10), '-_');
$$;

-- Only https links are accepted for venue booking/agreement hand-offs and menus.
create or replace function private.is_safe_url(p_url text)
returns boolean
language sql
immutable
as $$
  select p_url is null
      or (p_url ~* '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?(/[^[:space:]<>"]*)?$' and length(p_url) <= 500);
$$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text check (full_name is null or length(full_name) <= 120),
  phone text check (phone is null or length(phone) <= 40),
  -- { "opportunities": "instant" | "off", "messages": "instant" | "off" }
  notification_prefs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

create or replace function private.handle_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, lower(coalesce(new.email, '')), nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert or update of email on auth.users
  for each row execute function private.handle_auth_user();

-- ---------------------------------------------------------------------------
-- Platform staff
-- ---------------------------------------------------------------------------

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'admin' check (role in ('admin', 'support')),
  created_at timestamptz not null default now()
);

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins a where a.user_id = auth.uid());
$$;

create or replace function private.is_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;

create or replace function private.require_user()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    perform private.fail('not_signed_in');
  end if;
  return v_uid;
end;
$$;

create or replace function private.require_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
begin
  if not private.is_admin() then
    perform private.fail('not_allowed');
  end if;
  return v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Platform settings (one row)
-- ---------------------------------------------------------------------------

create table public.platform_settings (
  id boolean primary key default true check (id),
  -- 'free_pilot': usage is metered but never blocked.
  -- 'paid': locations over the free quota need an active subscription.
  billing_mode text not null default 'free_pilot' check (billing_mode in ('free_pilot', 'paid')),
  free_proposals_per_period integer not null default 3 check (free_proposals_per_period >= 0),
  subscription_price_cents integer not null default 4900 check (subscription_price_cents >= 0),
  wave_size integer not null default 5 check (wave_size between 1 and 20),
  max_offers integer not null default 3 check (max_offers between 1 and 10),
  response_window_hours integer not null default 48 check (response_window_hours between 2 and 336),
  wave_interval_hours integer not null default 6 check (wave_interval_hours between 1 and 72),
  selection_confirm_hours integer not null default 48 check (selection_confirm_hours between 1 and 168),
  support_email text not null default 'support@example.com',
  alert_email text,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id) values (true);

create or replace function private.settings()
returns public.platform_settings
language sql
stable
security definer
set search_path = ''
as $$
  select s from public.platform_settings s where s.id;
$$;

-- ---------------------------------------------------------------------------
-- Service areas
-- ---------------------------------------------------------------------------

create table public.service_areas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null,
  region text not null,
  time_zone text not null,
  center_lat double precision not null,
  center_lng double precision not null,
  radius_km double precision not null check (radius_km > 0),
  -- accepting_requests: organizers can publish here. Turn on only when real,
  -- verified venues can respond.
  accepting_requests boolean not null default false,
  -- is_public: the area has a public landing page.
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);

-- Neighbourhoods and suburbs an organizer or venue can pick. This avoids a
-- geocoding dependency: each place carries an approximate coordinate.
create table public.area_places (
  id uuid primary key default gen_random_uuid(),
  service_area_id uuid not null references public.service_areas (id) on delete cascade,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  position integer not null default 0,
  unique (service_area_id, name)
);

create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and length(email) <= 254),
  area_slug text not null,
  created_at timestamptz not null default now(),
  unique (email, area_slug)
);

-- Portland metro, including the west-side suburbs. Requests stay closed until
-- an admin switches `accepting_requests` on.
with area as (
  insert into public.service_areas (slug, name, region, time_zone, center_lat, center_lng, radius_km)
  values ('portland', 'Portland', 'Oregon', 'America/Los_Angeles', 45.5152, -122.6784, 45)
  returning id
)
insert into public.area_places (service_area_id, name, lat, lng, position)
select area.id, p.name, p.lat, p.lng, p.position
from area, (values
  ('Downtown Portland', 45.5190, -122.6790, 1),
  ('Pearl District / Northwest', 45.5300, -122.6850, 2),
  ('Inner Southeast', 45.5120, -122.6540, 3),
  ('Inner Northeast', 45.5370, -122.6500, 4),
  ('North Portland', 45.5780, -122.6950, 5),
  ('Outer Southeast', 45.4950, -122.5800, 6),
  ('Southwest Portland', 45.4780, -122.7050, 7),
  ('Beaverton', 45.4871, -122.8037, 8),
  ('Hillsboro', 45.5229, -122.9898, 9),
  ('Tigard', 45.4312, -122.7715, 10),
  ('Tualatin', 45.3840, -122.7640, 11),
  ('Lake Oswego', 45.4207, -122.6706, 12),
  ('Bethany / Cedar Mill', 45.5540, -122.8370, 13),
  ('Aloha', 45.4940, -122.8670, 14),
  ('Sherwood', 45.3565, -122.8401, 15),
  ('Milwaukie', 45.4462, -122.6393, 16),
  ('Gresham', 45.5001, -122.4302, 17),
  ('Vancouver, WA', 45.6387, -122.6615, 18)
) as p(name, lat, lng, position);

-- ---------------------------------------------------------------------------
-- Audit trail
-- ---------------------------------------------------------------------------

create table public.audit_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_role text not null check (actor_role in ('organizer', 'venue', 'admin', 'system', 'guest')),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  request_id uuid,
  location_id uuid,
  data jsonb not null default '{}'::jsonb
);

create index audit_events_request_idx on public.audit_events (request_id, at);
create index audit_events_location_idx on public.audit_events (location_id, at);
create index audit_events_entity_idx on public.audit_events (entity_type, entity_id);

create or replace function private.audit(
  p_actor_role text,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_request_id uuid default null,
  p_location_id uuid default null,
  p_data jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id, request_id, location_id, data)
  values (auth.uid(), p_actor_role, p_action, p_entity_type, p_entity_id, p_request_id, p_location_id, coalesce(p_data, '{}'::jsonb));
$$;
