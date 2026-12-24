import fs from "node:fs";
import path from "node:path";
import {
  capacityFollowedByNonGuestUnit,
  cleanImageRow,
  cleanOrganizationRow,
  cleanSourceRow,
  cleanSpaceRow,
  cleanVenueRow,
  isNonVenueCapacityEvidence,
  isPriceOrParkingLine,
  isUnprovenYearCapacity,
  publicSpaces,
  shouldClearListingAreaCodeCapacity,
} from "./clean.mjs";
import { PRODUCTION_SYNC_LISTING_IDS } from "./production-sync.mjs";
import { parseCsv } from "./csv.mjs";
import { METROS } from "./format.mjs";

const METRO_IDS = new Set(METROS.map(([id]) => id));

function blank(value) {
  const text = value == null ? "" : String(value).trim();
  return text ? text : null;
}

function integer(value, label) {
  const text = blank(value);
  if (!text) return null;
  if (!/^\d+$/.test(text)) throw new Error(`Bad integer for ${label}: ${text}`);
  return Number(text);
}

function coordinate(value, label) {
  const text = blank(value);
  if (!text) return null;
  if (!/^-?\d+(?:\.\d+)?$/.test(text))
    throw new Error(`Bad coordinate for ${label}: ${text}`);
  return text;
}

function day(value, label) {
  const text = blank(value);
  if (!text) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text))
    throw new Error(`Bad date for ${label}: ${text}`);
  return text;
}

function tags(value) {
  const text = blank(value);
  if (!text) return [];
  return text
    .split("|")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function flag(value, label) {
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error(`Bad boolean for ${label}: ${value}`);
}

export function loadSeed(dir) {
  const read = (name) =>
    parseCsv(fs.readFileSync(path.join(dir, name), "utf8"));
  const organizations = read("organizations.csv")
    .map((row) => cleanOrganizationRow(row))
    .map((row) => {
      if (!METRO_IDS.has(row.metro))
        throw new Error(`Unknown metro ${row.metro} on ${row.organization_id}`);
      if (row.status !== "unclaimed" && row.status !== "claimed")
        throw new Error(`Unexpected organization status on ${row.organization_id}`);
      return {
        id: row.organization_id,
        metro: row.metro,
        name: row.name.trim(),
        website_url: blank(row.website_url),
        claim_status: row.status,
      };
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const venueRows = read("venues.csv").map((row) => cleanVenueRow(row));
  const venueById = new Map(venueRows.map((row) => [row.venue_id, row]));
  const listings = venueRows
    .map((row) => {
      if (!METRO_IDS.has(row.metro))
        throw new Error(`Unknown metro ${row.metro} on ${row.venue_id}`);
      if (row.status !== "unclaimed" && row.status !== "claimed")
        throw new Error(`Unexpected listing status on ${row.venue_id}`);
      if (!row.location_name.trim() || !row.city.trim() || !row.slug.trim())
        throw new Error(`Listing ${row.venue_id} is missing a name, city, or slug`);
      return {
        id: row.venue_id,
        metro: row.metro,
        organization_id: row.organization_id,
        organization_name: blank(row.organization_name),
        name: row.location_name.trim(),
        slug: row.slug.trim(),
        category: blank(row.category),
        address_line1: blank(row.address_line1),
        city: row.city.trim(),
        region_code: row.state.trim(),
        postal_code: blank(row.postal_code),
        neighborhood: blank(row.neighborhood),
        lat: coordinate(row.lat, row.venue_id),
        lng: coordinate(row.lng, row.venue_id),
        address_source: blank(row.address_source),
        latlng_source: blank(row.latlng_source),
        website_url: blank(row.website_url),
        phone: blank(row.phone),
        contact_email: blank(row.contact_email),
        inquiry_url: blank(row.inquiry_url),
        events_page_url: blank(row.events_page_url),
        gallery_url: blank(row.gallery_url),
        google_maps_search_url: blank(row.google_maps_search_url),
        hours_text: blank(row.hours_text),
        accessibility_notes: blank(row.accessibility_notes),
        age_policy: blank(row.age_policy),
        age_text: blank(row.age_text),
        booking_software: blank(row.booking_software),
        occasion_tags: tags(row.occasion_tags),
        max_seated_capacity: integer(row.max_seated_capacity, row.venue_id),
        max_standing_capacity: integer(row.max_standing_capacity, row.venue_id),
        max_capacity_any: integer(row.max_capacity_any, row.venue_id),
        listing_max_capacity: integer(row.listing_max_capacity, row.venue_id),
        capacity_confidence: blank(row.capacity_confidence),
        published_pricing_text: blank(row.published_pricing_text),
        summary: blank(row.one_line_summary),
        date_checked: day(row.date_checked, row.venue_id),
        data_quality_tier: blank(row.data_quality_tier),
        claim_status: row.status,
      };
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const known = new Set(listings.map((row) => row.id));
  const orgs = new Set(organizations.map((row) => row.id));
  for (const listing of listings) {
    if (!orgs.has(listing.organization_id))
      throw new Error(`${listing.id} references missing ${listing.organization_id}`);
  }

  const mapRows = (name, fn, sort) =>
    read(name)
      .flatMap((row) => {
        if (!known.has(row.venue_id))
          throw new Error(`${name} references missing venue ${row.venue_id}`);
        const mapped = fn(row);
        return mapped ? [mapped] : [];
      })
      .sort(sort);

  const spaces = mapRows(
    "spaces.csv",
    (raw) => {
      const row = cleanSpaceRow(raw, venueById.get(raw.venue_id));
      if (!row) return null;
      return {
      id: row.space_id,
      listing_id: row.venue_id,
      name: row.name.trim() || "Room name not published",
      name_published: flag(row.name_published, row.space_id),
      seated_capacity: integer(row.seated_capacity, row.space_id),
      standing_capacity: integer(row.standing_capacity, row.space_id),
      max_capacity: integer(row.max_capacity, row.space_id),
      capacity_evidence: blank(row.capacity_evidence),
      confidence: blank(row.confidence),
      source_type: blank(row.source_type),
      source_url: blank(row.source_url),
      date_checked: day(row.date_checked, row.space_id),
    };
    },
    (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const spacesDeduped = [];
  const seenSpaces = new Map();
  for (const space of spaces) {
    const key = `${space.listing_id}\0${space.name.trim().toLowerCase()}`;
    const current = seenSpaces.get(key);
    if (!current) {
      seenSpaces.set(key, space);
      continue;
    }
    const score = (row) =>
      [row.seated_capacity, row.standing_capacity, row.max_capacity].filter((n) => n != null).length +
      (row.confidence === "high" ? 2 : row.confidence === "medium" ? 1 : 0) +
      (row.capacity_evidence ? 1 : 0);
    if (score(space) > score(current)) seenSpaces.set(key, space);
  }
  spacesDeduped.push(...seenSpaces.values());
  spacesDeduped.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const spacesByListing = new Map();
  for (const space of spacesDeduped) {
    if (!spacesByListing.has(space.listing_id)) spacesByListing.set(space.listing_id, []);
    spacesByListing.get(space.listing_id).push(space);
  }
  const capsOf = (space) =>
    [space.max_capacity, space.seated_capacity, space.standing_capacity].filter((n) => n != null);
  for (const listing of listings) {
    if (PRODUCTION_SYNC_LISTING_IDS.has(listing.id)) continue;
    const rows = spacesByListing.get(listing.id) || [];
    const parkingCaps = new Set(
      rows.filter((space) => isPriceOrParkingLine(space.name)).flatMap(capsOf),
    );
    if (!parkingCaps.size) continue;
    const keptCaps = new Set(
      publicSpaces(rows)
        .filter((space) => !isPriceOrParkingLine(space.name))
        .flatMap(capsOf),
    );
    for (const field of ["max_capacity_any", "max_seated_capacity", "max_standing_capacity"]) {
      const value = listing[field];
      if (value != null && parkingCaps.has(value) && !keptCaps.has(value)) listing[field] = null;
    }
  }
  for (const listing of listings) {
    if (PRODUCTION_SYNC_LISTING_IDS.has(listing.id)) continue;
    const rows = spacesByListing.get(listing.id) || [];
    const junkCaps = new Set(
      rows
        .filter((space) => isNonVenueCapacityEvidence(space.capacity_evidence, space.name))
        .flatMap(capsOf),
    );
    if (!junkCaps.size) continue;
    const keptCaps = new Set(publicSpaces(rows).flatMap(capsOf));
    let cleared = false;
    for (const field of ["max_capacity_any", "max_seated_capacity", "max_standing_capacity"]) {
      const value = listing[field];
      if (value != null && junkCaps.has(value) && !keptCaps.has(value)) {
        listing[field] = null;
        cleared = true;
      }
    }
    if (
      cleared &&
      listing.max_capacity_any == null &&
      listing.max_seated_capacity == null &&
      listing.max_standing_capacity == null
    )
      listing.capacity_confidence = "low";
  }
  for (const listing of listings) {
    if (listing.id === "dfw-0180" || PRODUCTION_SYNC_LISTING_IDS.has(listing.id)) continue;
    const rows = spacesByListing.get(listing.id) || [];
    const evidence = rows.map((space) => space.capacity_evidence).filter(Boolean);
    let cleared = false;
    for (const field of ["max_capacity_any", "max_seated_capacity", "max_standing_capacity"]) {
      const value = listing[field];
      if (value == null) continue;
      const proof = evidence.join(" ") || listing.summary || "";
      if (isUnprovenYearCapacity(value, proof, listing.id)) {
        listing[field] = null;
        cleared = true;
      }
    }
    if (
      cleared &&
      listing.max_capacity_any == null &&
      listing.max_seated_capacity == null &&
      listing.max_standing_capacity == null
    )
      listing.capacity_confidence = "low";
  }
  for (const listing of listings) {
    if (PRODUCTION_SYNC_LISTING_IDS.has(listing.id)) continue;
    const rows = spacesByListing.get(listing.id) || [];
    let cleared = false;
    for (const field of ["max_capacity_any", "max_seated_capacity", "max_standing_capacity"]) {
      const value = listing[field];
      if (value == null) continue;
      if (shouldClearListingAreaCodeCapacity(value, rows, listing.summary, listing.phone)) {
        listing[field] = null;
        cleared = true;
      }
    }
    if (
      cleared &&
      listing.max_capacity_any == null &&
      listing.max_seated_capacity == null &&
      listing.max_standing_capacity == null
    )
      listing.capacity_confidence = "low";
  }
  for (const listing of listings) {
    if (PRODUCTION_SYNC_LISTING_IDS.has(listing.id)) continue;
    const evidence = [listing.summary, listing.published_pricing_text].filter(Boolean).join(" ");
    let cleared = false;
    for (const field of ["max_capacity_any", "max_seated_capacity", "max_standing_capacity"]) {
      const value = listing[field];
      if (value == null) continue;
      if (capacityFollowedByNonGuestUnit(evidence, [value])) {
        listing[field] = null;
        cleared = true;
      }
    }
    if (
      cleared &&
      listing.max_capacity_any == null &&
      listing.max_seated_capacity == null &&
      listing.max_standing_capacity == null
    )
      listing.capacity_confidence = "low";
  }
  for (const listing of listings) {
    if (PRODUCTION_SYNC_LISTING_IDS.has(listing.id)) continue;
    if (!listing.summary || !/Spaces include /i.test(listing.summary)) continue;
    const rooms = publicSpaces(spacesByListing.get(listing.id) || []).filter(
      (space) =>
        space.name_published &&
        space.name &&
        space.name !== "(name not published)" &&
        space.name !== "Room name not published",
    );
    if (!rooms.length) {
      listing.summary = listing.summary.replace(/\s*Spaces include [^.]*\./i, "").trim();
      continue;
    }
    const shown = rooms.slice(0, 3).map((space) => space.name);
    const extra = rooms.length - shown.length;
    const listed =
      extra > 0 ? `${shown.join(", ")} and ${extra} more` : shown.join(", ");
    listing.summary = listing.summary.replace(/Spaces include [^.]*\./i, `Spaces include ${listed}.`);
  }
  const images = read("images.csv")
    .map((row) => cleanImageRow(row, venueById.get(row.venue_id)))
    .filter(Boolean)
    .map((row) => {
      if (!known.has(row.venue_id))
        throw new Error(`images.csv references missing venue ${row.venue_id}`);
      return {
        listing_id: row.venue_id,
        image_url: row.image_url.trim(),
        source_page_url: row.source_page_url.trim(),
        kind: row.kind.trim(),
        date_checked: day(row.date_checked, row.venue_id + " image"),
      };
    })
    .sort(
      (a, b) =>
        a.listing_id.localeCompare(b.listing_id) ||
        a.image_url.localeCompare(b.image_url) ||
        a.source_page_url.localeCompare(b.source_page_url),
    );
  const sources = mapRows(
    "sources.csv",
    (raw) => {
      const row = cleanSourceRow(raw);
      return {
      id: row.source_id,
      listing_id: row.venue_id,
      source_type: row.source_type.trim(),
      url: row.url.trim(),
      fields_supported: blank(row.fields_supported),
      date_checked: day(row.date_checked, row.source_id),
    };
    },
    (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );

  const seen = (rows, key) => {
    const ids = new Set();
    for (const row of rows) {
      if (ids.has(row[key])) throw new Error(`Duplicate ${key} ${row[key]}`);
      ids.add(row[key]);
    }
  };
  seen(organizations, "id");
  seen(listings, "id");
  seen(spacesDeduped, "id");
  seen(sources, "id");
  const imageKeys = new Set();
  const uniqueImages = [];
  for (const image of images) {
    const key = `${image.listing_id}\0${image.image_url}\0${image.source_page_url}`;
    if (!image.image_url || !image.source_page_url)
      throw new Error(`Image for ${image.listing_id} is missing a URL`);
    if (imageKeys.has(key)) continue;
    imageKeys.add(key);
    uniqueImages.push(image);
  }
  images.length = 0;
  images.push(...uniqueImages);
  const slugs = new Set();
  for (const listing of listings) {
    if (slugs.has(listing.slug)) throw new Error(`Duplicate slug ${listing.slug}`);
    slugs.add(listing.slug);
  }

  return { organizations, listings, spaces: spacesDeduped, images, sources };
}

export function groupBy(rows, key) {
  const grouped = new Map();
  for (const row of rows) {
    const id = row[key];
    const list = grouped.get(id);
    if (list) list.push(row);
    else grouped.set(id, [row]);
  }
  return grouped;
}
