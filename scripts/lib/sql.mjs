import fs from "node:fs";
import path from "node:path";
import { DELETED_SOURCE_IDS, HIDDEN_LISTING_IDS } from "./seed-guards.mjs";

const MAX_BYTES = 450 * 1024;

function quote(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function text(value) {
  return value == null ? "null" : quote(value);
}

function integer(value) {
  return value == null ? "null" : String(value);
}

function bool(value) {
  return value ? "true" : "false";
}

function day(value) {
  return value == null ? "null" : `date ${quote(value)}`;
}

function textArray(values) {
  if (!values.length) return "'{}'::text[]";
  return `array[${values.map(quote).join(", ")}]::text[]`;
}

function pack(prefix, lines, suffix) {
  const files = [];
  let batch = [];
  let size = Buffer.byteLength(prefix) + Buffer.byteLength(suffix);
  const flush = () => {
    if (!batch.length) return;
    files.push(`${prefix}${batch.join(",\n")}\n${suffix}`);
    batch = [];
    size = Buffer.byteLength(prefix) + Buffer.byteLength(suffix);
  };
  for (const line of lines) {
    const bytes = Buffer.byteLength(line) + 2;
    if (batch.length && size + bytes > MAX_BYTES) flush();
    if (bytes + size > MAX_BYTES)
      throw new Error("A single seed row is larger than the chunk limit");
    batch.push(line);
    size += bytes;
  }
  flush();
  return files;
}

function filesFor(stem, prefix, lines, suffix) {
  return pack(prefix, lines, suffix).map((body, index) => ({
    name: `${stem}_${String(index + 1).padStart(3, "0")}.sql`,
    body: `-- Idempotent public-directory seed. Safe to re-run.\n${body}`,
  }));
}

const LISTING_COLUMNS = [
  "id",
  "metro",
  "organization_id",
  "organization_name",
  "name",
  "slug",
  "category",
  "address_line1",
  "city",
  "region_code",
  "postal_code",
  "neighborhood",
  "lat",
  "lng",
  "address_source",
  "latlng_source",
  "website_url",
  "phone",
  "contact_email",
  "inquiry_url",
  "events_page_url",
  "gallery_url",
  "google_maps_search_url",
  "hours_text",
  "accessibility_notes",
  "age_policy",
  "age_text",
  "booking_software",
  "occasion_tags",
  "max_seated_capacity",
  "max_standing_capacity",
  "max_capacity_any",
  "listing_max_capacity",
  "capacity_confidence",
  "published_pricing_text",
  "summary",
  "date_checked",
  "data_quality_tier",
  "claim_status",
];

function listingValues(row) {
  const values = [
    text(row.id),
    text(row.metro),
    text(row.organization_id),
    text(row.organization_name),
    text(row.name),
    text(row.slug),
    text(row.category),
    text(row.address_line1),
    text(row.city),
    text(row.region_code),
    text(row.postal_code),
    text(row.neighborhood),
    integer(row.lat),
    integer(row.lng),
    text(row.address_source),
    text(row.latlng_source),
    text(row.website_url),
    text(row.phone),
    text(row.contact_email),
    text(row.inquiry_url),
    text(row.events_page_url),
    text(row.gallery_url),
    text(row.google_maps_search_url),
    text(row.hours_text),
    text(row.accessibility_notes),
    text(row.age_policy),
    text(row.age_text),
    text(row.booking_software),
    textArray(row.occasion_tags),
    integer(row.max_seated_capacity),
    integer(row.max_standing_capacity),
    integer(row.max_capacity_any),
    integer(row.listing_max_capacity),
    text(row.capacity_confidence),
    text(row.published_pricing_text),
    text(row.summary),
    day(row.date_checked),
    text(row.data_quality_tier),
    text(row.claim_status),
  ];
  return `  (${values.join(", ")})`;
}

function updateAssignments(columns, skip) {
  return columns
    .filter((column) => !skip.has(column))
    .map((column) => `  ${column} = excluded.${column}`)
    .join(",\n");
}

export function renderSeedFiles(seed) {
  const organizations = filesFor(
    "00_organizations",
    `insert into pvf.listing_organizations (
  id, metro, name, website_url, claim_status
) values
`,
    seed.organizations.map(
      (row) =>
        `  (${[row.id, row.metro, row.name, row.website_url, row.claim_status].map(text).join(", ")})`,
    ),
    `on conflict (id) do update set
  metro = excluded.metro,
  name = excluded.name,
  website_url = excluded.website_url;
`,
  );
  const preserved = new Set(["claim_status"]);
  const listings = filesFor(
    "01_listings",
    `insert into pvf.listings (
  ${LISTING_COLUMNS.join(",\n  ")}
) values
`,
    seed.listings.map(listingValues),
    `on conflict (id) do update set
${updateAssignments(LISTING_COLUMNS, preserved)},
  updated_at = now();
`,
  );
  const spaces = filesFor(
    "02_spaces",
    `insert into pvf.listing_spaces (
  id, listing_id, name, name_published, seated_capacity, standing_capacity,
  max_capacity, capacity_evidence, confidence, source_type, source_url, date_checked
) values
`,
    seed.spaces.map(
      (row) =>
        `  (${[
          text(row.id),
          text(row.listing_id),
          text(row.name),
          bool(row.name_published),
          integer(row.seated_capacity),
          integer(row.standing_capacity),
          integer(row.max_capacity),
          text(row.capacity_evidence),
          text(row.confidence),
          text(row.source_type),
          text(row.source_url),
          day(row.date_checked),
        ].join(", ")})`,
    ),
    `on conflict (id) do update set
  listing_id = excluded.listing_id,
  name = excluded.name,
  name_published = excluded.name_published,
  seated_capacity = excluded.seated_capacity,
  standing_capacity = excluded.standing_capacity,
  max_capacity = excluded.max_capacity,
  capacity_evidence = excluded.capacity_evidence,
  confidence = excluded.confidence,
  source_type = excluded.source_type,
  source_url = excluded.source_url,
  date_checked = excluded.date_checked;
`,
  );
  const images = filesFor(
    "03_images",
    `insert into pvf.listing_images (
  listing_id, image_url, source_page_url, kind, date_checked
) values
`,
    seed.images.map(
      (row) =>
        `  (${[
          text(row.listing_id),
          text(row.image_url),
          text(row.source_page_url),
          text(row.kind),
          day(row.date_checked),
        ].join(", ")})`,
    ),
    `on conflict (listing_id, image_url, source_page_url) do update set
  kind = excluded.kind,
  date_checked = excluded.date_checked;
`,
  );
  const sources = filesFor(
    "04_sources",
    `insert into pvf.listing_sources (
  id, listing_id, source_type, url, fields_supported, date_checked
) values
`,
    seed.sources.map(
      (row) =>
        `  (${[
          text(row.id),
          text(row.listing_id),
          text(row.source_type),
          text(row.url),
          text(row.fields_supported),
          day(row.date_checked),
        ].join(", ")})`,
    ),
    `on conflict (id) do update set
  listing_id = excluded.listing_id,
  source_type = excluded.source_type,
  url = excluded.url,
  fields_supported = excluded.fields_supported,
  date_checked = excluded.date_checked;
`,
  );
  return [...organizations, ...listings, ...spaces, ...images, ...sources, ...renderCleanupSql()];
}

function sqlList(values) {
  return values.map((value) => quote(value)).join(", ");
}

function renderCleanupSql() {
  const hidden = sqlList(HIDDEN_LISTING_IDS);
  const sources = sqlList(DELETED_SOURCE_IDS);
  const files = [
    {
      name: "99_cleanup.sql",
      body: `-- Idempotent. Run after the image seed. Removes leftover http images and credits for a different location.
-- Also keeps the 24 December 2026 dropped, closed, and lapsed-domain listings suppressed,
-- plus the four Los Angeles listings closed by 25 December 2026 and five listings
-- suppressed in the evening production review later that day.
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
where id in (${hidden});

delete from pvf.listing_spaces where listing_id in (${hidden});
delete from pvf.listing_images where listing_id in (${hidden});
delete from pvf.listing_sources where listing_id in (${hidden});
delete from pvf.listing_sources where id in (${sources});
`,
    },
  ];
  const removedImages = JSON.parse(
    fs.readFileSync(path.join(import.meta.dirname, "../../data/removed-images.json"), "utf8"),
  );
  const lines = removedImages.map(
    (row) =>
      `delete from pvf.listing_images where listing_id = ${quote(row.listing_id)} and (image_url = ${quote(row.image_url)} or image_url = ${quote(String(row.image_url).replace(":443", ""))});`,
  );
  const prefix = "-- Idempotent. Deletes venue images removed on 24 December 2026.\n";
  let batch = [];
  let size = Buffer.byteLength(prefix);
  let index = 1;
  const flush = () => {
    if (!batch.length) return;
    files.push({
      name: `99_cleanup_images_${String(index).padStart(3, "0")}.sql`,
      body: `${prefix}${batch.join("\n")}\n`,
    });
    index += 1;
    batch = [];
    size = Buffer.byteLength(prefix);
  };
  for (const line of lines) {
    const bytes = Buffer.byteLength(line) + 1;
    if (batch.length && size + bytes > MAX_BYTES) flush();
    batch.push(line);
    size += bytes;
  }
  flush();
  return files;
}

export function renderApplyDoc(files, stats) {
  const list = files
    .map((file, index) => `${index + 1}. \`supabase/seed/${file.name}\``)
    .join("\n");
  const order = files.map((file) => `supabase/seed/${file.name}`).join("\n");
  return {
    order,
    apply: `# Apply the public venue directory

Run this against the Party Venue Finder Supabase project (\`owdcpwdluvnsxwsqvoyn\`) as the database owner, in the SQL editor or with \`psql\`. Do not run it as \`anon\`. Each seed file is one idempotent \`INSERT ... ON CONFLICT\` statement. Re-running a file updates published facts and keeps \`claim_status\`, \`claimed_venue_id\`, and \`suppressed_at\`.

The CSV sources and the generator are in the repo:

\`\`\`bash
node scripts/generate-directory-seed.mjs
node scripts/build-public-pages.mjs
node scripts/check-directory.mjs
\`\`\`

\`ratings.csv\` is not loaded. It is not displayed and it is not turned into reviews.

## 1. Migrations

On a database that already has the directory tables, run migrations that are not applied yet, including \`supabase/migrations/20261206180000_listing_search.sql\`, \`supabase/migrations/20261206223000_launch_leads.sql\`, \`supabase/migrations/20261220120000_wave2_metros.sql\`, \`supabase/migrations/20261221180000_wave2c_metros.sql\`, and \`supabase/migrations/20261221210000_wave2d_metros.sql\`. The launch migration adds party posts and pending claims. The Wave 2 metros migrations expand the listing metro check. They are in the repo and are not applied by the page build.

A brand-new database still needs \`supabase/migrations/20261206153000_public_listings.sql\` first. Do not run that file again on production; the tables already exist.

## 2. Seed files, in this order

${list}

\`\`\`bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261206180000_listing_search.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261206223000_launch_leads.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261220120000_wave2_metros.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261221180000_wave2c_metros.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261221210000_wave2d_metros.sql
while IFS= read -r file; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$file"
done < supabase/seed/order.txt
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "analyze pvf.listing_organizations, pvf.listings, pvf.listing_spaces, pvf.listing_images, pvf.listing_sources;"
\`\`\`

Run one file at a time if you paste into the Supabase SQL editor. The files do not wrap themselves in \`BEGIN/COMMIT\`.

## 3. Verification

\`\`\`sql
select
  (select count(*) from pvf.listings) as venues,
  (select count(*) from pvf.listing_spaces) as spaces,
  (select count(*) from pvf.listing_images) as images;
\`\`\`

Expected after this reseed: **${stats.venues.toLocaleString("en-US")} venues, ${stats.spaces.toLocaleString("en-US")} spaces, ${stats.images.toLocaleString("en-US")} images**.

Also expected:

\`\`\`sql
select count(*) from pvf.listing_organizations; -- ${stats.organizations ?? ""}
select count(*) from pvf.listing_sources; -- ${stats.sources ?? ""}
select count(*) from pvf.listings where claim_status = 'unclaimed'; -- ${stats.venues}
select count(*) from pvf.listings where website_url is null; -- ${stats.nullWebsites}
select count(*) from pvf.listings where website_url like 'http://%'; -- ${stats.httpWebsites}
select count(*) from pvf.listing_images where image_url like 'http://%'; -- 0
select count(*) from pvf.listings
 where max_seated_capacity is null
   and max_standing_capacity is null
   and max_capacity_any is null
   and listing_max_capacity is null; -- ${stats.missingCapacity ?? ""}
select count(*) from pvf.listings l
  join pvf.venues v on v.external_id = l.id; -- 0
\`\`\`

The last query should stay at 0. Unclaimed listings are not operator venues, and \`pvf.matches\` still requires \`pvf.venues.state = 'approved'\`. They do not receive organizer briefs.

## 4. Claim and removal requests

The public form writes \`pvf.listing_requests\`. A request does not hide the listing and does not enroll it in matching. After review:

\`\`\`sql
update pvf.listings
set suppressed_at = now()
where id = 'pdx-0001';

update pvf.listings
set claim_status = 'claimed', claimed_venue_id = '<approved venue uuid>'
where id = 'pdx-0001';
\`\`\`

Deploy the \`marketplace\` edge function so \`/api/v1/listings\` and the claim form work:

\`\`\`bash
supabase functions deploy marketplace --project-ref owdcpwdluvnsxwsqvoyn
\`\`\`

The static pages are generated from \`data/seed\` during the Vercel build. They already show the CSV listings before this SQL runs. After the SQL and the function deploy, the directory prefers the database (approved operator venues plus listings that are not suppressed). Hide a listing in the database, then rebuild the site when the static venue page and metro list should drop it too.
`,
  };
}
