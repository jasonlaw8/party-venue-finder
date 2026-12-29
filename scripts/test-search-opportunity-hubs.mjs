import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SEARCH_OPPORTUNITY_PATHS } from "./lib/search-opportunity-hubs.mjs";

const root = path.resolve(import.meta.dirname, "..");
const publicDir = path.join(root, "public");

function pageFile(urlPath) {
  if (urlPath === "/") return path.join(publicDir, "index.html");
  return path.join(publicDir, urlPath.slice(1), "index.html");
}

function decode(value) {
  return String(value || "")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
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

function faqMatchProblems(html) {
  const problems = [];
  const raw = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  const ld = raw ? JSON.parse(raw[1]) : null;
  const graphs = ld?.["@graph"] || [];
  const faqs = graphs.filter((node) => node["@type"] === "FAQPage");
  const visible = [...html.matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)].map(
    (match) => ({
      q: decode(match[1]),
      a: decode(match[2]),
    }),
  );
  if (faqs.length !== 1) problems.push(`FAQPage count ${faqs.length}`);
  const faq = faqs[0];
  if (!faq) problems.push("missing FAQPage");
  else if ((faq.mainEntity?.length || 0) !== visible.length) problems.push("faq count mismatch");
  else {
    faq.mainEntity.forEach((item, index) => {
      if (item.name !== visible[index].q) problems.push(`question mismatch ${index}`);
      if (item.acceptedAnswer?.text !== visible[index].a) problems.push(`answer mismatch ${index}`);
    });
  }
  if (visible.length < 4) problems.push(`visible faqs ${visible.length}`);
  return problems;
}

assert.equal(SEARCH_OPPORTUNITY_PATHS.length, 31, "expected 31 target hubs");

const sitemap = sitemapPaths();
assert.ok(sitemap.size > 0, "sitemap has urls");

const titles = new Map();
const descriptions = new Map();
const llms = fs.readFileSync(path.join(publicDir, "llms.txt"), "utf8");

for (const urlPath of SEARCH_OPPORTUNITY_PATHS) {
  const file = pageFile(urlPath);
  assert.ok(fs.existsSync(file), `missing page ${urlPath}`);
  const html = fs.readFileSync(file, "utf8");
  const robots = html.match(/<meta name="robots" content="([^"]*)"/)?.[1] || "";
  assert.equal(robots.includes("noindex"), false, `target is noindex ${urlPath}`);
  assert.equal(sitemap.has(urlPath), true, `target missing from sitemap ${urlPath}`);

  const title = decode(html.match(/<title>([^<]*)<\/title>/)?.[1] || "");
  const description = decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] || "");
  assert.ok(title, `missing title ${urlPath}`);
  assert.ok(description, `missing description ${urlPath}`);
  assert.equal(titles.has(title), false, `duplicate title ${title} on ${urlPath} and ${titles.get(title)}`);
  titles.set(title, urlPath);
  assert.equal(
    descriptions.has(description),
    false,
    `duplicate description on ${urlPath} and ${descriptions.get(description)}`,
  );
  descriptions.set(description, urlPath);
  assert.ok(description.length >= 120 && description.length <= 155, `description length ${description.length} ${urlPath}`);
  assert.equal(/Compare quotes from local venues — free|Post once for venue proposals — free/.test(description), false, `free wording ${urlPath}`);

  const ogTitle = decode(html.match(/<meta property="og:title" content="([^"]*)"/)?.[1] || "");
  const ogDescription = decode(html.match(/<meta property="og:description" content="([^"]*)"/)?.[1] || "");
  const twitterTitle = decode(html.match(/<meta name="twitter:title" content="([^"]*)"/)?.[1] || "");
  const twitterDescription = decode(html.match(/<meta name="twitter:description" content="([^"]*)"/)?.[1] || "");
  assert.equal(ogTitle, title, `og title mismatch ${urlPath}`);
  assert.equal(twitterTitle, title, `twitter title mismatch ${urlPath}`);
  assert.equal(ogDescription, description, `og description mismatch ${urlPath}`);
  assert.equal(twitterDescription, description, `twitter description mismatch ${urlPath}`);

  assert.ok(html.includes('class="compare-hub"'), `missing comparison section ${urlPath}`);
  assert.ok(html.includes("Post your party — free"), `missing free post CTA ${urlPath}`);
  assert.equal(html.includes("aggregateRating"), false, `aggregateRating ${urlPath}`);
  assert.equal(/eventective|peerspace|giggster|tagvenue|splacer/i.test(html), false, `competitor mention ${urlPath}`);

  const faqProblems = faqMatchProblems(html);
  assert.equal(faqProblems.length, 0, `${urlPath} ${faqProblems.join("; ")}`);

  const added = [
    ...(html.match(/<section class="compare-hub"[\s\S]*?<\/section>/)?.[0] || "").matchAll(/href="(\/[^"#?]*)"/g),
    ...(html.match(/<section class="about compare-plan"[\s\S]*?<\/section>/)?.[0] || "").matchAll(/href="(\/[^"#?]*)"/g),
  ].map((match) => match[1]);
  assert.ok(added.length >= 3, `expected new internal links on ${urlPath}`);
  for (const href of added) {
    const targetFile = pageFile(href);
    assert.ok(
      fs.existsSync(targetFile) || fs.existsSync(path.join(publicDir, href.slice(1))),
      `broken internal link ${href} on ${urlPath}`,
    );
    if (!href.startsWith("/venues/")) {
      assert.equal(sitemap.has(href), true, `link ${href} on ${urlPath} is not an indexable sitemap URL`);
    } else {
      const venueHtml = fs.readFileSync(pageFile(href), "utf8");
      const venueRobots = venueHtml.match(/<meta name="robots" content="([^"]*)"/)?.[1] || "";
      if (!venueRobots.includes("noindex")) {
        assert.equal(sitemap.has(href), true, `indexable comparison venue missing from sitemap ${href}`);
      }
    }
  }

  assert.ok(llms.includes(`https://partyvenuefinder.com${urlPath}`), `llms.txt missing ${urlPath}`);
}

console.log(`search opportunity hub checks passed for ${SEARCH_OPPORTUNITY_PATHS.length} pages`);
