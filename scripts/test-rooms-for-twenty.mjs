import assert from "node:assert/strict";
import path from "node:path";
import { loadSeed } from "./lib/model.mjs";
import { renderEditorialGuide } from "./lib/editorial.mjs";
import {
  qualifyRoomForTwenty,
  roomsForTwenty,
  roomsForTwentyStats,
} from "./lib/rooms-for-twenty.mjs";
import { loadHourlyRates, defaultHourlyRatesPath } from "./lib/hourly-rates.mjs";
import { loadBirthdayPackages, defaultPackagesPath } from "./lib/birthday-packages.mjs";
import { loadOutsideFoodRules, defaultOutsideFoodRulesPath } from "./lib/outside-food-rules.mjs";

const root = path.resolve(import.meta.dirname, "..");

assert.equal(
  qualifyRoomForTwenty({
    source_type: "venue_site",
    name_published: true,
    name: "Alcove",
    seated_capacity: 20,
    max_capacity: 40,
  })?.kind,
  "seated",
);
assert.equal(
  qualifyRoomForTwenty({
    source_type: "venue_site",
    name_published: true,
    name: "Alcove",
    seated_capacity: 40,
    max_capacity: 20,
  }),
  null,
);
assert.equal(
  qualifyRoomForTwenty({
    source_type: "venue_site",
    name_published: true,
    name: "Alcove",
    seated_capacity: null,
    max_capacity: 24,
  })?.kind,
  "max",
);
assert.equal(
  qualifyRoomForTwenty({
    source_type: "eventective_listing",
    name_published: true,
    name: "Alcove",
    seated_capacity: 20,
  }),
  null,
);
assert.equal(
  qualifyRoomForTwenty({
    source_type: "venue_site",
    name_published: false,
    name: "Alcove",
    seated_capacity: 20,
  }),
  null,
);

const listings = [
  { id: "aaa-0001", metro: "seattle", name: "A", city: "Seattle", website_url: "https://a.example" },
  { id: "aaa-0002", metro: "seattle", name: "B", city: "Seattle", website_url: "https://b.example" },
  { id: "bbb-0001", metro: "portland", name: "C", city: "Portland", website_url: "https://c.example" },
];
const spaces = [
  {
    id: "sp-1",
    listing_id: "aaa-0001",
    name: "Small",
    name_published: true,
    seated_capacity: 18,
    standing_capacity: 30,
    max_capacity: 30,
    source_type: "venue_site",
    source_url: "https://a.example/rooms",
    date_checked: "2026-12-20",
  },
  {
    id: "sp-2",
    listing_id: "aaa-0002",
    name: "Loft",
    name_published: true,
    seated_capacity: null,
    standing_capacity: null,
    max_capacity: 22,
    source_type: "venue_site",
    source_url: "https://b.example/rooms",
    date_checked: "2026-12-21",
  },
  {
    id: "sp-3",
    listing_id: "bbb-0001",
    name: "Hall",
    name_published: true,
    seated_capacity: 40,
    standing_capacity: 60,
    max_capacity: 60,
    source_type: "venue_site",
    source_url: "https://c.example/rooms",
    date_checked: "2026-12-21",
  },
];
const fixtureRooms = roomsForTwenty(listings, spaces);
assert.equal(fixtureRooms.length, 2);
assert.equal(fixtureRooms.filter((row) => row.kind === "seated").length, 1);
assert.equal(fixtureRooms.filter((row) => row.kind === "max").length, 1);
const fixtureStats = roomsForTwentyStats(listings, spaces);
assert.equal(fixtureStats.rooms, 2);
assert.equal(fixtureStats.venues, 2);
assert.equal(fixtureStats.medianSeated, 18);
assert.equal(fixtureStats.dataDateIso, "2026-12-21");
assert.equal(fixtureStats.metros.find((row) => row.id === "portland").rooms, 0);
assert.equal(fixtureStats.metros.find((row) => row.id === "seattle").seated.enough, false);

const seed = loadSeed(path.join(root, "data/seed"));
const stats = roomsForTwentyStats(seed.listings, seed.spaces);
assert.ok(stats.rooms >= 20);
assert.ok(stats.venues >= 10);
assert.equal(stats.seatedRooms + stats.maxRooms, stats.rooms);
assert.equal(stats.metros.length, 26);
assert.ok(stats.metros.every((row) => row.rooms >= 0));
assert.ok(stats.medianSeated != null);
assert.ok(stats.dataDateIso);

function decode(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function assertFaqMatch(html, slug) {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const faq = (ld["@graph"] || []).find((node) => node["@type"] === "FAQPage");
  assert.ok(faq, `${slug} missing FAQPage`);
  const visible = [...html.matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)];
  assert.equal(visible.length, faq.mainEntity.length, `${slug} FAQ count`);
  faq.mainEntity.forEach((item, index) => {
    assert.equal(item.name, decode(visible[index][1]), `${slug} question ${index}`);
    assert.equal(item.acceptedAnswer.text, decode(visible[index][2]), `${slug} answer ${index}`);
  });
}

const extras = {
  spaces: seed.spaces,
  hourlyRates: loadHourlyRates(defaultHourlyRatesPath(root), {
    listingIds: seed.listings.map((row) => row.id),
  }).rates,
  packages: loadBirthdayPackages(defaultPackagesPath(root), {
    listingIds: seed.listings.map((row) => row.id),
  }).packages,
  outsideFoodRules: loadOutsideFoodRules(defaultOutsideFoodRulesPath(root), {
    listingIds: seed.listings.map((row) => row.id),
  }).rules,
};

const newGuide = renderEditorialGuide("private-dining-room-for-20-guests", seed.listings, extras);
assert.match(newGuide, new RegExp(`${stats.rooms.toLocaleString("en-US")} named rooms`));
assert.match(newGuide, /by-metro view of rooms sized for about 20/);
assert.match(newGuide, /\/guides\/private-room-for-20-guests/);
assertFaqMatch(newGuide, "private-dining-room-for-20-guests");

for (const slug of [
  "food-and-beverage-minimums-explained",
  "private-dining-cost-for-20-guests",
  "private-room-vs-restaurant-buyout",
  "questions-to-ask-before-booking-a-party-venue",
]) {
  const html = renderEditorialGuide(slug, seed.listings, extras);
  assertFaqMatch(html, slug);
}

console.log("rooms-for-twenty tests passed");
