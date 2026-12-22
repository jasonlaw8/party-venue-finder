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
  "sfo-0286": "Bowlero Milpitas",
  "san-0673": "Bowlero San Marcos",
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
  next.accessibility_notes = rewriteProvenance(row.accessibility_notes);
  next.age_text = cleanAgeText(row.age_text);
  if (next.age_policy) {
    next.age_policy = String(next.age_policy).replace(/\s*\(see age_text\)/i, "").trim();
    if (!next.age_text && /see age_text/i.test(row.age_policy || "") && !next.age_policy)
      next.age_policy = "";
  }
  if (/^eventective$/i.test((next.organization_name || "").trim()))
    next.organization_name = "";
  if (next.venue_id === "sfo-0010") {
    next.max_capacity_any = "500";
    next.one_line_summary =
      "Brewery/taproom in Alameda, CA. Venue's website publishes event capacity up to 500 guests.";
  }
  if (next.venue_id === "lax-1187") {
    next.one_line_summary =
      "Event space in a historic building in Pasadena, CA, on the second floor. A backyard area is published at up to 45 guests.";
    next.published_pricing_text = "";
    next.age_text = "";
    next.booking_software = "";
    next.accessibility_notes = "Historic building. The space is on the second floor.";
    next.inquiry_url = "";
    next.events_page_url = "";
    next.gallery_url = "";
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
  ].map(normalizeRoomName),
);

export function isFilteredRoomName(name) {
  return FILTERED_ROOM_NAMES.has(normalizeRoomName(name));
}

export function publicSpaces(spaces = []) {
  return spaces.filter(
    (space) => space.source_type !== "eventective_listing" && !isFilteredRoomName(space.name),
  );
}

export function cleanSpaceRow(row) {
  if (DROP_SPACE_IDS.has(row.space_id)) return null;
  const next = { ...row };
  if (isCompetitorUrl(next.source_url)) next.source_url = "";
  if (COMPETITOR_ROOM.test(next.name || "")) return null;
  if (isJunkRoomName(next.name)) {
    next.name = "(name not published)";
    next.name_published = "false";
  }
  if (/eventective/i.test(next.name || "")) {
    next.name = "(name not published)";
    next.name_published = "false";
  }
  if (next.space_id === "sp-sfo-00003") next.max_capacity = "500";
  if (next.space_id === "sp-lax-02236") {
    next.name = "Backyard";
    next.name_published = "true";
    next.max_capacity = "45";
    next.capacity_evidence = "Up to 45 guests";
  }
  if (next.capacity_evidence)
    next.capacity_evidence = rewriteProvenance(next.capacity_evidence);
  return next;
}

export function cleanSourceRow(row) {
  return { ...row, url: stripEventectiveTracking((row.url || "").trim()) };
}

export function isLogoImage(url) {
  const value = String(url || "");
  if (/\.svg(?:$|\?)/i.test(value)) return true;
  if (/favicon|apple-touch-icon/i.test(value)) return true;
  if (/logo/i.test(value)) return true;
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
