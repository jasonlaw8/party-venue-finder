import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "./csv.mjs";
import { categoryLabel, esc, fmt, METROS, metroLabel, metroSlug, safeUrl } from "./format.mjs";
import { HIDDEN_LISTING_IDS } from "./seed-guards.mjs";
import { quoteContainsPrice, summarizeCosts } from "./birthday-packages.mjs";
import { publishedCapacity } from "./landings.mjs";

export const RULE_CHECK_DATE = "2026-12-26";
export const MIN_OPERATORS_FOR_TYPE = 20;
export const MAX_CATERER_VENUES_PER_METRO = 8;

const TOPICS = new Set(["food", "alcohol", "cake"]);
const SCOPES = new Set(["event", "general"]);
const RULES = {
  food: new Set(["own_food", "own_caterer", "list_only", "not_allowed"]),
  alcohol: new Set(["allowed", "wine_corkage", "not_allowed"]),
  cake: new Set(["allowed", "allowed_fee", "not_allowed"]),
};
const FEE_BASES = new Set(["per_bottle", "per_person", "per_hour", "flat"]);
const TOPIC_ORDER = { food: 0, alcohol: 1, cake: 2 };
const FEE_BASIS_LABEL = {
  per_bottle: "per bottle",
  per_person: "per person",
  per_hour: "per hour",
  flat: "flat",
};

function blank(value) {
  const text = value == null ? "" : String(value).trim();
  return text ? text : null;
}

function numberOrNull(value, label) {
  const text = blank(value);
  if (text == null) return null;
  if (!/^\d+(?:\.\d+)?$/.test(text)) throw new Error(`Bad number for ${label}: ${text}`);
  return Number(text);
}

export function ruleMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "";
  const cents = Math.round(amount * 100) / 100;
  return cents % 1 === 0
    ? `$${cents.toLocaleString("en-US")}`
    : `$${cents.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function parseRuleRow(raw, index) {
  const label = `outside-food-rules.csv row ${index + 2}`;
  const venue_id = blank(raw.venue_id);
  const operator = blank(raw.operator);
  const topic = blank(raw.topic);
  const rule = blank(raw.rule);
  const scope = blank(raw.scope);
  const source_url = blank(raw.source_url);
  const quote = raw.quote == null ? "" : String(raw.quote);
  const fee_quote = raw.fee_quote == null ? "" : String(raw.fee_quote);
  const date_checked = blank(raw.date_checked);
  if (!venue_id) throw new Error(`${label} is missing venue_id`);
  if (!operator) throw new Error(`${label} is missing operator`);
  if (!TOPICS.has(topic)) throw new Error(`${label} has invalid topic ${topic}`);
  if (!RULES[topic].has(rule)) throw new Error(`${label} has invalid ${topic} rule ${rule}`);
  if (!SCOPES.has(scope)) throw new Error(`${label} has invalid scope ${scope}`);
  if (!source_url || !source_url.startsWith("https://"))
    throw new Error(`${label} source_url must be https`);
  if (!quote.trim()) throw new Error(`${label} is missing quote`);
  if (!date_checked || !/^\d{4}-\d{2}-\d{2}$/.test(date_checked))
    throw new Error(`${label} has invalid date_checked ${date_checked}`);
  const fee_usd = numberOrNull(raw.fee_usd, `${label} fee_usd`);
  const fee_basis = blank(raw.fee_basis);
  if (fee_usd != null) {
    if (fee_usd <= 0) throw new Error(`${label} fee_usd must be positive`);
    if (!FEE_BASES.has(fee_basis)) throw new Error(`${label} has invalid fee_basis ${fee_basis}`);
    if (!fee_quote.trim()) throw new Error(`${label} is missing fee_quote`);
    if (!quoteContainsPrice(fee_quote, raw.fee_usd) && !quoteContainsPrice(quote, raw.fee_usd))
      throw new Error(`${label} fee_quote does not contain the fee ${raw.fee_usd}`);
  } else if (fee_basis) {
    throw new Error(`${label} has fee_basis without fee_usd`);
  }
  return {
    venue_id,
    operator,
    topic,
    rule,
    scope,
    fee_usd,
    fee_basis: fee_usd == null ? null : fee_basis,
    fee_quote,
    quote,
    source_url,
    date_checked,
  };
}

export function loadOutsideFoodRules(file, { listingIds, hiddenIds = HIDDEN_LISTING_IDS } = {}) {
  const rows = parseCsv(fs.readFileSync(file, "utf8")).map(parseRuleRow);
  const known = listingIds instanceof Set ? listingIds : new Set(listingIds || []);
  const hidden = hiddenIds instanceof Set ? hiddenIds : new Set(hiddenIds || []);
  const kept = [];
  const dropped = [];
  const seen = new Set();
  for (const row of rows) {
    if (hidden.has(row.venue_id)) {
      dropped.push({ venue_id: row.venue_id, reason: "removed venue" });
      continue;
    }
    if (known.size && !known.has(row.venue_id)) {
      throw new Error(`outside-food-rules.csv references unknown venue ${row.venue_id}`);
    }
    const key = `${row.venue_id}\0${row.topic}`;
    if (seen.has(key)) {
      throw new Error(`outside-food-rules.csv has more than one ${row.topic} row for ${row.venue_id}`);
    }
    seen.add(key);
    kept.push(row);
  }
  if (dropped.length) {
    console.warn(
      `Dropped ${dropped.length} outside-food rule row(s) for removed venues: ${[
        ...new Set(dropped.map((row) => row.venue_id)),
      ].join(", ")}`,
    );
  }
  return { rules: kept, dropped };
}

export function rulesByVenue(rules) {
  const grouped = new Map();
  for (const row of rules) {
    if (!grouped.has(row.venue_id)) grouped.set(row.venue_id, []);
    grouped.get(row.venue_id).push(row);
  }
  for (const rows of grouped.values()) {
    rows.sort((a, b) => (TOPIC_ORDER[a.topic] ?? 9) - (TOPIC_ORDER[b.topic] ?? 9));
  }
  return grouped;
}

export function defaultOutsideFoodRulesPath(root) {
  return path.join(root, "data/outside-food-rules.csv");
}

function listingMap(listings) {
  return new Map(listings.map((row) => [row.id, row]));
}

export function mostCommonRule(rules) {
  const counts = new Map();
  for (const rule of rules) counts.set(rule, (counts.get(rule) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || null;
}

function eventRows(rules, topic) {
  return rules.filter((row) => row.topic === topic && row.scope === "event");
}

function operatorHeadline(rules, topic) {
  const byOperator = new Map();
  for (const row of eventRows(rules, topic)) {
    if (!byOperator.has(row.operator)) byOperator.set(row.operator, []);
    byOperator.get(row.operator).push(row.rule);
  }
  const counts = {};
  for (const operatorRules of byOperator.values()) {
    const rule = mostCommonRule(operatorRules);
    counts[rule] = (counts[rule] || 0) + 1;
  }
  return { n: byOperator.size, counts, byOperator };
}

function lowestFeeByOperator(rules, predicate) {
  const byOperator = new Map();
  for (const row of rules) {
    if (!predicate(row) || row.fee_usd == null) continue;
    const current = byOperator.get(row.operator);
    if (current == null || row.fee_usd < current) byOperator.set(row.operator, row.fee_usd);
  }
  return summarizeCosts([...byOperator.values()]);
}

function typeHeadline(rules, listings) {
  const listingById = listingMap(listings);
  const byTypeOperator = new Map();
  for (const row of eventRows(rules, "food")) {
    const listing = listingById.get(row.venue_id);
    if (!listing) continue;
    const type = listing.category || "other";
    if (!byTypeOperator.has(type)) byTypeOperator.set(type, new Map());
    const operators = byTypeOperator.get(type);
    if (!operators.has(row.operator)) operators.set(row.operator, []);
    operators.get(row.operator).push(row.rule);
  }
  return [...byTypeOperator.entries()]
    .map(([type, operators]) => {
      const counts = {};
      for (const operatorRules of operators.values()) {
        const rule = mostCommonRule(operatorRules);
        counts[rule] = (counts[rule] || 0) + 1;
      }
      return {
        type,
        label: categoryLabel(type) || type,
        n: operators.size,
        counts,
        published: operators.size >= MIN_OPERATORS_FOR_TYPE,
      };
    })
    .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}

function venueRowsForRule(rules, listings, rule) {
  const listingById = listingMap(listings);
  const seen = new Set();
  const venues = [];
  for (const row of rules) {
    if (row.topic !== "food" || row.scope !== "event" || row.rule !== rule) continue;
    if (seen.has(row.venue_id)) continue;
    const listing = listingById.get(row.venue_id);
    if (!listing) continue;
    seen.add(row.venue_id);
    venues.push({
      listing,
      rule: row,
      capacity: publishedCapacity(listing),
    });
  }
  venues.sort(
    (a, b) =>
      metroLabel(a.listing.metro).localeCompare(metroLabel(b.listing.metro)) ||
      a.listing.city.localeCompare(b.listing.city) ||
      a.listing.name.localeCompare(b.listing.name) ||
      a.listing.id.localeCompare(b.listing.id),
  );
  return venues;
}

function groupVenuesByMetro(venues) {
  const grouped = new Map();
  for (const row of venues) {
    const metro = row.listing.metro;
    if (!grouped.has(metro)) grouped.set(metro, []);
    grouped.get(metro).push(row);
  }
  return METROS.map(([id]) => ({
    id,
    label: metroLabel(id),
    slug: metroSlug(id),
    venues: grouped.get(id) || [],
  })).filter((row) => row.venues.length);
}

export function outsideFoodStats(rules, listings) {
  const food = operatorHeadline(rules, "food");
  const alcohol = operatorHeadline(rules, "alcohol");
  const cake = operatorHeadline(rules, "cake");
  const types = typeHeadline(rules, listings);
  const ownFoodVenues = venueRowsForRule(rules, listings, "own_food");
  const catererVenues = venueRowsForRule(rules, listings, "own_caterer");
  const corkageBottle = lowestFeeByOperator(
    rules,
    (row) => row.topic === "alcohol" && row.fee_basis === "per_bottle",
  );
  const corkageWineOnly = lowestFeeByOperator(
    rules,
    (row) => row.topic === "alcohol" && row.rule === "wine_corkage" && row.fee_basis === "per_bottle",
  );
  const cakePerson = lowestFeeByOperator(
    rules,
    (row) => row.topic === "cake" && row.fee_basis === "per_person",
  );
  const cakeFlat = lowestFeeByOperator(rules, (row) => row.topic === "cake" && row.fee_basis === "flat");
  const catererFlatEvent = lowestFeeByOperator(
    rules,
    (row) =>
      row.topic === "food" &&
      row.rule === "own_caterer" &&
      row.scope === "event" &&
      row.fee_basis === "flat",
  );
  const ownFoodFlatEvent = lowestFeeByOperator(
    rules,
    (row) =>
      row.topic === "food" && row.rule === "own_food" && row.scope === "event" && row.fee_basis === "flat",
  );
  const foodFlatEvent = lowestFeeByOperator(
    rules,
    (row) => row.topic === "food" && row.scope === "event" && row.fee_basis === "flat",
  );
  const catererByMetro = groupVenuesByMetro(catererVenues);
  return {
    rules,
    food,
    alcohol,
    cake,
    types,
    publishedTypes: types.filter((row) => row.published),
    skippedTypes: types.filter((row) => !row.published && row.n > 0),
    ownFoodVenues,
    ownFoodByMetro: groupVenuesByMetro(ownFoodVenues),
    catererVenues,
    catererByMetro,
    readableCatererMetros: catererByMetro.filter(
      (row) => row.venues.length > 0 && row.venues.length <= MAX_CATERER_VENUES_PER_METRO,
    ),
    skippedCatererMetros: catererByMetro.filter((row) => row.venues.length > MAX_CATERER_VENUES_PER_METRO),
    corkageBottle,
    corkageWineOnly,
    cakePerson,
    cakeFlat,
    catererFlatEvent,
    ownFoodFlatEvent,
    foodFlatEvent,
    venueCount: new Set(rules.map((row) => row.venue_id)).size,
    operatorCount: new Set(rules.map((row) => row.operator)).size,
    ruleCount: rules.length,
    metroCount: new Set(
      rules.map((row) => listings.find((listing) => listing.id === row.venue_id)?.metro).filter(Boolean),
    ).size,
  };
}

function feeText(row) {
  if (row.fee_usd == null) return "";
  const amount = ruleMoney(row.fee_usd);
  const basis = FEE_BASIS_LABEL[row.fee_basis] || row.fee_basis;
  return `${amount} ${basis}`;
}

function topicLabel(topic) {
  if (topic === "food") return "Food";
  if (topic === "alcohol") return "Alcohol";
  return "Cake";
}

export function ruleSentence(row) {
  if (row.topic === "food") {
    if (row.rule === "own_food") return "Guests may bring their own food.";
    if (row.rule === "own_caterer")
      return "The host may hire an outside caterer. The page does not say that home-made food is allowed.";
    if (row.rule === "list_only") return "Only approved or exclusive caterers are allowed.";
    return "Outside food is not allowed.";
  }
  if (row.topic === "alcohol") {
    if (row.rule === "allowed") return "Hosts may supply their own alcohol.";
    if (row.rule === "wine_corkage") return "Own wine or champagne is allowed.";
    return "Outside alcohol is not allowed.";
  }
  if (row.rule === "allowed") return "Outside cake is allowed.";
  if (row.rule === "allowed_fee") return "Outside cake is allowed, and a fee applies.";
  return "Outside cake is not allowed.";
}

function feeSentence(row) {
  if (row.fee_usd != null) return ` Recorded fee: ${feeText(row)}.`;
  if (row.rule === "allowed_fee" || row.rule === "wine_corkage")
    return " The page says a fee applies, but the amount was not recorded.";
  return "";
}

function scopeSentence(row) {
  if (row.scope === "general")
    return " The venue’s page does not say whether private events differ.";
  return "";
}

export function renderOutsideFoodSection(rules) {
  if (!rules.length) return "";
  const sources = [...new Set(rules.map((row) => safeUrl(row.source_url)).filter(Boolean))];
  const dates = [...new Set(rules.map((row) => row.date_checked || RULE_CHECK_DATE))];
  const sharedSource = sources.length === 1;
  const sharedDate = dates.length === 1;
  const items = rules
    .map((row) => {
      const source = safeUrl(row.source_url);
      const sourceHtml =
        !sharedSource && source ? ` Source: <a href="${esc(source)}">${esc(source)}</a>.` : "";
      const checked = row.date_checked || RULE_CHECK_DATE;
      const dateHtml = sharedDate ? "" : ` Checked ${esc(checked)}.`;
      return `<li><strong>${esc(topicLabel(row.topic))}.</strong> ${esc(ruleSentence(row))}${esc(
        feeSentence(row),
      )}${esc(scopeSentence(row))}${sourceHtml}${dateHtml}</li>`;
    })
    .join("");
  const sourceHtml = sources.length
    ? `Source: ${sources.map((source) => `<a href="${esc(source)}">${esc(source)}</a>`).join(", ")}.`
    : "";
  const checked = dates[0] || RULE_CHECK_DATE;
  const footer = sharedDate
    ? `<p class="note">${sourceHtml}${sourceHtml ? " " : ""}Checked ${esc(checked)}.</p>`
    : sourceHtml
      ? `<p class="note">${sourceHtml}</p>`
      : "";
  return `<section class="card-sec outside-food-rules" aria-labelledby="outside-food-h">
<h2 id="outside-food-h">Outside food and drink rules</h2>
<p class="note pkg-lead">Rules copied from the venue’s own page. Confirm the current rule in writing with the venue. A missing fee means the amount was not recorded.</p>
<ul class="rule-list">${items}</ul>
${footer}
</section>`;
}

export function venueGuideItem(row) {
  const cap = row.capacity != null ? `, up to ${fmt(row.capacity)} guests` : "";
  return `<li><a href="/venues/${esc(row.listing.id)}">${esc(row.listing.name)}</a> in ${esc(
    row.listing.city,
  )}${cap}</li>`;
}
