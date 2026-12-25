import assert from "node:assert/strict";
import path from "node:path";
import { loadSeed } from "./lib/model.mjs";
import {
  birthdayCostStats,
  excludedFromTenGuest,
  isTeenPackage,
  loadBirthdayPackages,
  quoteContainsPrice,
  tenGuestCost,
} from "./lib/birthday-packages.mjs";

const root = path.resolve(import.meta.dirname, "..");

assert.equal(
  tenGuestCost({
    price: 300,
    basis: "package",
    included_guests: 12,
    extra_guest_price: 20,
    audience: "kids",
    package_name: "Covered",
    ten_kid_stat: "",
  }),
  300,
);
assert.equal(
  tenGuestCost({
    price: 200,
    basis: "package",
    included_guests: 8,
    extra_guest_price: 15,
    audience: "kids",
    package_name: "Short",
    ten_kid_stat: "",
  }),
  230,
);
assert.equal(
  tenGuestCost({
    price: 200,
    basis: "package",
    included_guests: 8,
    extra_guest_price: null,
    audience: "kids",
    package_name: "No extra",
    ten_kid_stat: "",
  }),
  null,
);
assert.equal(
  tenGuestCost({
    price: 25,
    basis: "per_guest",
    min_guests: 8,
    audience: "kids",
    package_name: "Per child",
    ten_kid_stat: "",
  }),
  250,
);
assert.equal(
  tenGuestCost({
    price: 22,
    basis: "per_guest",
    min_guests: 12,
    audience: "kids",
    package_name: "Minimum",
    ten_kid_stat: "",
  }),
  264,
);
assert.equal(
  tenGuestCost({
    price: 22,
    basis: "per_guest",
    min_guests: null,
    audience: "kids",
    package_name: "No minimum",
    ten_kid_stat: "",
  }),
  220,
);
assert.equal(
  tenGuestCost({
    price: 340,
    basis: "package",
    included_guests: 8,
    extra_guest_price: 34,
    audience: "any",
    package_name: "Teen Birthday Party",
    ten_kid_stat: "",
  }),
  null,
);
assert.equal(
  tenGuestCost({
    price: 199,
    basis: "package",
    included_guests: 12,
    extra_guest_price: 10,
    audience: "kids",
    package_name: "Twelve pack",
    ten_kid_stat: "exclude: price applies only to multiples of 12 guests",
  }),
  null,
);
assert.equal(isTeenPackage({ audience: "kids", package_name: "Kid & Teen Parties" }), true);
assert.equal(excludedFromTenGuest({ ten_kid_stat: "exclude: price applies only to multiples of 12 guests" }), true);
assert.equal(quoteContainsPrice("Cost: $215.00 + tax", "215"), true);
assert.equal(quoteContainsPrice("Main Rink Rental | Cost: $1,200 + tax", "1200"), true);
assert.equal(quoteContainsPrice("Strike - $26 Per Child", "26"), true);

const seed = loadSeed(path.join(root, "data/seed"));
const loaded = loadBirthdayPackages(path.join(root, "data/birthday-packages.csv"), {
  listingIds: seed.listings.map((row) => row.id),
});
assert.equal(loaded.dropped.length, 0);
assert.equal(loaded.packages.length, 457);
const stats = birthdayCostStats(loaded.packages, seed.listings);
assert.equal(stats.overall.n, 96);
assert.equal(Math.round(stats.overall.median), 350);
assert.equal(Math.round(stats.overall.q1), 264);
assert.equal(Math.round(stats.overall.q3), 436);

console.log("birthday package tests passed");
console.log(
  `operators ${stats.overall.n}, median ${Math.round(stats.overall.median)}, middle half ${Math.round(stats.overall.q1)} to ${Math.round(stats.overall.q3)}`,
);
