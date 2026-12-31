import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  collectExistingPageHashes,
  lastmodForHash,
  loadLastmodState,
  pacificCalendarDate,
  pathFromLoc,
  refreshLastmodState,
} from "./lib/lastmod.mjs";

const root = path.resolve(import.meta.dirname, "..");
const publicDir = path.join(root, "public");

assert.equal(pacificCalendarDate(Date.parse("2026-12-31T03:32:59Z")), "2026-12-30");
assert.equal(pacificCalendarDate(Date.parse("2026-12-31T08:00:00Z")), "2026-12-31");
assert.equal(pacificCalendarDate(Date.parse("2026-12-30T20:00:00Z")), "2026-12-30");

const previous = {
  revision: "2026-12-29",
  pages: {
    "/venues/keep": { hash: "aaa", date: "2026-12-29" },
    "/venues/change": { hash: "bbb", date: "2026-12-29" },
  },
};

const unchanged = refreshLastmodState(
  previous,
  new Map([
    ["/venues/keep", "aaa"],
    ["/venues/change", "bbb"],
  ]),
  "2026-12-31",
);
assert.equal(unchanged.changed, false);
assert.equal(unchanged.revision, "2026-12-29");
assert.equal(unchanged.pages["/venues/keep"].date, "2026-12-29");
assert.equal(unchanged.pages["/venues/change"].date, "2026-12-29");
assert.equal(lastmodForHash("/venues/keep", "aaa", { ...unchanged, revision: "2026-12-31" }), "2026-12-29");

const bumped = refreshLastmodState(
  previous,
  new Map([
    ["/venues/keep", "aaa"],
    ["/venues/change", "ccc"],
    ["/venues/new", "ddd"],
  ]),
  "2026-12-30",
);
assert.equal(bumped.changed, true);
assert.equal(bumped.revision, "2026-12-30");
assert.equal(bumped.pages["/venues/keep"].date, "2026-12-29");
assert.equal(bumped.pages["/venues/change"].date, "2026-12-30");
assert.equal(bumped.pages["/venues/change"].hash, "ccc");
assert.equal(bumped.pages["/venues/new"].date, "2026-12-30");

const lastmodState = loadLastmodState(path.join(root, "data/lastmod.json"));
const sitemapFiles = fs
  .readdirSync(publicDir)
  .filter((name) => name === "sitemap.xml" || name.startsWith("sitemap-"));
assert.ok(sitemapFiles.length > 1, "build public pages before running lastmod tests");

const sitemapPaths = [];
const sitemapLastmods = new Map();
for (const name of sitemapFiles) {
  if (name === "sitemap.xml") continue;
  const text = fs.readFileSync(path.join(publicDir, name), "utf8");
  for (const match of text.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)) {
    const urlPath = pathFromLoc(match[1]);
    sitemapPaths.push(urlPath);
    sitemapLastmods.set(urlPath, match[2]);
  }
}
assert.equal(new Set(sitemapPaths).size, 3983);

const hashes = collectExistingPageHashes(publicDir, [
  ...new Set([...Object.keys(lastmodState.pages), ...sitemapPaths]),
]);
const later = refreshLastmodState(lastmodState, hashes, "2099-01-01");
for (const urlPath of sitemapPaths) {
  const stored = lastmodState.pages[urlPath];
  const hash = hashes.get(urlPath);
  assert.ok(stored?.hash, `missing stored lastmod hash for ${urlPath}`);
  assert.equal(hash, stored.hash, `stored hash drifted for ${urlPath}`);
  assert.equal(sitemapLastmods.get(urlPath), stored.date, `sitemap lastmod drifted for ${urlPath}`);
  assert.equal(later.pages[urlPath].date, stored.date, `lastmod changed without a hash change for ${urlPath}`);
  assert.equal(lastmodForHash(urlPath, hash, { ...lastmodState, revision: "2099-01-01" }), stored.date);
}
assert.equal(later.changed, false);

console.log("lastmod tests passed");
