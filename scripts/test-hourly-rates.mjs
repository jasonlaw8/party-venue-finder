import assert from "node:assert/strict";
import path from "node:path";
import { loadSeed } from "./lib/model.mjs";
import { quoteContainsPrice } from "./lib/birthday-packages.mjs";
import {
  defaultHourlyRatesPath,
  hourlyCostStats,
  isHeadlineRate,
  loadHourlyRates,
  roomBandId,
  statedGuestCount,
} from "./lib/hourly-rates.mjs";

const root = path.resolve(import.meta.dirname, "..");

assert.equal(statedGuestCount({ seated: 24, standing: 40, max_guests: null }), 40);
assert.equal(statedGuestCount({ seated: null, standing: null, max_guests: 30 }), 30);
assert.equal(statedGuestCount({ seated: null, standing: null, max_guests: null }), null);
assert.equal(roomBandId(20), "up_to_20");
assert.equal(roomBandId(21), "21_40");
assert.equal(roomBandId(40), "21_40");
assert.equal(roomBandId(41), "41_80");
assert.equal(roomBandId(80), "41_80");
assert.equal(roomBandId(81), "81_150");
assert.equal(roomBandId(150), "81_150");
assert.equal(roomBandId(151), "over_150");
assert.equal(isHeadlineRate({ audience: "public", use: "event" }), true);
assert.equal(isHeadlineRate({ audience: "nonresident", use: "any" }), true);
assert.equal(isHeadlineRate({ audience: "public", use: "meeting" }), false);
assert.equal(isHeadlineRate({ audience: "resident", use: "event" }), false);
assert.equal(quoteContainsPrice("Hourly Rate: $1500 Full Day Rental: $7500", "1500"), true);
assert.equal(quoteContainsPrice("Rate: $87.50/hour", "87.5"), true);

const listings = [
  { id: "aaa-0001", metro: "seattle", name: "A", city: "Seattle" },
  { id: "aaa-0002", metro: "seattle", name: "B", city: "Seattle" },
  { id: "bbb-0001", metro: "portland", name: "C", city: "Portland" },
];
const fixture = [
  {
    venue_id: "aaa-0001",
    space: "Small",
    rate_usd_per_hour: 80,
    rate_note: "exact",
    days: "weekday",
    audience: "public",
    use: "event",
    min_hours: 2,
    seated: 20,
    standing: null,
    max_guests: null,
    source_url: "https://one.example/rates",
  },
  {
    venue_id: "aaa-0001",
    space: "Small",
    rate_usd_per_hour: 120,
    rate_note: "exact",
    days: "weekend",
    audience: "public",
    use: "event",
    min_hours: 4,
    seated: 20,
    standing: null,
    max_guests: null,
    source_url: "https://one.example/rates",
  },
  {
    venue_id: "aaa-0002",
    space: "Hall",
    rate_usd_per_hour: 200,
    rate_note: "exact",
    days: null,
    audience: "public",
    use: "event",
    min_hours: 3,
    seated: null,
    standing: 90,
    max_guests: null,
    source_url: "https://one.example/other",
  },
  {
    venue_id: "bbb-0001",
    space: "Studio",
    rate_usd_per_hour: 50,
    rate_note: "starting_at",
    days: null,
    audience: "nonresident",
    use: "any",
    min_hours: null,
    seated: 12,
    standing: null,
    max_guests: null,
    source_url: "https://two.example/rent",
  },
  {
    venue_id: "bbb-0001",
    space: "Studio",
    rate_usd_per_hour: 40,
    rate_note: "exact",
    days: null,
    audience: "resident",
    use: "any",
    min_hours: 2,
    seated: 12,
    standing: null,
    max_guests: null,
    source_url: "https://two.example/rent",
  },
  {
    venue_id: "aaa-0002",
    space: "Board",
    rate_usd_per_hour: 30,
    rate_note: "exact",
    days: null,
    audience: "public",
    use: "meeting",
    min_hours: 2,
    seated: 10,
    standing: null,
    max_guests: null,
    source_url: "https://one.example/meet",
  },
];
const fixtureStats = hourlyCostStats(fixture, listings);
assert.equal(fixtureStats.overall.n, 2);
assert.equal(fixtureStats.overall.median, 65);
assert.equal(fixtureStats.minHours.n, 1);
assert.equal(fixtureStats.minHours.median, 2);
assert.equal(fixtureStats.booking.median, 160);
assert.equal(fixtureStats.bands.find((row) => row.id === "up_to_20").n, 2);
assert.equal(fixtureStats.bands.find((row) => row.id === "81_150").n, 1);
assert.equal(fixtureStats.meeting.n, 1);
assert.equal(fixtureStats.meeting.median, 30);

const seed = loadSeed(path.join(root, "data/seed"));
const loaded = loadHourlyRates(defaultHourlyRatesPath(root), {
  listingIds: seed.listings.map((row) => row.id),
});
assert.equal(loaded.dropped.length, 0);
assert.equal(loaded.rates.length, 788);
const stats = hourlyCostStats(loaded.rates, seed.listings);
assert.equal(stats.rateCount, 788);
assert.equal(stats.venueCount, 309);
assert.equal(stats.operatorCount, 278);
assert.equal(stats.overall.n, 247);
assert.equal(stats.overall.q1, 100);
assert.equal(stats.overall.median, 150);
assert.equal(stats.overall.q3, 275);
assert.equal(stats.minHours.n, 122);
assert.equal(stats.minHours.q1, 2);
assert.equal(stats.minHours.median, 3);
assert.equal(stats.minHours.q3, 4);
assert.equal(stats.booking.n, 122);
assert.equal(stats.booking.q1, 300);
assert.equal(stats.booking.median, 550);
assert.equal(stats.booking.q3, 1037.5);
assert.equal(stats.bands.find((row) => row.id === "up_to_20").n, 15);
assert.equal(stats.bands.find((row) => row.id === "21_40").n, 34);
assert.equal(stats.bands.find((row) => row.id === "41_80").n, 60);
assert.equal(stats.bands.find((row) => row.id === "81_150").n, 46);
assert.equal(stats.bands.find((row) => row.id === "over_150").n, 22);
assert.equal(stats.bands.every((row) => row.published), true);

console.log("hourly rate tests passed");
console.log(
  `operators ${stats.overall.n}, median ${stats.overall.median}, middle half ${stats.overall.q1} to ${stats.overall.q3}`,
);
console.log(
  `minimum hours n=${stats.minHours.n} median ${stats.minHours.median}; rate x minimum median ${stats.booking.median}`,
);
