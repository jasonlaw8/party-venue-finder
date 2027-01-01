import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SEARCH_OPPORTUNITY_PATHS } from "./lib/search-opportunity-hubs.mjs";
import { loadSeed } from "./lib/model.mjs";
import { venuePriceLines } from "./lib/prices.mjs";
import {
  defaultHourlyRatesPath,
  loadHourlyRates,
  ratesByVenue,
} from "./lib/hourly-rates.mjs";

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

assert.equal(SEARCH_OPPORTUNITY_PATHS.length, 32, "expected 32 target hubs");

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
  assert.ok(description.length >= 120 && description.length <= 160, `description length ${description.length} ${urlPath}`);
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

  const compareHtml = html.match(/<section class="compare-hub"[\s\S]*?<\/section>/)?.[0] || "";
  const planHtml = html.match(/<section class="about compare-plan"[\s\S]*?<\/section>/)?.[0] || "";
  const faqHtml = html.match(/<section class="faq">[\s\S]*?<\/section>/)?.[0] || "";
  const ledeHtml = html.match(/<p class="lede">[\s\S]*?<\/p>/)?.[0] || "";
  const names = [...compareHtml.matchAll(/<th scope="row"><a href="\/venues\/[^"]+">([^<]+)<\/a>/g)].map((match) =>
    decode(match[1]),
  );
  const copyBlocks = [ledeHtml, planHtml, faqHtml].map((block) => decode(block.replace(/<[^>]+>/g, " ")));
  for (const block of copyBlocks) {
    for (const sentence of block.split(/(?<=[.!?])\s+/)) {
      for (const name of names) {
        if (!name) continue;
        const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const hits = sentence.match(new RegExp(escaped, "g")) || [];
        const roomRepeatsVenue = sentence.includes(`${name} publishes ${name}`);
        assert.equal(
          hits.length < 2 || roomRepeatsVenue,
          true,
          `duplicate venue name ${name} on ${urlPath}: ${sentence.slice(0, 180)}`,
        );
      }
      const amounts = sentence.match(/\$[\d,]+(?:\.\d+)?/g) || [];
      const seenAmounts = new Set();
      for (const amount of amounts) {
        assert.equal(seenAmounts.has(amount), false, `duplicate price ${amount} on ${urlPath}: ${sentence.slice(0, 180)}`);
        seenAmounts.add(amount);
      }
    }
  }
  const generatedCopy = decode(`${ledeHtml} ${compareHtml} ${planHtml} ${faqHtml}`.replace(/<[^>]+>/g, " "));
  for (const match of generatedCopy.matchAll(/([A-Za-z0-9'’&.,+\- ]{2,80}):\s*\$[\d,]+(?:\.\d+)?(?!\d)/g)) {
    const after = generatedCopy.slice(match.index + match[0].length, match.index + match[0].length + 18);
    if (/package|party/i.test(match[1]) && !/^\s*per\s+(?:guest|package|person|hour)\b/i.test(after)) {
      assert.fail(`birthday package price missing unit on ${urlPath}: ${match[0]}${after}`);
    }
  }
}

const bayArea = fs.readFileSync(pageFile("/metros/bay-area"), "utf8");
assert.ok(/Starbright Theater/.test(bayArea), "Bay Area hub missing Starbright Theater");
assert.ok(
  /Community\/Non-Profit|nonprofit/i.test(bayArea),
  "Starbright Theater nonprofit rate is not labeled on /metros/bay-area",
);

const seed = loadSeed(path.join(root, "data/seed"));
const listingById = new Map(seed.listings.map((row) => [row.id, row]));
const listingByName = new Map(seed.listings.map((row) => [String(row.name || "").trim().toLowerCase(), row]));
const rateLoad = loadHourlyRates(defaultHourlyRatesPath(root), {
  listingIds: seed.listings.map((row) => row.id),
});
const ratesById = ratesByVenue(rateLoad.rates);

function parseMoney(raw) {
  return Number(String(raw || "").replaceAll(",", ""));
}

function publicHourlyRates(listing) {
  const rows = ratesById.get(listing.id) || [];
  const publicRates = rows.filter(
    (row) => !row.audience || row.audience === "public" || row.audience === "nonresident",
  );
  return publicRates.length ? publicRates : rows;
}

function hasStartingHourlyRate(listing) {
  return publicHourlyRates(listing).some((row) => row.rate_note === "starting_at");
}

function typedHourlyRange(listing) {
  if (hasStartingHourlyRate(listing)) return null;
  for (const line of venuePriceLines(listing)) {
    if (/^from \$/i.test(line)) return null;
    const match = String(line).match(/\$([\d,]+)–\$([\d,]+)\s+per hour/i);
    if (!match) continue;
    const low = parseMoney(match[1]);
    const high = parseMoney(match[2]);
    if (Number.isFinite(low) && Number.isFinite(high) && low !== high) return { low, high };
  }
  return null;
}

function exactHourlyRateRange(listing) {
  const pool = publicHourlyRates(listing);
  if (!pool.length || pool.some((row) => row.rate_note === "starting_at")) return null;
  const amounts = pool.map((row) => row.rate_usd_per_hour).filter((n) => n != null);
  if (!amounts.length) return null;
  const low = Math.min(...amounts);
  const high = Math.max(...amounts);
  return low !== high ? { low, high } : null;
}

function firstPartyHourlyRange(listing) {
  return typedHourlyRange(listing) || exactHourlyRateRange(listing);
}

function comparisonRows(html) {
  const compareHtml = html.match(/<section class="compare-hub"[\s\S]*?<\/section>/)?.[0] || "";
  return [...compareHtml.matchAll(/<tr><th scope="row"><a href="\/venues\/([^"]+)">([^<]+)<\/a>[\s\S]*?<\/tr>/g)].map(
    (match) => ({
      id: match[1],
      name: decode(match[2]),
      html: match[0],
      text: decode(match[0].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(),
    }),
  );
}

function venueCards(html) {
  return [...html.matchAll(/<li class="vc"[\s\S]*?<a href="\/venues\/([^"]+)">[\s\S]*?<\/li>/g)].map((match) => ({
    id: match[1],
    text: decode(match[0].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(),
  }));
}

function moneyLabel(value) {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

function assertHourlyRangeVisible(listing, surface, text, urlPath, range) {
  if (!range) return;
  const rangeLabel = `${moneyLabel(range.low)}–${moneyLabel(range.high)} per hour`;
  const collapsed = new RegExp(`from \\$${Math.round(range.low).toLocaleString("en-US")} per hour`, "i");
  const hasRange = /\$[\d,]+–\$[\d,]+\s+per hour/i.test(text);
  assert.equal(
    collapsed.test(text) && !hasRange,
    false,
    `${listing.name} ${surface} on ${urlPath} collapsed first-party hourly range ${rangeLabel} to from $${Math.round(range.low)} per hour: ${text.slice(0, 220)}`,
  );
  if (surface === "venue card" || listing.id === "sfo-0914") {
    assert.ok(
      hasRange,
      `${listing.name} ${surface} on ${urlPath} is missing a first-party hourly range: ${text.slice(0, 220)}`,
    );
  }
}

function assertStartingHourlyStaysOpen(listing, surface, text, urlPath) {
  if (!hasStartingHourlyRate(listing)) return;
  assert.equal(
    /\$[\d,]+–\$[\d,]+\s+per hour/i.test(text),
    false,
    `${listing.name} ${surface} on ${urlPath} turned open-ended starting hourly prices into a closed range: ${text.slice(0, 220)}`,
  );
}

for (const urlPath of SEARCH_OPPORTUNITY_PATHS) {
  const html = fs.readFileSync(pageFile(urlPath), "utf8");
  for (const row of comparisonRows(html)) {
    const listing = listingById.get(row.id) || listingByName.get(row.name.trim().toLowerCase());
    if (!listing) continue;
    assertHourlyRangeVisible(listing, "comparison row", row.text, urlPath, firstPartyHourlyRange(listing));
    assertStartingHourlyStaysOpen(listing, "comparison row", row.text, urlPath);
  }
  for (const card of venueCards(html)) {
    const listing = listingById.get(card.id);
    if (!listing) continue;
    assertHourlyRangeVisible(listing, "venue card", card.text, urlPath, typedHourlyRange(listing));
    assertStartingHourlyStaysOpen(listing, "venue card", card.text, urlPath);
  }
}

const bayAreaRows = comparisonRows(bayArea);
const bStarRow = bayAreaRows.find((row) => row.id === "sfo-0914" || row.name === "B Star");
assert.ok(bStarRow, "B Star comparison row missing on /metros/bay-area");
assert.ok(
  /\$750–\$850 per hour/.test(bStarRow.text),
  `B Star comparison row on /metros/bay-area should show $750–$850 per hour: ${bStarRow.text}`,
);
assert.equal(
  /from \$750 per hour/i.test(bStarRow.text),
  false,
  `B Star comparison row on /metros/bay-area still collapses the hourly range: ${bStarRow.text}`,
);
const bStarCard = venueCards(bayArea).find((card) => card.id === "sfo-0914");
assert.ok(bStarCard, "B Star venue card missing on /metros/bay-area");
assert.ok(
  /\$750–\$850 per hour/.test(bStarCard.text),
  `B Star venue card on /metros/bay-area should show $750–$850 per hour: ${bStarCard.text}`,
);

const sanDiego = fs.readFileSync(pageFile("/event-spaces/san-diego"), "utf8");
const sanDiegoRows = comparisonRows(sanDiego);
for (const venueId of ["san-0387", "san-0388"]) {
  const row = sanDiegoRows.find((item) => item.id === venueId);
  assert.ok(row, `${venueId} comparison row missing on /event-spaces/san-diego`);
  assert.ok(
    /from \$1,000 per hour/i.test(row.text),
    `${venueId} comparison row on /event-spaces/san-diego should keep from $1,000 per hour: ${row.text}`,
  );
  assert.equal(
    /\$1,000–\$2,000 per hour/.test(row.text),
    false,
    `${venueId} comparison row on /event-spaces/san-diego turned starting prices into a closed range: ${row.text}`,
  );
  const card = venueCards(sanDiego).find((item) => item.id === venueId);
  assert.ok(card, `${venueId} venue card missing on /event-spaces/san-diego`);
  assert.equal(
    /\$1,000–\$2,000 per hour/.test(card.text),
    false,
    `${venueId} venue card on /event-spaces/san-diego turned starting prices into a closed range: ${card.text}`,
  );
  assert.ok(
    /from \$1,000 per hour/i.test(card.text),
    `${venueId} venue card on /event-spaces/san-diego should keep from $1,000 per hour: ${card.text}`,
  );
}

const seattleDining = fs.readFileSync(pageFile("/private-dining-venues/seattle"), "utf8");
assert.ok(seattleDining.includes("Private dining in Seattle"), "Seattle private dining title intent missing");
assert.ok(seattleDining.includes('class="compare-hub"'), "Seattle private dining comparison missing");
assert.ok(/named rooms with seated capacities/i.test(seattleDining), "Seattle private dining description missing seated-room fact");
assert.equal(
  /for a private dining/i.test(seattleDining),
  false,
  "Seattle private dining FAQ still says for a private dining",
);
assert.ok(
  /for private dining in Seattle\?/.test(seattleDining),
  "Seattle private dining FAQ should say for private dining in Seattle",
);

for (const urlPath of SEARCH_OPPORTUNITY_PATHS) {
  const html = fs.readFileSync(pageFile(urlPath), "utf8");
  const compareHtml = html.match(/<section class="compare-hub"[\s\S]*?<\/section>/)?.[0] || "";
  assert.equal(/unlabeled maximum/i.test(html), false, `unlabeled maximum wording on ${urlPath}`);
  assert.equal(/does not say/i.test(compareHtml), false, `research-note food rule on ${urlPath}`);
  assert.equal(/Venue source · checked/i.test(compareHtml), false, `repeated source date on ${urlPath}`);
  assert.equal(
    /Two gender-neutral restrooms|Bartender|commercial kitchen|Professional Kitchen Facilities/i.test(compareHtml),
    false,
    `non-room label in comparison table on ${urlPath}`,
  );
  assert.equal(
    /DINNERS, RECEPTIONS, AND BUYOUTS/.test(compareHtml),
    false,
    `unclear room heading on ${urlPath}`,
  );
}

const bayAreaCompare = bayArea.match(/<section class="compare-hub"[\s\S]*?<\/section>/)?.[0] || "";
assert.ok(/Cafenated Coffee Co\./.test(bayAreaCompare), "Cafenated missing from Bay Area comparison");
assert.equal(
  /Venue-level figure/.test(bayAreaCompare),
  false,
  "Bay Area comparison still uses the Venue-level figure placeholder",
);
assert.ok(/Whole venue/.test(bayAreaCompare), "Bay Area comparison should label venue-level rows Whole venue");
assert.equal(
  /Two gender-neutral restrooms/.test(bayAreaCompare),
  false,
  "Cafenated comparison row still uses a restroom as the room name",
);
assert.ok(/from \$350 per hour/i.test(bayAreaCompare), "Cafenated hourly starting price missing from Bay Area comparison");
assert.ok(/up to 60 guests/.test(bayAreaCompare), "B Star capacity should read up to 60 guests");
assert.ok(bayAreaCompare.includes(">Source</a>"), "Bay Area source links should stay compact");

const bayCruise = sanDiegoRows.find((row) => row.id === "san-0396");
assert.ok(bayCruise, "San Diego Bay Cruises comparison row missing");
assert.ok(/Raven/.test(bayCruise.text), `San Diego Bay Cruises row should name Raven: ${bayCruise.text}`);
assert.ok(/\$250 per hour/.test(bayCruise.text), `San Diego Bay Cruises row should keep the $250 hourly rate: ${bayCruise.text}`);
assert.equal(
  /Bella Luna/.test(bayCruise.text),
  false,
  `San Diego Bay Cruises row still pairs Bella Luna with the Raven rate: ${bayCruise.text}`,
);

assert.ok(
  /DINNERS, RECEPTIONS, AND BUYOUTS/.test(seattleDining) === false,
  "Seattle private dining still shows the 2120 heading as a room name",
);
assert.ok(
  /Full restaurant buyout/.test(seattleDining),
  "Seattle private dining should label the 2120 buyout in visitor-facing words",
);

function venueDescription(id) {
  const html = fs.readFileSync(pageFile(`/venues/${id}`), "utf8");
  return decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] || "");
}

assert.match(venueDescription("den-0053"), /from \$400 per hour/);
assert.match(venueDescription("dca-0181"), /from \$400 per hour/);
assert.match(venueDescription("dca-0265"), /from \$275 per hour/);
assert.match(venueDescription("san-0399"), /Published prices start from \$150 per hour/);
assert.equal(/Published prices include from/.test(venueDescription("san-0399")), false);

console.log(`search opportunity hub checks passed for ${SEARCH_OPPORTUNITY_PATHS.length} pages`);

const tritonRow = sanDiegoRows.find((row) => row.id === "san-0457");
assert.ok(tritonRow, "Triton Charters comparison row missing");
assert.ok(/A 75-Foot Catamaran/.test(tritonRow.text), "Triton row should show its 75-foot catamaran: " + tritonRow.text);
assert.ok(/up to 100 guests/.test(tritonRow.text), "Triton row should show 100 guests: " + tritonRow.text);
assert.equal(/Aquata/.test(tritonRow.text), false, "Triton row still shows Aquata");
assert.ok(tritonRow.text.includes("from $1,120 per hour"), "Triton row should show 2027 rates: " + tritonRow.text);
