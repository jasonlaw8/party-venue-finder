import assert from "node:assert/strict";
import path from "node:path";
import { loadSeed } from "./lib/model.mjs";
import { quoteContainsPrice } from "./lib/birthday-packages.mjs";
import {
  defaultOutsideFoodRulesPath,
  loadOutsideFoodRules,
  mostCommonRule,
  outsideFoodStats,
  ruleSentence,
} from "./lib/outside-food-rules.mjs";

const root = path.resolve(import.meta.dirname, "..");

assert.equal(mostCommonRule(["own_food", "own_caterer", "own_food"]), "own_food");
assert.equal(mostCommonRule(["not_allowed", "own_food"]), "not_allowed");
assert.equal(mostCommonRule(["own_caterer", "list_only"]), "list_only");
assert.equal(quoteContainsPrice("corkage fee of $25 per bottle", "25"), true);
assert.equal(quoteContainsPrice("a $3.50 cake fee", "3.5"), true);
assert.equal(
  ruleSentence({ topic: "food", rule: "own_caterer" }),
  "The host may hire an outside caterer. The page does not say that home-made food is allowed.",
);

const listings = [
  { id: "aaa-0001", metro: "seattle", name: "A", city: "Seattle", category: "event_space" },
  { id: "aaa-0002", metro: "seattle", name: "B", city: "Seattle", category: "event_space" },
  { id: "bbb-0001", metro: "portland", name: "C", city: "Portland", category: "restaurant" },
];
const fixture = [
  {
    venue_id: "aaa-0001",
    operator: "one.example",
    topic: "food",
    rule: "own_food",
    scope: "event",
    fee_usd: 100,
    fee_basis: "flat",
    source_url: "https://one.example/events",
  },
  {
    venue_id: "aaa-0002",
    operator: "one.example",
    topic: "food",
    rule: "own_caterer",
    scope: "event",
    fee_usd: 300,
    fee_basis: "flat",
    source_url: "https://one.example/other",
  },
  {
    venue_id: "bbb-0001",
    operator: "two.example",
    topic: "food",
    rule: "not_allowed",
    scope: "event",
    fee_usd: null,
    fee_basis: null,
    source_url: "https://two.example/faq",
  },
  {
    venue_id: "aaa-0001",
    operator: "one.example",
    topic: "alcohol",
    rule: "wine_corkage",
    scope: "general",
    fee_usd: 40,
    fee_basis: "per_bottle",
    source_url: "https://one.example/faq",
  },
  {
    venue_id: "bbb-0001",
    operator: "two.example",
    topic: "alcohol",
    rule: "allowed",
    scope: "event",
    fee_usd: 20,
    fee_basis: "per_bottle",
    source_url: "https://two.example/faq",
  },
  {
    venue_id: "aaa-0001",
    operator: "one.example",
    topic: "cake",
    rule: "allowed_fee",
    scope: "event",
    fee_usd: 3,
    fee_basis: "per_person",
    source_url: "https://one.example/events",
  },
  {
    venue_id: "bbb-0001",
    operator: "two.example",
    topic: "cake",
    rule: "allowed_fee",
    scope: "general",
    fee_usd: 25,
    fee_basis: "flat",
    source_url: "https://two.example/faq",
  },
];
const fixtureStats = outsideFoodStats(fixture, listings);
assert.equal(fixtureStats.food.n, 2);
assert.equal(fixtureStats.food.counts.own_caterer, 1);
assert.equal(fixtureStats.food.counts.not_allowed, 1);
assert.equal(fixtureStats.alcohol.n, 1);
assert.equal(fixtureStats.alcohol.counts.allowed, 1);
assert.equal(fixtureStats.cake.n, 1);
assert.equal(fixtureStats.cake.counts.allowed_fee, 1);
assert.equal(fixtureStats.corkageBottle.n, 2);
assert.equal(fixtureStats.corkageBottle.median, 30);
assert.equal(fixtureStats.corkageWineOnly.n, 1);
assert.equal(fixtureStats.cakePerson.n, 1);
assert.equal(fixtureStats.cakeFlat.n, 1);
assert.equal(fixtureStats.cakeFlat.median, 25);
assert.equal(fixtureStats.catererFlatEvent.n, 1);
assert.equal(fixtureStats.catererFlatEvent.median, 300);
assert.equal(fixtureStats.foodFlatEvent.n, 1);
assert.equal(fixtureStats.foodFlatEvent.median, 100);
assert.equal(fixtureStats.ownFoodVenues.length, 1);

const seed = loadSeed(path.join(root, "data/seed"));
const loaded = loadOutsideFoodRules(defaultOutsideFoodRulesPath(root), {
  listingIds: seed.listings.map((row) => row.id),
});
assert.equal(loaded.dropped.length, 0);
assert.equal(loaded.rules.length, 2192);
const stats = outsideFoodStats(loaded.rules, seed.listings);
assert.equal(stats.ruleCount, 2192);
assert.equal(stats.venueCount, 1325);
assert.equal(stats.food.n, 607);
assert.equal(stats.food.counts.own_caterer, 247);
assert.equal(stats.food.counts.own_food, 187);
assert.equal(stats.food.counts.not_allowed, 141);
assert.equal(stats.food.counts.list_only, 32);
assert.equal(stats.alcohol.n, 389);
assert.equal(stats.alcohol.counts.not_allowed, 199);
assert.equal(stats.alcohol.counts.allowed, 148);
assert.equal(stats.alcohol.counts.wine_corkage, 42);
assert.equal(stats.cake.n, 168);
assert.equal(stats.cake.counts.allowed, 126);
assert.equal(stats.cake.counts.allowed_fee, 36);
assert.equal(stats.cake.counts.not_allowed, 6);
assert.equal(stats.corkageBottle.n, 109);
assert.equal(stats.corkageBottle.q1, 25);
assert.equal(stats.corkageBottle.median, 30);
assert.equal(stats.corkageBottle.q3, 40);
assert.equal(stats.corkageWineOnly.n, 105);
assert.equal(stats.cakePerson.n, 30);
assert.equal(stats.cakePerson.q1, 3);
assert.equal(stats.cakePerson.median, 3.5);
assert.equal(stats.cakePerson.q3, 5);
assert.equal(stats.cakeFlat.n, 18);
assert.equal(stats.cakeFlat.median, 25);
assert.equal(stats.catererFlatEvent.n, 8);
assert.equal(stats.catererFlatEvent.median, 750);
assert.equal(stats.foodFlatEvent.n, 14);
assert.equal(stats.foodFlatEvent.median, 300);
assert.equal(stats.ownFoodVenues.length, 193);
assert.equal(stats.publishedTypes.every((row) => row.n >= 20), true);
assert.equal(stats.publishedTypes.length >= 6, true);

console.log("outside food rule tests passed");
console.log(
  `food ${stats.food.n} operators: own_caterer ${stats.food.counts.own_caterer}, own_food ${stats.food.counts.own_food}, not_allowed ${stats.food.counts.not_allowed}, list_only ${stats.food.counts.list_only}`,
);
console.log(
  `alcohol ${stats.alcohol.n}: not_allowed ${stats.alcohol.counts.not_allowed}, allowed ${stats.alcohol.counts.allowed}, wine_corkage ${stats.alcohol.counts.wine_corkage}`,
);
console.log(
  `cake ${stats.cake.n}: allowed ${stats.cake.counts.allowed}, allowed_fee ${stats.cake.counts.allowed_fee}, not_allowed ${stats.cake.counts.not_allowed}`,
);
console.log(
  `corkage per bottle n=${stats.corkageBottle.n} median ${stats.corkageBottle.median}; wine_corkage only n=${stats.corkageWineOnly.n}`,
);
console.log(
  `cake per person n=${stats.cakePerson.n} median ${stats.cakePerson.median}; cake flat n=${stats.cakeFlat.n} median ${stats.cakeFlat.median}`,
);
console.log(
  `own_caterer event flat n=${stats.catererFlatEvent.n} median ${stats.catererFlatEvent.median}; all event food flat n=${stats.foodFlatEvent.n} median ${stats.foodFlatEvent.median}`,
);
