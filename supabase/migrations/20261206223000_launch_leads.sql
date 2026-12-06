-- Launch leads: a public party post, and a pending venue claim with a domain check.
-- Not applied to production by the change that added this file. Run it before
-- deploying the marketplace routes party-posts and listings/:id/claim.

alter table pvf.listing_requests
  add column claimant_name text,
  add column claimant_role text,
  add column email text,
  add column phone text,
  add column review_status text not null default 'pending'
    check (review_status in ('pending', 'domain_matched', 'manual_review')),
  add column domain_match boolean not null default false;

alter table pvf.listing_requests
  drop constraint if exists listing_requests_claimant_name_check,
  add constraint listing_requests_claimant_name_check
    check (claimant_name is null or char_length(claimant_name) between 1 and 80),
  drop constraint if exists listing_requests_claimant_role_check,
  add constraint listing_requests_claimant_role_check
    check (
      claimant_role is null
      or claimant_role in ('Owner', 'General manager', 'Events manager', 'Marketing', 'Other')
    ),
  drop constraint if exists listing_requests_email_check,
  add constraint listing_requests_email_check
    check (email is null or char_length(email) between 6 and 200),
  drop constraint if exists listing_requests_phone_check,
  add constraint listing_requests_phone_check
    check (phone is null or char_length(phone) between 7 and 40);

create index listing_requests_review_idx
  on pvf.listing_requests (review_status, created_at desc)
  where kind = 'claim';

create table pvf.party_posts (
  id uuid primary key default gen_random_uuid(),
  occasion text not null check (char_length(occasion) between 2 and 80),
  event_type text not null check (char_length(event_type) between 2 and 80),
  city text not null check (char_length(city) between 2 and 120),
  event_date text not null default '' check (char_length(event_date) <= 120),
  guests integer not null check (guests between 1 and 100000),
  budget text not null default '' check (char_length(budget) <= 200),
  email text not null check (
    char_length(email) between 6 and 200
    and email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
  ),
  source_path text not null default '' check (char_length(source_path) <= 200),
  listing_id text references pvf.listings (id),
  created_at timestamptz not null default now()
);

create index party_posts_created_idx on pvf.party_posts (created_at desc);
create index party_posts_listing_idx on pvf.party_posts (listing_id) where listing_id is not null;

alter table pvf.party_posts enable row level security;
grant select, insert, update, delete on pvf.party_posts to service_role;

create function pvf.email_domain_matches_site(email text, website text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  domain text;
  host text;
  free text[] := array[
    'gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'yahoo.co.uk',
    'outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'mac.com',
    'aol.com', 'proton.me', 'protonmail.com', 'pm.me', 'gmx.com', 'mail.com',
    'zoho.com', 'hey.com', 'fastmail.com', 'comcast.net', 'sbcglobal.net', 'att.net', 'verizon.net'
  ];
begin
  if email is null or position('@' in email) = 0 or website is null or btrim(website) = '' then
    return false;
  end if;
  domain := lower(split_part(email, '@', 2));
  domain := regexp_replace(domain, '^www\.', '');
  if domain = '' or domain = any (free) then
    return false;
  end if;
  host := lower(substring(website from 'https?://([^/:]+)'));
  if host is null or host = '' then
    return false;
  end if;
  host := regexp_replace(host, '^www\.', '');
  return host = domain
    or right(host, char_length(domain) + 1) = '.' || domain
    or right(domain, char_length(host) + 1) = '.' || host;
end
$$;

revoke all on function pvf.email_domain_matches_site(text, text) from public, anon, authenticated;

create function public.pvf_claim_listing(
  listing_id text,
  claimant_name text,
  claimant_role text,
  email text,
  phone text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
  site text;
  matched boolean;
  status text;
begin
  if claimant_name is null or char_length(btrim(claimant_name)) < 1 or char_length(claimant_name) > 80 then
    raise exception 'Add your name';
  end if;
  if claimant_role not in ('Owner', 'General manager', 'Events manager', 'Marketing', 'Other') then
    raise exception 'Choose a role';
  end if;
  if email is null or email !~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' or char_length(email) > 200 then
    raise exception 'Use a work email';
  end if;
  if phone is null or char_length(btrim(phone)) < 7 or char_length(phone) > 40 then
    raise exception 'Add a phone number';
  end if;
  select l.website_url into site
  from pvf.listings l
  where l.id = listing_id and l.suppressed_at is null;
  if not found then
    raise exception 'Listing unavailable';
  end if;
  matched := pvf.email_domain_matches_site(btrim(email), site);
  status := case when matched then 'domain_matched' else 'manual_review' end;
  insert into pvf.listing_requests (
    listing_id, kind, contact, message, claimant_name, claimant_role, email, phone, review_status, domain_match
  ) values (
    listing_id,
    'claim',
    btrim(email),
    btrim(claimant_name) || ', ' || claimant_role || '. Phone ' || btrim(phone) || '.',
    btrim(claimant_name),
    claimant_role,
    btrim(email),
    btrim(phone),
    status,
    matched
  )
  returning id into new_id;
  return jsonb_build_object(
    'id', new_id,
    'received', true,
    'review_status', status,
    'domain_match', matched
  );
end
$$;

revoke all on function public.pvf_claim_listing(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.pvf_claim_listing(text, text, text, text, text) to service_role;

create function public.pvf_party_post(
  occasion text,
  event_type text,
  city text,
  event_date text,
  guests integer,
  budget text,
  email text,
  source_path text,
  listing_id text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
  stored_listing text;
begin
  if occasion is null or char_length(btrim(occasion)) < 2 or char_length(occasion) > 80 then
    raise exception 'Choose an occasion';
  end if;
  if event_type is null or char_length(btrim(event_type)) < 2 or char_length(event_type) > 80 then
    raise exception 'Choose an occasion';
  end if;
  if city is null or char_length(btrim(city)) < 2 or char_length(city) > 120 then
    raise exception 'Add a city';
  end if;
  if event_date is null or char_length(event_date) > 120 then
    raise exception 'Check the date';
  end if;
  if guests is null or guests < 1 or guests > 100000 then
    raise exception 'Check the guest count';
  end if;
  if budget is null or char_length(budget) > 200 then
    raise exception 'Check the budget';
  end if;
  if email is null or email !~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' or char_length(email) > 200 then
    raise exception 'Add an email address';
  end if;
  if source_path is null or char_length(source_path) > 200 or source_path !~ '^$|^/[A-Za-z0-9_./-]+$' then
    raise exception 'Check the page';
  end if;
  stored_listing := nullif(btrim(coalesce(listing_id, '')), '');
  if stored_listing is not null and not exists (
    select 1 from pvf.listings l where l.id = stored_listing
  ) then
    stored_listing := null;
  end if;
  insert into pvf.party_posts (
    occasion, event_type, city, event_date, guests, budget, email, source_path, listing_id
  ) values (
    btrim(occasion), btrim(event_type), btrim(city), btrim(event_date), guests,
    btrim(budget), btrim(email), source_path, stored_listing
  )
  returning id into new_id;
  return jsonb_build_object('id', new_id, 'received', true);
end
$$;

revoke all on function public.pvf_party_post(text, text, text, text, integer, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.pvf_party_post(text, text, text, text, integer, text, text, text, text)
  to service_role;
