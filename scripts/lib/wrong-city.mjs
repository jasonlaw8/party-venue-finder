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
  WA: "washington",
  OR: "oregon",
  CA: "california",
  NV: "nevada",
  AZ: "arizona",
  TX: "texas",
  NY: "new york",
  IL: "illinois",
  MA: "massachusetts",
  FL: "florida",
  GA: "georgia",
  CO: "colorado",
  TN: "tennessee",
  DC: "washington",
  PA: "pennsylvania",
  LA: "louisiana",
  MN: "minnesota",
  NC: "carolina",
  MD: "maryland",
  VA: "virginia",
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
    if (stateName && city === stateName) continue;
    if ([...local].some((place) => place === city || containsPlace(place, city))) continue;
    if (metro.has(city)) continue;
    if ([...metro, ...local].some((place) => place !== city && containsPlace(place, city))) continue;
    if (containsPlace(venueName, city)) continue;
    return city;
  }
  return "";
}

export function wrongCityWarnings({ listings = [], spaces = [], images = [] } = {}) {
  const index = buildCityIndex(listings);
  const listingById = new Map(listings.map((row) => [row.id, row]));
  const warnings = [];
  const seen = new Set();
  const push = (kind, listing, url, city) => {
    const key = `${kind}\0${listing.id}\0${url}\0${city}`;
    if (seen.has(key)) return;
    seen.add(key);
    warnings.push({
      kind,
      listing_id: listing.id,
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
    if (!listing || !space.source_url) continue;
    const city = urlNamesDifferentCity(space.source_url, listing, index);
    if (city) push("room", listing, space.source_url, city);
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
      a.url.localeCompare(b.url),
  );
  return warnings;
}
