import fs from "node:fs";
import path from "node:path";
import {
  cleanImageRow,
  cleanOrganizationRow,
  cleanSourceRow,
  cleanSpaceRow,
  cleanVenueRow,
  isNonVenueCapacityEvidence,
} from "./lib/clean.mjs";
import { parseCsv } from "./lib/csv.mjs";

const dir = path.resolve(import.meta.dirname, "../data/seed");

function headerOf(file) {
  const text = fs.readFileSync(file, "utf8");
  return text.slice(0, text.indexOf("\n")).replace(/\r$/, "").split(",");
}

function writeCsv(file, columns, rows) {
  const cell = (value) => {
    const text = value == null ? "" : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const lines = [columns.join(",")];
  for (const row of rows) lines.push(columns.map((column) => cell(row[column])).join(","));
  fs.writeFileSync(file, lines.join("\n") + "\n");
}

const venueFile = path.join(dir, "venues.csv");
const venueColumns = headerOf(venueFile);
const venues = parseCsv(fs.readFileSync(venueFile, "utf8")).map(cleanVenueRow);
const venueById = new Map(venues.map((row) => [row.venue_id, row]));
const rawSpaces = parseCsv(fs.readFileSync(path.join(dir, "spaces.csv"), "utf8"));
const junkCapsByVenue = new Map();
const keptCapsByVenue = new Map();
for (const row of rawSpaces) {
  const cleaned = cleanSpaceRow(row);
  const caps = [row.max_capacity, row.seated_capacity, row.standing_capacity]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  if (!cleaned || isNonVenueCapacityEvidence(row.capacity_evidence, row.name)) {
    if (!junkCapsByVenue.has(row.venue_id)) junkCapsByVenue.set(row.venue_id, new Set());
    for (const cap of caps) junkCapsByVenue.get(row.venue_id).add(cap);
    continue;
  }
  if (!keptCapsByVenue.has(row.venue_id)) keptCapsByVenue.set(row.venue_id, new Set());
  for (const cap of caps) keptCapsByVenue.get(row.venue_id).add(cap);
}
for (const venue of venues) {
  const junk = junkCapsByVenue.get(venue.venue_id);
  if (!junk?.size) continue;
  const kept = keptCapsByVenue.get(venue.venue_id) || new Set();
  let cleared = false;
  for (const field of ["max_capacity_any", "max_seated_capacity", "max_standing_capacity"]) {
    const value = String(venue[field] || "").trim();
    if (value && junk.has(value) && !kept.has(value)) {
      venue[field] = "";
      cleared = true;
    }
  }
  if (
    cleared &&
    !venue.max_capacity_any &&
    !venue.max_seated_capacity &&
    !venue.max_standing_capacity
  ) {
    venue.capacity_confidence = "low";
    venue.one_line_summary = String(venue.one_line_summary || "")
      .replace(/\s*Hosts private events for up to [\d,]+ guests\.?/gi, "")
      .replace(/\s*Venue's website publishes event capacity up to [\d,]+ guests\.?/gi, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }
}
writeCsv(venueFile, venueColumns, venues);

const orgFile = path.join(dir, "organizations.csv");
const orgColumns = headerOf(orgFile);
writeCsv(
  orgFile,
  orgColumns,
  parseCsv(fs.readFileSync(orgFile, "utf8")).map(cleanOrganizationRow),
);

const imageFile = path.join(dir, "images.csv");
const imageColumns = headerOf(imageFile);
const seen = new Set();
const images = parseCsv(fs.readFileSync(imageFile, "utf8"))
  .map((row) => cleanImageRow(row, venueById.get(row.venue_id)))
  .filter(Boolean)
  .filter((row) => {
    const key = `${row.venue_id}\0${row.image_url}\0${row.source_page_url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
writeCsv(imageFile, imageColumns, images);

const spaceFile = path.join(dir, "spaces.csv");
writeCsv(
  spaceFile,
  headerOf(spaceFile),
  rawSpaces.map(cleanSpaceRow).filter(Boolean),
);
const sourceFile = path.join(dir, "sources.csv");
writeCsv(
  sourceFile,
  headerOf(sourceFile),
  parseCsv(fs.readFileSync(sourceFile, "utf8")).map(cleanSourceRow).filter(Boolean),
);
console.log(`Rewrote ${venues.length} venues and ${images.length} images.`);
