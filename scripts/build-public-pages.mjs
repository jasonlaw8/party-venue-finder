import fs from "node:fs";
import path from "node:path";
import { METROS } from "./lib/format.mjs";
import { assertPublicFilesClean } from "./lib/public-guard.mjs";
import {
  catalogRecord,
  renderMetroPage,
  renderRobots,
  renderSitemap,
  renderVenuePage,
} from "./lib/html.mjs";
import { groupBy, loadSeed } from "./lib/model.mjs";
import { renderApplyDoc, renderSeedFiles } from "./lib/sql.mjs";

const root = path.resolve(import.meta.dirname, "..");
const seed = loadSeed(path.join(root, "data/seed"));
const expected = renderSeedFiles(seed);
const doc = renderApplyDoc(expected, {
  venues: seed.listings.length,
  spaces: seed.spaces.length,
  images: seed.images.length,
  nullWebsites: seed.listings.filter((row) => !row.website_url).length,
  httpWebsites: seed.listings.filter((row) => row.website_url?.startsWith("http://")).length,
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
fs.rmSync(metroRoot, { recursive: true, force: true });
for (const entry of fs.readdirSync(venueRoot, { withFileTypes: true })) {
  if (entry.isDirectory()) fs.rmSync(path.join(venueRoot, entry.name), { recursive: true });
}
const spaces = groupBy(seed.spaces, "listing_id");
const images = groupBy(seed.images, "listing_id");
const sources = groupBy(seed.sources, "listing_id");
const catalog = [];
for (const listing of seed.listings) {
  const listingImages = images.get(listing.id) || [];
  const html = renderVenuePage(
    listing,
    spaces.get(listing.id) || [],
    listingImages,
    sources.get(listing.id) || [],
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
  fs.writeFileSync(path.join(dir, "index.html"), renderMetroPage(id, rows));
}
fs.writeFileSync(path.join(publicDir, "robots.txt"), renderRobots());
fs.writeFileSync(path.join(publicDir, "sitemap.xml"), renderSitemap(seed.listings));
assertPublicFilesClean(publicDir);
console.log(`Built ${catalog.length} venue pages.`);
