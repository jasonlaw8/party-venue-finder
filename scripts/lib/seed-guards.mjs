import { PRODUCTION_SYNC_LISTING_IDS } from "./production-sync.mjs";

// Listings dropped or removed in the 24 December 2026 production corrections,
// plus four Los Angeles listings closed by 25 December 2026 and five listings
// suppressed in the evening production review later that day.
// Seed SQL keeps these ids suppressed so a later apply cannot republish them.
export const HIDDEN_LISTING_IDS = [
  "atl-0036",
  "atl-0081",
  "atl-0221",
  "aus-0206",
  "bna-0038",
  "bna-0237",
  "bos-0227",
  "chi-0091",
  "chi-0179",
  "clt-0070",
  "clt-0106",
  "dca-0036",
  "dca-0074",
  "dca-0227",
  "den-0046",
  "dfw-0037",
  "dfw-0142",
  "dfw-0208",
  "dfw-0216",
  "iah-0208",
  "iah-0230",
  "las-0068",
  "las-0234",
  "lax-0118",
  "lax-0143",
  "lax-0163",
  "lax-0287",
  "lax-0293",
  "lax-0305",
  "lax-0397",
  "lax-0404",
  "lax-0405",
  "lax-0433",
  "lax-0449",
  "lax-0645",
  "lax-0721",
  "lax-0932",
  "lax-0952",
  "lax-0976",
  "lax-1011",
  "lax-1029",
  "lax-1157",
  "lax-1225",
  "lax-1226",
  "lax-1243",
  "lax-1253",
  "lax-1427",
  "lax-1439",
  "lax-1447",
  "lax-1448",
  "lax-1462",
  "mco-0196",
  "mco-0205",
  "mco-0209",
  "msp-0019",
  "msp-0060",
  "msp-0103",
  "msy-0154",
  "nyc-0151",
  "nyc-0202",
  "nyc-0317",
  "pdx-0035",
  "pdx-0069",
  "pdx-0220",
  "pdx-0348",
  "pdx-0493",
  "pdx-0591",
  "pdx-0632",
  "pdx-0638",
  "pdx-0677",
  "phl-0102",
  "phl-0128",
  "sac-0049",
  "sac-0166",
  "sac-0292",
  "san-0003",
  "san-0197",
  "san-0602",
  "san-0612",
  "san-0626",
  "san-0651",
  "sea-0017",
  "sea-0042",
  "sea-0299",
  "sea-0320",
  "sea-0473",
  "sea-0481",
  "sea-0502",
  "sea-0526",
  "sea-0569",
  "sea-0607",
  "sea-0615",
  "sea-0816",
  "sea-0902",
  "sfo-0001",
  "sfo-0021",
  "sfo-0060",
  "sfo-0201",
  "sfo-0212",
  "sfo-0225",
  "sfo-0252",
  "sfo-0286",
  "sfo-0320",
  "sfo-0326",
  "sfo-0338",
  "sfo-0483",
  "sfo-0502",
  "sfo-0531",
  "sfo-0725",
  "sfo-0755",
  "sfo-0757",
  "sfo-0762",
  "sfo-0984",
  "sfo-0985",
  "sfo-0995",
  "sfo-1017",
  "sfo-1102",
  "sfo-1117",
  "sfo-1163",
  "sfo-1243",
  "sfo-1245",
  "sfo-1381",
  "sfo-1382",
  "sea-0585",
  "san-0269",
  "lax-0243",
  "san-0135",
  "sea-0717",
];

export const DELETED_SOURCE_IDS = [
  "src-lax-00862",
  "src-sac-01267",
  "src-aus-00126",
  "src-aus-00311",
  "src-bna-00423",
  "src-bos-00042",
  "src-dca-00010",
  "src-den-00131",
  "src-iah-00119",
  "src-iah-00294",
  "src-lax-02330",
  "src-lax-04534",
  "src-lax-05176",
  "src-mco-00111",
  "src-mia-00211",
  "src-nyc-00398",
  "src-pdx-00076",
  "src-phl-00054",
  "src-phl-00281",
  "src-phl-00396",
  "src-phl-00425",
  "src-sac-00194",
  "src-sac-00413",
  "src-sac-00417",
  "src-san-01173",
  "src-san-01174",
  "src-san-01442",
  "src-san-02481",
  "src-san-02748",
  "src-sea-02255",
  "src-sea-03049",
  "src-sfo-00192",
  "src-sfo-01014",
  "src-sfo-03939",
  "src-sfo-04678",
  "src-sfo-04679",
  "src-sfo-04749",
  "src-sfo-04883",
  "src-sac-01193",
  "src-san-01270",
  "src-sea-00376",
  "src-sea-00409",
  "src-sea-01432",
  "src-sea-01794",
  "src-sfo-00548",
  "src-sfo-01518",
  "src-sfo-01825",
  "src-nyc-00410",
  "src-aus-00010",
  "src-dfw-00149",
  "src-las-00314",
  "src-msy-00333",
  "src-mco-00084",
  "src-mco-00338",
  "src-lax-00959",
  "src-pdx-01276",
  "src-pdx-02500",
  "src-sfo-03022",
  "src-sfo-03386",
];

// Shared images kept in production after the 24 December correction.
// The Unsplash file is a stock photo on two unrelated sites. The Varsity
// header is reused by a sister Live Nation room 4.5 km away. Neither
// filename names the venue city, so they stay on this explicit allowlist
// rather than being deleted from the seed.
export const SHARED_IMAGE_ALLOWLIST = new Set([
  "images.unsplash.com/photo-1519225421980-715cb0215aed",
  "mavenprodcontent.blob.core.windows.net/media/lnspecialevents/venues/the%20varsity/varsityheader.jpg",
]);

const JUNK_IMAGE_NAME =
  /(?:^|[^a-z0-9])(?:logo|wordmark|placeholder|favicon|spacer|pixel)(?:[^a-z0-9]|$)/i;

export function unwrapImageUrl(url) {
  let current = String(url || "").trim();
  for (let i = 0; i < 3; i++) {
    try {
      const parsed = new URL(current);
      const inner = parsed.searchParams.get("url");
      if (inner && /^https?:\/\//i.test(inner)) {
        current = inner;
        continue;
      }
    } catch {
      break;
    }
    break;
  }
  return current;
}

export function imageFilename(url) {
  const raw = unwrapImageUrl(url);
  try {
    const path = new URL(raw).pathname;
    return decodeURIComponent(path.split("/").filter(Boolean).pop() || "");
  } catch {
    return raw.split("?")[0].split("/").pop() || "";
  }
}

export function isJunkImageFilename(url) {
  return JUNK_IMAGE_NAME.test(imageFilename(url));
}

export function normalizeImageKey(url) {
  const raw = unwrapImageUrl(url).replace(/:443(?=\/|$)/i, "");
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.replace(/\/$/, "");
    return `${host}${path}`.toLowerCase();
  } catch {
    return raw.split("?")[0].toLowerCase();
  }
}

function radians(value) {
  return (Number(value) * Math.PI) / 180;
}

export function distanceMeters(a, b) {
  if (a?.lat == null || a?.lng == null || b?.lat == null || b?.lng == null) return null;
  const lat1 = Number(a.lat);
  const lng1 = Number(a.lng);
  const lat2 = Number(b.lat);
  const lng2 = Number(b.lng);
  if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return null;
  const dLat = radians(lat2 - lat1);
  const dLng = radians(lng2 - lng1);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function normalizeStreet(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function websiteHost(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function normalizeWebsite(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const path = parsed.pathname.replace(/\/$/, "") || "";
    return `${host}${path}`.toLowerCase();
  } catch {
    return "";
  }
}

export function normalizePhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) return digits.slice(1);
  return digits;
}

function cityToken(city) {
  return String(city || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export function filenameNamesCity(url, city) {
  const token = cityToken(city);
  if (!token) return false;
  const hay = `${imageFilename(url)} ${normalizeImageKey(url)}`.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return hay.includes(token);
}

export function listingsShareImageTooFar(left, right) {
  const distance = distanceMeters(left, right);
  if (distance != null) return distance > 300;
  return normalizeStreet(left.address_line1) !== normalizeStreet(right.address_line1);
}

export function findSharedImageProblems(listings, images) {
  const byId = new Map(listings.map((row) => [row.id, row]));
  const groups = new Map();
  for (const image of images) {
    const key = normalizeImageKey(image.image_url);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(image);
  }
  const problems = [];
  for (const [key, rows] of groups) {
    const ids = [...new Set(rows.map((row) => row.listing_id))];
    if (ids.length < 2) continue;
    const members = ids.map((id) => byId.get(id)).filter(Boolean);
    let far = false;
    for (let i = 0; i < members.length && !far; i++) {
      for (let j = i + 1; j < members.length; j++) {
        if (listingsShareImageTooFar(members[i], members[j])) {
          far = true;
          break;
        }
      }
    }
    if (!far) continue;
    const cityNamed = members.every((listing) => filenameNamesCity(rows[0].image_url, listing.city));
    if (cityNamed || SHARED_IMAGE_ALLOWLIST.has(key)) continue;
    problems.push({
      key,
      ids,
      filename: imageFilename(rows[0].image_url),
    });
  }
  return problems.sort((a, b) => a.key.localeCompare(b.key));
}

function addDuplicateWarning(warnings, seen, left, right, why) {
  const ids = [left.id, right.id].sort();
  const key = `${ids[0]}\0${ids[1]}`;
  if (seen.has(key)) return;
  seen.add(key);
  warnings.push({ left: ids[0], right: ids[1], why });
}

function pairGroups(groups, listingsById, warnings, seen, whyForPair) {
  for (const ids of groups.values()) {
    if (ids.length < 2) continue;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const left = listingsById.get(ids[i]);
        const right = listingsById.get(ids[j]);
        const why = whyForPair(left, right);
        if (why) addDuplicateWarning(warnings, seen, left, right, why);
      }
    }
  }
}

export function findDuplicateListingWarnings(listings) {
  const warnings = [];
  const seen = new Set();
  const listingsById = new Map(listings.map((row) => [row.id, row]));
  const byStreetPhone = new Map();
  const byStreetHost = new Map();
  const byWebsite = new Map();
  for (const listing of listings) {
    const street = normalizeStreet(listing.address_line1);
    const phone = normalizePhone(listing.phone);
    const host = websiteHost(listing.website_url);
    const site = normalizeWebsite(listing.website_url);
    if (street && phone) {
      const key = `${street}\0${phone}`;
      if (!byStreetPhone.has(key)) byStreetPhone.set(key, []);
      byStreetPhone.get(key).push(listing.id);
    }
    if (street && host) {
      const key = `${street}\0${host}`;
      if (!byStreetHost.has(key)) byStreetHost.set(key, []);
      byStreetHost.get(key).push(listing.id);
    }
    if (site) {
      if (!byWebsite.has(site)) byWebsite.set(site, []);
      byWebsite.get(site).push(listing.id);
    }
  }
  pairGroups(byStreetPhone, listingsById, warnings, seen, () => "same street and phone");
  pairGroups(byStreetHost, listingsById, warnings, seen, () => "same street and website host");
  pairGroups(byWebsite, listingsById, warnings, seen, (left, right) => {
    const distance = distanceMeters(left, right);
    return distance != null && distance <= 100 ? "same website within 100 m" : "";
  });
  return warnings.sort((a, b) => `${a.left} ${a.right}`.localeCompare(`${b.left} ${b.right}`));
}

export function pinnedListingIds() {
  return PRODUCTION_SYNC_LISTING_IDS;
}
