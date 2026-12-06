import fs from "node:fs";
import path from "node:path";
import { INDEXNOW_KEY } from "./lib/indexnow-key.mjs";

const root = path.resolve(import.meta.dirname, "..");
const host = "partyvenuefinder.com";
const keyLocation = `https://${host}/${INDEXNOW_KEY}.txt`;
const endpoint = "https://api.indexnow.org/indexnow";
const statePath = path.join(root, "data/seo/indexnow-submitted.json");

function readSitemapUrls() {
  const index = fs.readFileSync(path.join(root, "public/sitemap.xml"), "utf8");
  const files = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const urls = [];
  for (const fileUrl of files) {
    const name = fileUrl.split("/").pop();
    const xml = fs.readFileSync(path.join(root, "public", name), "utf8");
    for (const match of xml.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)) {
      urls.push({ loc: match[1], lastmod: match[2] });
    }
  }
  return urls;
}

function changedUrls(urls) {
  let previous = {};
  if (fs.existsSync(statePath)) previous = JSON.parse(fs.readFileSync(statePath, "utf8"));
  if (!Object.keys(previous).length) return urls;
  return urls.filter((url) => previous[url.loc] !== url.lastmod);
}

const submit = process.argv.includes("--submit");
const urls = changedUrls(readSitemapUrls());
const urlList = urls.map((url) => url.loc);
console.log(`${submit ? "Submitting" : "Dry run"} ${urlList.length} IndexNow URLs for ${host}.`);
if (!submit) {
  console.log("Pass --submit to POST these URLs. This script does not submit unless that flag is set.");
  console.log(urlList.slice(0, 20).join("\n"));
  process.exit(0);
}
const body = {
  host,
  key: INDEXNOW_KEY,
  keyLocation,
  urlList: urlList.slice(0, 10000),
};
const response = await fetch(endpoint, {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify(body),
});
console.log(`IndexNow responded ${response.status}.`);
if (!response.ok) {
  console.error(await response.text());
  process.exit(1);
}
const next = {};
for (const url of readSitemapUrls()) next[url.loc] = url.lastmod;
fs.mkdirSync(path.dirname(statePath), { recursive: true });
fs.writeFileSync(statePath, JSON.stringify(next));
console.log(`Recorded ${Object.keys(next).length} URLs in data/seo/indexnow-submitted.json.`);
