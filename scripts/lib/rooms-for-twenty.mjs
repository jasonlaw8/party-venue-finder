import { publicSpaces } from "./clean.mjs";
import { METROS, metroSlug } from "./format.mjs";
import {
  MIN_VENUES_FOR_RANGE,
  priceBrandKey,
  summarizeTyped,
  venueTypeValue,
} from "./prices.mjs";
import { isThinListing } from "./seo.mjs";
import { exampleBlockedSpaceIds } from "./wrong-city.mjs";

export const ROOM_FOR_TWENTY_MIN = 16;
export const ROOM_FOR_TWENTY_MAX = 30;
export const MIN_ROOMS_FOR_MEDIAN = 5;
export const EXAMPLES_PER_METRO = 3;

export function publishedRoomName(space) {
  return (
    space?.name_published &&
    space.name &&
    space.name !== "(name not published)" &&
    space.name !== "Room name not published"
  );
}

export function percentile(nums, p) {
  const sorted = [...nums].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] * (hi - idx) + sorted[hi] * (idx - lo);
}

export function qualifyRoomForTwenty(space) {
  if (!space || space.source_type !== "venue_site" || !publishedRoomName(space)) return null;
  if (space.seated_capacity != null) {
    if (space.seated_capacity >= ROOM_FOR_TWENTY_MIN && space.seated_capacity <= ROOM_FOR_TWENTY_MAX) {
      return { kind: "seated", capacity: space.seated_capacity };
    }
    return null;
  }
  if (
    space.max_capacity != null &&
    space.max_capacity >= ROOM_FOR_TWENTY_MIN &&
    space.max_capacity <= ROOM_FOR_TWENTY_MAX
  ) {
    return { kind: "max", capacity: space.max_capacity };
  }
  return null;
}

function listingIsThin(listing, extras, spacesByListing, imageCounts) {
  const thin = extras.thin;
  if (thin instanceof Set) return thin.has(listing.id);
  if (!Array.isArray(listing.occasion_tags)) return false;
  const listingSpaces = spacesByListing.get(listing.id) || [];
  return isThinListing(listing, {
    spaces: publicSpaces(listingSpaces).length,
    images: imageCounts.get(listing.id) || 0,
  });
}

let blockedCacheSpaces = null;
let blockedCache = null;

function blockedExampleIds(listings, spaces) {
  if (blockedCache && blockedCacheSpaces === spaces) return blockedCache;
  blockedCache = exampleBlockedSpaceIds(listings, spaces);
  blockedCacheSpaces = spaces;
  return blockedCache;
}

function groupSpaces(spaces = []) {
  const grouped = new Map();
  for (const space of spaces) {
    const id = space.listing_id;
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id).push(space);
  }
  return grouped;
}

function brandCountForMinimum(venues) {
  const brands = new Set();
  for (const venue of venues) {
    if (venueTypeValue(venue, "food_beverage_minimum") == null) continue;
    brands.add(priceBrandKey(venue));
  }
  return brands.size;
}

function medianOrNull(values, minN) {
  if (values.length < minN) return { n: values.length, median: null, enough: false };
  return { n: values.length, median: percentile(values, 0.5), enough: true };
}

function formatDay(iso) {
  if (!iso) return "";
  const [year, month, day] = String(iso).split("-");
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const monthName = months[Number(month) - 1];
  if (!year || !monthName || !day) return iso;
  return `${Number(day)} ${monthName} ${year}`;
}

export function roomsForTwenty(listings, spaces = []) {
  const listingById = new Map(listings.map((row) => [row.id, row]));
  const rooms = [];
  for (const space of publicSpaces(spaces)) {
    const qualified = qualifyRoomForTwenty(space);
    if (!qualified) continue;
    const listing = listingById.get(space.listing_id);
    if (!listing) continue;
    rooms.push({
      space,
      listing,
      kind: qualified.kind,
      capacity: qualified.capacity,
      seated: space.seated_capacity,
      standing: space.standing_capacity,
      max: space.max_capacity,
    });
  }
  rooms.sort(
    (a, b) =>
      a.listing.metro.localeCompare(b.listing.metro) ||
      a.listing.id.localeCompare(b.listing.id) ||
      a.space.id.localeCompare(b.space.id),
  );
  return rooms;
}

export function roomsForTwentyStats(listings, spaces = [], extras = {}) {
  const rooms = roomsForTwenty(listings, spaces);
  const listingById = new Map(listings.map((row) => [row.id, row]));
  const spacesByListing = groupSpaces(spaces);
  const imageCounts = extras.imageCounts || new Map();
  const blocked = blockedExampleIds(listings, spaces);
  const qualifyingVenues = [...new Set(rooms.map((row) => row.listing.id))].map((id) => listingById.get(id));
  const seatedRooms = rooms.filter((row) => row.kind === "seated");
  const maxRooms = rooms.filter((row) => row.kind === "max");
  const standingRooms = rooms.filter((row) => row.standing != null);
  const bothRooms = rooms.filter((row) => row.seated != null && row.standing != null);
  const seatedOnlyStanding = seatedRooms.filter((row) => row.standing != null);
  const dates = rooms.map((row) => row.space.date_checked).filter(Boolean).sort();
  const dataDateIso = dates.at(-1) || "";

  const metros = METROS.map(([id, label, slug]) => {
    const metroRooms = rooms.filter((row) => row.listing.metro === id);
    const metroVenues = [...new Set(metroRooms.map((row) => row.listing.id))].map((venueId) =>
      listingById.get(venueId),
    );
    const seatedValues = metroRooms.filter((row) => row.seated != null).map((row) => row.seated);
    const standingValues = metroRooms.filter((row) => row.standing != null).map((row) => row.standing);
    const qualifyingMinimum = summarizeTyped(metroVenues, "food_beverage_minimum");
    const metroVenuesAll = listings.filter((row) => row.metro === id);
    const metroMinimum = summarizeTyped(metroVenuesAll, "food_beverage_minimum");
    return {
      id,
      label,
      slug,
      path: `/metros/${slug || metroSlug(id)}`,
      rooms: metroRooms.length,
      venues: metroVenues.length,
      seated: medianOrNull(seatedValues, MIN_ROOMS_FOR_MEDIAN),
      standing: medianOrNull(standingValues, MIN_ROOMS_FOR_MEDIAN),
      qualifyingMinimum: {
        n: qualifyingMinimum.n || brandCountForMinimum(metroVenues),
        range: Boolean(qualifyingMinimum.range),
        median: qualifyingMinimum.range ? qualifyingMinimum.median : null,
      },
      metroMinimum: {
        n: metroMinimum.n || brandCountForMinimum(metroVenuesAll),
        range: Boolean(metroMinimum.range),
        median: metroMinimum.range ? metroMinimum.median : null,
      },
    };
  });

  const examplesByMetro = [];
  for (const metro of metros) {
    if (!metro.rooms) continue;
    const picked = [];
    const usedVenues = new Set();
    const candidates = rooms.filter((row) => row.listing.metro === metro.id);
    const ranked = [
      ...candidates.filter((row) => row.kind === "seated"),
      ...candidates.filter((row) => row.kind === "max"),
    ];
    for (const row of ranked) {
      if (picked.length >= EXAMPLES_PER_METRO) break;
      if (usedVenues.has(row.listing.id)) continue;
      if (blocked.has(row.space.id)) continue;
      if (listingIsThin(row.listing, extras, spacesByListing, imageCounts)) continue;
      picked.push(row);
      usedVenues.add(row.listing.id);
    }
    examplesByMetro.push({ ...metro, examples: picked });
  }

  const qualifyingMinimum = summarizeTyped(qualifyingVenues, "food_beverage_minimum");
  const seatedOnlyVenues = [...new Set(seatedRooms.map((row) => row.listing.id))].map((id) =>
    listingById.get(id),
  );

  return {
    rooms: rooms.length,
    venues: qualifyingVenues.length,
    seatedRooms: seatedRooms.length,
    maxRooms: maxRooms.length,
    medianSeated: percentile(
      seatedRooms.map((row) => row.seated),
      0.5,
    ),
    standingRooms: standingRooms.length,
    medianStanding: percentile(
      standingRooms.map((row) => row.standing),
      0.5,
    ),
    bothRooms: bothRooms.length,
    bothVenues: new Set(bothRooms.map((row) => row.listing.id)).size,
    medianBothSeated: percentile(
      bothRooms.map((row) => row.seated),
      0.5,
    ),
    medianBothStanding: percentile(
      bothRooms.map((row) => row.standing),
      0.5,
    ),
    seatedOnlyRooms: seatedRooms.length,
    seatedOnlyVenues: seatedOnlyVenues.length,
    seatedOnlyStandingRooms: seatedOnlyStanding.length,
    medianSeatedOnlyStanding: percentile(
      seatedOnlyStanding.map((row) => row.standing),
      0.5,
    ),
    seatedOnlyMinimumBrands: brandCountForMinimum(seatedOnlyVenues),
    qualifyingMinimum: {
      n: qualifyingMinimum.n || brandCountForMinimum(qualifyingVenues),
      range: Boolean(qualifyingMinimum.range),
      median: qualifyingMinimum.range ? qualifyingMinimum.median : null,
      q1: qualifyingMinimum.range ? qualifyingMinimum.q1 : null,
      q3: qualifyingMinimum.range ? qualifyingMinimum.q3 : null,
    },
    metros,
    metrosWithRooms: metros.filter((row) => row.rooms > 0).length,
    metrosWithQualifyingMinimum: metros.filter((row) => row.qualifyingMinimum.range).length,
    metrosWithMetroMinimum: metros.filter((row) => row.metroMinimum.range),
    examplesByMetro,
    dataDateIso,
    dataDate: formatDay(dataDateIso),
    minRoomsForMedian: MIN_ROOMS_FOR_MEDIAN,
    minBrandsForMinimum: MIN_VENUES_FOR_RANGE,
    roomMin: ROOM_FOR_TWENTY_MIN,
    roomMax: ROOM_FOR_TWENTY_MAX,
  };
}

export function formatCapacity(value) {
  if (value == null || !Number.isFinite(value)) return "";
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}
