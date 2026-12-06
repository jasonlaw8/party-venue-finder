-- Public reference listings for unclaimed seed venues.
-- These rows are not pvf.venues and cannot receive organizer briefs.
-- pvf.matches still requires pvf.venues.state = 'approved'.

create table pvf.listing_organizations (
  id text primary key,
  metro text not null check (metro in ('portland', 'bay_area', 'seattle', 'los_angeles', 'san_diego', 'sacramento')),
  name text not null,
  website_url text,
  claim_status text not null default 'unclaimed' check (claim_status in ('unclaimed', 'claimed'))
);

create table pvf.listings (
  id text primary key,
  claim_status text not null default 'unclaimed' check (claim_status in ('unclaimed', 'claimed')),
  claimed_venue_id uuid references pvf.venues (id) on delete set null,
  suppressed_at timestamptz,
  metro text not null check (metro in ('portland', 'bay_area', 'seattle', 'los_angeles', 'san_diego', 'sacramento')),
  organization_id text references pvf.listing_organizations (id),
  organization_name text,
  name text not null,
  slug text not null unique,
  category text,
  address_line1 text,
  city text not null,
  region_code text,
  postal_code text,
  neighborhood text,
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  address_source text,
  latlng_source text,
  website_url text,
  phone text,
  contact_email text,
  inquiry_url text,
  events_page_url text,
  gallery_url text,
  google_maps_search_url text,
  hours_text text,
  accessibility_notes text,
  age_policy text,
  age_text text,
  booking_software text,
  occasion_tags text[] not null default '{}',
  max_seated_capacity integer check (max_seated_capacity is null or max_seated_capacity >= 0),
  max_standing_capacity integer check (max_standing_capacity is null or max_standing_capacity >= 0),
  max_capacity_any integer check (max_capacity_any is null or max_capacity_any >= 0),
  listing_max_capacity integer check (listing_max_capacity is null or listing_max_capacity >= 0),
  capacity_confidence text,
  published_pricing_text text,
  summary text,
  date_checked date,
  data_quality_tier text,
  updated_at timestamptz not null default now()
);

create table pvf.listing_spaces (
  id text primary key,
  listing_id text not null references pvf.listings (id) on delete cascade,
  name text not null,
  name_published boolean not null,
  seated_capacity integer check (seated_capacity is null or seated_capacity >= 0),
  standing_capacity integer check (standing_capacity is null or standing_capacity >= 0),
  max_capacity integer check (max_capacity is null or max_capacity >= 0),
  capacity_evidence text,
  confidence text,
  source_type text,
  source_url text,
  date_checked date
);

create table pvf.listing_images (
  listing_id text not null references pvf.listings (id) on delete cascade,
  image_url text not null,
  source_page_url text not null,
  kind text not null,
  date_checked date,
  primary key (listing_id, image_url, source_page_url)
);

create table pvf.listing_sources (
  id text primary key,
  listing_id text not null references pvf.listings (id) on delete cascade,
  source_type text not null,
  url text not null,
  fields_supported text,
  date_checked date
);

create table pvf.listing_requests (
  id uuid primary key default gen_random_uuid(),
  listing_id text not null references pvf.listings (id),
  kind text not null check (kind in ('claim', 'remove', 'report')),
  contact text not null check (char_length(contact) between 3 and 200),
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index listings_directory_idx
  on pvf.listings (metro, lower(city), lower(name))
  where suppressed_at is null;
create index listings_organization_idx on pvf.listings (organization_id);
create index listings_claimed_venue_idx
  on pvf.listings (claimed_venue_id)
  where claimed_venue_id is not null;
create index listing_spaces_listing_idx on pvf.listing_spaces (listing_id);
create index listing_sources_listing_idx on pvf.listing_sources (listing_id);
create index listing_requests_listing_idx
  on pvf.listing_requests (listing_id, created_at desc);

alter table pvf.listing_organizations enable row level security;
alter table pvf.listings enable row level security;
alter table pvf.listing_spaces enable row level security;
alter table pvf.listing_images enable row level security;
alter table pvf.listing_sources enable row level security;
alter table pvf.listing_requests enable row level security;

grant select, insert, update, delete on
  pvf.listing_organizations,
  pvf.listings,
  pvf.listing_spaces,
  pvf.listing_images,
  pvf.listing_sources,
  pvf.listing_requests
to service_role;

create function public.pvf_public_listings(
  metro text default null,
  city text default null,
  search text default null,
  page_offset integer default 0,
  page_limit integer default 24
) returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  metro_filter text := nullif(btrim(coalesce(metro, '')), '');
  city_filter text := nullif(btrim(coalesce(city, '')), '');
  search_filter text := nullif(btrim(coalesce(search, '')), '');
  lim integer := least(greatest(coalesce(page_limit, 24), 1), 48);
  off integer := least(greatest(coalesce(page_offset, 0), 0), 100000);
  pattern text;
  result jsonb;
begin
  if search_filter is not null then
    search_filter := left(search_filter, 80);
    pattern := '%' || replace(replace(replace(search_filter, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  result := (
    with combined as (
      select
        v.id::text as id,
        'approved'::text as claim_status,
        'operator'::text as kind,
        coalesce(v.profile->>'name', '') as name,
        null::text as metro,
        nullif(split_part(coalesce(v.profile->>'city', ''), ',', 1), '') as city,
        null::text as neighborhood,
        null::text as category,
        nullif(v.profile->>'description', '') as summary,
        case
          when coalesce(v.profile->>'capacity', '') ~ '^[0-9]+$'
          then (v.profile->>'capacity')::integer
        end as capacity,
        'operator'::text as capacity_source
      from pvf.venues v
      join pvf.accounts a on a.id = v.owner_id
      where a.test_group is null
        and v.state = 'approved'
      union all
      select
        l.id,
        l.claim_status,
        'listing'::text,
        l.name,
        l.metro,
        l.city,
        l.neighborhood,
        l.category,
        l.summary,
        greatest(l.max_capacity_any, l.max_seated_capacity, l.max_standing_capacity),
        case
          when l.max_capacity_any is not null
            or l.max_seated_capacity is not null
            or l.max_standing_capacity is not null then 'published'
          when l.listing_max_capacity is not null then 'listing'
        end
      from pvf.listings l
      where l.suppressed_at is null
        and not exists (
          select 1
          from pvf.venues claimed
          where claimed.id = l.claimed_venue_id
            and claimed.state = 'approved'
        )
    ),
    filtered as materialized (
      select c.*
      from combined c
      where (
          metro_filter is null
          or c.metro = metro_filter
          or (
            c.kind = 'operator'
            and exists (
              select 1
              from pvf.listings same_city
              where same_city.metro = metro_filter
                and same_city.suppressed_at is null
                and lower(same_city.city) = lower(c.city)
            )
          )
        )
        and (city_filter is null or lower(c.city) = lower(city_filter))
        and (
          pattern is null
          or c.name ilike pattern escape '\'
          or coalesce(c.city, '') ilike pattern escape '\'
          or coalesce(c.neighborhood, '') ilike pattern escape '\'
        )
    )
    select jsonb_build_object(
      'total', (select count(*) from filtered),
      'listings', coalesce((
        select jsonb_agg(to_jsonb(p) order by lower(p.name), p.id)
        from (
          select
            f.id,
            f.claim_status,
            f.kind,
            f.name,
            f.metro,
            f.city,
            f.neighborhood,
            f.category,
            f.summary,
            case
              when f.capacity_source = 'listing' then l.listing_max_capacity
              else f.capacity
            end as capacity,
            f.capacity_source,
            case
              when f.kind = 'listing' then (
                select i.image_url
                from pvf.listing_images i
                where i.listing_id = f.id
                  and i.image_url like 'https://%'
                order by case when i.kind = 'og_image' then 0 else 1 end, i.image_url
                limit 1
              )
            end as image_url
          from filtered f
          left join pvf.listings l on l.id = f.id and f.kind = 'listing'
          order by lower(f.name), f.id
          limit lim
          offset off
        ) p
      ), '[]'::jsonb)
    )
  );
  return result;
end
$$;

create function public.pvf_public_listing(listing_id text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  result jsonb;
begin
  if listing_id ~ '^(pdx|sfo|sea|lax|san|sac)-[0-9]{4}$' then
    select jsonb_build_object(
      'id', l.id,
      'kind', 'listing',
      'claim_status', l.claim_status,
      'name', l.name,
      'metro', l.metro,
      'city', l.city,
      'region_code', l.region_code,
      'neighborhood', l.neighborhood,
      'category', l.category,
      'summary', l.summary,
      'website_url', l.website_url,
      'phone', l.phone,
      'contact_email', l.contact_email,
      'date_checked', l.date_checked,
      'published_pricing_text', l.published_pricing_text,
      'hours_text', l.hours_text,
      'accessibility_notes', l.accessibility_notes,
      'max_seated_capacity', l.max_seated_capacity,
      'max_standing_capacity', l.max_standing_capacity,
      'max_capacity_any', l.max_capacity_any,
      'listing_max_capacity', l.listing_max_capacity,
      'spaces', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', s.id,
          'name', s.name,
          'name_published', s.name_published,
          'seated_capacity', s.seated_capacity,
          'standing_capacity', s.standing_capacity,
          'max_capacity', s.max_capacity,
          'confidence', s.confidence
        ) order by s.id)
        from pvf.listing_spaces s
        where s.listing_id = l.id
      ), '[]'::jsonb),
      'images', coalesce((
        select jsonb_agg(jsonb_build_object(
          'image_url', i.image_url,
          'source_page_url', i.source_page_url,
          'kind', i.kind
        ) order by case when i.kind = 'og_image' then 0 else 1 end, i.image_url)
        from pvf.listing_images i
        where i.listing_id = l.id
      ), '[]'::jsonb)
    )
    into result
    from pvf.listings l
    where l.id = listing_id
      and l.suppressed_at is null;
    return result;
  end if;

  if listing_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select jsonb_build_object(
      'id', v.id,
      'kind', 'operator',
      'claim_status', 'approved',
      'name', v.profile->>'name',
      'city', v.profile->>'city',
      'summary', v.profile->>'description',
      'website_url', v.profile->>'website',
      'capacity', case
        when coalesce(v.profile->>'capacity', '') ~ '^[0-9]+$'
        then (v.profile->>'capacity')::integer
      end,
      'capacity_source', 'operator',
      'photos', coalesce(v.profile->'photos', '[]'::jsonb)
    )
    into result
    from pvf.venues v
    join pvf.accounts a on a.id = v.owner_id
    where v.id = listing_id::uuid
      and v.state = 'approved'
      and a.test_group is null;
    return result;
  end if;
  return null;
end
$$;

create function public.pvf_listing_request(
  listing_id text,
  kind text,
  contact text,
  message text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if kind not in ('claim', 'remove', 'report') then
    raise exception 'Choose claim, remove, or report';
  end if;
  if contact is null or char_length(btrim(contact)) < 3 or char_length(contact) > 200 then
    raise exception 'Add a way to reach you';
  end if;
  if message is null or char_length(btrim(message)) < 1 or char_length(message) > 2000 then
    raise exception 'Add a short message';
  end if;
  if not exists (
    select 1 from pvf.listings l
    where l.id = listing_id and l.suppressed_at is null
  ) then
    raise exception 'Listing unavailable';
  end if;
  insert into pvf.listing_requests (listing_id, kind, contact, message)
  values (listing_id, kind, btrim(contact), btrim(message))
  returning id into new_id;
  return jsonb_build_object('id', new_id, 'received', true);
end
$$;

revoke all on function public.pvf_public_listings(text, text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.pvf_public_listing(text) from public, anon, authenticated;
revoke all on function public.pvf_listing_request(text, text, text, text) from public, anon, authenticated;
grant execute on function public.pvf_public_listings(text, text, text, integer, integer) to service_role;
grant execute on function public.pvf_public_listing(text) to service_role;
grant execute on function public.pvf_listing_request(text, text, text, text) to service_role;
