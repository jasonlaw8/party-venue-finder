import fs from "node:fs";
import path from "node:path";
import { renderAnalyticsJs, posthogConfig } from "./lib/analytics.mjs";
import { renderHomeGuideLinks, renderHomeMetroSection } from "./lib/discovery-links.mjs";
import { METROS, SITE } from "./lib/format.mjs";
import {
  metroCityLinks,
  renderCitiesHub,
  renderCityHub,
  renderFactHub,
  renderForVenuesPage,
  renderLandingPage,
  renderLlms,
  renderOccasionsHub,
  renderPricingPage,
  renderEditorialGuide,
  renderGuidesIndex,
  EDITORIAL_GUIDES,
} from "./lib/growth-html.mjs";
import { assertPublicFilesClean } from "./lib/public-guard.mjs";
import {
  catalogRecord,
  renderMetroPage,
  renderRobots,
  renderVenuePage,
  shellFooter,
  shellHeader,
} from "./lib/html.mjs";
import { cityHubs, indexLandings, mergeCityHubs, OCCASIONS, selectLandings } from "./lib/landings.mjs";
import { INDEXNOW_KEY } from "./lib/indexnow-key.mjs";
import {
  buildSitemaps,
  CAPACITY_BANDS,
  CATEGORY_HUBS,
  classifyHubs,
  collectSitemapEntries,
  prepareVenueContext,
  selectCapacityHubs,
  selectCategoryHubs,
} from "./lib/seo.mjs";
import { publicSpaces } from "./lib/clean.mjs";
import { groupBy, loadSeed } from "./lib/model.mjs";
import {
  defaultPackagesPath,
  loadBirthdayPackages,
  packagesByVenue,
} from "./lib/birthday-packages.mjs";
import {
  defaultHourlyRatesPath,
  loadHourlyRates,
  ratesByVenue,
} from "./lib/hourly-rates.mjs";
import {
  defaultOutsideFoodRulesPath,
  loadOutsideFoodRules,
  rulesByVenue,
} from "./lib/outside-food-rules.mjs";
import { findDuplicateListingWarnings, findSharedImageProblems, HIDDEN_LISTING_IDS } from "./lib/seed-guards.mjs";
import {
  applyStoredLastmods,
  collectExistingPageHashes,
  loadLastmodState,
  pathFromLoc,
  refreshLastmodState,
  serializeLastmodState,
} from "./lib/lastmod.mjs";
import {
  defaultAllowlistPath,
  loadImpressionAllowlist,
  orderIndexableFirst,
  richVenueIdSet,
} from "./lib/rich-venue.mjs";
import { renderApplyDoc, renderSeedFiles } from "./lib/sql.mjs";

const root = path.resolve(import.meta.dirname, "..");
const seed = loadSeed(path.join(root, "data/seed"));
const packageLoad = loadBirthdayPackages(defaultPackagesPath(root), {
  listingIds: seed.listings.map((row) => row.id),
});
const packagesById = packagesByVenue(packageLoad.packages);
const rateLoad = loadHourlyRates(defaultHourlyRatesPath(root), {
  listingIds: seed.listings.map((row) => row.id),
});
const ratesById = ratesByVenue(rateLoad.rates);
const ruleLoad = loadOutsideFoodRules(defaultOutsideFoodRulesPath(root), {
  listingIds: seed.listings.map((row) => row.id),
});
const rulesById = rulesByVenue(ruleLoad.rules);
const hiddenInSeed = HIDDEN_LISTING_IDS.filter((id) => seed.listings.some((row) => row.id === id));
if (hiddenInSeed.length) {
  throw new Error(`Removed venue ids reappeared in data/seed: ${hiddenInSeed.join(", ")}`);
}
const expected = renderSeedFiles(seed);
const doc = renderApplyDoc(expected, {
  venues: seed.listings.length,
  spaces: seed.spaces.length,
  images: seed.images.length,
  nullWebsites: seed.listings.filter((row) => !row.website_url).length,
  httpWebsites: seed.listings.filter((row) => row.website_url?.startsWith("http://")).length,
  organizations: seed.organizations.length,
  sources: seed.sources.length,
  missingCapacity: seed.listings.filter(
    (row) =>
      row.max_seated_capacity == null &&
      row.max_standing_capacity == null &&
      row.max_capacity_any == null &&
      row.listing_max_capacity == null,
  ).length,
});
const seedDir = path.join(root, "supabase/seed");
const committed = fs
  .readdirSync(seedDir)
  .filter((name) => name.endsWith(".sql") && name !== "sync-hide-competitors.sql")
  .sort();
const names = expected.map((file) => file.name);
if (committed.join() !== names.join()) {
  throw new Error("Seed SQL is stale. Run node scripts/generate-directory-seed.mjs");
}
for (const file of expected) {
  const disk = fs.readFileSync(path.join(seedDir, file.name), "utf8");
  if (disk !== file.body)
    throw new Error(`${file.name} does not match the generator. Run node scripts/generate-directory-seed.mjs`);
}
if (fs.readFileSync(path.join(seedDir, "order.txt"), "utf8") !== doc.order + "\n")
  throw new Error("supabase/seed/order.txt is stale");

const publicDir = path.join(root, "public");
const venueRoot = path.join(publicDir, "venues");
const metroRoot = path.join(publicDir, "metros");
const pages = selectLandings(seed.listings);
const landingIndex = indexLandings(pages);
const capacityHubs = selectCapacityHubs(seed.listings);
const categoryHubs = selectCategoryHubs(seed.listings);
const spaces = groupBy(seed.spaces, "listing_id");
const images = groupBy(seed.images, "listing_id");
const sources = groupBy(seed.sources, "listing_id");
const allowlist = loadImpressionAllowlist(defaultAllowlistPath(root));
const richIds = richVenueIdSet(seed.listings, (id) => ({
  spaces: spaces.get(id) || [],
  images: images.get(id) || [],
  packages: packagesById.get(id) || [],
  hourlyRates: ratesById.get(id) || [],
  outsideFoodRules: rulesById.get(id) || [],
}));
const spaceCounts = new Map([...spaces].map(([id, rows]) => [id, publicSpaces(rows).length]));
const imageCounts = new Map([...images].map(([id, rows]) => [id, rows.length]));
const venueIndex = prepareVenueContext(
  seed.listings,
  spaceCounts,
  imageCounts,
  [],
  new Set(),
  spaces,
  { richIds, allowlistVenueIds: allowlist.venueIds },
);
for (const listing of seed.listings) {
  listing.indexable = venueIndex.indexableIds.has(listing.id);
}
const hubs = mergeCityHubs(cityHubs(pages), [...capacityHubs, ...categoryHubs]);
const redirectDestinations = (JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8")).redirects || [])
  .map((row) => row.destination)
  .filter((dest) => dest && !/^\/venues\/[a-z]{3}-\d{4}$/.test(dest));
const noindexHubs = classifyHubs(pages, capacityHubs, categoryHubs, {
  indexableVenueIds: venueIndex.indexableIds,
  allowlistPaths: allowlist.pathSet,
  keepIndexablePaths: redirectDestinations,
  cityHubs: hubs,
  listings: seed.listings,
});
for (const page of [...pages, ...capacityHubs, ...categoryHubs]) {
  page.indexable = !noindexHubs.has(page.path);
  page.venues = orderIndexableFirst(page.venues, (venue) => venueIndex.indexableIds.has(venue.id));
}
for (const hub of hubs) {
  hub.indexable = !noindexHubs.has(`/cities/${hub.slug}`);
}
fs.rmSync(metroRoot, { recursive: true, force: true });
fs.rmSync(path.join(publicDir, "cities"), { recursive: true, force: true });
fs.rmSync(path.join(publicDir, "occasions"), { recursive: true, force: true });
fs.rmSync(path.join(publicDir, "guides"), { recursive: true, force: true });
for (const spec of [...OCCASIONS, ...CAPACITY_BANDS, ...CATEGORY_HUBS]) {
  fs.rmSync(path.join(publicDir, spec.slug), { recursive: true, force: true });
}
for (const name of fs.readdirSync(publicDir)) {
  if (name === "sitemap.xml" || name.startsWith("sitemap-")) fs.rmSync(path.join(publicDir, name));
}
for (const entry of fs.readdirSync(venueRoot, { withFileTypes: true })) {
  if (entry.isDirectory()) fs.rmSync(path.join(venueRoot, entry.name), { recursive: true });
}
const venueContext = prepareVenueContext(
  seed.listings,
  spaceCounts,
  imageCounts,
  [...pages, ...capacityHubs, ...categoryHubs].filter((page) => page.indexable !== false),
  new Set(hubs.filter((hub) => hub.indexable !== false).map((hub) => hub.slug)),
  spaces,
  { richIds, allowlistVenueIds: allowlist.venueIds },
);
const relatedHubs = {
  pages,
  capacityHubs,
  categoryHubs,
  factHubs: [...capacityHubs, ...categoryHubs],
  thin: venueContext.thin,
  listings: seed.listings,
};
for (const listing of seed.listings) {
  listing.indexable = venueContext.indexableIds.has(listing.id);
}
const catalog = [];
for (const listing of seed.listings) {
  const listingImages = images.get(listing.id) || [];
  const html = renderVenuePage(
    listing,
    spaces.get(listing.id) || [],
    listingImages,
    sources.get(listing.id) || [],
    {
      ...venueContext.contextFor(listing),
      packages: packagesById.get(listing.id) || [],
      hourlyRates: ratesById.get(listing.id) || [],
      outsideFoodRules: rulesById.get(listing.id) || [],
    },
  );
  const dir = path.join(venueRoot, listing.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html);
  catalog.push(catalogRecord(listing, listingImages));
}
fs.writeFileSync(path.join(venueRoot, "catalog.json"), JSON.stringify(catalog));
for (const [id] of METROS) {
  const rows = seed.listings.filter((listing) => listing.metro === id);
  const dir = path.join(metroRoot, METROS.find((row) => row[0] === id)[2]);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "index.html"),
    renderMetroPage(id, rows, metroCityLinks(pages, id, [...capacityHubs, ...categoryHubs]), {
      pages,
      capacityHubs,
      categoryHubs,
      thin: venueContext.noindex,
      listings: seed.listings,
    }),
  );
}
for (const page of pages) {
  const dir = path.join(publicDir, page.occasion.slug, page.city.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), renderLandingPage(page, landingIndex, relatedHubs));
}
for (const hub of hubs) {
  const dir = path.join(publicDir, "cities", hub.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), renderCityHub(hub, seed.listings, relatedHubs));
}
fs.mkdirSync(path.join(publicDir, "occasions"), { recursive: true });
fs.writeFileSync(path.join(publicDir, "occasions/index.html"), renderOccasionsHub(pages));
fs.mkdirSync(path.join(publicDir, "cities"), { recursive: true });
fs.writeFileSync(path.join(publicDir, "cities/index.html"), renderCitiesHub(pages, [...capacityHubs, ...categoryHubs]));
for (const hub of [...capacityHubs, ...categoryHubs]) {
  const dir = path.join(publicDir, hub.spec.slug, hub.city.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), renderFactHub(hub, relatedHubs));
}
fs.mkdirSync(path.join(publicDir, "pricing"), { recursive: true });
fs.writeFileSync(path.join(publicDir, "pricing/index.html"), renderPricingPage(seed.listings));
fs.mkdirSync(path.join(publicDir, "guides"), { recursive: true });
fs.writeFileSync(path.join(publicDir, "guides/index.html"), renderGuidesIndex(seed.listings));
for (const guide of EDITORIAL_GUIDES) {
  const dir = path.join(publicDir, "guides", guide.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "index.html"),
    renderEditorialGuide(guide.slug, seed.listings, {
      spaces: seed.spaces,
      thin: venueContext.thin,
      imageCounts,
      packages: packageLoad.packages,
      hourlyRates: rateLoad.rates,
      outsideFoodRules: ruleLoad.rules,
    }),
  );
}
fs.mkdirSync(path.join(publicDir, "for-venues"), { recursive: true });
fs.writeFileSync(path.join(publicDir, "for-venues/index.html"), renderForVenuesPage());
fs.writeFileSync(
  path.join(publicDir, "llms.txt"),
  renderLlms(
    pages.filter((page) => page.indexable !== false),
    capacityHubs.filter((hub) => hub.indexable !== false),
    categoryHubs.filter((hub) => hub.indexable !== false),
    seed.listings,
  ),
);
fs.writeFileSync(path.join(publicDir, "analytics.js"), renderAnalyticsJs(posthogConfig()));
fs.writeFileSync(path.join(publicDir, `${INDEXNOW_KEY}.txt`), `${INDEXNOW_KEY}\n`);
fs.writeFileSync(path.join(publicDir, "robots.txt"), renderRobots());

// Hand-written pages share the generated header and footer between shell markers.
for (const [file, active] of [
  ["index.html", ""],
  ["venues/index.html", "/venues"],
]) {
  const target = path.join(publicDir, file);
  const html = fs
    .readFileSync(target, "utf8")
    .replace(
      /<!--shell:header-->[\s\S]*?<!--\/shell:header-->/,
      () => `<!--shell:header-->\n${shellHeader({ active })}\n<!--/shell:header-->`,
    )
    .replace(/<!--shell:footer-->[\s\S]*?<!--\/shell:footer-->/, () => `<!--shell:footer-->\n${shellFooter()}\n<!--/shell:footer-->`);
  fs.writeFileSync(target, html);
}
{
  const target = path.join(publicDir, "index.html");
  const html = fs
    .readFileSync(target, "utf8")
    .replace(
      /<!--shell:guides-->[\s\S]*?<!--\/shell:guides-->/,
      () => `<!--shell:guides-->\n        ${renderHomeGuideLinks()}\n        <!--/shell:guides-->`,
    )
    .replace(
      /<!--shell:metros-->[\s\S]*?<!--\/shell:metros-->/,
      () => `<!--shell:metros-->\n      ${renderHomeMetroSection(seed.listings)}\n      <!--/shell:metros-->`,
    );
  fs.writeFileSync(target, html);
}
const collected = collectSitemapEntries({
  listings: seed.listings,
  pages,
  hubs,
  capacityHubs,
  categoryHubs,
  thin: venueContext.noindex,
  noindexHubs,
});
const lastmodPath = path.join(root, "data/lastmod.json");
const previousLastmodState = loadLastmodState(lastmodPath);
const sitemapPaths = [
  ...collected.staticEntries,
  ...[...collected.metroEntries.values()].flat(),
].map((entry) => pathFromLoc(entry.loc));
const lastmodHashes = collectExistingPageHashes(publicDir, [
  ...new Set([...Object.keys(previousLastmodState.pages), ...sitemapPaths]),
]);
const lastmodState = refreshLastmodState(previousLastmodState, lastmodHashes);
if (lastmodState.changed) {
  fs.writeFileSync(lastmodPath, serializeLastmodState(lastmodState));
}
const { staticEntries, metroEntries } = applyStoredLastmods({
  publicDir,
  staticEntries: collected.staticEntries,
  metroEntries: collected.metroEntries,
  state: lastmodState,
});
const sitemaps = buildSitemaps({ staticEntries, metroEntries });
fs.writeFileSync(path.join(publicDir, "sitemap.xml"), sitemaps.index);
for (const file of sitemaps.files) {
  fs.writeFileSync(path.join(publicDir, file.name), file.body);
}
assertPublicFilesClean(publicDir);
const hiddenOnPages = [];
function walkPublic(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkPublic(full);
    else if (/\.(html|json|txt|xml)$/.test(entry.name)) {
      const text = fs.readFileSync(full, "utf8");
      for (const id of HIDDEN_LISTING_IDS) {
        if (text.includes(id)) hiddenOnPages.push(`${path.relative(publicDir, full)} ${id}`);
      }
    }
  }
}
walkPublic(publicDir);
if (hiddenOnPages.length) {
  throw new Error(`Removed venue ids reappeared in generated pages:\n${hiddenOnPages.slice(0, 20).join("\n")}`);
}
const byOccasion = new Map();
const byCity = new Map();
for (const page of pages) {
  byOccasion.set(page.occasion.slug, (byOccasion.get(page.occasion.slug) || 0) + 1);
  byCity.set(page.city.name, (byCity.get(page.city.name) || 0) + 1);
}
const indexableVenues = venueContext.indexableIds.size;
const sitemapUrls =
  staticEntries.length + [...metroEntries.values()].reduce((sum, rows) => sum + rows.length, 0);
const indexableHubs =
  [...pages, ...capacityHubs, ...categoryHubs].filter((page) => page.indexable !== false).length +
  hubs.filter((hub) => hub.indexable !== false).length;
console.log(`Built ${catalog.length} venue pages and ${pages.length} occasion guides.`);
console.log(`Indexable venue pages: ${indexableVenues}`);
console.log(`Noindexed venue pages: ${venueContext.noindex.size}`);
console.log(`Noindexed thin venue pages: ${venueContext.thin.size}`);
console.log(`Capacity hubs: ${capacityHubs.length}`);
console.log(`Category hubs: ${categoryHubs.length}`);
console.log(`Noindexed hubs: ${noindexHubs.size}`);
console.log(`Indexable child hubs: ${indexableHubs}`);
console.log(`City hubs: ${hubs.length}`);
console.log(`Sitemap URLs: ${sitemapUrls}`);
for (const [slug, count] of byOccasion) console.log(`  ${slug}: ${count} cities`);
const sharedImages = findSharedImageProblems(seed.listings, seed.images);
if (sharedImages.length) {
  throw new Error(
    `Shared venue images remain: ${sharedImages
      .slice(0, 8)
      .map((row) => `${row.filename} (${row.ids.join(", ")})`)
      .join("; ")}`,
  );
}
const duplicateWarnings = findDuplicateListingWarnings(seed.listings);
console.log(`Duplicate listing warnings: ${duplicateWarnings.length}`);
for (const row of duplicateWarnings.slice(0, 40)) {
  console.log(`  ${row.left} / ${row.right}: ${row.why}`);
}
