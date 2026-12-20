import fs from "node:fs";
import path from "node:path";
import { loadSeed } from "./lib/model.mjs";
import { renderApplyDoc, renderSeedFiles } from "./lib/sql.mjs";

const root = path.resolve(import.meta.dirname, "..");
const seed = loadSeed(path.join(root, "data/seed"));
const files = renderSeedFiles(seed);
const doc = renderApplyDoc(files, {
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
const out = path.join(root, "supabase/seed");
fs.mkdirSync(out, { recursive: true });
for (const existing of fs.readdirSync(out)) {
  if (
    (existing.endsWith(".sql") && existing !== "sync-hide-competitors.sql") ||
    existing === "order.txt" ||
    existing === "APPLY.md"
  )
    fs.rmSync(path.join(out, existing));
}
for (const file of files) {
  if (Buffer.byteLength(file.body) >= 500 * 1024)
    throw new Error(`${file.name} is over 500 KB`);
  fs.writeFileSync(path.join(out, file.name), file.body);
}
fs.writeFileSync(path.join(out, "order.txt"), doc.order + "\n");
fs.writeFileSync(path.join(out, "APPLY.md"), doc.apply);
console.log(
  `Wrote ${files.length} seed files for ${seed.listings.length} listings, ${seed.spaces.length} spaces, ${seed.images.length} images.`,
);
