// Typed prices copied from venue-published pricing text.
// An amount is classified only when an explicit unit or label sits next to it.
// Precision matters more than coverage: mixed, unlabeled, or excluded amounts stay unclassified.

export const PRICE_TYPES = [
  "per_person",
  "per_hour",
  "food_beverage_minimum",
  "room_rental_flat",
];

export const PRICE_TYPE_LABEL = {
  per_person: "Per person",
  per_hour: "Per hour",
  food_beverage_minimum: "Food and beverage minimum",
  room_rental_flat: "Room rental",
};

// Bounds are for a group party, not a tasting menu or a stadium buyout.
// per_person: $10 covers bowling and activity packages; $400 covers plated dinners.
// per_hour: $20 covers small rooms; $2,500 covers hotel and loft hourly rates.
// food_beverage_minimum: $100 is a small-room floor; $30,000 covers large weekend minimums.
// room_rental_flat: $50 covers community rooms; $30,000 covers restaurant buyouts.
export const PLAUSIBLE = {
  per_person: { min: 10, max: 400 },
  per_hour: { min: 20, max: 2500 },
  food_beverage_minimum: { min: 100, max: 30000 },
  room_rental_flat: { min: 50, max: 30000 },
};

export const MIN_VENUES_FOR_RANGE = 5;

const AMOUNT = String.raw`\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?`;
const RANGE_RE = new RegExp(
  `${AMOUNT}\\s*(?:-|–|—|to)\\s*\\$?\\s*(\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d{1,2})?`,
  "gi",
);
const SINGLE_RE = new RegExp(AMOUNT, "gi");

const EXCLUDE_RE =
  /\b(?:deposit|security deposit|gift\s*(?:card|certificate)|contest|giveaway|prize|membership|join today|per month|\/\s*mo\b|monthly|tickets?|admission|corkage|cake(?:\s*cutting)?|cleaning fee|clean-?up|service fee|service charge|gratuity|tip(?:s|ping)?|delivery minimum|drop-off catering|catering starts|food truck|per bottle|\/\s*bottle|per night|\/\s*night|\/\s*day\b|per day|per sq\.?\s*ft|\/\s*sq\.?\s*ft|square f(?:oo|ee)t|minimum age|guest minimum|people minimum|person minimum|minimum charge|valet|parking|credit|discount|cover charge|at the door|half hour|½ hour|budget per person|bartender|event chef|musician|winemaker appearance|desserts? per person|no[- ]show|cancellation|staff person|staff member|security personnel|memberships?|member rate|non-member|delivery orders|catering deliveries|for delivery|minimum food order|per league|budget per person|per chef|for chef|additional staff|staffed catering|staffing|additional meetings|\d+ staff|wedding coordinator|event planner|musicians?|technician|house manager|extra visits?|pre-event visits?|yacht|charter|captain|open bar|additional guests?|ready-to-serve|holiday bundles?|takeaway|coworking|hot desk|rehearsal|practice rate|filming|photo shoots?|photoshoot|unlimited bowling|open bowling|per lane|additional lanes?|regular tours?|tour pricing|couples spend|per performance|truck operation)\b/i;

const PARTY_CONTEXT_RE =
  /\b(?:groups?|part(?:y|ies)|private|package|catering|event)\b/i;
const MENU_PROMO_RE =
  /\b(?:three-course|3-course|brunch|rodizio|prix[- ]fixe|tasting menu|nightly|weekend brunch|christmas eve|dinner|lunch|menu|class)\b/i;
const SEGMENT_EXCLUDE_RE =
  /\b(?:extra visits?|visits before your event|technician|house manager|musicians?|yacht|charter|open bar|additional guests?|ready-to-serve|holiday bundles?|rehearsals?|filming|photo shoots?|coworking|unlimited bowling|open bowling|per lane|additional lanes?|regular tours?|tour pricing|guided tours?|tour with guide|tour price|historical homes tour|sightseeing tour|couples spend|average wedding|per performance|truck operation|\d+-hour class|extra guests|additional \$\s*\d+|additional hours?|additional time|tee time|brand bar|charters?|event coordinator|event photography|omakase|nerf battles|party bus|servers? are|rage rooms?|workshops?|shared cocktails?|cocktail add-?ons?|swing analysis|golf coaching|coaching fee|golf lessons?|pga professional|practice tee)\b/i;

const TIME_OR_GUEST_MINIMUM_RE =
  /\b(?:\d+|one|two|three|four|five|six)[\s-]*(?:hour|hr)s?\s+minimum\b|\bminimum age\b|\b(?:guest|people|person)s?\s+minimum\b|\bminimum of \d+\s*(?:guests?|people|persons?)\b/i;

const FEE_RE = /\b(?:fee|fees)\b/i;
const ROOM_FEE_RE = /\b(?:room fee|rental fee|room rental|venue rental|space rental|facility rental)\b/i;

const TYPE_PATTERNS = {
  per_person:
    /(?:\bper\s*(?:person|guest|head|pax)\b|\/\s*(?:person|guest|pp|head)\b|\b(?:pp)\b|\beach guest\b|\ba person\b)/i,
  per_hour: /(?:\bper\s*hour\b|\/\s*h(?:ou)?r\b|\ban hour\b|\bhourly(?:\s+rate)?\b|\$\s*[\d,.]+\s*hours?\b)/i,
  food_beverage_minimum:
    /\b(?:food\s*(?:and|&)\s*beverage(?:\s+minimum|\s+spend)?|f\s*&\s*b(?:\s+minimum|\s+spend)?|beverage minimum|minimum(?:\s+\w+){0,4}\s+(?:food|beverage|spend)|(?:food|beverage|spend(?:ing)?)\s+minimum|minimum spend|spend(?:ing)? minimum)\b/i,
  room_rental_flat:
    /\b(?:room fee|room rental|rental fee|venue rental|space rental|facility rental|flat(?:\s+room)?\s+fee|buyout)\b/i,
};

export function money(n) {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

function parseAmount(raw) {
  const match = String(raw).match(/(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/);
  if (!match) return NaN;
  return Number(match[1].replaceAll(",", "") + (match[2] ? `.${match[2]}` : ""));
}

function normalizeText(text) {
  return String(text || "")
    .replace(/[–—]/g, "-")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function inBounds(type, low, high) {
  const bounds = PLAUSIBLE[type];
  if (!bounds) return false;
  return low >= bounds.min && high <= bounds.max && high >= low;
}

function neighborBounds(segment, start, end, spans) {
  let left = 0;
  let right = segment.length;
  for (const span of spans) {
    if (span.end <= start) left = Math.max(left, span.end + unitTailLength(segment.slice(span.end)));
    if (span.start >= end) right = Math.min(right, span.start);
  }
  return { left, right };
}

function sideText(segment, start, end, spans, side) {
  const { left, right } = neighborBounds(segment, start, end, spans);
  if (side === "right") return segment.slice(end, Math.min(right, end + 64));
  return segment.slice(Math.max(left, start - 88), start);
}

function localContext(segment, start, end, spans) {
  const { left, right } = neighborBounds(segment, start, end, spans);
  return segment.slice(Math.max(left, start - 72), Math.min(right, end + 64));
}

function excluded(context) {
  if (EXCLUDE_RE.test(context)) return true;
  if (FEE_RE.test(context) && !ROOM_FEE_RE.test(context)) return true;
  if (/\bwin\s*\$/i.test(context) || /\$\s*\d[\d,]*(?:\.\d+)?\s*!/.test(context)) return true;
  if (/\+\s*\$/.test(context) || /\badd[- ]ons?\b/i.test(context)) return true;
  if (/\b(?:shared cocktails?|cocktail add-?ons?)\b/i.test(context)) return true;
  if (/\b(?:tour price|guided tours?|tour with guide|historical homes tour)\b/i.test(context)) return true;
  if (/\b(?:golf coaching|coaching fee|swing analysis|golf lessons?|practice tee)\b/i.test(context))
    return true;
  return false;
}

const RIGHT_UNIT = {
  per_person: /^\s*(?:\+|plus)?\s*(?:tax\s*)?(?:\/\s*(?:person|guest|pp|head)|per\s*(?:person|guest|head|pax)|a person|each guest)\b/i,
  per_hour: /^\s*(?:\/\s*h(?:ou)?r|per\s*hour|an hour|hourly)\b/i,
  food_beverage_minimum:
    /^\s*[*~]?\s*(?:minimum(?:\s+\w+){0,4}\s+(?:food|beverage)|(?:food|beverage|f\s*&\s*b).{0,24}minimum)/i,
  room_rental_flat: /^\s*(?:room fee|room rental|rental fee|venue rental|space rental|facility rental)\b/i,
};

const LEFT_LABEL = {
  per_person: /(?:per\s*(?:person|guest)|\/\s*(?:person|guest)|pricing per person)\s*[:=\-]?\s*$/i,
  per_hour: /(?:hourly(?:\s+rate)?|per hour|\/\s*h(?:ou)?r|priced by the hour)\s*[:=\-]?\s*$/i,
  food_beverage_minimum:
    /(?:(?:food\s*(?:and|&)\s*beverage|f\s*&\s*b|beverage|food)\s+minimum(?:\s+spend)?|minimum(?:\s+\w+){0,3}\s+(?:food|beverage))(?:\s*[-:]\s*[\w\s]{0,40})?\s*[:=\-]?\s*(?:starts at|from|of|is)?\s*$/i,
  room_rental_flat:
    /(?:room fee|room rental(?:\s+fee)?|rental fee|venue rental|space rental|facility rental|buyout|base rental fee)\s*[:=\-]?\s*(?:starting at|starts at|from|is|of)?\s*$/i,
};

function matchedTypes(left, raw, right, hasLaterAmount = false) {
  const hits = [];
  const rightText = right.slice(0, 36);
  const leftText = left.slice(-80);
  for (const type of PRICE_TYPES) {
    const rightHit = RIGHT_UNIT[type].test(rightText);
    const leftHit = LEFT_LABEL[type].test(leftText);
    if (
      hasLaterAmount &&
      rightHit &&
      !leftHit &&
      (type === "food_beverage_minimum" || type === "room_rental_flat")
    ) {
      continue;
    }
    if (!rightHit && !leftHit) continue;
    if (
      type === "food_beverage_minimum" &&
      TIME_OR_GUEST_MINIMUM_RE.test(`${leftText} ${raw} ${rightText}`) &&
      !/\b(?:food|beverage|spend|f\s*&\s*b)\b/i.test(`${leftText} ${rightText}`)
    ) {
      continue;
    }
    hits.push(type);
  }
  return hits;
}

function unitTailLength(after) {
  const match = after.match(
    /^\s*(?:\+|plus)?\s*(?:tax\s*)?(?:\/\s*(?:person|guest|pp|head|h(?:ou)?r|day)|per\s*(?:person|guest|head|hour|day)|an hour|hourly)\b/i,
  );
  return match ? match[0].length : 0;
}

function findSpans(segment) {
  const spans = [];
  const used = [];
  RANGE_RE.lastIndex = 0;
  let match;
  while ((match = RANGE_RE.exec(segment))) {
    const low = parseAmount(match[0].split(/(?:-|–|—|to)/i)[0]);
    const high = parseAmount(match[0].split(/(?:-|–|—|to)/i).at(-1));
    spans.push({
      start: match.index,
      end: match.index + match[0].length,
      low: Math.min(low, high),
      high: Math.max(low, high),
      raw: match[0],
    });
    used.push([match.index, match.index + match[0].length]);
  }
  SINGLE_RE.lastIndex = 0;
  while ((match = SINGLE_RE.exec(segment))) {
    const start = match.index;
    const end = start + match[0].length;
    if (used.some(([a, b]) => start >= a && end <= b)) continue;
    const value = parseAmount(match[0]);
    spans.push({ start, end, low: value, high: value, raw: match[0] });
  }
  return spans.sort((a, b) => a.start - b.start);
}

export function extractTypedPrices(text) {
  const classified = [];
  const segments = normalizeText(text)
    .split("||")
    .map((part) => part.trim())
    .filter(Boolean);
  for (const segment of segments) {
    const spans = findSpans(segment);
    for (const span of spans) {
      const context = localContext(segment, span.start, span.end, spans);
      const right = sideText(segment, span.start, span.end, spans, "right");
      const left = sideText(segment, span.start, span.end, spans, "left");
      const immediate = `${left.slice(-40)} ${span.raw} ${right.slice(0, 44)}`;
      if (
        excluded(immediate) ||
        SEGMENT_EXCLUDE_RE.test(segment) ||
        /\bbudget per person\b/i.test(segment)
      ) {
        classified.push({
          type: "unclassified",
          low: span.low,
          high: span.high,
          raw: span.raw,
          context,
          segment,
        });
        continue;
      }
      const types = matchedTypes(
        left,
        span.raw,
        right,
        spans.some((other) => other.start > span.end),
      );
      const mixedUnit = /\bper\s*(?:person|guest).{0,12}per\s*hour\b|\/\s*(?:person|guest)\s*(?:\/\s*h(?:ou)?r|per\s*hour)\b|\bper\s*hour.{0,12}per\s*(?:person|guest)\b/i.test(
        `${span.raw} ${right.slice(0, 28)}`,
      );
      const promoOnly =
        MENU_PROMO_RE.test(segment) && !PARTY_CONTEXT_RE.test(segment);
      const type =
        !mixedUnit &&
        types.length === 1 &&
        inBounds(types[0], span.low, span.high) &&
        !(promoOnly && types[0] === "per_person")
          ? types[0]
          : "unclassified";
      classified.push({
        type,
        low: span.low,
        high: span.high,
        raw: span.raw,
        context,
        segment,
      });
    }
    const fbLabel =
      /\b(?:food\s*(?:and|&)\s*beverage|f\s*&\s*b|beverage|food)\s+minimum\b|\bminimum food cost\b/i.test(segment);
    if (fbLabel && !excluded(segment)) {
      for (const row of classified) {
        if (row.segment !== segment || row.type !== "unclassified") continue;
        if (/\b(?:room rental|room fee|rental fee|per person|per guest|\/\s*guest)\b/i.test(`${row.context} ${row.raw}`)) continue;
        if (/\bper\s*(?:person|guest)\b/i.test(row.segment) && !/\b(?:food|beverage|f\s*&\s*b)\s+minimum\b[^$]{0,20}\$/i.test(row.segment)) {
          const near = row.segment.slice(Math.max(0, row.segment.indexOf(row.raw) - 8), row.segment.indexOf(row.raw) + row.raw.length + 24);
          if (/\bper\s*(?:person|guest)\b/i.test(near)) continue;
        }
        if (inBounds("food_beverage_minimum", row.low, row.high)) row.type = "food_beverage_minimum";
      }
    }
  }
  for (const type of PRICE_TYPES) {
    const typed = classified.filter((row) => row.type === type);
    if (!typed.length) continue;
    const missedLower = typed.some((typedRow) =>
      classified.some(
        (row) =>
          row.type === "unclassified" &&
          row.segment === typedRow.segment &&
          row.low < typedRow.low,
      ),
    );
    if (!missedLower) continue;
    for (const row of classified) {
      if (row.type === type) row.type = "unclassified";
    }
  }
  return classified;
}

export function classifiedPrices(text) {
  return extractTypedPrices(text).filter((row) => row.type !== "unclassified");
}

export function hasTypedPrice(venue) {
  return classifiedPrices(venue?.published_pricing_text).length > 0;
}

export function venueTypeAmounts(venue, type) {
  return classifiedPrices(venue?.published_pricing_text).filter((row) => row.type === type);
}

// Each venue contributes one value per type: the lowest classified amount of that type.
export function venueTypeValue(venue, type) {
  const rows = venueTypeAmounts(venue, type);
  if (!rows.length) return null;
  return Math.min(...rows.map((row) => row.low));
}

export function priceBrandKey(venue) {
  try {
    const host = new URL(venue.website_url).hostname.toLowerCase().replace(/^www\./, "");
    if (host) return host;
  } catch {
    /* A listing without a usable website counts as its own brand. */
  }
  return venue.id || venue.venue_id || "";
}

function medianValue(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function quantile(sorted, p) {
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function summarizeTyped(venues, type) {
  const byBrand = new Map();
  for (const venue of venues) {
    const value = venueTypeValue(venue, type);
    if (value == null) continue;
    const key = priceBrandKey(venue);
    if (!byBrand.has(key)) byBrand.set(key, []);
    byBrand.get(key).push(value);
  }
  const values = [...byBrand.values()].map((rows) => medianValue(rows));
  const n = values.length;
  if (n < MIN_VENUES_FOR_RANGE) return { type, n, range: false };
  const sorted = [...values].sort((a, b) => a - b);
  return {
    type,
    n,
    range: true,
    q1: Math.round(quantile(sorted, 0.25)),
    median: Math.round(quantile(sorted, 0.5)),
    q3: Math.round(quantile(sorted, 0.75)),
  };
}

export function summarizeAllTypes(venues) {
  return PRICE_TYPES.map((type) => summarizeTyped(venues, type));
}

function formatAmount(low, high) {
  return low === high ? money(low) : `${money(low)}–${money(high)}`;
}

export function formatTypedAmount(row) {
  const amount = formatAmount(row.low, row.high);
  if (row.type === "per_person") return `${amount} per person`;
  if (row.type === "per_hour") return `${amount} per hour`;
  if (row.type === "food_beverage_minimum") {
    return row.low === row.high
      ? `Food and beverage minimum ${amount}`
      : `Food and beverage minimum ${amount}`;
  }
  if (row.type === "room_rental_flat") {
    return row.low === row.high ? `Room rental ${amount}` : `Room rental ${amount}`;
  }
  return "";
}

function hourlyAmountIsStarting(row) {
  const segment = String(row?.segment || "");
  const raw = String(row?.raw || "");
  const index = raw ? segment.indexOf(raw) : -1;
  const left = index >= 0 ? segment.slice(Math.max(0, index - 28), index) : String(row?.context || "");
  if (/\branges?\s+from\s*$/i.test(left)) return false;
  return /\b(?:starting at|starts at|start at|from)\s*$/i.test(left);
}

export function venuePriceLines(venue) {
  const lines = [];
  for (const type of PRICE_TYPES) {
    const rows = venueTypeAmounts(venue, type);
    if (!rows.length) continue;
    const low = Math.min(...rows.map((row) => row.low));
    const high = Math.max(...rows.map((row) => row.high));
    if (type === "food_beverage_minimum") {
      lines.push(
        low === high
          ? `Food and beverage minimum ${money(low)}`
          : `Food and beverage minimum from ${money(low)}`,
      );
    } else if (type === "room_rental_flat") {
      lines.push(low === high ? `Room rental ${money(low)}` : `Room rental from ${money(low)}`);
    } else if (type === "per_person") {
      lines.push(low === high ? `${money(low)} per person` : `${money(low)}–${money(high)} per person`);
    } else if (type === "per_hour") {
      // Open-ended starting prices stay "from $min". A closed range would invent a maximum.
      if (rows.some(hourlyAmountIsStarting)) lines.push(`from ${money(low)} per hour`);
      else lines.push(low === high ? `${money(low)} per hour` : `${money(low)}–${money(high)} per hour`);
    }
  }
  return lines;
}

export function priceLabel(venue) {
  return venuePriceLines(venue).slice(0, 2).join(" · ");
}

export function typedPriceSentence(venues, place = "these") {
  const parts = [];
  for (const summary of summarizeAllTypes(venues)) {
    if (!summary.range) continue;
    const label = PRICE_TYPE_LABEL[summary.type].toLowerCase();
    parts.push(
      `${summary.n.toLocaleString("en-US")} ${place} venue brands or independent venues publish a ${label} starting price: the middle half runs from ${money(summary.q1)} to ${money(summary.q3)}, with a median starting price of ${money(summary.median)}`,
    );
  }
  if (!parts.length) return "";
  return `${parts.join(". ")}. These are published figures, not quotes. Party Venue Finder has not verified them.`;
}

export function nationalPriceReport(listings, { metroLabel, categoryLabel } = {}) {
  const report = [];
  for (const type of PRICE_TYPES) {
    const national = summarizeTyped(listings, type);
    const byMetro = [];
    const metros = new Map();
    for (const listing of listings) {
      if (!metros.has(listing.metro)) metros.set(listing.metro, []);
      metros.get(listing.metro).push(listing);
    }
    for (const [metro, venues] of metros) {
      const summary = summarizeTyped(venues, type);
      if (!summary.range) continue;
      byMetro.push({
        key: metro,
        label: metroLabel ? metroLabel(metro) : metro,
        ...summary,
      });
    }
    byMetro.sort((a, b) => a.label.localeCompare(b.label));
    const byCategory = [];
    const categories = new Map();
    for (const listing of listings) {
      const key = listing.category || "other";
      if (!categories.has(key)) categories.set(key, []);
      categories.get(key).push(listing);
    }
    for (const [category, venues] of categories) {
      const summary = summarizeTyped(venues, type);
      if (!summary.range) continue;
      byCategory.push({
        key: category,
        label: categoryLabel ? categoryLabel(category) : category,
        ...summary,
      });
    }
    byCategory.sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
    report.push({ type, national, byMetro, byCategory });
  }
  return report;
}

export function typedPriceBit(venues) {
  const preferred = ["food_beverage_minimum", "per_person", "per_hour", "room_rental_flat"];
  for (const type of preferred) {
    const summary = summarizeTyped(venues, type);
    if (!summary.range) continue;
    if (type === "per_person") return ` The median per-person starting price is ${money(summary.median)} (n=${summary.n} venue brands or independent venues).`;
    if (type === "per_hour") return ` The median hourly starting price is ${money(summary.median)} (n=${summary.n} venue brands or independent venues).`;
    if (type === "food_beverage_minimum")
      return ` The median food and beverage minimum starting price is ${money(summary.median)} (n=${summary.n} venue brands or independent venues).`;
    return ` The median room-rental starting price is ${money(summary.median)} (n=${summary.n} venue brands or independent venues).`;
  }
  return "";
}
