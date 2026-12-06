-- Public directory search also matches category and occasion tags.
-- Matching of organizer briefs is unchanged: pvf.matches still requires an approved venue.

create or replace function public.pvf_public_listings(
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
        'operator'::text as capacity_source,
        coalesce((
          select string_agg(event_name, ' ')
          from jsonb_array_elements_text(coalesce(v.profile->'events', '[]'::jsonb)) as event_name
        ), '') as occasions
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
        end,
        coalesce(array_to_string(l.occasion_tags, ' '), '')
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
          or replace(coalesce(c.category, ''), '_', ' ') ilike pattern escape '\'
          or replace(coalesce(c.occasions, ''), '_', ' ') ilike pattern escape '\'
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

revoke all on function public.pvf_public_listings(text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.pvf_public_listings(text, text, text, integer, integer) to service_role;
