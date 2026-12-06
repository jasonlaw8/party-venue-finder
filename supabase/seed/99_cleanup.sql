-- Idempotent. Run after the image seed. Removes leftover http images and credits for a different location.
delete from pvf.listing_images where image_url like 'http://%';

delete from pvf.listing_images i
using pvf.listings l
where i.listing_id = l.id
  and i.source_page_url ilike '%/location/lucky-strike-%'
  and l.website_url ilike '%/location/bowlero-%'
  and split_part(regexp_replace(i.source_page_url, '^.*/location/lucky-strike-', ''), '/', 1)
    = split_part(regexp_replace(l.website_url, '^.*/location/bowlero-', ''), '/', 1);

delete from pvf.listing_images i
using pvf.listings l
where i.listing_id = l.id
  and i.source_page_url ilike '%/location/palisades-center%'
  and coalesce(l.website_url, '') not ilike '%palisades%';

delete from pvf.listing_images i
using pvf.listings l
where i.listing_id = l.id
  and i.source_page_url ilike '%/location/waterfront%'
  and coalesce(l.website_url, '') not ilike '%waterfront%';
