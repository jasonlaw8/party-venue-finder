-- Bring the public directory tables in line with the competitor-free seed.
-- Idempotent. Safe to run more than once. Does not delete listing_sources rows.
-- Private research URLs on competitor hosts stay in pvf.listing_sources.
-- Apply on project owdcpwdluvnsxwsqvoyn after migration 20261206180000_listing_search.sql.

update pvf.listings
set
  summary = nullif(btrim(regexp_replace(
    regexp_replace(coalesce(summary, ''), 'Eventective listing shows', 'A published listing shows', 'gi'),
    '\mEventective\M', '', 'gi')), ''),
  published_pricing_text = nullif(btrim(regexp_replace(
    regexp_replace(coalesce(published_pricing_text, ''), 'Eventective listing:\s*', '', 'gi'),
    '\mEventective\M', '', 'gi')), ''),
  accessibility_notes = nullif(btrim(regexp_replace(
    regexp_replace(coalesce(accessibility_notes, ''), 'Eventective listing:\s*', '', 'gi'),
    '\mEventective\M', '', 'gi')), '')
where coalesce(summary, '') ~* 'eventective'
   or coalesce(published_pricing_text, '') ~* 'eventective'
   or coalesce(accessibility_notes, '') ~* 'eventective';

update pvf.listings
set
  summary = nullif(btrim(regexp_replace(summary, '(^|\|\|?)\s*:\s*', '\1 ', 'g')), ''),
  published_pricing_text = nullif(btrim(regexp_replace(published_pricing_text, '(^|\|\|?)\s*:\s*', '\1 ', 'g')), ''),
  accessibility_notes = nullif(btrim(regexp_replace(accessibility_notes, '(^|\|\|?)\s*:\s*', '\1 ', 'g')), '')
where coalesce(summary, '') ~ '(^|\|)\s*:'
   or coalesce(published_pricing_text, '') ~ '(^|\|)\s*:'
   or coalesce(accessibility_notes, '') ~ '(^|\|)\s*:';

update pvf.listings
set age_text = nullif(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
  coalesce(age_text, ''),
  '(?:^|\s*\|\s*)How Shawna manages 400\+ yearly events(?=\s*(?:\||$))', '', 'gi'),
  '(?:^|\s*\|\s*)[^|]*book your (?:party|event)[^|]*', '', 'gi'),
  '(?:^|\s*\|\s*)[^|]*whether you.?re planning a birthday party[^|]*', '', 'gi'),
  '(?:^|\s*\|\s*)[^|]*\m(?:reserve now|sold-out)\M[^|]*', '', 'gi'), ' |'), '')
where coalesce(age_text, '') ~* 'how shawna manages|book your party|book your event|reserve now|whether you.?re planning a birthday party|sold-out';

update pvf.listings
set contact_email = null
where contact_email ~* '@(eventective|honeybook|partyslate|peerspace|tagvenue|yelp|tripadvisor|theknot|weddingwire|giggster|splacer)\.com';

update pvf.listing_spaces
set
  source_url = case
    when coalesce(source_url, '') ~* '(eventective|honeybook|partyslate|peerspace|tagvenue|yelp|tripadvisor|theknot|weddingwire|giggster|splacer)\.com'
    then null
    else source_url
  end,
  name = case when name ~* 'eventective' then '(name not published)' else name end,
  name_published = case when name ~* 'eventective' then false else name_published end,
  capacity_evidence = nullif(btrim(regexp_replace(coalesce(capacity_evidence, ''), '\mEventective\M', '', 'gi')), '')
where coalesce(source_url, '') ~* '(eventective|honeybook|partyslate|peerspace|tagvenue|yelp|tripadvisor|theknot|weddingwire|giggster|splacer)\.com'
   or name ~* 'eventective'
   or coalesce(capacity_evidence, '') ~* 'eventective';

delete from pvf.listing_images
where image_url ~* '(eventective|honeybook|partyslate|peerspace|tagvenue|yelp|tripadvisor|theknot|weddingwire|giggster|splacer)\.com'
   or source_page_url ~* '(eventective|honeybook|partyslate|peerspace|tagvenue|yelp|tripadvisor|theknot|weddingwire|giggster|splacer)\.com';

update pvf.listing_images
set source_page_url = regexp_replace(source_page_url, '\?utm_source=eventective.*$', '')
where source_page_url ~* 'utm_source=eventective';

update pvf.listing_sources
set url = regexp_replace(url, '\?utm_source=eventective.*$', '')
where url ~* 'utm_source=eventective';

-- Production directory cleanup. Safe to re-run. Keeps a reseed from restoring
-- competitor room names, Giggster booking instructions, or Eventective operator names.
delete from pvf.listing_spaces
where id in ('sp-sfo-01959', 'sp-lax-02239');

update pvf.listing_spaces
set capacity_evidence = replace(
  capacity_evidence,
  'please contact us directly or book through Giggster to begin planning your event.',
  'please contact the venue directly to begin planning your event.'
)
where capacity_evidence ilike '%book through giggster%'
   or capacity_evidence ilike '%book through peerspace%';

update pvf.listing_spaces
set name = 'Backyard',
    name_published = true,
    max_capacity = 45,
    capacity_evidence = 'Up to 45 guests'
where id = 'sp-lax-02236';

update pvf.listings
set summary = 'Event space in a historic building in Pasadena, CA, on the second floor. A backyard area is published at up to 45 guests.',
    published_pricing_text = null,
    age_text = null,
    booking_software = null,
    accessibility_notes = 'Historic building. The space is on the second floor.',
    inquiry_url = null,
    events_page_url = null,
    gallery_url = null
where id = 'lax-1187';

update pvf.listings
set organization_name = null
where organization_name = 'Eventective';

update pvf.listing_organizations
set website_url = null
where website_url ~* 'eventective\.com';

update pvf.listing_organizations
set name = 'Unspecified operator'
where name = 'Eventective';
