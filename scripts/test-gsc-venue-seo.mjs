import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GSC_VENUE_SEO } from "./lib/gsc-venue-seo.mjs";

const publicDir = path.resolve(import.meta.dirname, "../public");
const read = (id) => fs.readFileSync(path.join(publicDir, "venues", id, "index.html"), "utf8");
const decode = (s) => s.replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">");
const match = (html, re) => decode(html.match(re)?.[1] || "");

for (const [id, seo] of Object.entries(GSC_VENUE_SEO)) {
  const html = read(id);
  const title = match(html, /<title>([\s\S]*?)<\/title>/);
  const description = match(html, /<meta name="description" content="([^"]*)"/);
  const h1 = match(html, /<h1[^>]*>([\s\S]*?)<\/h1>/);
  assert.equal(title.replace(/ \| PartyVenueFinder\.com$/, ""), seo.title, id + " title");
  assert.equal(description, seo.description, id + " description");
  assert.equal(h1, seo.h1, id + " H1");
  assert.ok(description.length <= 155, id + " description length");
  assert.ok(seo.source.startsWith("https://"), id + " source");
}

const museum = read("sfo-0458");
const museumMain = museum.match(/<main id="main">([\s\S]*?)<\/main>/)?.[1] || museum;
assert.doesNotMatch(museumMain, /\$(?:200|250) per hour/);
assert.doesNotMatch(museum, /Published prices start from \$200/);

const triton = read("san-0457");
assert.ok(triton.includes("from $1,120 per hour"));
assert.doesNotMatch(triton, /\$975–\$1,400 per hour/);

console.log("GSC venue SEO and pricing checks passed: " + Object.keys(GSC_VENUE_SEO).length + " venues");
