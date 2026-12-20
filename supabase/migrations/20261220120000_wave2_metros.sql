-- Allow Wave 2A metros now, and Wave 2B metros ahead of that seed drop.
-- Existing West Coast rows stay valid.

alter table pvf.listing_organizations
  drop constraint if exists listing_organizations_metro_check;

alter table pvf.listings
  drop constraint if exists listings_metro_check;

alter table pvf.listing_organizations
  add constraint listing_organizations_metro_check
  check (metro in (
    'portland',
    'bay_area',
    'seattle',
    'los_angeles',
    'san_diego',
    'sacramento',
    'new_york',
    'chicago',
    'austin',
    'miami',
    'dallas_fort_worth',
    'denver',
    'nashville',
    'boston',
    'atlanta',
    'phoenix'
  ));

alter table pvf.listings
  add constraint listings_metro_check
  check (metro in (
    'portland',
    'bay_area',
    'seattle',
    'los_angeles',
    'san_diego',
    'sacramento',
    'new_york',
    'chicago',
    'austin',
    'miami',
    'dallas_fort_worth',
    'denver',
    'nashville',
    'boston',
    'atlanta',
    'phoenix'
  ));
