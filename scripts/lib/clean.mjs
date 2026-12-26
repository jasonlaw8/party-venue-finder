import {
  PRODUCTION_SYNC_LISTING_FIELDS,
  PRODUCTION_SYNC_LISTING_IDS,
  PRODUCTION_SYNC_SPACE_FIELDS,
  PRODUCTION_SYNC_SPACE_IDS,
} from "./production-sync.mjs";

// Directory-competitor hosts. Booking tools the venue itself uses (Tripleseat, OpenTable) stay.
const COMPETITOR_HOSTS = [
  "eventective.com",
  "honeybook.com",
  "partyslate.com",
  "peerspace.com",
  "tagvenue.com",
  "yelp.com",
  "tripadvisor.com",
  "theknot.com",
  "weddingwire.com",
  "giggster.com",
  "splacer.com",
];

// https:// of these http image hosts did not return an image when sampled.
const DROP_HTTP_HOSTS = new Set([
  "duckfootev.com",
  "44.248.207.112",
  "template.c.foreupwebsites.com",
  "kukarshouseofpizza.com",
  "otpizza.net",
]);

const NAME_OVERRIDES = {
  "pdx-0266": "13th Moon Brouwerij",
  "sac-0106": "The Grounds",
};

function hostname(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function isCompetitorUrl(url) {
  const host = hostname(url);
  if (!host) return false;
  return COMPETITOR_HOSTS.some(
    (blocked) => host === blocked || host.endsWith(`.${blocked}`),
  );
}

function cleanFacing(url, website) {
  const value = (url || "").trim();
  if (!value) return "";
  if (!isCompetitorUrl(value)) return stripEventectiveTracking(value);
  if (website && !isCompetitorUrl(website)) return website;
  return "";
}

// Venue sites sometimes keep Eventective's campaign params. Drop utm_source=eventective
// and the utm_medium and utm_campaign that rode along with it.
export function stripEventectiveTracking(url) {
  const value = (url || "").trim();
  if (!value || !/eventective/i.test(value)) return value;
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return value;
  }
  if ((parsed.searchParams.get("utm_source") || "").toLowerCase() !== "eventective")
    return value;
  parsed.searchParams.delete("utm_source");
  parsed.searchParams.delete("utm_medium");
  parsed.searchParams.delete("utm_campaign");
  const next = parsed.toString();
  return next.endsWith("?") ? next.slice(0, -1) : next;
}

const EVENT_PATH_TOKENS = new Set([
  "event",
  "events",
  "rental",
  "rentals",
  "rent",
  "private",
  "banquet",
  "banquets",
  "conference",
  "party",
  "parties",
  "host",
  "catering",
  "wedding",
  "weddings",
  "meeting",
  "meetings",
  "venue",
  "venues",
]);

function pathSegments(url) {
  try {
    return decodeURIComponent(new URL(url).pathname)
      .split("/")
      .filter(Boolean)
      .map((segment) => segment.toLowerCase());
  } catch {
    return [];
  }
}

function segmentTokens(segment) {
  return String(segment || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function hasTokenSequence(tokens, sequence) {
  if (!sequence.length || tokens.length < sequence.length) return false;
  for (let i = 0; i <= tokens.length - sequence.length; i += 1) {
    if (sequence.every((token, offset) => tokens[i + offset] === token)) return true;
  }
  return false;
}

function segmentHasEventToken(segment) {
  return segmentTokens(segment).some((token) => EVENT_PATH_TOKENS.has(token));
}

function laterSegmentIsEventish(segments, index) {
  return segments.slice(index + 1).some((segment) => segmentHasEventToken(segment));
}

// Drop inquiry and events URLs whose path is a donation, privacy, membership,
// careers, or similar form. Match path segments and their hyphenated tokens,
// not bare substrings, so banquet pages and events-inquiry URLs stay.
// Also drop a few clearly wrong destinations: Eventbrite /e/ ticket pages,
// Linktree /blog posts, tee-times pages, /cart, /404, and WordPress
// /category/uncategorized. Generic /calendar, /events, /menu, and /blog URLs stay.
export function isNonEventContactUrl(url) {
  const value = String(url || "").trim();
  if (!value) return false;
  const host = hostname(value);
  const segments = pathSegments(value);
  if ((host === "eventbrite.com" || host.endsWith(".eventbrite.com")) && segments[0] === "e")
    return true;
  if (host === "linktr.ee" && segments.includes("blog")) return true;
  if (!segments.length) return false;
  for (let i = 0; i < segments.length - 2; i += 1) {
    if (
      segments[i] === "cdn-cgi" &&
      segments[i + 1] === "l" &&
      (segments[i + 2] === "email-protection" || segments[i + 2].startsWith("email-protection"))
    )
      return true;
  }
  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i];
    const tokens = segmentTokens(segment);
    const eventish = segmentHasEventToken(segment) || laterSegmentIsEventish(segments, i);
    if (
      tokens.includes("donation") ||
      tokens.includes("donations") ||
      hasTokenSequence(tokens, ["ticket", "donation"]) ||
      hasTokenSequence(tokens, ["ticket", "donations"])
    )
      return true;
    if (
      tokens.includes("privacy") ||
      segment === "privacyrightsrequest" ||
      hasTokenSequence(tokens, ["data", "subject"]) ||
      hasTokenSequence(tokens, ["data", "deletion"]) ||
      hasTokenSequence(tokens, ["privacy", "rights"])
    )
      return true;
    if (tokens.includes("prayer") || hasTokenSequence(tokens, ["prayer", "request"])) return true;
    if (tokens.includes("membership") || tokens.includes("memberships")) {
      if (
        tokens.includes("inquiry") ||
        tokens.includes("inquiries") ||
        tokens.includes("signup") ||
        hasTokenSequence(tokens, ["sign", "up"]) ||
        tokens.includes("form") ||
        !eventish
      )
        return true;
    }
    if (
      hasTokenSequence(tokens, ["media", "inquiry"]) ||
      hasTokenSequence(tokens, ["media", "inquiries"]) ||
      hasTokenSequence(tokens, ["press", "inquiry"]) ||
      hasTokenSequence(tokens, ["press", "inquiries"]) ||
      ((tokens.includes("media") || tokens.includes("press")) &&
        (tokens.includes("inquiry") || tokens.includes("inquiries")))
    )
      return true;
    if (
      (tokens.includes("media") || tokens.includes("press")) &&
      i === segments.length - 1 &&
      !eventish
    )
      return true;
    if (
      hasTokenSequence(tokens, ["public", "records"]) ||
      hasTokenSequence(tokens, ["public", "record"]) ||
      hasTokenSequence(tokens, ["public", "information"]) ||
      hasTokenSequence(tokens, ["records", "request"]) ||
      hasTokenSequence(tokens, ["record", "request"])
    )
      return true;
    if (hasTokenSequence(tokens, ["receipt", "request"]) || hasTokenSequence(tokens, ["receipt", "requests"]))
      return true;
    if (hasTokenSequence(tokens, ["keg", "request"]) || hasTokenSequence(tokens, ["keg", "requests"]))
      return true;
    if (
      tokens.includes("career") ||
      tokens.includes("careers") ||
      tokens.includes("employment") ||
      tokens.includes("jobs") ||
      segment === "contactemployment" ||
      segment === "contact-careers"
    )
      return true;
    if (
      tokens.includes("newsletter") ||
      tokens.includes("eclub") ||
      hasTokenSequence(tokens, ["e", "club"]) ||
      tokens.includes("subscribe")
    )
      return true;
    if (
      tokens.includes("franchise") &&
      (tokens.includes("inquiry") ||
        tokens.includes("inquiries") ||
        tokens.includes("contact") ||
        tokens.includes("form") ||
        i === segments.length - 1)
    )
      return true;
    if (hasTokenSequence(tokens, ["tee", "time"]) || hasTokenSequence(tokens, ["tee", "times"]))
      return true;
    if (segment === "cart" || segment === "404") return true;
    if (segment === "category" && segments[i + 1] === "uncategorized") return true;
  }
  return false;
}

export function cleanName(name, id = "") {
  if (NAME_OVERRIDES[id]) return NAME_OVERRIDES[id];
  let text = String(name || "").replace(/\s+/g, " ").trim();
  text = text.replace(/^@+\s*/, "");
  if (/Restaurant\s{2,}Bar/i.test(String(name || ""))) {
    text = text.replace(/\bRestaurant Bar\b/g, "Restaurant & Bar");
  }
  text = text.replace(/\(\s*21\s+Venue\s*\)/i, "(21+)");
  text = text.replace(
    /(?:,|\s)\s*(?:L\.L\.C\.?|LLC\.?|Inc\.?|Corp\.?|Corporation)\.?\s*$/i,
    "",
  );
  return text.replace(/\s+/g, " ").trim();
}

const AGE_MARKETING = [
  /how shawna manages/i,
  /\bbook your (?:party|event)\b/i,
  /\breserve now\b/i,
  /whether you.?re planning a birthday party/i,
  /\bsold-out\b/i,
];

function uniqueParts(text, separator) {
  const seen = new Set();
  const kept = [];
  for (const part of text.split(separator)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(trimmed);
  }
  return kept.join(separator === "||" ? " || " : " | ");
}

const COMPETITOR_WORD =
  "giggster|peerspace|eventective|partyslate|tagvenue|the\\s?knot|weddingwire|yelp|tripadvisor|honeybook|splacer";

// "book through Giggster/Peerspace" is a competitor handoff, not a venue fact.
export function stripCompetitorBooking(text) {
  if (!text) return "";
  const named = new RegExp(
    `please\\s+contact\\s+us\\s+directly\\s+or\\s+book\\s+through\\s+(?:${COMPETITOR_WORD})\\s+to\\s+begin\\s+planning\\s+your\\s+event\\.?`,
    "gi",
  );
  let out = String(text).replace(
    named,
    "please contact the venue directly to begin planning your event.",
  );
  const leftover = new RegExp(
    `\\b(?:or\\s+)?book\\s+through\\s+(?:${COMPETITOR_WORD})\\b[^.]*(?:\\.|$)`,
    "gi",
  );
  out = out.replace(leftover, (match) => {
    const end = match.trim().endsWith(".") ? "." : "";
    return `contact the venue directly${end}`;
  });
  return out.replace(/[ \t]{2,}/g, " ").replace(/\s+\./g, ".").trim();
}

const COMPETITOR_PRICE_LABEL =
  /\b(?:eventective|peerspace|giggster|tagvenue|splacer|partyslate)\s+listing(?:\s*:|\s+shows\b)/i;

export function isCompetitorLabelledSegment(text) {
  return COMPETITOR_PRICE_LABEL.test(String(text || ""));
}

export function rewriteProvenance(text) {
  if (!text) return "";
  let out = String(text)
    .replace(/\bEventective\b/gi, "")
    .replace(/\bA published listing shows\b/gi, "");
  out = stripCompetitorBooking(out);
  out = out.replace(/[ \t]{2,}/g, " ").replace(/\s+\./g, ".").trim();
  out = out.replace(/(^|\|\|?)\s*:\s*/g, (_, sep) => (sep ? `${sep} ` : ""));
  if (out.includes("||")) out = uniqueParts(out, "||");
  else if (out.includes("|")) out = uniqueParts(out, "|");
  return out.trim();
}

const AGE_SIGNAL =
  /\b(?:ages?|all ages|family[- ]friendly|kid[- ]friendly|child(?:ren)?|minors?|21\s*\+|18\s*\+|under\s+\d+|over\s+\d+)\b/i;
const AGE_OFFTOPIC =
  /\b(?:hiking|trails?|paraglid|comedy|drag queen|toys for kids|holiday season|mariners|rainiers|gardens?|urban oasis)\b/i;

const ACCESS_VOCAB =
  /\b(?:accessib(?:le|ility)|wheelchair|ada|elevator|lift|ramp|disabilit(?:y|ies)|disabled|handicap(?:ped)?|mobility|step[- ]free|hearing|braille|asl|sign language|service animals?)\b/i;

export function cleanAccessibilityNotes(text) {
  if (!text) return "";
  const kept = [];
  const seen = new Set();
  for (const part of String(text).split(/\s*\|\s*/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (/ADA\/ACA/i.test(trimmed)) continue;
    if (!ACCESS_VOCAB.test(trimmed)) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(trimmed);
  }
  return kept.join(" | ");
}

export function cleanAgeText(text) {
  if (!text) return "";
  const seen = new Set();
  const kept = [];
  for (const part of String(text).split(/\s*\|\s*/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (AGE_MARKETING.some((pattern) => pattern.test(trimmed))) continue;
    if (AGE_OFFTOPIC.test(trimmed) && !/\b(?:21\s*\+|18\s*\+|all ages)\b/i.test(trimmed)) continue;
    if (!AGE_SIGNAL.test(trimmed) && trimmed.length > 40) continue;
    kept.push(trimmed);
  }
  return kept.join(" | ");
}

const PRICE_SIGNAL =
  /\$\s?\d|\d+\s?\$|\b(?:minimum|deposit|rental|per person|per guest|prix[- ]fixe|room fee|hourly|package|spend)\b/i;
const PRICE_OFFTOPIC =
  /\b(?:paraglid|free flight|tandem|comedy|drag queen|hiking|trails?|cookie|subscribe|sign up|follow us|add to cart|hero gallery)\b/i;

export function cleanPricingText(text) {
  const rawParts = String(text || "")
    .split("||")
    .map((part) => part.trim())
    .filter((part) => part && !isCompetitorLabelledSegment(part));
  const cleaned = rewriteProvenance(rawParts.join(" || "));
  if (!cleaned) return "";
  const kept = [];
  const seen = new Set();
  for (const part of cleaned.split("||")) {
    const line = part.trim();
    if (!line) continue;
    if (isCompetitorLabelledSegment(line)) continue;
    if (PRICE_OFFTOPIC.test(line)) continue;
    if (!PRICE_SIGNAL.test(line)) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(line.replace(/\$(\d+(?:,\d{3})*(?:\.\d{1,2})?)-\$\1/g, "$$$1"));
  }
  return kept.join(" || ");
}

export function cleanVenueRow(row) {
  const next = { ...row };
  const website = isCompetitorUrl(row.website_url)
    ? ""
    : stripEventectiveTracking((row.website_url || "").trim());
  next.website_url = website;
  for (const field of ["inquiry_url", "events_page_url", "gallery_url"]) {
    next[field] = cleanFacing(row[field], website);
  }
  for (const field of ["inquiry_url", "events_page_url"]) {
    if (isNonEventContactUrl(next[field])) next[field] = "";
  }
  next.one_line_summary = rewriteProvenance(row.one_line_summary)
    .replace(/\s*A published listing shows(?: max)? capacity [\d,]+\.?/gi, "")
    .replace(/\s*Event capacity listed around [\d,]+ guests\.?/gi, "")
    .trim();
  next.published_pricing_text = cleanPricingText(row.published_pricing_text);
  if (!next.published_pricing_text && next.one_line_summary) {
    next.one_line_summary = next.one_line_summary
      .replace(/\s*Published pricing or minimum info available\.?/i, "")
      .trim();
  }
  next.accessibility_notes = cleanAccessibilityNotes(rewriteProvenance(row.accessibility_notes));
  next.age_text = cleanAgeText(row.age_text);
  if (next.age_policy) {
    next.age_policy = String(next.age_policy).replace(/\s*\(see age_text\)/i, "").trim();
    if (!next.age_text && /see age_text/i.test(row.age_policy || "") && !next.age_policy)
      next.age_policy = "";
  }
  if (/^eventective$/i.test((next.organization_name || "").trim()))
    next.organization_name = "";
  // sfo-0010 keeps 500: the venue-owned events URL publishes a holiday party for 500.
  if (next.venue_id === "sfo-0010") {
    next.max_capacity_any = "500";
    next.one_line_summary =
      "Brewery/taproom in Alameda, CA. Venue's website publishes event capacity up to 500 guests.";
  }
  // lax-1187 figures came from a competitor listing saved as venue_site. Do not restore capacity.
  if (next.venue_id === "lax-1187") {
    next.one_line_summary =
      "Event space in a historic building in Pasadena, CA, on the second floor.";
    next.published_pricing_text = "";
    next.age_text = "";
    next.booking_software = "";
    next.accessibility_notes = "";
    next.inquiry_url = "";
    next.events_page_url = "";
    next.gallery_url = "";
    next.max_capacity_any = "";
    next.max_seated_capacity = "";
    next.max_standing_capacity = "";
    next.capacity_confidence = "";
    next.occasion_tags = "";
  }
  const emailHost = ((row.contact_email || "").split("@")[1] || "").toLowerCase();
  if (COMPETITOR_HOSTS.some((host) => emailHost === host || emailHost.endsWith(`.${host}`)))
    next.contact_email = "";
  const cleaned = cleanName(row.location_name, row.venue_id);
  if (cleaned && cleaned !== row.location_name) {
    next.location_name = cleaned;
    if (next.one_line_summary?.includes(row.location_name)) {
      next.one_line_summary = next.one_line_summary.replaceAll(row.location_name, cleaned);
    }
  } else {
    next.location_name = cleaned || row.location_name;
  }
  if (PRODUCTION_SYNC_LISTING_IDS.has(next.venue_id)) {
    for (const field of PRODUCTION_SYNC_LISTING_FIELDS) next[field] = row[field] ?? "";
  }
  return next;
}

export function cleanOrganizationRow(row) {
  const next = { ...row, name: cleanName(row.name, row.organization_id) };
  if (/^eventective$/i.test((next.name || "").trim())) next.name = "Unspecified operator";
  if (isCompetitorUrl(next.website_url) && hostname(next.website_url).endsWith("eventective.com"))
    next.website_url = "";
  return next;
}

function locationSlug(url) {
  const match = String(url || "").match(/\/location\/([^/?#]+)/i);
  return match ? match[1].toLowerCase() : "";
}

function placeToken(slug) {
  return slug.replace(/^lucky-strike-/, "").replace(/^bowlero-/, "");
}

function sharesToken(left, right) {
  const tokens = new Set(left.split("-").filter((part) => part.length > 3));
  return right.split("-").some((part) => tokens.has(part));
}

const DROP_SPACE_IDS = new Set(["sp-sfo-01959", "sp-lax-02239"]);
const COMPETITOR_ROOM =
  /\b(peerspace|giggster|eventective|partyslate|tagvenue|the\s?knot|weddingwire|yelp|tripadvisor|honeybook|splacer)\b/i;
const JUNK_ROOM_NAME =
  /playing hero gallery|press to pause|images slides|click here|free quote|virtual hero|^meta$|carousel slides|javascript|cookie settings|skip to content|^(favorite|get directions|make the room your own|learn more|read more)$/i;

export function isJunkRoomName(name) {
  return JUNK_ROOM_NAME.test(String(name || "").trim());
}

export function normalizeRoomName(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

// Exact navigation, capacity-chart, rate, and inquiry labels scraped as room names.
// Plausible rooms such as "Meeting Room 1", "Gallery Room", "Total Buyout",
// "Private Event Space", "The Gallery", and "Meeting Spaces" stay off this list.
const FILTERED_ROOM_NAMES = new Set(
  [
    "additional event spaces",
    "virtual tour",
    "gallery",
    "view capacities",
    "features",
    "floor plan",
    "request for proposal",
    "total rooms",
    "total meeting rooms",
    "rate",
    "amenities",
    "our history",
    "our event spaces",
    "our spaces",
    "capacity & format",
    "contact info",
    "book your stay",
    "event space faqs",
    "recommendations",
    "special features",
    "capacities",
    "hourly rate",
    "rates",
    "weekday rate",
    "weekend rate",
    "weekend rates",
    "room rental rates",
    "get directions",
    "directions",
    "opening hours",
    "dining hours",
    "contact us today!",
    "more information",
    "additional information",
    "additional services",
    "other locations",
    "flexible booking",
    "how booking works",
    "start tour",
    "take a virtual tour",
    "venue 360 tour",
    "a tour",
    "explore the spaces",
    "see the spaces",
    "check out our event spaces",
    "explore our spaces",
    "our spaces & versatility",
    "rooms & capacity",
    "spaces & capacities",
    "guest capacity",
    "venue capacity",
    "seating capacity",
    "capacity chart",
    "capacity charts",
    "room capacity",
    "maximum room capacity",
    "seating capacities",
    "banquet rooms & capacities",
    "location, size, & capacity",
    "room information",
    "room rental information",
    "venue information",
    "about the space",
    "information about the space",
    "party inquiry form",
    "private dining inquiry form",
    "submit your inquiry",
    "start your inquiry",
    "rental inquiry",
    "custom inquiry",
    "book an event",
    "book / inquire event",
    "book an event with us",
    "request space",
    "featured packages",
    "set menus",
    "party menus",
    "corporate events faq",
    "spaces",
    "dynamic event spaces",
    "versatile event spaces",
    "our events spaces",
    "our private event spaces",
    "our flexible spaces",
    "event spaces at a glance",
    "features & amenities",
    "venue features",
    "additional features",
    "key features",
    "room features",
    "amenities offered",
    "grounds & amenities",
    "space & amenities",
    "take a virtual tour of our event spaces",
    "watch a video showcasing our event spaces",
    "photos floor plan",
    "full gallery details",
    "additional helpful info",
    "group bookings",
    "collaborate",
    "featured on",
    "as featured in",
    "celebrate with us",
    "about you",
    "about your event",
    "what is the maximum capacity?",
    "good to know",
    "good to know.",
    "group size",
    "guests",
    "square footage",
    "know first",
    "weddings",
    "accommodations",
    "group dining",
    "venues in other cities",
    "beverage & bar service",
    "hourly rates",
    "private suites for vips",
    "shared cocktails",
    "signature specs",
    "please note",
    "get in touch",
    "hatchery faq",
    "private event faq – dedham",
    "loading component...",
    "please select",
    "please choose",
    "price it.",
    "price it in 30 seconds.",
    "your next favorite meal awaits.",
    "tell us about your night.",
    "request your party date.",
    "request your austin date.",
    "why choose us?",
    "why the gate?",
    "what's included?",
    "what's a growler?",
    "what's the capacity?",
    "what is the space like?",
    "what is the hatchery?",
    "what are your catering rules?",
    "what is the maximum capacity for full buyout events?",
    "what is the largest meeting space at hotel crescent court?",
    "what is the difference between a prix fixe and a full buyout?",
    "weddings? of course \"we do!\"",
    "ready to plan your event?",
    "planning an event?",
    "planning your next event?",
    "outgrown our space?",
    "how many people does the event space hold?",
    "how many guests does the event space hold?",
    "how many guests can brazos hall accommodate?",
    "how many guests are included?",
    "do you have a private room?",
    "do you also rent a conference room for smaller meetings?",
    "celebrating with a bigger group?",
    "can i book a private space without renting the whole property?",
    "are dogs allowed on the patio?",
    "texas residents rate",
    "package pricing",
    "stage a pricing",
    "stage b pricing",
    "studio pricing",
    "daily rate",
    "hourly",
    "loyalty member rate",
    "weekday rate large group",
    "weekend rate large group",
    "mon-thu hourly rate",
    "fri-sun hourly rate",
    "2024 wedding rates",
    "event center rates",
    "centro updated pricing",
    "flexible pricing options",
    "special pricing package",
    "great hall pricing",
    "parking lot",
    "parking",
    "huge parking lot",
    "the parking lot",
    "parking structure",
    "ample parking",
    "parking lots",
    "parking lots and paved spaces",
    "parking & additional instructions",
    "parking lot ( 60+ spaces )",
    "paved & dirt parking lots",
  ].map(normalizeRoomName),
);

const PRICE_OR_PARKING_LINE =
  /^(?:.*\b)?(?:hourly(?:\s+rates?)?|daily rate|weekday rate|weekend rate|rental rates?|pricing|parking(?:\s+lots?)?|price it\.?)(?:\b.*)?$/i;

export function isPriceOrParkingLine(name) {
  const normalized = normalizeRoomName(name);
  if (!normalized || normalized === "(name not published)") return false;
  if (PRICE_OR_PARKING_LINE.test(normalized)) return true;
  return /\b(?:parking|hourly rate|daily rate|weekday rate|weekend rate|rental rates?|pricing)\b/i.test(
    normalized,
  );
}

export function isFilteredRoomName(name) {
  const normalized = normalizeRoomName(name);
  if (FILTERED_ROOM_NAMES.has(normalized)) return true;
  if (normalized.endsWith("?")) return true;
  return isPriceOrParkingLine(name);
}

const KEEP_VENUE_SERVE =
  /\b(?:serve|serves|serving)\s+up\s+to\s+\d+|\breserved in combination\b|\bprivate events?\b/i;
const CATERING_RANGE =
  /(?:serves?|feeds?)\s+\d+\s*[-–—]\s*\d+\s*(?:people|guests|persons)?\b/i;
const CATERING_FEEDS = /\bfeeds?\s+\d+(?:\s*[-–—to]+\s*\d+)?\b/i;
const CATERING_TRAY =
  /\b(?:small|large|half|full|party[- ]size)?\s*trays?\b|\bplatters?\b|\bparty[- ]size\b/i;
const CATERING_PEOPLE =
  /(?:serves?|feeds?)\s+\d+|\(\s*\d+(?:\s*[-–—]\s*\d+)?\s*(?:people|guests)\s*\)/i;

export function isMbpsCapacityEvidence(text) {
  return /mbps/i.test(String(text || ""));
}

export function isCateringCapacityEvidence(text, name = "") {
  const blob = `${name || ""} ${text || ""}`.replace(/\s+/g, " ").trim();
  if (!blob) return false;
  if (KEEP_VENUE_SERVE.test(blob) && !CATERING_TRAY.test(blob) && !CATERING_FEEDS.test(blob))
    return false;
  if (CATERING_FEEDS.test(blob)) return true;
  if (CATERING_RANGE.test(blob) && !KEEP_VENUE_SERVE.test(blob)) return true;
  if (CATERING_TRAY.test(blob) && CATERING_PEOPLE.test(blob)) return true;
  if (/\btrays?\s+sized\s+for\b/i.test(blob)) return true;
  if (/serves?\s+\d+\s+(?:people|guests)\b/i.test(blob) && CATERING_TRAY.test(blob)) return true;
  return false;
}

export function isNonVenueCapacityEvidence(text, name = "") {
  return isMbpsCapacityEvidence(`${name || ""} ${text || ""}`) || isCateringCapacityEvidence(text, name);
}

const YEAR_CAPACITY_MIN = 1900;
const YEAR_CAPACITY_MAX = 2035;
const KEEP_YEAR_CAPACITY_IDS = new Set(["dfw-0180", "sp-dfw-00332"]);

const MACHINE_MADE_CAPACITY =
  /^(?:(?:seated|standing(?:\/reception)?)\s+up to\s+[\d,]+(?:\s*;\s*)?)+$/i;

const REAL_CAPACITY_WORDING =
  /\b(?:maximum capacity|max(?:imum)? occupancy|capacity|accommodat(?:e|es|ed|ing)|holds?|fits?|guests?|people|persons?|reception|banquet|attendees?)\b/i;

const FALSE_CAPACITY_UNIT =
  /\b(?:per\s+(?:golf\s+)?bay|per\s+(?:bowling\s+)?lane|per\s+table|people per (?:golf )?bay|bowlers? per lane|per[- ]room[- ]night|room[- ]nights?|bedroom occupancy|hotel occupancy|sleeps\s+\d+|minimum[- ]group|minimum group(?: size)?|reservation limit|membership size)\b/i;

const NON_GUEST_UNIT_AFTER =
  /^(?:mph|km\/h|kph|hours?|hrs?|minutes?|mins?|seconds?|secs?|sq\.?\s*f(?:t|eet)\.?|sqft|square\s+f(?:oo|ee)t|sq\.?\s*m(?:eters?)?|square\s+met(?:er|re)s?|acres?|miles?|kilometers?|kilometres?)\b/i;

const GUEST_UNIT_AFTER =
  /^(?:guests?|people|persons?|pax|attendees?|seated|standing|diners?)\b/i;

const OUTSIDE_FOOD_RULE = /\boutside food\b/i;

const TRUE_SMALL_ROOM =
  /\b(?:private dining(?: room)?|accommodat(?:e|es|ed|ing)|up to \d+\s+guests)\b/i;

export function isYearLikeCapacity(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= YEAR_CAPACITY_MIN && n <= YEAR_CAPACITY_MAX;
}

export function isMachineMadeCapacityEvidence(text) {
  return MACHINE_MADE_CAPACITY.test(String(text || "").replace(/\s+/g, " ").trim());
}

function capacityNumberTokens(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return [];
  return [...new Set([String(n), n.toLocaleString("en-US")])];
}

export function hasRealCapacityWording(text, value) {
  const blob = String(text || "").replace(/\s+/g, " ").trim();
  if (!blob) return false;
  if (isMachineMadeCapacityEvidence(blob)) return false;
  if (!REAL_CAPACITY_WORDING.test(blob)) return false;
  if (value == null || value === "") return true;
  return capacityNumberTokens(value).some((token) => blob.includes(token));
}

function capacityValues(values = []) {
  return values
    .map((value) => Number(String(value).replace(/,/g, "")))
    .filter((value) => Number.isFinite(value));
}

function thresholdMatchesCapacity(blob, values) {
  const caps = new Set(capacityValues(values));
  if (!caps.size) return false;
  const patterns = [
    /(\d[\d,]*)\s+or more/gi,
    /(\d[\d,]*)\+/g,
    /larger than\s+(\d[\d,]*)/gi,
  ];
  for (const pattern of patterns) {
    for (const match of blob.matchAll(pattern)) {
      const n = Number(match[1].replace(/,/g, ""));
      if (caps.has(n)) return true;
    }
  }
  return false;
}

export function capacityFollowedByNonGuestUnit(text, values = []) {
  const blob = String(text || "").replace(/\s+/g, " ").trim();
  if (!blob) return false;
  const caps = capacityValues(values);
  const numbers = caps.length
    ? caps
    : [...blob.matchAll(/\b(\d[\d,]*)\b/g)].map((match) => Number(match[1].replace(/,/g, "")));
  for (const cap of numbers) {
    if (!Number.isFinite(cap)) continue;
    const tokens = [...new Set([String(cap), cap.toLocaleString("en-US")])];
    let sawUnit = false;
    let sawGuests = false;
    for (const token of tokens) {
      const pattern = new RegExp(`(?:^|[^\\d,])${token.replace(".", "\\.")}(?![\\d,])`, "g");
      for (const match of blob.matchAll(pattern)) {
        const after = blob.slice(match.index + match[0].length).replace(/^[\s:.-]+/, "");
        if (GUEST_UNIT_AFTER.test(after)) sawGuests = true;
        if (NON_GUEST_UNIT_AFTER.test(after)) sawUnit = true;
      }
    }
    if (sawUnit && !sawGuests) return true;
  }
  return false;
}

export function isFalseCapacityEvidence(text, name = "", values = []) {
  const blob = `${name || ""} ${text || ""}`.replace(/\s+/g, " ").trim();
  if (!blob) return false;
  if (capacityFollowedByNonGuestUnit(blob, values)) return true;
  if (TRUE_SMALL_ROOM.test(blob) && /accommodat(?:e|es|ed|ing).{0,40}up to \d+\s+guests/i.test(blob))
    return false;
  if (FALSE_CAPACITY_UNIT.test(blob)) return true;
  if (OUTSIDE_FOOD_RULE.test(blob)) {
    const caps = capacityValues(values);
    if (!caps.length) return true;
    const foodLimit = [...blob.matchAll(/groups? of up to\s+(\d[\d,]*)/gi)].map((match) =>
      Number(match[1].replace(/,/g, "")),
    );
    if (caps.some((cap) => foodLimit.includes(cap)) && !/\baccommodate up to\b/i.test(blob)) return true;
  }
  if (!capacityValues(values).length) {
    return /\b(?:\d[\d,]*\s+or more|\d[\d,]*\+|larger than \d[\d,]*)\b/i.test(blob);
  }
  return thresholdMatchesCapacity(blob, values);
}

export function isUnprovenYearCapacity(value, evidence, id = "") {
  if (!isYearLikeCapacity(value)) return false;
  if (KEEP_YEAR_CAPACITY_IDS.has(id)) return false;
  if (isMachineMadeCapacityEvidence(evidence)) return true;
  return !hasRealCapacityWording(evidence, value);
}

export function shouldClearCapacityEvidence(text, name = "", values = [], id = "") {
  if (isNonVenueCapacityEvidence(text, name) || isFalseCapacityEvidence(text, name, values)) return true;
  return values.some((value) => isUnprovenYearCapacity(value, text, id));
}

// Three-digit US area codes only. A capacity that equals the venue phone area code
// is treated as a scrape error when the only evidence is machine-made text.
const MACHINE_AREA_CODE_PHRASE =
  /(?:(?:seated|standing(?:\/reception)?)\s+up to\s+[\d,]+|up to\s+[\d,]+\s+guests)/i;

export function phoneAreaCode(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (national.length !== 10) return "";
  const code = national.slice(0, 3);
  return /^[2-9]\d{2}$/.test(code) ? code : "";
}

export function capacityEqualsPhoneAreaCode(value, phone) {
  const code = phoneAreaCode(phone);
  if (!code || value == null || value === "") return false;
  const n = Number(String(value).replace(/,/g, ""));
  return Number.isInteger(n) && n === Number(code);
}

export function isMachineMadeAreaCodeEvidence(text) {
  const blob = String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.+$/, "");
  if (!blob) return false;
  const leftover = blob
    .replace(/(?:seated|standing(?:\/reception)?)\s+up to\s+[\d,]+/gi, " ")
    .replace(/up to\s+[\d,]+\s+guests/gi, " ")
    .replace(/[;,\s]+/g, "");
  return leftover === "" && MACHINE_AREA_CODE_PHRASE.test(blob);
}

export function venueWordingSupportsCapacity(evidence, value) {
  const blob = String(evidence || "").replace(/\s+/g, " ").trim();
  if (!blob || isMachineMadeAreaCodeEvidence(blob)) return false;
  return hasRealCapacityWording(blob, value);
}

export function shouldClearAreaCodeCapacity(value, evidence, phone) {
  if (!capacityEqualsPhoneAreaCode(value, phone)) return false;
  if (venueWordingSupportsCapacity(evidence, value)) return false;
  return isMachineMadeAreaCodeEvidence(evidence);
}

export function listingAreaCodeEvidence(spaces = [], summary = "") {
  return [...spaces.map((space) => space.capacity_evidence), summary]
    .map((text) => String(text || "").trim())
    .filter(Boolean);
}

export function shouldClearListingAreaCodeCapacity(value, spaces, summary, phone) {
  if (!capacityEqualsPhoneAreaCode(value, phone)) return false;
  const evidence = listingAreaCodeEvidence(spaces, summary);
  if (evidence.some((text) => venueWordingSupportsCapacity(text, value))) return false;
  return evidence.some((text) => isMachineMadeAreaCodeEvidence(text));
}

// Existing rows whose seated or standing figure is larger than the published max.
// Do not invent a replacement number; the directory check allowlists exactly these ids.
export const CAPACITY_ORDER_VENUE_ALLOWLIST = new Set([]);

export const CAPACITY_ORDER_SPACE_ALLOWLIST = new Set([]);

export function publicSpaces(spaces = []) {
  return spaces.filter(
    (space) =>
      space.source_type !== "eventective_listing" &&
      !(space.source_type === "venue_site" && !String(space.source_url || "").trim()) &&
      !isFilteredRoomName(space.name) &&
      !isNonVenueCapacityEvidence(space.capacity_evidence, space.name),
  );
}

export function cleanSpaceRow(row, venue = null) {
  if (DROP_SPACE_IDS.has(row.space_id)) return null;
  const next = { ...row };
  if (next.source_type === "venue_site" && !String(next.source_url || "").trim()) return null;
  if (isCompetitorUrl(next.source_url)) next.source_url = "";
  if (next.source_type === "venue_site" && !String(next.source_url || "").trim()) return null;
  if (COMPETITOR_ROOM.test(next.name || "")) return null;
  if (isNonVenueCapacityEvidence(next.capacity_evidence, next.name)) return null;
  const spaceCaps = [next.max_capacity, next.seated_capacity, next.standing_capacity].filter(
    (value) => String(value || "").trim(),
  );
  if (
    !PRODUCTION_SYNC_SPACE_IDS.has(next.space_id) &&
    shouldClearCapacityEvidence(next.capacity_evidence, next.name, spaceCaps, next.space_id) &&
    next.space_id !== "sp-dfw-00332"
  ) {
    next.seated_capacity = "";
    next.standing_capacity = "";
    next.max_capacity = "";
    next.capacity_evidence = "";
  }
  const phone = venue?.phone || "";
  if (phone) {
    let clearedAreaCode = false;
    for (const field of ["seated_capacity", "standing_capacity", "max_capacity"]) {
      if (shouldClearAreaCodeCapacity(next[field], next.capacity_evidence, phone)) {
        next[field] = "";
        clearedAreaCode = true;
      }
    }
    if (
      clearedAreaCode &&
      ![next.seated_capacity, next.standing_capacity, next.max_capacity].some((value) =>
        String(value || "").trim(),
      )
    )
      next.capacity_evidence = "";
  }
  if (isJunkRoomName(next.name)) {
    next.name = "(name not published)";
    next.name_published = "false";
  }
  if (/eventective/i.test(next.name || "")) {
    next.name = "(name not published)";
    next.name_published = "false";
  }
  // Venue-owned Almanac page supports the 500-guest figure.
  if (next.space_id === "sp-sfo-00003") next.max_capacity = "500";
  if (next.capacity_evidence)
    next.capacity_evidence = rewriteProvenance(next.capacity_evidence);
  if (PRODUCTION_SYNC_SPACE_IDS.has(next.space_id)) {
    for (const field of PRODUCTION_SYNC_SPACE_FIELDS) next[field] = row[field] ?? "";
  }
  return next;
}

export function cleanSourceRow(row) {
  const url = stripEventectiveTracking((row.url || "").trim());
  if (row.source_type === "venue_site" && isCompetitorUrl(url)) return null;
  return { ...row, url };
}

export function isLogoImage(url) {
  const value = String(url || "");
  if (/\.svg(?:$|\?)/i.test(value)) return true;
  if (/favicon|apple-touch-icon/i.test(value)) return true;
  if (/logo/i.test(value)) return true;
  if (/(?:^|[^a-z0-9])(?:wordmark|placeholder|spacer|pixel)(?:[^a-z0-9]|$)/i.test(value)) return true;
  const sized = value.match(/(?:^|[^\d])(\d{1,4})x(\d{1,4})(?:[^\d]|$)/g);
  if (sized) {
    const pair = /(?:^|[^\d])(\d{1,4})x(\d{1,4})(?:[^\d]|$)/;
    for (const part of sized) {
      const match = part.match(pair);
      if (match && Number(match[1]) <= 64 && Number(match[2]) <= 64) return true;
    }
  }
  try {
    const parsed = new URL(value);
    const w = Number(parsed.searchParams.get("w") || parsed.searchParams.get("width") || 0);
    const h = Number(parsed.searchParams.get("h") || parsed.searchParams.get("height") || 0);
    if (w > 0 && h > 0 && w <= 64 && h <= 64) return true;
    if ((w > 0 && h === 0 && w <= 64) || (h > 0 && w === 0 && h <= 64)) return true;
  } catch {
    /* Non-URL strings are handled by the filename checks above. */
  }
  return false;
}

// Venue pages sometimes embed a Google Maps static-map image with their own API key.
// Those are third-party credentials and map tiles, not venue photos, so never keep them.
export function hasGoogleApiKey(value) {
  return /AIza[0-9A-Za-z_-]{35}/.test(String(value || ""));
}

export function isGoogleMapsImage(value) {
  return /^https?:\/\/maps\.googleapis\.com\//i.test(String(value || ""));
}

// Static map tiles are not venue photos, and the URLs often embed a third-party access token.
export function isMapTileImage(value) {
  return /^https?:\/\/(?:maps\.octane\.site|api\.mapbox\.com)\//i.test(String(value || ""));
}

export function hasMapboxToken(value) {
  return /\b(?:pk|sk)\.eyJ[A-Za-z0-9._-]+/.test(String(value || ""));
}

// Presigned S3 URLs embed an access key id and expire. They are not stable venue photos.
export function hasAwsCredential(value) {
  return /(?:AKIA|ASIA)[0-9A-Z]{16}/.test(String(value || "")) || /X-Amz-Credential=/i.test(String(value || ""));
}

export function cleanImageRow(row, venue) {
  let imageUrl = (row.image_url || "").trim();
  let source = (row.source_page_url || "").trim();
  if (!imageUrl || imageUrl.includes("@") || !/^https?:\/\//i.test(imageUrl)) return null;
  if (isLogoImage(imageUrl)) return null;
  if (hasGoogleApiKey(imageUrl) || hasGoogleApiKey(source) || isGoogleMapsImage(imageUrl)) return null;
  if (isMapTileImage(imageUrl) || hasMapboxToken(imageUrl) || hasMapboxToken(source)) return null;
  if (hasAwsCredential(imageUrl) || hasAwsCredential(source)) return null;
  if (isCompetitorUrl(imageUrl) || isCompetitorUrl(source)) return null;
  source = stripEventectiveTracking(source);
  if (imageUrl.startsWith("http://")) {
    const host = hostname(imageUrl);
    if (DROP_HTTP_HOSTS.has(host)) return null;
    imageUrl = `https://${imageUrl.slice("http://".length)}`;
  }
  const web = venue?.website_url || "";
  const webSlug = locationSlug(web);
  const sourceSlug = locationSlug(source);
  if (webSlug && sourceSlug && webSlug !== sourceSlug) {
    const samePlace =
      placeToken(webSlug) === placeToken(sourceSlug) &&
      /bowlero|lucky-strike/.test(`${webSlug} ${sourceSlug}`);
    if (samePlace) source = web.split("?")[0];
    else if (!sharesToken(webSlug, sourceSlug)) return null;
  }
  return { ...row, image_url: imageUrl, source_page_url: source };
}
