import { METROS } from "./format.mjs";

const METRO_ALIASES = {
  portland: ["portland"],
  bay_area: ["bay area", "san francisco"],
  seattle: ["seattle"],
  los_angeles: ["los angeles"],
  san_diego: ["san diego"],
  sacramento: ["sacramento"],
  new_york: ["new york", "new york city", "nyc", "manhattan"],
  chicago: ["chicago"],
  austin: ["austin"],
  miami: ["miami"],
  dallas_fort_worth: ["dallas", "fort worth", "dallas fort worth"],
  denver: ["denver"],
  nashville: ["nashville"],
  boston: ["boston"],
  atlanta: ["atlanta"],
  phoenix: ["phoenix"],
  washington_dc: ["washington dc", "district of columbia"],
  philadelphia: ["philadelphia"],
  houston: ["houston"],
  las_vegas: ["las vegas"],
  new_orleans: ["new orleans"],
  minneapolis: ["minneapolis", "st paul", "saint paul"],
  charlotte: ["charlotte"],
  tampa: ["tampa"],
  orlando: ["orlando"],
  san_antonio: ["san antonio"],
};

const CITY_ALIASES = {
  "new york": ["new york", "new york city", "nyc", "manhattan"],
  washington: ["washington", "washington dc"],
  "st paul": ["st paul", "saint paul"],
  "saint paul": ["st paul", "saint paul"],
  "fort worth": ["fort worth"],
};

// City names that are also ordinary words. Count them only as a full path segment.
const AMBIGUOUS_CITIES = new Set([
  "spring",
  "orange",
  "mobile",
  "surprise",
  "commerce",
  "industry",
  "independence",
  "liberty",
  "franklin",
  "clinton",
  "madison",
  "jackson",
  "salem",
  "troy",
  "athens",
  "devon",
  "bristol",
  "holland",
  "paris",
  "rome",
  "florence",
  "victoria",
  "aurora",
  "hudson",
  "warren",
  "clinton",
  "marion",
  "oxford",
  "milton",
  "kent",
  "golden",
  "davidson",
  "magnolia",
  "brandon",
  "davis",
  "jordan",
  "clover",
  "henderson",
  "wayne",
  "riverside",
  "georgetown",
  "washington",
]);

const STATE_NAMES = {
  AL: "alabama",
  AK: "alaska",
  AZ: "arizona",
  AR: "arkansas",
  CA: "california",
  CO: "colorado",
  CT: "connecticut",
  DE: "delaware",
  DC: "washington",
  FL: "florida",
  GA: "georgia",
  HI: "hawaii",
  ID: "idaho",
  IL: "illinois",
  IN: "indiana",
  IA: "iowa",
  KS: "kansas",
  KY: "kentucky",
  LA: "louisiana",
  ME: "maine",
  MD: "maryland",
  MA: "massachusetts",
  MI: "michigan",
  MN: "minnesota",
  MS: "mississippi",
  MO: "missouri",
  MT: "montana",
  NE: "nebraska",
  NV: "nevada",
  NH: "new hampshire",
  NJ: "new jersey",
  NM: "new mexico",
  NY: "new york",
  NC: "north carolina",
  ND: "north dakota",
  OH: "ohio",
  OK: "oklahoma",
  OR: "oregon",
  PA: "pennsylvania",
  RI: "rhode island",
  SC: "south carolina",
  SD: "south dakota",
  TN: "tennessee",
  TX: "texas",
  UT: "utah",
  VT: "vermont",
  VA: "virginia",
  WA: "washington",
  WV: "west virginia",
  WI: "wisconsin",
  WY: "wyoming",
};

const EXTRA_CITIES = [
  "toronto",
  "vancouver",
  "montreal",
  "naples",
  "greenville",
  "doral",
  "columbus",
  "baltimore",
  "detroit",
  "jacksonville",
  "memphis",
];

function normalizePlace(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\bst\b/g, "saint")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pathParts(url) {
  try {
    const parsed = new URL(url);
    const pathname = decodeURIComponent(parsed.pathname || "");
    const segments = pathname
      .split("/")
      .map((part) => normalizePlace(part.replace(/\.[a-z0-9]{2,5}$/i, "")))
      .filter(Boolean);
    const tokens = normalizePlace(pathname.replace(/\.[a-z0-9]{2,5}$/i, ""));
    return { segments, tokens };
  } catch {
    const tokens = normalizePlace(url);
    return { segments: tokens ? [tokens] : [], tokens };
  }
}

function aliasesForCity(city) {
  const key = normalizePlace(city);
  return CITY_ALIASES[key] || [key];
}

function metroPlaces(metro, citiesByMetro) {
  const names = new Set((METRO_ALIASES[metro] || []).map(normalizePlace));
  const metroLabel = METROS.find((row) => row[0] === metro)?.[1];
  if (metroLabel) names.add(normalizePlace(metroLabel));
  for (const city of citiesByMetro.get(metro) || []) {
    for (const alias of aliasesForCity(city)) names.add(alias);
  }
  return names;
}

function venueLocalPlaces(listing) {
  const names = new Set();
  for (const alias of aliasesForCity(listing.city)) names.add(alias);
  if (listing.neighborhood) names.add(normalizePlace(listing.neighborhood));
  return names;
}

function containsPlace(text, place) {
  if (!text || !place) return false;
  return new RegExp(`(?:^|\\s)${place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s|$)`).test(` ${text} `);
}

export function buildCityIndex(listings = []) {
  const citiesByMetro = new Map();
  const allCities = new Set(EXTRA_CITIES.map(normalizePlace));
  for (const listing of listings) {
    if (!citiesByMetro.has(listing.metro)) citiesByMetro.set(listing.metro, new Set());
    citiesByMetro.get(listing.metro).add(listing.city);
    if (listing.neighborhood) citiesByMetro.get(listing.metro).add(listing.neighborhood);
    allCities.add(normalizePlace(listing.city));
    for (const alias of aliasesForCity(listing.city)) allCities.add(alias);
  }
  for (const aliases of Object.values(METRO_ALIASES)) {
    for (const alias of aliases) allCities.add(normalizePlace(alias));
  }
  return { citiesByMetro, allCities: [...allCities].sort((a, b) => b.length - a.length) };
}

export function urlNamesDifferentCity(url, listing, index) {
  if (!url || !listing) return "";
  const { segments, tokens } = pathParts(url);
  if (!tokens) return "";
  const local = venueLocalPlaces(listing);
  const metro = metroPlaces(listing.metro, index.citiesByMetro);
  const venueName = normalizePlace(listing.name);
  const stateName = STATE_NAMES[listing.region_code] || STATE_NAMES[listing.state] || "";
  for (const city of index.allCities) {
    if (city.length < 5 && city !== "miami") continue;
    const segmentHit = segments.some((segment) => segment === city || containsPlace(segment, city));
    const tokenHit = containsPlace(tokens, city);
    if (!segmentHit && !tokenHit) continue;
    if (AMBIGUOUS_CITIES.has(city) && !segments.includes(city)) continue;
    if (stateName && (city === stateName || stateName.endsWith(` ${city}`) || stateName.startsWith(`${city} `))) continue;
    if ([...local].some((place) => place === city || containsPlace(place, city))) continue;
    if (metro.has(city)) continue;
    if ([...metro, ...local].some((place) => place !== city && containsPlace(place, city))) continue;
    if (containsPlace(venueName, city)) continue;
    return city;
  }
  return "";
}

function publishedSpaceName(space) {
  if (!space?.name) return "";
  if (space.name_published === false) return "";
  const name = String(space.name).trim();
  if (!name || name === "(name not published)" || name === "Room name not published") return "";
  return name;
}

function websiteDomain(url) {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

function venueStateCode(listing) {
  return String(listing.region_code || listing.state || "").toUpperCase();
}

function roomNameStateMarker(name, listing) {
  const raw = String(name || "");
  const venueState = venueStateCode(listing);
  const abbr = raw.match(/,\s*([A-Za-z]{2})\b/);
  if (abbr) {
    const code = abbr[1].toUpperCase();
    if (STATE_NAMES[code] && code !== venueState) return code.toLowerCase();
  }
  const normalized = normalizePlace(raw);
  const venueStateName = STATE_NAMES[venueState] || "";
  for (const [code, stateName] of Object.entries(STATE_NAMES)) {
    if (!stateName || code === venueState) continue;
    if (venueStateName && (stateName === venueStateName || venueStateName.includes(stateName))) continue;
    if (containsPlace(normalized, stateName)) return stateName;
  }
  return "";
}

export function roomNameNamesDifferentPlace(name, listing, index) {
  const published = publishedSpaceName({ name, name_published: true });
  if (!published || !listing) return "";
  const normalized = normalizePlace(published);
  if (!normalized) return "";
  const local = venueLocalPlaces(listing);
  const venueName = normalizePlace(listing.name);
  const stateHit = roomNameStateMarker(published, listing);
  for (const city of index.allCities) {
    if (city.length < 5 && city !== "miami") continue;
    if (!containsPlace(normalized, city)) continue;
    if (AMBIGUOUS_CITIES.has(city) && !stateHit && !new RegExp(`(?:^|\\s)${city}\\s+[a-z]{2}(?:\\s|$)`).test(normalized))
      continue;
    if ([...local].some((place) => place === city || containsPlace(place, city))) continue;
    if (containsPlace(venueName, city)) continue;
    return city;
  }
  return stateHit;
}

function siblingNamesByDomain(listings) {
  const byDomain = new Map();
  for (const listing of listings) {
    const domain = websiteDomain(listing.website_url);
    const name = normalizePlace(listing.name);
    if (!domain || !name) continue;
    if (!byDomain.has(domain)) byDomain.set(domain, []);
    byDomain.get(domain).push({ id: listing.id, name });
  }
  return byDomain;
}

export function roomNameMatchesSiblingListing(space, listing, siblingsByDomain) {
  const published = publishedSpaceName(space);
  const domain = websiteDomain(listing?.website_url);
  if (!published || !domain) return "";
  const roomName = normalizePlace(published);
  for (const sibling of siblingsByDomain.get(domain) || []) {
    if (sibling.id === listing.id) continue;
    if (sibling.name && sibling.name === roomName) return sibling.name;
  }
  return "";
}

export function exampleBlockedSpaceIds(listings = [], spaces = []) {
  const blocked = new Set();
  for (const warning of wrongCityWarnings({ listings, spaces, images: [] })) {
    if (!warning.space_id) continue;
    if (warning.kind === "room" || warning.kind === "room_name" || warning.kind === "sibling_name") {
      blocked.add(warning.space_id);
    }
  }
  return blocked;
}

export function wrongCityWarnings({ listings = [], spaces = [], images = [] } = {}) {
  const index = buildCityIndex(listings);
  const listingById = new Map(listings.map((row) => [row.id, row]));
  const siblingsByDomain = siblingNamesByDomain(listings);
  const warnings = [];
  const seen = new Set();
  const push = (kind, listing, url, city, spaceId = "") => {
    const key = `${kind}\0${listing.id}\0${spaceId}\0${url}\0${city}`;
    if (seen.has(key)) return;
    seen.add(key);
    warnings.push({
      kind,
      listing_id: listing.id,
      space_id: spaceId,
      venue: listing.name,
      city: listing.city,
      metro: listing.metro,
      named_city: city,
      url,
    });
  };
  for (const listing of listings) {
    if (!listing.events_page_url) continue;
    const city = urlNamesDifferentCity(listing.events_page_url, listing, index);
    if (city) push("events_page", listing, listing.events_page_url, city);
  }
  for (const space of spaces) {
    const listing = listingById.get(space.listing_id);
    if (!listing) continue;
    if (space.source_url) {
      const city = urlNamesDifferentCity(space.source_url, listing, index);
      if (city) push("room", listing, space.source_url, city, space.id || "");
    }
    const roomName = publishedSpaceName(space);
    if (!roomName) continue;
    const namedPlace = roomNameNamesDifferentPlace(roomName, listing, index);
    if (namedPlace) push("room_name", listing, roomName, namedPlace, space.id || "");
    const sibling = roomNameMatchesSiblingListing(space, listing, siblingsByDomain);
    if (sibling) push("sibling_name", listing, roomName, sibling, space.id || "");
  }
  for (const image of images) {
    const listing = listingById.get(image.listing_id);
    if (!listing) continue;
    for (const url of [image.source_page_url, image.image_url]) {
      if (!url) continue;
      const city = urlNamesDifferentCity(url, listing, index);
      if (city) {
        push("photo", listing, url, city);
        break;
      }
    }
  }
  warnings.sort(
    (a, b) =>
      a.listing_id.localeCompare(b.listing_id) ||
      a.kind.localeCompare(b.kind) ||
      String(a.space_id || "").localeCompare(String(b.space_id || "")) ||
      a.url.localeCompare(b.url),
  );
  return warnings;
}
