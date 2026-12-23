import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {
  isCateringCapacityEvidence,
  isMbpsCapacityEvidence,
  isNonVenueCapacityEvidence,
} from "./lib/clean.mjs";
import { parseCsv } from "./lib/csv.mjs";

const root = path.resolve(import.meta.dirname, "..");
const context = { globalThis: {}, module: { exports: {} } };
context.globalThis = context;
vm.runInNewContext(fs.readFileSync(path.join(root, "public/party-match.js"), "utf8"), context);
const match = context.PVFPartyMatch || context.module.exports;

assert.equal(match.normalizeCityQuery("Denver, CO"), "Denver");
assert.equal(match.normalizeCityQuery("  denver ,  co "), "denver");
assert.equal(match.normalizeCityQuery("DENVER"), "DENVER");
assert.equal(match.normalizeCityQuery("denver colorado"), "denver");
assert.equal(match.normalizeCityQuery("Washington, DC"), "Washington");
assert.equal(match.normalizeCityQuery("Los Angeles, California"), "Los Angeles");
assert.equal(match.normalizeCityQuery("Portland"), "Portland");
assert.equal(match.normalizeCityQuery("New York"), "New York");
assert.equal(match.normalizeCityQuery("new york"), "new york");
assert.equal(match.normalizeCityQuery("New York City"), "New York");
assert.equal(match.normalizeCityQuery("NYC"), "New York");
assert.equal(match.normalizeCityQuery("New York City, NY"), "New York");
assert.equal(match.normalizeCityQuery("Washington, D.C."), "Washington");
assert.equal(match.normalizeCityQuery("Washington D.C."), "Washington");
assert.equal(match.normalizeCityQuery("Washington DC"), "Washington");
assert.equal(match.normalizeCityQuery("DC"), "Washington");
assert.equal(match.normalizeCityQuery("Portland, any neighborhood"), "Portland");
assert.equal(match.normalizeCityQuery("St. Paul"), "St. Paul");
assert.equal(match.normalizeCityQuery("Fort Washington"), "Fort Washington");
assert.equal(match.normalizeCityQuery("CO"), "CO");
assert.equal(match.normalizeCityQuery("Colorado"), "Colorado");

const cities = new Set(
  parseCsv(fs.readFileSync(path.join(root, "data/seed/venues.csv"), "utf8")).map((row) => row.city),
);
for (const city of cities) {
  const normalized = match.normalizeCityQuery(city);
  assert.notEqual(normalized, "", city);
  assert.equal(normalized.toLowerCase(), city.toLowerCase(), city);
}

const ranked = match.rankCityListings(
  [
    { id: "den-0001", name: "Small Room", city: "Denver", capacity: 12, capacity_source: "published" },
    { id: "den-0002", name: "Fits Party", city: "Denver", capacity: 40, capacity_source: "published" },
    { id: "den-0003", name: "No Cap", city: "Denver", capacity: null, capacity_source: null },
    { id: "den-0004", name: "Listing Only", city: "Denver", capacity: 80, capacity_source: "listing" },
    { id: "den-0005", name: "Also Fits", city: "Denver", capacity: 24, capacity_source: "published" },
  ],
  24,
  6,
);
assert.equal(ranked.map((row) => row.id).join(","), "den-0002,den-0005,den-0003,den-0004");
assert.equal(ranked.some((row) => row.id === "den-0001"), false);
assert.equal(ranked.find((row) => row.id === "den-0003").capacity, null);

const empty = match.rankCityListings(
  [{ id: "den-0001", name: "Small Room", city: "Denver", capacity: 8, capacity_source: "published" }],
  24,
);
assert.equal(empty.length, 0);

const brief = match.buildBriefText({
  occasion: "Birthday party",
  date: "June 12",
  guests: "24",
  budget: "$1,500",
  city: "Denver, CO",
  email: "hidden@example.com",
});
assert.equal(
  brief,
  "Occasion: Birthday party\nDate: June 12\nGuests: 24\nBudget: $1,500\nCity: Denver, CO",
);
assert.equal(brief.includes("hidden@example.com"), false);
assert.equal(brief.includes("@"), false);

assert.equal(isCateringCapacityEvidence("serves 10-12 people", "Platter"), true);
assert.equal(isCateringCapacityEvidence("small tray (10 people)", "Samosa"), true);
assert.equal(isCateringCapacityEvidence("feeds 6-8", ""), true);
assert.equal(isMbpsCapacityEvidence("Wi-Fi up to 750Mbps"), true);
assert.equal(
  isNonVenueCapacityEvidence(
    "It can be reserved independently or in combination with the Whey Bar to serve up to 85 guests",
    "Patio",
  ),
  false,
);
assert.equal(
  isNonVenueCapacityEvidence(
    "*Serve up to 50 people for any Private Event at the Mediterranean Bistro*",
    "",
  ),
  false,
);

const partyJs = fs.readFileSync(path.join(root, "public/party.js"), "utf8");
assert.equal(partyJs.includes("innerHTML"), false);
assert.equal(partyJs.includes("party_match_clicked"), true);
assert.equal(partyJs.includes("party_brief_copied"), true);
assert.equal(partyJs.includes("Your request was saved"), true);
assert.equal(partyJs.includes("Venue suggestions could not be loaded"), true);
assert.equal(partyJs.includes('link("/cities", "Browse cities")'), true);
assert.equal(partyJs.includes("The party could not be posted.") || partyJs.includes("could not be posted"), true);
assert.equal(/email/.test(partyJs.match(/party_brief_copied[\s\S]{0,80}/)?.[0] || ""), false);

console.log("party form tests passed");
