import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "./csv.mjs";
import { esc, fmt, safeUrl } from "./format.mjs";
import { HIDDEN_LISTING_IDS } from "./seed-guards.mjs";

export const PACKAGE_CHECK_DATE = "2026-12-25";
export const TEN_GUESTS = 10;
export const MIN_OPERATORS_FOR_TYPE = 8;

const BASES = new Set(["package", "per_guest"]);
const DAYS = new Set(["", "any", "weekday", "weekend"]);
const AUDIENCES = new Set(["", "kids", "any", "teen"]);

export const VENUE_TYPE_LABEL = {
  bowling_arcade: "Bowling and arcade",
  active_play: "Trampoline and active play",
  skating: "Skating",
  museum: "Museums, zoos, and nature",
  other: "Other",
};

// Venue ids whose names do not match the patterns below.
export const VENUE_TYPE_BY_ID = {
  "dfw-0283": "skating",
  "phl-0048": "skating",
  "sfo-0685": "museum",
  "sfo-1209": "museum",
  "sfo-0354": "museum",
  "sfo-1150": "museum",
  "den-0091": "museum",
  "san-0093": "museum",
};

// First matching rule wins. Name checks run before the bowling/arcade category
// so a trampoline park stored as activity_bowling_arcade is not counted as bowling.
export const VENUE_TYPE_RULES = [
  {
    type: "skating",
    name: /\b(?:skate|skating|skatium|skate plex|roller rink|ice arena|iceplex)\b/i,
  },
  {
    type: "museum",
    name: /\b(?:museum|zoo|aquarium|sciences?|nature|gardens?|conservatory|discovery|fairyland|sea life|flight|lagoon)\b/i,
  },
  {
    type: "active_play",
    name: /\b(?:trampoline|sky\s*zone|pump it up|bounce|bouncy|inflatable|big air|kids empire|billy beez|giggles and fun|play bliss|hooray|my gym|launch family|tumbling|vertical hold|elevated sportz|catapult|quarry park|trackers earth)\b/i,
  },
  {
    type: "other",
    name: /\b(?:k1 speed|grand prix|go[- ]karts?|sykart)\b/i,
  },
  {
    type: "bowling_arcade",
    category: "activity_bowling_arcade",
    name: /\b(?:bowl|bowling|arcade|lanes|pinz|beercade|pins?\s*(?:&|and)\s*pixels)\b/i,
  },
];

export function packageMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "";
  const cents = Math.round(amount * 100) / 100;
  return cents % 1 === 0
    ? `$${cents.toLocaleString("en-US")}`
    : `$${cents.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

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

function boolOrNull(value, label) {
  const text = blank(value);
  if (text == null) return null;
  if (text === "true") return true;
  if (text === "false") return false;
  throw new Error(`Bad boolean for ${label}: ${text}`);
}

export function operatorDomain(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function quoteContainsPrice(quote, price) {
  const amount = Number(price);
  if (!Number.isFinite(amount)) return false;
  const hay = String(quote || "");
  const compact = hay.replace(/,/g, "");
  const variants = new Set([
    String(price),
    String(amount),
    amount.toFixed(2),
    amount.toLocaleString("en-US"),
    amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  ]);
  if (amount % 1 === 0) variants.add(String(Math.round(amount)));
  for (const variant of variants) {
    if (!variant) continue;
    if (hay.includes(variant) || compact.includes(variant.replace(/,/g, ""))) return true;
  }
  return false;
}

export function isTeenPackage(row) {
  return row.audience === "teen" || /\bteen\b/i.test(row.package_name || "");
}

export function excludedFromTenGuest(row) {
  return String(row.ten_kid_stat || "").startsWith("exclude");
}

export function tenGuestCost(row) {
  if (excludedFromTenGuest(row) || isTeenPackage(row)) return null;
  const price = Number(row.price);
  if (!Number.isFinite(price) || price <= 0) return null;
  if (row.basis === "package") {
    if (row.included_guests != null && row.included_guests >= TEN_GUESTS) return price;
    if (row.included_guests != null && row.included_guests < TEN_GUESTS && row.extra_guest_price != null) {
      return price + row.extra_guest_price * (TEN_GUESTS - row.included_guests);
    }
    return null;
  }
  if (row.basis === "per_guest") {
    const guests = row.min_guests == null ? TEN_GUESTS : Math.max(TEN_GUESTS, row.min_guests);
    return price * guests;
  }
  return null;
}

export function fifteenGuestCost(row) {
  if (isTeenPackage(row)) return null;
  const price = Number(row.price);
  if (!Number.isFinite(price) || price <= 0) return null;
  if (row.basis === "package") {
    if (row.included_guests != null && row.included_guests >= 15) return price;
    if (row.included_guests != null && row.included_guests < 15 && row.extra_guest_price != null) {
      return price + row.extra_guest_price * (15 - row.included_guests);
    }
    return null;
  }
  if (row.basis === "per_guest") {
    const guests = row.min_guests == null ? 15 : Math.max(15, row.min_guests);
    return price * guests;
  }
  return null;
}

export function venuePackageType(listing) {
  const id = listing?.id || listing?.venue_id || "";
  if (VENUE_TYPE_BY_ID[id]) return VENUE_TYPE_BY_ID[id];
  const name = listing?.name || listing?.location_name || "";
  const category = listing?.category || "";
  for (const rule of VENUE_TYPE_RULES) {
    if (rule.name && rule.name.test(name)) return rule.type;
    if (rule.category && category === rule.category) return rule.type;
  }
  return "other";
}

function percentile(nums, p) {
  const sorted = [...nums].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] * (hi - idx) + sorted[hi] * (idx - lo);
}

function median(nums) {
  const sorted = [...nums].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function summarizeCosts(values) {
  const nums = values.filter((value) => Number.isFinite(value));
  return {
    n: nums.length,
    median: median(nums),
    q1: percentile(nums, 0.25),
    q3: percentile(nums, 0.75),
    min: nums.length ? Math.min(...nums) : null,
    max: nums.length ? Math.max(...nums) : null,
  };
}

function parsePackageRow(raw, index) {
  const label = `birthday-packages.csv row ${index + 2}`;
  const venue_id = blank(raw.venue_id);
  const package_name = blank(raw.package_name);
  const price = numberOrNull(raw.price, `${label} price`);
  const basis = blank(raw.basis);
  const source_url = blank(raw.source_url);
  const quote = raw.quote == null ? "" : String(raw.quote);
  if (!venue_id) throw new Error(`${label} is missing venue_id`);
  if (!package_name) throw new Error(`${label} is missing package_name`);
  if (price == null || price <= 0) throw new Error(`${label} price must be positive`);
  if (!BASES.has(basis)) throw new Error(`${label} has invalid basis ${basis}`);
  if (!source_url || !source_url.startsWith("https://"))
    throw new Error(`${label} source_url must be https`);
  if (!quoteContainsPrice(quote, raw.price))
    throw new Error(`${label} quote does not contain the price ${raw.price}`);
  const days = blank(raw.days) || "";
  if (!DAYS.has(days)) throw new Error(`${label} has invalid days ${days}`);
  const audience = blank(raw.audience) || "";
  if (!AUDIENCES.has(audience)) throw new Error(`${label} has invalid audience ${audience}`);
  const price_note = blank(raw.price_note) || "";
  if (price_note && price_note !== "starting_at")
    throw new Error(`${label} has invalid price_note ${price_note}`);
  return {
    venue_id,
    package_name,
    price,
    price_note,
    basis,
    included_guests: numberOrNull(raw.included_guests, `${label} included_guests`),
    min_guests: numberOrNull(raw.min_guests, `${label} min_guests`),
    extra_guest_price: numberOrNull(raw.extra_guest_price, `${label} extra_guest_price`),
    duration_min: numberOrNull(raw.duration_min, `${label} duration_min`),
    room_min: numberOrNull(raw.room_min, `${label} room_min`),
    days: days || null,
    food_included: boolOrNull(raw.food_included, `${label} food_included`),
    deposit: numberOrNull(raw.deposit, `${label} deposit`),
    audience: audience || null,
    source_url,
    quote,
    date_checked: blank(raw.date_checked),
    ten_kid_stat: blank(raw.ten_kid_stat) || "",
  };
}

export function loadBirthdayPackages(file, { listingIds, hiddenIds = HIDDEN_LISTING_IDS } = {}) {
  const rows = parseCsv(fs.readFileSync(file, "utf8")).map(parsePackageRow);
  const known = listingIds instanceof Set ? listingIds : new Set(listingIds || []);
  const hidden = hiddenIds instanceof Set ? hiddenIds : new Set(hiddenIds || []);
  const kept = [];
  const dropped = [];
  for (const row of rows) {
    if (hidden.has(row.venue_id)) {
      dropped.push({ venue_id: row.venue_id, reason: "removed venue" });
      continue;
    }
    if (known.size && !known.has(row.venue_id)) {
      throw new Error(`birthday-packages.csv references unknown venue ${row.venue_id}`);
    }
    kept.push(row);
  }
  if (dropped.length) {
    console.warn(
      `Dropped ${dropped.length} birthday package row(s) for removed venues: ${[
        ...new Set(dropped.map((row) => row.venue_id)),
      ].join(", ")}`,
    );
  }
  return { packages: kept, dropped };
}

export function packagesByVenue(packages) {
  const grouped = new Map();
  for (const row of packages) {
    if (!grouped.has(row.venue_id)) grouped.set(row.venue_id, []);
    grouped.get(row.venue_id).push(row);
  }
  return grouped;
}

export function cheapestOperatorPackages(packages, listings) {
  const listingById = new Map(listings.map((row) => [row.id, row]));
  const byDomain = new Map();
  for (const row of packages) {
    const cost = tenGuestCost(row);
    if (cost == null) continue;
    const listing = listingById.get(row.venue_id);
    if (!listing) continue;
    const domain = operatorDomain(row.source_url);
    if (!domain) continue;
    const current = byDomain.get(domain);
    if (!current || cost < current.cost) {
      byDomain.set(domain, { domain, cost, package: row, listing });
    }
  }
  return [...byDomain.values()].sort((a, b) => a.cost - b.cost || a.domain.localeCompare(b.domain));
}

export function birthdayCostStats(packages, listings) {
  const operators = cheapestOperatorPackages(packages, listings);
  const overall = summarizeCosts(operators.map((row) => row.cost));
  const byType = new Map();
  for (const row of operators) {
    const type = venuePackageType(row.listing);
    if (!byType.has(type)) byType.set(type, []);
    byType.get(type).push(row);
  }
  const types = ["bowling_arcade", "active_play", "skating", "museum", "other"]
    .map((type) => {
      const rows = byType.get(type) || [];
      return {
        type,
        label: VENUE_TYPE_LABEL[type],
        published: rows.length >= MIN_OPERATORS_FOR_TYPE,
        operators: rows,
        ...summarizeCosts(rows.map((row) => row.cost)),
      };
    });
  const byBasis = {
    package: summarizeCosts(operators.filter((row) => row.package.basis === "package").map((row) => row.cost)),
    per_guest: summarizeCosts(operators.filter((row) => row.package.basis === "per_guest").map((row) => row.cost)),
  };
  const foodKnown = packages.filter((row) => row.food_included != null);
  const durations = packages.map((row) => row.duration_min).filter((value) => value != null);
  const extras = packages.map((row) => row.extra_guest_price).filter((value) => value != null);
  const deposits = packages.map((row) => row.deposit).filter((value) => value != null);
  const metros = new Set(
    packages
      .map((row) => listings.find((listing) => listing.id === row.venue_id)?.metro)
      .filter(Boolean),
  );
  return {
    packages,
    operators,
    overall,
    types,
    byBasis,
    foodKnown: foodKnown.length,
    foodIncluded: foodKnown.filter((row) => row.food_included).length,
    foodExcluded: foodKnown.filter((row) => row.food_included === false).length,
    foodUnknown: packages.length - foodKnown.length,
    duration: { known: durations.length, ...summarizeCosts(durations) },
    extraGuest: { known: extras.length, ...summarizeCosts(extras) },
    deposit: { known: deposits.length, ...summarizeCosts(deposits) },
    weekdayCheapest: operators.filter((row) => row.package.days === "weekday").length,
    weekendCheapest: operators.filter((row) => row.package.days === "weekend").length,
    venueCount: new Set(packages.map((row) => row.venue_id)).size,
    metroCount: metros.size,
    packageCount: packages.length,
    startingAt: packages.filter((row) => row.price_note === "starting_at").length,
    teenLeftOut: packages.filter(isTeenPackage).length,
    tenGuestExcluded: packages.filter(excludedFromTenGuest).length,
  };
}

function priceText(row) {
  const amount = packageMoney(row.price);
  const prefix = row.price_note === "starting_at" ? `from ${amount}` : amount;
  return row.basis === "per_guest" ? `${prefix} per guest` : prefix;
}

function guestsText(row) {
  if (row.basis === "package" && row.included_guests != null) return `${fmt(row.included_guests)} covered`;
  if (row.basis === "per_guest" && row.min_guests != null) return `${fmt(row.min_guests)} minimum`;
  return "";
}

function daysText(row) {
  if (row.days === "weekday") return "Weekday";
  if (row.days === "weekend") return "Weekend";
  if (row.days === "any") return "Any day";
  return "";
}

function foodText(row) {
  if (row.food_included === true) return "Yes";
  if (row.food_included === false) return "No";
  return "";
}

function lengthText(row) {
  if (row.duration_min == null && row.room_min == null) return "";
  if (row.duration_min != null && row.room_min != null && row.duration_min !== row.room_min) {
    return `${fmt(row.duration_min)} min party, ${fmt(row.room_min)} min room`;
  }
  if (row.duration_min != null) return `${fmt(row.duration_min)} min`;
  return `${fmt(row.room_min)} min room`;
}

export function packagePriceAmounts(packages) {
  const amounts = new Set();
  for (const row of packages) {
    amounts.add(Math.round(row.price));
    if (row.extra_guest_price != null) amounts.add(Math.round(row.extra_guest_price));
  }
  return amounts;
}

export function filterRepeatedPriceLines(lines, packages) {
  if (!packages.length) return lines;
  const amounts = packagePriceAmounts(packages);
  return lines.filter((line) => {
    const found = [...String(line).matchAll(/\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?/g)].map((match) =>
      Number(match[1].replaceAll(",", "")),
    );
    return !found.some((amount) => amounts.has(amount));
  });
}

export function renderPackageSection(packages) {
  if (!packages.length) return "";
  const columns = [
    ["package", "Package", (row) => esc(row.package_name)],
    ["price", "Price", (row) => esc(priceText(row))],
    ["guests", "Guests", (row) => esc(guestsText(row))],
    ["extra", "Extra guest", (row) => (row.extra_guest_price == null ? "" : esc(packageMoney(row.extra_guest_price)))],
    ["length", "Length", (row) => esc(lengthText(row))],
    ["food", "Food included", (row) => esc(foodText(row))],
    ["days", "Days", (row) => esc(daysText(row))],
    ["deposit", "Deposit", (row) => (row.deposit == null ? "" : esc(packageMoney(row.deposit)))],
  ].filter(([, , getter]) => packages.some((row) => getter(row)));
  const source = safeUrl(packages[0].source_url);
  const checked = packages[0].date_checked || PACKAGE_CHECK_DATE;
  const cards = packages
    .map((row) => {
      const bits = columns
        .filter(([key]) => key !== "package")
        .map(([, label, getter]) => {
          const value = getter(row);
          return value ? `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>` : "";
        })
        .join("");
      return `<article class="pkg-card"><h3>${esc(row.package_name)}</h3><dl>${bits}</dl></article>`;
    })
    .join("");
  const table = `<div class="table-scroll pkg-table"><table>
<thead><tr>${columns.map(([, label]) => `<th scope="col">${esc(label)}</th>`).join("")}</tr></thead>
<tbody>${packages
    .map(
      (row) =>
        `<tr>${columns
          .map(([key, , getter], index) =>
            index === 0
              ? `<th scope="row">${getter(row)}</th>`
              : `<td>${getter(row) || "—"}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("")}</tbody></table></div>`;
  return `<section class="card-sec packages" aria-labelledby="packages-h">
<h2 id="packages-h">Birthday party packages</h2>
<p class="note pkg-lead">Prices copied from the venue’s own page on ${esc(checked)}. Confirm the current price with the venue. A blank cell means the page did not say.</p>
${table}
<div class="pkg-cards">${cards}</div>
<p class="note">${
    source
      ? `Source: <a href="${esc(source)}">${esc(source)}</a>. Checked ${esc(checked)}.`
      : `Checked ${esc(checked)}.`
  } These figures are not a quote.</p>
</section>`;
}

export function defaultPackagesPath(root) {
  return path.join(root, "data/birthday-packages.csv");
}
