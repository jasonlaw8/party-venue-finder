import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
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
import { selectLandings } from "./lib/landings.mjs";
import { classifyHubs, isThinListing, selectCapacityHubs, selectCategoryHubs } from "./lib/seo.mjs";
import {
  defaultAllowlistPath,
  isRichVenue,
  loadImpressionAllowlist,
} from "./lib/rich-venue.mjs";

const root = path.resolve(import.meta.dirname, "..");
const publicDir = path.join(root, "public");

function pageFile(urlPath) {
  if (urlPath === "/") return path.join(publicDir, "index.html");
  return path.join(publicDir, urlPath.slice(1), "index.html");
}

function robotsFor(urlPath) {
  const file = pageFile(urlPath);
  if (!fs.existsSync(file)) return "";
  return fs.readFileSync(file, "utf8").match(/<meta name="robots" content="([^"]*)"/)?.[1] || "";
}

function sitemapPaths() {
  const files = fs.readdirSync(publicDir).filter((name) => name === "sitemap.xml" || name.startsWith("sitemap-"));
  const paths = new Set();
  for (const name of files) {
    const text = fs.readFileSync(path.join(publicDir, name), "utf8");
    for (const match of text.matchAll(/<loc>https:\/\/partyvenuefinder\.com([^<]*)<\/loc>/g)) {
      const loc = match[1] || "/";
      if (!loc.endsWith(".xml")) paths.add(loc);
    }
  }
  return paths;
}

const seed = loadSeed(path.join(root, "data/seed"));
const spaces = groupBy(seed.spaces, "listing_id");
const images = groupBy(seed.images, "listing_id");
const packagesById = packagesByVenue(
  loadBirthdayPackages(defaultPackagesPath(root), { listingIds: seed.listings.map((row) => row.id) }).packages,
);
const ratesById = ratesByVenue(
  loadHourlyRates(defaultHourlyRatesPath(root), { listingIds: seed.listings.map((row) => row.id) }).rates,
);
const rulesById = rulesByVenue(
  loadOutsideFoodRules(defaultOutsideFoodRulesPath(root), { listingIds: seed.listings.map((row) => row.id) }).rules,
);
const allowlist = loadImpressionAllowlist(defaultAllowlistPath(root));
const sitemap = sitemapPaths();
const pages = selectLandings(seed.listings);
const capacityHubs = selectCapacityHubs(seed.listings);
const categoryHubs = selectCategoryHubs(seed.listings);
const previouslyNoindexHubs = classifyHubs(pages, capacityHubs, categoryHubs);

assert.ok(sitemap.size > 0, "sitemap has urls");
for (const urlPath of sitemap) {
  const robots = robotsFor(urlPath);
  assert.ok(robots, `sitemap url missing robots ${urlPath}`);
  assert.equal(robots.includes("noindex"), false, `sitemap url is noindex ${urlPath}`);
}

for (const urlPath of allowlist.paths) {
  const file = pageFile(urlPath);
  if (!fs.existsSync(file)) continue;
  const robots = robotsFor(urlPath);
  if (urlPath.startsWith("/venues/")) {
    const id = urlPath.slice("/venues/".length);
    const listing = seed.listings.find((row) => row.id === id);
    if (!listing) continue;
    const thin = isThinListing(listing, {
      spaces: publicSpaces(spaces.get(id) || []).length,
      images: (images.get(id) || []).length,
    });
    if (thin) continue;
    assert.equal(robots.includes("noindex"), false, `allowlisted venue became noindex ${urlPath}`);
    assert.equal(sitemap.has(urlPath), true, `allowlisted venue left the sitemap ${urlPath}`);
    continue;
  }
  if (previouslyNoindexHubs.has(urlPath)) continue;
  assert.equal(robots.includes("noindex"), false, `allowlisted url became noindex ${urlPath}`);
  assert.equal(sitemap.has(urlPath), true, `allowlisted url left the sitemap ${urlPath}`);
}

for (const listing of seed.listings) {
  const thin = isThinListing(listing, {
    spaces: publicSpaces(spaces.get(listing.id) || []).length,
    images: (images.get(listing.id) || []).length,
  });
  if (thin || allowlist.venueIds.has(listing.id)) continue;
  const rich = isRichVenue(listing, {
    spaces: spaces.get(listing.id) || [],
    images: images.get(listing.id) || [],
    packages: packagesById.get(listing.id) || [],
    hourlyRates: ratesById.get(listing.id) || [],
    outsideFoodRules: rulesById.get(listing.id) || [],
  });
  if (rich) continue;
  const urlPath = `/venues/${listing.id}`;
  const robots = robotsFor(urlPath);
  assert.equal(robots, "noindex,follow", `non-rich venue should be noindex ${listing.id}`);
  assert.equal(sitemap.has(urlPath), false, `non-rich venue stayed in the sitemap ${listing.id}`);
}

console.log("crawl concentration checks passed");
