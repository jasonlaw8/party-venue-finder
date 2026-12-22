# Apply the public venue directory

Run this against the Party Venue Finder Supabase project (`owdcpwdluvnsxwsqvoyn`) as the database owner, in the SQL editor or with `psql`. Do not run it as `anon`. Each seed file is one idempotent `INSERT ... ON CONFLICT` statement. Re-running a file updates published facts and keeps `claim_status`, `claimed_venue_id`, and `suppressed_at`.

The CSV sources and the generator are in the repo:

```bash
node scripts/generate-directory-seed.mjs
node scripts/build-public-pages.mjs
node scripts/check-directory.mjs
```

`ratings.csv` is not loaded. It is not displayed and it is not turned into reviews.

## 1. Migrations

On a database that already has the directory tables, run migrations that are not applied yet, including `supabase/migrations/20261206180000_listing_search.sql`, `supabase/migrations/20261206223000_launch_leads.sql`, `supabase/migrations/20261220120000_wave2_metros.sql`, `supabase/migrations/20261221180000_wave2c_metros.sql`, and `supabase/migrations/20261221210000_wave2d_metros.sql`. The launch migration adds party posts and pending claims. The Wave 2 metros migrations expand the listing metro check. They are in the repo and are not applied by the page build.

A brand-new database still needs `supabase/migrations/20261206153000_public_listings.sql` first. Do not run that file again on production; the tables already exist.

## 2. Seed files, in this order

1. `supabase/seed/00_organizations_001.sql`
2. `supabase/seed/00_organizations_002.sql`
3. `supabase/seed/00_organizations_003.sql`
4. `supabase/seed/01_listings_001.sql`
5. `supabase/seed/01_listings_002.sql`
6. `supabase/seed/01_listings_003.sql`
7. `supabase/seed/01_listings_004.sql`
8. `supabase/seed/01_listings_005.sql`
9. `supabase/seed/01_listings_006.sql`
10. `supabase/seed/01_listings_007.sql`
11. `supabase/seed/01_listings_008.sql`
12. `supabase/seed/01_listings_009.sql`
13. `supabase/seed/01_listings_010.sql`
14. `supabase/seed/01_listings_011.sql`
15. `supabase/seed/01_listings_012.sql`
16. `supabase/seed/01_listings_013.sql`
17. `supabase/seed/01_listings_014.sql`
18. `supabase/seed/01_listings_015.sql`
19. `supabase/seed/01_listings_016.sql`
20. `supabase/seed/01_listings_017.sql`
21. `supabase/seed/01_listings_018.sql`
22. `supabase/seed/01_listings_019.sql`
23. `supabase/seed/01_listings_020.sql`
24. `supabase/seed/01_listings_021.sql`
25. `supabase/seed/01_listings_022.sql`
26. `supabase/seed/02_spaces_001.sql`
27. `supabase/seed/02_spaces_002.sql`
28. `supabase/seed/02_spaces_003.sql`
29. `supabase/seed/02_spaces_004.sql`
30. `supabase/seed/02_spaces_005.sql`
31. `supabase/seed/02_spaces_006.sql`
32. `supabase/seed/02_spaces_007.sql`
33. `supabase/seed/02_spaces_008.sql`
34. `supabase/seed/03_images_001.sql`
35. `supabase/seed/03_images_002.sql`
36. `supabase/seed/03_images_003.sql`
37. `supabase/seed/03_images_004.sql`
38. `supabase/seed/03_images_005.sql`
39. `supabase/seed/03_images_006.sql`
40. `supabase/seed/03_images_007.sql`
41. `supabase/seed/03_images_008.sql`
42. `supabase/seed/03_images_009.sql`
43. `supabase/seed/03_images_010.sql`
44. `supabase/seed/03_images_011.sql`
45. `supabase/seed/04_sources_001.sql`
46. `supabase/seed/04_sources_002.sql`
47. `supabase/seed/04_sources_003.sql`
48. `supabase/seed/04_sources_004.sql`
49. `supabase/seed/04_sources_005.sql`
50. `supabase/seed/04_sources_006.sql`
51. `supabase/seed/04_sources_007.sql`
52. `supabase/seed/04_sources_008.sql`
53. `supabase/seed/04_sources_009.sql`
54. `supabase/seed/04_sources_010.sql`
55. `supabase/seed/04_sources_011.sql`
56. `supabase/seed/04_sources_012.sql`
57. `supabase/seed/04_sources_013.sql`
58. `supabase/seed/99_cleanup.sql`

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261206180000_listing_search.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261206223000_launch_leads.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261220120000_wave2_metros.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261221180000_wave2c_metros.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261221210000_wave2d_metros.sql
while IFS= read -r file; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$file"
done < supabase/seed/order.txt
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "analyze pvf.listing_organizations, pvf.listings, pvf.listing_spaces, pvf.listing_images, pvf.listing_sources;"
```

Run one file at a time if you paste into the Supabase SQL editor. The files do not wrap themselves in `BEGIN/COMMIT`.

## 3. Verification

```sql
select
  (select count(*) from pvf.listings) as venues,
  (select count(*) from pvf.listing_spaces) as spaces,
  (select count(*) from pvf.listing_images) as images;
```

Expected after this reseed: **10,949 venues, 18,961 spaces, 23,369 images**.

Also expected:

```sql
select count(*) from pvf.listing_organizations; -- 9578
select count(*) from pvf.listing_sources; -- 32376
select count(*) from pvf.listings where claim_status = 'unclaimed'; -- 10949
select count(*) from pvf.listings where website_url is null; -- 36
select count(*) from pvf.listings where website_url like 'http://%'; -- 151
select count(*) from pvf.listing_images where image_url like 'http://%'; -- 0
select count(*) from pvf.listings
 where max_seated_capacity is null
   and max_standing_capacity is null
   and max_capacity_any is null
   and listing_max_capacity is null; -- 2037
select count(*) from pvf.listings l
  join pvf.venues v on v.external_id = l.id; -- 0
```

The last query should stay at 0. Unclaimed listings are not operator venues, and `pvf.matches` still requires `pvf.venues.state = 'approved'`. They do not receive organizer briefs.

## 4. Claim and removal requests

The public form writes `pvf.listing_requests`. A request does not hide the listing and does not enroll it in matching. After review:

```sql
update pvf.listings
set suppressed_at = now()
where id = 'pdx-0001';

update pvf.listings
set claim_status = 'claimed', claimed_venue_id = '<approved venue uuid>'
where id = 'pdx-0001';
```

Deploy the `marketplace` edge function so `/api/v1/listings` and the claim form work:

```bash
supabase functions deploy marketplace --project-ref owdcpwdluvnsxwsqvoyn
```

The static pages are generated from `data/seed` during the Vercel build. They already show the CSV listings before this SQL runs. After the SQL and the function deploy, the directory prefers the database (approved operator venues plus listings that are not suppressed). Hide a listing in the database, then rebuild the site when the static venue page and metro list should drop it too.
