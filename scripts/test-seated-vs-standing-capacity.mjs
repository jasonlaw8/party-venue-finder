import assert from "node:assert/strict";
import path from "node:path";
import { loadSeed } from "./lib/model.mjs";
import {
  CAPACITY_STATS_DATE,
  CAPACITY_STATS_DATE_ISO,
  renderEditorialGuide,
  seatedStandingStats,
} from "./lib/editorial.mjs";
import { EDITORIAL_GUIDES } from "./lib/guide-index.mjs";

const root = path.resolve(import.meta.dirname, "..");
const seed = loadSeed(path.join(root, "data/seed"));
const extras = { spaces: seed.spaces };
const stats = seatedStandingStats(seed.listings, seed.spaces);
const html = renderEditorialGuide("seated-vs-standing-capacity", seed.listings, extras);
const guide = EDITORIAL_GUIDES.find((row) => row.slug === "seated-vs-standing-capacity");

assert.equal(CAPACITY_STATS_DATE_ISO, "2027-01-01");
assert.equal(CAPACITY_STATS_DATE, "1 January 2027");
assert.equal(guide.dateModified, CAPACITY_STATS_DATE_ISO);
assert.equal(stats.dataDate, CAPACITY_STATS_DATE);
assert.ok(stats.rooms >= 600);
assert.ok(stats.smallGroup.dinner.rooms >= 20);
assert.ok(stats.smallGroup.party.rooms >= 20);
assert.equal(
  stats.smallGroup.seatedAll.rooms,
  stats.smallGroup.dinner.rooms + stats.smallGroup.party.rooms,
);
assert.ok(stats.smallGroup.dinnerExamples.length >= 2);
assert.ok(stats.smallGroup.partyExamples.length >= 2);

assert.match(html, /<h1>How many guests fit seated vs standing\?<\/h1>/);
assert.match(html, /Planning a gathering of 8–40 guests/);
assert.match(html, /about 8–16/);
assert.match(html, /about 17–40/);
assert.match(html, /A meal followed by a reception/);
assert.match(html, /Accessibility and mixed seating/);
assert.match(html, /How to ask a venue to confirm a layout/);
assert.match(html, /Published rooms sized for 8–16 and 17–40/);
assert.match(html, new RegExp(`${stats.smallGroup.dinner.rooms.toLocaleString("en-US")} named rooms seat 8 to 16`));
assert.match(html, new RegExp(`${stats.smallGroup.party.rooms.toLocaleString("en-US")} seat 17 to 40`));
assert.match(html, /1 January 2027/);
assert.match(html, /"dateModified":"2027-01-01"/);
assert.match(html, /rel="canonical" href="https:\/\/partyvenuefinder.com\/guides\/seated-vs-standing-capacity"/);
assert.match(html, /name="robots" content="index,follow"/);
assert.match(html, /href="\/#brief"/);
assert.match(html, /href="\/private-rooms-10-20\/san-francisco"/);
assert.match(html, /href="\/private-rooms-20-40\/seattle"/);
assert.match(html, /href="\/cities\/portland"/);
assert.match(html, /href="\/guides\/questions-to-ask-before-booking-a-party-venue"/);
assert.doesNotMatch(html, /aggregateRating/);
assert.doesNotMatch(html, /Eventective|Peerspace|Giggster|Tagvenue|Splacer/i);
assert.doesNotMatch(html, /\bunclaimed\b/i);

for (const row of [...stats.smallGroup.dinnerExamples, ...stats.smallGroup.partyExamples]) {
  assert.match(html, new RegExp(`/venues/${row.listing.id}`));
}

const ldMatches = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
assert.equal(ldMatches.length, 1, "guide should emit a single JSON-LD block");
const ld = JSON.parse(ldMatches[0][1]);
const faqNodes = (ld["@graph"] || []).filter((node) => node["@type"] === "FAQPage");
assert.equal(faqNodes.length, 1, "guide should emit a single FAQPage node");

function decode(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

const visible = [...html.matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)];
assert.ok(visible.length >= 6, "visible FAQ should include the new planning questions");
assert.ok(visible.some((match) => decode(match[1]).includes("8–16 guests")));
assert.ok(visible.some((match) => decode(match[1]).includes("standing reception")));
assert.equal(visible.length, faqNodes[0].mainEntity.length, "FAQ count");
faqNodes[0].mainEntity.forEach((item, index) => {
  assert.equal(item.name, decode(visible[index][1]), `question ${index}`);
  assert.equal(item.acceptedAnswer.text, decode(visible[index][2]), `answer ${index}`);
});
assert.ok(html.includes("How to ask a venue to confirm a layout"));

const questionsHtml = renderEditorialGuide("questions-to-ask-before-booking-a-party-venue", seed.listings, extras);
assert.match(questionsHtml, /href="\/guides\/seated-vs-standing-capacity"/);
assert.match(questionsHtml, /guest list is 8–40/);

const buyoutHtml = renderEditorialGuide("private-room-vs-restaurant-buyout", seed.listings, extras);
assert.match(buyoutHtml, /href="\/guides\/seated-vs-standing-capacity"/);
assert.match(buyoutHtml, /dinner of 8–16 versus a party of 17–40/);

console.log("seated vs standing capacity tests passed");
