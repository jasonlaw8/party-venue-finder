-- Idempotent public-directory seed. Safe to re-run.
insert into pvf.listing_sources (
  id, listing_id, source_type, url, fields_supported, date_checked
) values
  ('src-tpa-00451', 'tpa-0265', 'venue_site', 'https://www.theospreyview.com/', 'website,phone,email,og_image,booking_software,category', date '2026-12-21'),
  ('src-tpa-00452', 'tpa-0265', 'venue_site', 'https://www.theospreyview.com/events', 'events_page,spaces,capacity,pricing,age,accessibility,occasion_tags', date '2026-12-21'),
  ('src-tpa-00453', 'tpa-0266', 'venue_site', 'https://www.riverhillscountryclub.com/', 'website,phone,email,og_image,booking_software,category', date '2026-12-21'),
  ('src-tpa-00454', 'tpa-0266', 'venue_site', 'https://www.riverhillscountryclub.com/events/weddings', 'events_page,spaces,capacity,pricing,age,accessibility,occasion_tags', date '2026-12-21'),
  ('src-tpa-00455', 'tpa-0267', 'venue_site', 'https://thesparrowbarn.com/', 'website,phone,email,og_image,booking_software,category', date '2026-12-21'),
  ('src-tpa-00456', 'tpa-0267', 'venue_site', 'https://thesparrowbarn.com/events', 'events_page,spaces,capacity,pricing,age,accessibility,occasion_tags', date '2026-12-21'),
  ('src-tpa-00457', 'tpa-0268', 'venue_site', 'https://www.summerfieldgc.com/', 'website,phone,email,og_image,booking_software,category', date '2026-12-21'),
  ('src-tpa-00458', 'tpa-0268', 'venue_site', 'https://www.summerfieldgc.com/banquets-weddings-venue/', 'events_page,spaces,capacity,pricing,age,accessibility,occasion_tags', date '2026-12-21'),
  ('src-tpa-00459', 'tpa-0269', 'venue_site', 'https://lithiaacres.com/', 'website,phone,email,og_image,booking_software,category', date '2026-12-21'),
  ('src-tpa-00460', 'tpa-0270', 'venue_site', 'https://millpondestate.com/', 'website,phone,email,og_image,booking_software,category', date '2026-12-21'),
  ('src-tpa-00461', 'tpa-0270', 'venue_site', 'https://millpondestate.com/events-wedding-packages-tampa-fl', 'events_page,spaces,capacity,pricing,age,accessibility,occasion_tags', date '2026-12-21'),
  ('src-tpa-00462', 'tpa-0271', 'venue_site', 'https://www.hardemanssecretgarden.com/', 'website,phone,email,og_image,booking_software,category', date '2026-12-21')
on conflict (id) do update set
  listing_id = excluded.listing_id,
  source_type = excluded.source_type,
  url = excluded.url,
  fields_supported = excluded.fields_supported,
  date_checked = excluded.date_checked;
