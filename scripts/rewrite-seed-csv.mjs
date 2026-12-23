import fs from "node:fs";
import path from "node:path";
import {
  cleanImageRow,
  cleanOrganizationRow,
  cleanSourceRow,
  cleanSpaceRow,
  cleanVenueRow,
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
  parseCsv(fs.readFileSync(spaceFile, "utf8")).map(cleanSpaceRow).filter(Boolean),
);
const sourceFile = path.join(dir, "sources.csv");
writeCsv(
  sourceFile,
  headerOf(sourceFile),
  parseCsv(fs.readFileSync(sourceFile, "utf8")).map(cleanSourceRow).filter(Boolean),
);
console.log(`Rewrote ${venues.length} venues and ${images.length} images.`);
