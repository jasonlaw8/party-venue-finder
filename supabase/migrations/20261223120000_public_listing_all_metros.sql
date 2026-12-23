-- Accept every three-letter metro prefix. Production already has this definition.
-- listing_max_capacity stays unpublished, and public spaces stay venue_site only.

create or replace function public.pvf_public_listing(listing_id text)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  result jsonb;
begin
  if listing_id ~ '^[a-z]{3}-[0-9]{4}$' then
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
      'listing_max_capacity', null::integer,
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
        where s.listing_id = l.id and s.source_type = 'venue_site'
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

revoke all on function public.pvf_public_listing(text) from public, anon, authenticated;
grant execute on function public.pvf_public_listing(text) to service_role;
