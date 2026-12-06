import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cardCapacity, jsonLd, METROS } from "./lib/format.mjs";
import { catalogRecord, renderMetroPage, renderVenuePage } from "./lib/html.mjs";
import { publicCopyViolation } from "./lib/public-guard.mjs";
import { groupBy, loadSeed } from "./lib/model.mjs";
import { renderApplyDoc, renderSeedFiles } from "./lib/sql.mjs";

const root = path.resolve(import.meta.dirname, "..");
const failed = [];
function check(name, ok) {
  if (!ok) failed.push(name);
  else console.log("ok", name);
}

const seed = loadSeed(path.join(root, "data/seed"));
check("5732 venues", seed.listings.length === 5732);
check("9521 spaces", seed.spaces.length === 9521);
check("images stayed in the same neighborhood", seed.images.length < 11356 && seed.images.length > 11000);
check("images are https", seed.images.every((row) => row.image_url.startsWith("https://")));
check("4713 organizations", seed.organizations.length === 4713);
check("23464 sources", seed.sources.length === 23464);
check(
  "missing websites included",
  seed.listings.filter((row) => row.website_url == null).length >= 25,
);
check(
  "http websites included",
  seed.listings.filter((row) => row.website_url?.startsWith("http://")).length === 81,
);
check(
  "missing capacity included",
  seed.listings.filter(
    (row) =>
      row.max_seated_capacity == null &&
      row.max_standing_capacity == null &&
      row.max_capacity_any == null &&
      row.listing_max_capacity == null,
  ).length === 1844,
);
const bigAls = seed.listings.find((row) => row.id === "pdx-0001");
const hilo = seed.listings.find((row) => row.id === "pdx-0433");
check("quoted venue name", hilo?.name === "Hi-Lo Hotel, Autograph Collection");
check("Big Al's name", bigAls?.name === "Big Al's");
const moon = seed.listings.find((row) => row.id === "pdx-0266");
check("brewery typo", moon?.name === "13th Moon Brouwerij");
check("double-space name", seed.listings.find((row) => row.id === "sfo-0732")?.name === "House of Web3");
check("sammy ampersand", seed.listings.find((row) => row.id === "san-0047")?.name === "Sammy's Restaurant & Bar - Chula Vista");
check(
  "no competitor events pages",
  seed.listings.every((row) => !/eventective\.com|honeybook\.com/i.test(row.events_page_url || "")),
);
check(
  "no competitor inquiry pages",
  seed.listings.every((row) => !/eventective\.com|honeybook\.com/i.test(row.inquiry_url || "")),
);
check(
  "no eventective in venue urls",
  seed.listings.every(
    (row) =>
      !/eventective/i.test(
        [row.website_url, row.inquiry_url, row.events_page_url].filter(Boolean).join(" "),
      ),
  ),
);
check(
  "eventective tracking stripped",
  seed.listings.find((row) => row.id === "lax-0160")?.website_url ===
    "https://events.social.restaurant/socialite" &&
    seed.listings.find((row) => row.id === "lax-1280")?.website_url ===
      "https://wearedarkroom.com/private-events" &&
    seed.listings.find((row) => row.id === "sfo-0386")?.website_url === "https://stakspace.com/",
);

const files = renderSeedFiles(seed);
const doc = renderApplyDoc(files, {
  venues: seed.listings.length,
  spaces: seed.spaces.length,
  images: seed.images.length,
  nullWebsites: seed.listings.filter((row) => !row.website_url).length,
  httpWebsites: seed.listings.filter((row) => row.website_url?.startsWith("http://")).length,
});
check(
  "chunk size",
  files.every((file) => Buffer.byteLength(file.body) < 500 * 1024),
);
check(
  "on conflict",
  files.every((file) => file.name.startsWith("99_") || /on conflict \(/i.test(file.body)),
);
for (const file of files) {
  if (!file.name.startsWith("01_")) continue;
  const update = file.body.split(/on conflict \(id\) do update set/i)[1] || "";
  if (/claim_status/.test(update) || /suppressed_at/.test(update) || /claimed_venue_id/.test(update))
    failed.push(`listing update preserves claim state: ${file.name}`);
}
check(
  "listing updates skip claim state",
  !failed.some((item) => item.startsWith("listing update")),
);
const seedDir = path.join(root, "supabase/seed");
for (const file of files) {
  const disk = path.join(seedDir, file.name);
  if (!fs.existsSync(disk) || fs.readFileSync(disk, "utf8") !== file.body)
    failed.push(`stale ${file.name}`);
}
check("committed SQL matches generator", !failed.some((item) => item.startsWith("stale")));
check(
  "order.txt",
  fs.readFileSync(path.join(seedDir, "order.txt"), "utf8") === doc.order + "\n",
);
check(
  "apply doc counts",
  fs.readFileSync(path.join(seedDir, "APPLY.md"), "utf8").includes(
    `${seed.listings.length.toLocaleString("en-US")} venues, ${seed.spaces.length.toLocaleString("en-US")} spaces, ${seed.images.length.toLocaleString("en-US")} images`,
  ),
);

const migration = fs.readFileSync(
  path.join(root, "supabase/migrations/20261206153000_public_listings.sql"),
  "utf8",
);
const matches = fs.readFileSync(
  path.join(root, "supabase/migrations/202612060003_test_isolation.sql"),
  "utf8",
);
check("matching still requires approved", matches.includes("v.state='approved'"));
check("new migration does not replace matches", !/function pvf\.matches/.test(migration));
check("directory includes unclaimed listings", migration.includes("from pvf.listings l"));
check("directory still includes approved venues", migration.includes("v.state = 'approved'"));

const home = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const app = fs.readFileSync(path.join(root, "public/workspace/app.js"), "utf8");
check("homepage names the metros", home.includes("Sacramento") && !home.includes("Portland, Oregon pilot"));
check("old empty state is gone", !app.includes("No verified venues are listed yet"));
check("briefs stay with verified venues", app.includes("Unclaimed directory listings are not contacted"));

const images = groupBy(seed.images, "listing_id");
const alameda = images.get("sfo-0001") || [];
check(
  "bowlero credit",
  alameda.length > 0 && alameda.every((row) => row.source_page_url.includes("bowlero-alameda")),
);
const spaces = groupBy(seed.spaces, "listing_id");
const sources = groupBy(seed.sources, "listing_id");
const page = renderVenuePage(
  bigAls,
  spaces.get("pdx-0001") || [],
  images.get("pdx-0001") || [],
  sources.get("pdx-0001") || [],
);
check("claim link", page.includes("Unclaimed listing — is this your venue?") && page.includes(">Claim it<"));
check("removal option", page.includes("Request removal") && page.includes("report a problem"));
check("pricing attribution", page.includes("as published by the venue, checked 2026-12-05"));
check("photo credit", page.includes("Credit: view on the venue’s page"));
check("canonical", page.includes('rel="canonical" href="https://partyvenuefinder.com/venues/pdx-0001"'));
check("no aggregate rating", !page.includes("aggregateRating") && !page.includes("reviewCount"));
const ld = JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
check("json-ld types", ld["@type"].includes("EventVenue") && ld["@type"].includes("LocalBusiness"));
check("json-ld has no rating", ld.aggregateRating == null && ld.review == null);
check("osm credit", page.includes("OpenStreetMap"));
const noSite = seed.listings.find((row) => row.website_url == null);
const noSitePage = renderVenuePage(noSite, [], [], []);
check("no invented website", !noSitePage.includes("Official website"));
const noFacts = seed.listings.find(
  (row) =>
    row.max_capacity_any == null &&
    row.max_seated_capacity == null &&
    row.max_standing_capacity == null &&
    row.listing_max_capacity == null &&
    row.published_pricing_text == null,
);
const barePage = renderVenuePage(noFacts, [], [], []);
check("no invented capacity", !barePage.includes("<h2>Capacity</h2>"));
check("no invented price", !barePage.includes("<h2>Pricing</h2>"));
const httpVenue = seed.listings.find((row) => row.website_url?.startsWith("http://"));
const httpPage = renderVenuePage(httpVenue, [], [], []);
check("http website kept", httpPage.includes(httpVenue.website_url));
check("card capacity helper", cardCapacity(bigAls).includes("Not verified"));
check("json ld helper", !jsonLd(bigAls, []).includes("aggregateRating"));

const robots = fs.readFileSync(path.join(root, "scripts/lib/html.mjs"), "utf8");
check("robots allow AI crawlers", robots.includes("User-agent: GPTBot") && robots.includes("Allow: /"));
const vercel = fs.readFileSync(path.join(root, "vercel.json"), "utf8");
check("vercel builds pages", vercel.includes("node scripts/build-public-pages.mjs"));
const directoryPage = fs.readFileSync(path.join(root, "public/venues/index.html"), "utf8");
const llms = fs.readFileSync(path.join(root, "public/llms.txt"), "utf8");
check("home json-ld", home.includes('"@type": "Organization"') && home.includes('"@type": "WebSite"') && !home.includes("aggregateRating"));
check("directory json-ld", directoryPage.includes("BreadcrumbList") && directoryPage.includes("ItemList") && !directoryPage.includes("aggregateRating"));
check("llms.txt", llms.includes("rehearsal dinner") && llms.includes("Unclaimed listings do not receive"));
const publicHits = [];
const note = (label, text) => {
  const hit = publicCopyViolation(text || "");
  if (hit && publicHits.length < 8) publicHits.push(`${label}: ${hit}`);
};
for (const listing of seed.listings) {
  note(
    listing.id,
    [
      listing.name,
      listing.summary,
      listing.published_pricing_text,
      listing.accessibility_notes,
      listing.age_text,
      listing.website_url,
      listing.inquiry_url,
      listing.events_page_url,
      listing.gallery_url,
      listing.contact_email,
      listing.booking_software,
    ].join("\n"),
  );
}
for (const space of seed.spaces) {
  note(space.id, [space.name, space.capacity_evidence, space.source_url].join("\n"));
}
for (const image of seed.images) {
  note(image.listing_id + " image", image.image_url + "\n" + image.source_page_url);
}
note("lax-0001 age", seed.listings.find((row) => row.id === "lax-0001")?.age_text);
check("lax-0001 marketing removed", !seed.listings.find((row) => row.id === "lax-0001")?.age_text);
check(
  "honeybook pixels dropped",
  !seed.images.some((row) => row.listing_id === "sac-0069" || row.listing_id === "sac-0162") ||
    seed.images
      .filter((row) => row.listing_id === "sac-0069" || row.listing_id === "sac-0162")
      .every((row) => !/honeybook\.com/i.test(row.image_url)),
);
check(
  "sfo-0386 credit has no tracking",
  seed.images
    .filter((row) => row.listing_id === "sfo-0386")
    .every((row) => !/utm_source=eventective/i.test(row.source_page_url)),
);
for (const listing of seed.listings) {
  const html = renderVenuePage(
    listing,
    spaces.get(listing.id) || [],
    images.get(listing.id) || [],
    sources.get(listing.id) || [],
  );
  note(listing.id + " html", html);
  note(listing.id + " catalog", JSON.stringify(catalogRecord(listing, images.get(listing.id) || [])));
}
for (const [id, label] of METROS) {
  note(label, renderMetroPage(id, seed.listings.filter((row) => row.metro === id)));
}
note("home", home);
note("directory", directoryPage);
note("llms", llms);
check("public copy has no competitors", publicHits.length === 0);
if (publicHits.length) console.error(publicHits.join("\n"));

if (process.argv.includes("--sql")) {
  const which = spawnSync("psql", ["--version"], { encoding: "utf8" });
  if (which.status !== 0) failed.push("psql is not installed");
  else {
    const db = `pvf_seed_${process.pid}`;
    const run = (args, input) => {
      const result = spawnSync("psql", ["-d", db, "-v", "ON_ERROR_STOP=1", ...args], {
        input,
        encoding: "utf8",
      });
      if (result.status !== 0) {
        console.error(result.stdout);
        console.error(result.stderr);
        throw new Error(args.join(" ") || "psql failed");
      }
      return result.stdout;
    };
    spawnSync("dropdb", ["--if-exists", db]);
    const created = spawnSync("createdb", [db]);
    if (created.status !== 0) {
      failed.push("createdb failed");
    } else {
      run(
        [],
        `do $$ begin create role anon; exception when duplicate_object then null; end $$;
         do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
         do $$ begin create role service_role; exception when duplicate_object then null; end $$;
         create schema auth;
         create table auth.users (id uuid primary key);
         create schema storage;
         create table storage.buckets (
           id text primary key,
           name text,
           public boolean,
           file_size_limit bigint,
           allowed_mime_types text[]
         );`,
      );
      for (const file of [
        "supabase/migrations/202612060001_workspaces.sql",
        "supabase/migrations/202612060002_directory.sql",
        "supabase/migrations/202612060003_test_isolation.sql",
        "supabase/migrations/202612060004_scope_reviewer.sql",
        "supabase/migrations/20261206153000_public_listings.sql",
        "supabase/migrations/20261206180000_listing_search.sql",
      ]) {
        console.log("sql", file);
        run(["-f", path.join(root, file)]);
      }
      const order = fs.readFileSync(path.join(seedDir, "order.txt"), "utf8").trim().split("\n");
      for (const file of order) run(["-f", path.join(root, file)]);
      const counts = run(
        ["-t", "-A"],
        `select (select count(*) from pvf.listings)
          || ',' || (select count(*) from pvf.listing_spaces)
          || ',' || (select count(*) from pvf.listing_images);`,
      ).trim();
      check("sql counts", counts === `5732,9521,${seed.images.length}`);
      const topicSearch = run(
        ["-t", "-A"],
        `select (public.pvf_public_listings(null, null, 'bowling', 0, 5)->>'total')
          || ',' || (public.pvf_public_listings(null, null, 'rehearsal dinner', 0, 5)->>'total')
          || ',' || (select count(*) from pvf.listing_images where image_url like 'http://%');`,
      ).trim();
      const [bowling, rehearsal, httpImages] = topicSearch.split(",");
      check("search matches category and occasion", Number(bowling) > 0 && Number(rehearsal) > 0);
      check("http images removed", httpImages === "0");
      const extras = run(
        ["-t", "-A"],
        `select (select count(*) from pvf.listings where website_url is null)
          || ',' || (select count(*) from pvf.listings where website_url like 'http://%')
          || ',' || (select count(*) from pvf.listings where claim_status = 'unclaimed')
          || ',' || (select count(*) from pvf.listing_images where listing_id = 'pdx-0006' and image_url like '%blue-spray%');`,
      ).trim();
      const nullWebsites = seed.listings.filter((row) => !row.website_url).length;
      check(
        "sql null website, http, unclaimed, duplicate image",
        extras === `${nullWebsites},81,5732,2`,
      );
      run(
        [],
        `insert into auth.users (id) values
           ('11111111-1111-1111-1111-111111111111'),
           ('22222222-2222-2222-2222-222222222222');
         insert into pvf.accounts (id, handle, recovery_hash) values
           ('11111111-1111-1111-1111-111111111111', 'ownerone', 'x'),
           ('22222222-2222-2222-2222-222222222222', 'ownertwo', 'y');
         insert into pvf.venues (id, owner_id, external_id, profile, state) values
           ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'draft-1',
            '{"name":"Draft Place","city":"Portland","capacity":40,"events":[]}'::jsonb, 'draft');
         insert into pvf.briefs (id, owner_id, details, state, deadline) values
           ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222',
            '{"city":"Portland","guests":10,"event":"Group dinner"}'::jsonb, 'open', now() + interval '1 day');`,
      );
      const draft = run(
        ["-t", "-A"],
        `select pvf.matches(v, b)
         from pvf.venues v, pvf.briefs b
         where v.id = '33333333-3333-3333-3333-333333333333';`,
      ).trim();
      check("draft venue does not match", draft === "f");
      const before = run(
        ["-t", "-A"],
        `select (public.pvf_public_listings(null, null, null, 0, 1)->>'total');`,
      ).trim();
      check("unapproved operator is hidden", before === "5732");
      run([], `update pvf.venues set state = 'approved' where id = '33333333-3333-3333-3333-333333333333';`);
      const after = run(
        ["-t", "-A"],
        `select pvf.matches(v, b),
                (public.pvf_public_listings(null, null, null, 0, 1)->>'total'),
                (public.pvf_public_listings('portland', null, null, 0, 1)->>'total')
         from pvf.venues v, pvf.briefs b
         where v.id = '33333333-3333-3333-3333-333333333333';`,
      ).trim();
      const portland = run(
        ["-t", "-A"],
        `select count(*) from pvf.listings where metro = 'portland';`,
      ).trim();
      check("approved venue matches and is listed", after === `t|5733|${Number(portland) + 1}`);
      run([], `update pvf.listings set claim_status = 'claimed', suppressed_at = now() where id = 'pdx-0001';`);
      const file = fs
        .readdirSync(seedDir)
        .filter((name) => name.startsWith("01_listings_"))
        .find((name) => fs.readFileSync(path.join(seedDir, name), "utf8").includes("'pdx-0001'"));
      run(["-f", path.join(seedDir, file)]);
      const preserved = run(
        ["-t", "-A"],
        `select claim_status || ',' || (suppressed_at is not null)
         from pvf.listings where id = 'pdx-0001';`,
      ).trim();
      check("reseed keeps claim and suppression", preserved === "claimed,true");
      const hidden = run(
        ["-t", "-A"],
        `select public.pvf_public_listing('pdx-0001') is null;`,
      ).trim();
      check("suppressed listing is not public", hidden === "t");
      run([], `update pvf.listings set suppressed_at = null where id = 'pdx-0001';`);
      const request = run(
        ["-t", "-A"],
        `select public.pvf_listing_request('pdx-0001', 'claim', 'events@example.com', 'I operate this venue')->>'received';`,
      ).trim();
      check("claim request stored", request === "true");
      const search = run(
        ["-t", "-A"],
        `select (public.pvf_public_listings(null, 'Beaverton', 'Big Al''s', 0, 5)->>'total');`,
      ).trim();
      check("city and name search", Number(search) >= 1);
      spawnSync("dropdb", ["--if-exists", db]);
    }
  }
}

if (failed.length) {
  console.error(failed.join("\n"));
  process.exit(1);
}
console.log("checks passed");
