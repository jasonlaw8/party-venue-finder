-- Idempotent. Run after the image seed. Removes leftover http images and credits for a different location.
-- Also keeps the 24 December 2026 dropped and removed listings suppressed.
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

update pvf.listings
set suppressed_at = coalesce(suppressed_at, now())
where id in ('atl-0221', 'aus-0206', 'bna-0237', 'chi-0179', 'dca-0074', 'den-0046', 'dfw-0037', 'dfw-0142', 'dfw-0208', 'dfw-0216', 'iah-0208', 'iah-0230', 'las-0068', 'lax-0118', 'lax-0143', 'lax-0163', 'lax-0293', 'lax-0305', 'lax-0397', 'lax-0645', 'lax-0952', 'lax-1157', 'lax-1427', 'lax-1439', 'msp-0103', 'nyc-0317', 'pdx-0069', 'pdx-0348', 'pdx-0493', 'pdx-0591', 'pdx-0632', 'pdx-0638', 'sac-0166', 'san-0197', 'sea-0017', 'sea-0042', 'sea-0299', 'sea-0481', 'sea-0502', 'sea-0526', 'sea-0569', 'sea-0607', 'sea-0615', 'sea-0816', 'sfo-0001', 'sfo-0252', 'sfo-0286', 'sfo-0326', 'sfo-0757', 'sfo-0762', 'sfo-0995', 'sfo-1117', 'sfo-1163', 'sfo-1243', 'sfo-1381');

delete from pvf.listing_spaces where listing_id in ('atl-0221', 'aus-0206', 'bna-0237', 'chi-0179', 'dca-0074', 'den-0046', 'dfw-0037', 'dfw-0142', 'dfw-0208', 'dfw-0216', 'iah-0208', 'iah-0230', 'las-0068', 'lax-0118', 'lax-0143', 'lax-0163', 'lax-0293', 'lax-0305', 'lax-0397', 'lax-0645', 'lax-0952', 'lax-1157', 'lax-1427', 'lax-1439', 'msp-0103', 'nyc-0317', 'pdx-0069', 'pdx-0348', 'pdx-0493', 'pdx-0591', 'pdx-0632', 'pdx-0638', 'sac-0166', 'san-0197', 'sea-0017', 'sea-0042', 'sea-0299', 'sea-0481', 'sea-0502', 'sea-0526', 'sea-0569', 'sea-0607', 'sea-0615', 'sea-0816', 'sfo-0001', 'sfo-0252', 'sfo-0286', 'sfo-0326', 'sfo-0757', 'sfo-0762', 'sfo-0995', 'sfo-1117', 'sfo-1163', 'sfo-1243', 'sfo-1381');
delete from pvf.listing_images where listing_id in ('atl-0221', 'aus-0206', 'bna-0237', 'chi-0179', 'dca-0074', 'den-0046', 'dfw-0037', 'dfw-0142', 'dfw-0208', 'dfw-0216', 'iah-0208', 'iah-0230', 'las-0068', 'lax-0118', 'lax-0143', 'lax-0163', 'lax-0293', 'lax-0305', 'lax-0397', 'lax-0645', 'lax-0952', 'lax-1157', 'lax-1427', 'lax-1439', 'msp-0103', 'nyc-0317', 'pdx-0069', 'pdx-0348', 'pdx-0493', 'pdx-0591', 'pdx-0632', 'pdx-0638', 'sac-0166', 'san-0197', 'sea-0017', 'sea-0042', 'sea-0299', 'sea-0481', 'sea-0502', 'sea-0526', 'sea-0569', 'sea-0607', 'sea-0615', 'sea-0816', 'sfo-0001', 'sfo-0252', 'sfo-0286', 'sfo-0326', 'sfo-0757', 'sfo-0762', 'sfo-0995', 'sfo-1117', 'sfo-1163', 'sfo-1243', 'sfo-1381');
delete from pvf.listing_sources where listing_id in ('atl-0221', 'aus-0206', 'bna-0237', 'chi-0179', 'dca-0074', 'den-0046', 'dfw-0037', 'dfw-0142', 'dfw-0208', 'dfw-0216', 'iah-0208', 'iah-0230', 'las-0068', 'lax-0118', 'lax-0143', 'lax-0163', 'lax-0293', 'lax-0305', 'lax-0397', 'lax-0645', 'lax-0952', 'lax-1157', 'lax-1427', 'lax-1439', 'msp-0103', 'nyc-0317', 'pdx-0069', 'pdx-0348', 'pdx-0493', 'pdx-0591', 'pdx-0632', 'pdx-0638', 'sac-0166', 'san-0197', 'sea-0017', 'sea-0042', 'sea-0299', 'sea-0481', 'sea-0502', 'sea-0526', 'sea-0569', 'sea-0607', 'sea-0615', 'sea-0816', 'sfo-0001', 'sfo-0252', 'sfo-0286', 'sfo-0326', 'sfo-0757', 'sfo-0762', 'sfo-0995', 'sfo-1117', 'sfo-1163', 'sfo-1243', 'sfo-1381');
delete from pvf.listing_sources where id in ('src-lax-00862', 'src-sac-01267');
