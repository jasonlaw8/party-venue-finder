import fs from "node:fs";
import path from "node:path";
import { publicSpaces } from "./clean.mjs";
import { hasTypedPrice } from "./prices.mjs";
import { namedSpaces, spaceCapacity } from "./seo.mjs";

export const MIN_INDEXABLE_HUB_VENUES = 3;

export function defaultAllowlistPath(root) {
  return path.join(root, "data/gsc-impression-allowlist.txt");
}

export function loadImpressionAllowlist(file) {
  const paths = [];
  const seen = new Set();
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const urlPath = line.startsWith("/") ? line : `/${line}`;
    if (seen.has(urlPath)) continue;
    seen.add(urlPath);
    paths.push(urlPath);
  }
  const venueIds = new Set();
  for (const urlPath of paths) {
    const match = urlPath.match(/^\/venues\/([a-z]{3}-\d{4})$/);
    if (match) venueIds.add(match[1]);
  }
  return { paths, pathSet: seen, venueIds };
}

export function namedVenueSiteRoomsWithCapacity(spaces = []) {
  return namedSpaces(publicSpaces(spaces)).filter(
    (space) => space.source_type === "venue_site" && spaceCapacity(space) != null,
  );
}

export function venueOwnedPhotos(images = []) {
  return images.filter((image) => String(image?.image_url || "").startsWith("https://"));
}

export function venueRichBlocks(listing, extras = {}) {
  const spaces = extras.spaces || [];
  const images = extras.images || [];
  const packages = extras.packages || [];
  const hourlyRates = extras.hourlyRates || [];
  const outsideFoodRules = extras.outsideFoodRules || [];
  const namedRooms = namedVenueSiteRoomsWithCapacity(spaces).length > 0;
  const typedPrice = hasTypedPrice(listing);
  const birthdayPackages = packages.length > 0;
  const hourly = hourlyRates.length > 0;
  const outsideFood = outsideFoodRules.length > 0;
  const seatedOrStanding =
    listing.max_seated_capacity != null || listing.max_standing_capacity != null;
  const capacityAndPhoto = seatedOrStanding && venueOwnedPhotos(images).length > 0;
  return {
    namedRooms,
    typedPrice,
    birthdayPackages,
    hourly,
    outsideFood,
    capacityAndPhoto,
  };
}

export function isRichVenue(listing, extras = {}) {
  const blocks = venueRichBlocks(listing, extras);
  return (
    blocks.namedRooms ||
    blocks.typedPrice ||
    blocks.birthdayPackages ||
    blocks.hourly ||
    blocks.outsideFood ||
    blocks.capacityAndPhoto
  );
}

export function richVenueIdSet(listings, extrasById) {
  const ids = new Set();
  for (const listing of listings) {
    if (isRichVenue(listing, extrasById(listing.id))) ids.add(listing.id);
  }
  return ids;
}

export function orderIndexableFirst(venues, isIndexable) {
  const first = [];
  const rest = [];
  for (const venue of venues) {
    if (isIndexable(venue)) first.push(venue);
    else rest.push(venue);
  }
  return [...first, ...rest];
}
