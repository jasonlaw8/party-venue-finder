import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "./csv.mjs";
import { esc, fmt, METROS, metroLabel, safeUrl } from "./format.mjs";
import { HIDDEN_LISTING_IDS } from "./seed-guards.mjs";
import {
  operatorDomain,
  packageMoney,
  quoteContainsPrice,
  summarizeCosts,
} from "./birthday-packages.mjs";

export const RATE_CHECK_DATE = "2026-12-26";
export const MIN_OPERATORS = 8;
export const WORKED_EXAMPLE = {
  venue_id: "sfo-0843",
  space: "Room A",
  hours: 4,
  guests: 30,
};

const RATE_NOTES = new Set(["exact", "starting_at"]);
const DAYS = new Set(["", "weekday", "weekend"]);
const AUDIENCES = new Set(["public", "nonresident", "resident", "nonprofit", "member"]);
const USES = new Set(["event", "meeting", "any"]);
const AUDIENCE_ORDER = { public: 0, nonresident: 1, resident: 2, nonprofit: 3, member: 4 };
const AUDIENCE_LABEL = {
  public: "Public",
  nonresident: "Nonresident",
  resident: "Resident",
  nonprofit: "Nonprofit",
  member: "Member",
};
const ROOM_BANDS = [
  { id: "up_to_20", label: "Up to 20 guests", max: 20 },
  { id: "21_40", label: "21–40 guests", min: 21, max: 40 },
  { id: "41_80", label: "41–80 guests", min: 41, max: 80 },
  { id: "81_150", label: "81–150 guests", min: 81, max: 150 },
  { id: "over_150", label: "Over 150 guests", min: 151 },
];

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

function median(nums) {
  const sorted = [...nums].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function rateMoney(value) {
  return packageMoney(value);
}

export function statedGuestCount(row) {
  const values = [row.seated, row.standing, row.max_guests].filter((value) => value != null);
  return values.length ? Math.max(...values) : null;
}

export function roomBandId(guestCount) {
  if (guestCount == null || !Number.isFinite(guestCount) || guestCount <= 0) return null;
  for (const band of ROOM_BANDS) {
    if (band.min != null && guestCount < band.min) continue;
    if (band.max != null && guestCount > band.max) continue;
    return band.id;
  }
  return null;
}

export function isHeadlineRate(row) {
  return (row.audience === "public" || row.audience === "nonresident") && (row.use === "event" || row.use === "any");
}

function parseRateRow(raw, index) {
  const label = `hourly-rates.csv row ${index + 2}`;
  const venue_id = blank(raw.venue_id);
  const rate = numberOrNull(raw.rate_usd_per_hour, `${label} rate_usd_per_hour`);
  const rate_note = blank(raw.rate_note);
  const source_url = blank(raw.source_url);
  const quote = raw.quote == null ? "" : String(raw.quote);
  if (!venue_id) throw new Error(`${label} is missing venue_id`);
  if (rate == null || rate <= 0) throw new Error(`${label} rate must be positive`);
  if (!RATE_NOTES.has(rate_note)) throw new Error(`${label} has invalid rate_note ${rate_note}`);
  const days = blank(raw.days) || "";
  if (!DAYS.has(days)) throw new Error(`${label} has invalid days ${days}`);
  const audience = blank(raw.audience);
  if (!AUDIENCES.has(audience)) throw new Error(`${label} has invalid audience ${audience}`);
  const use = blank(raw.use);
  if (!USES.has(use)) throw new Error(`${label} has invalid use ${use}`);
  if (!source_url || !source_url.startsWith("https://"))
    throw new Error(`${label} source_url must be https`);
  if (!quoteContainsPrice(quote, raw.rate_usd_per_hour))
    throw new Error(`${label} quote does not contain the rate ${raw.rate_usd_per_hour}`);
  const min_hours = numberOrNull(raw.min_hours, `${label} min_hours`);
  if (min_hours != null && min_hours <= 0) throw new Error(`${label} min_hours must be positive`);
  for (const field of ["seated", "standing", "max_guests"]) {
    const value = numberOrNull(raw[field], `${label} ${field}`);
    if (value != null && value <= 0) throw new Error(`${label} ${field} must be positive`);
  }
  return {
    venue_id,
    space: blank(raw.space),
    rate_usd_per_hour: rate,
    rate_note,
    days: days || null,
    audience,
    use,
    min_hours,
    seated: numberOrNull(raw.seated, `${label} seated`),
    standing: numberOrNull(raw.standing, `${label} standing`),
    max_guests: numberOrNull(raw.max_guests, `${label} max_guests`),
    source_url,
    quote,
    date_checked: blank(raw.date_checked),
  };
}

export function loadHourlyRates(file, { listingIds, hiddenIds = HIDDEN_LISTING_IDS } = {}) {
  const rows = parseCsv(fs.readFileSync(file, "utf8")).map(parseRateRow);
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
      throw new Error(`hourly-rates.csv references unknown venue ${row.venue_id}`);
    }
    kept.push(row);
  }
  if (dropped.length) {
    console.warn(
      `Dropped ${dropped.length} hourly rate row(s) for removed venues: ${[
        ...new Set(dropped.map((row) => row.venue_id)),
      ].join(", ")}`,
    );
  }
  return { rates: kept, dropped };
}

export function ratesByVenue(rates) {
  const grouped = new Map();
  for (const row of rates) {
    if (!grouped.has(row.venue_id)) grouped.set(row.venue_id, []);
    grouped.get(row.venue_id).push(row);
  }
  for (const rows of grouped.values()) rows.sort(compareVenueRates);
  return grouped;
}

function compareVenueRates(a, b) {
  return (
    (AUDIENCE_ORDER[a.audience] ?? 9) - (AUDIENCE_ORDER[b.audience] ?? 9) ||
    String(a.space || "").localeCompare(String(b.space || "")) ||
    String(a.days || "").localeCompare(String(b.days || "")) ||
    a.rate_usd_per_hour - b.rate_usd_per_hour
  );
}

function listingMap(listings) {
  return new Map(listings.map((row) => [row.id, row]));
}

function lowestByOperator(rows, listings) {
  const listingById = listingMap(listings);
  const byDomain = new Map();
  for (const row of rows) {
    const listing = listingById.get(row.venue_id);
    if (!listing) continue;
    const domain = operatorDomain(row.source_url);
    if (!domain) continue;
    const current = byDomain.get(domain);
    if (!current || row.rate_usd_per_hour < current.rate.rate_usd_per_hour) {
      byDomain.set(domain, { domain, rate: row, listing });
    }
  }
  return [...byDomain.values()].sort(
    (a, b) => a.rate.rate_usd_per_hour - b.rate.rate_usd_per_hour || a.domain.localeCompare(b.domain),
  );
}

function lowestMinHourRow(rows) {
  const withMin = rows.filter((row) => row.min_hours != null);
  if (!withMin.length) return null;
  return withMin.slice().sort(
    (a, b) =>
      a.rate_usd_per_hour - b.rate_usd_per_hour ||
      a.min_hours - b.min_hours ||
      a.venue_id.localeCompare(b.venue_id),
  )[0];
}

function headlineRows(rates) {
  return rates.filter(isHeadlineRate);
}

function groupHeadlineByOperator(rates, listings) {
  const listingById = listingMap(listings);
  const byDomain = new Map();
  for (const row of headlineRows(rates)) {
    const listing = listingById.get(row.venue_id);
    if (!listing) continue;
    const domain = operatorDomain(row.source_url);
    if (!domain) continue;
    if (!byDomain.has(domain)) byDomain.set(domain, []);
    byDomain.get(domain).push(row);
  }
  return byDomain;
}

export function hourlyCostStats(rates, listings) {
  const listingById = listingMap(listings);
  const operators = lowestByOperator(headlineRows(rates), listings);
  const overall = summarizeCosts(operators.map((row) => row.rate.rate_usd_per_hour));
  const byOperator = groupHeadlineByOperator(rates, listings);
  const minHourOperators = [];
  for (const [domain, rows] of byOperator) {
    const pick = lowestMinHourRow(rows);
    if (!pick) continue;
    minHourOperators.push({
      domain,
      rate: pick,
      listing: listingById.get(pick.venue_id),
      minHours: pick.min_hours,
      booking: pick.rate_usd_per_hour * pick.min_hours,
    });
  }
  const minHours = summarizeCosts(minHourOperators.map((row) => row.minHours));
  const booking = summarizeCosts(minHourOperators.map((row) => row.booking));

  const bands = ROOM_BANDS.map((band) => {
    const inBand = headlineRows(rates).filter((row) => roomBandId(statedGuestCount(row)) === band.id);
    const bandOperators = lowestByOperator(inBand, listings);
    return {
      ...band,
      published: bandOperators.length >= MIN_OPERATORS,
      operators: bandOperators,
      ...summarizeCosts(bandOperators.map((row) => row.rate.rate_usd_per_hour)),
    };
  });

  const weekdayWeekend = weekdayWeekendStats(rates);
  const resident = comparableAudienceStats(rates, "resident");
  const nonprofit = comparableAudienceStats(rates, "nonprofit");
  const meetingOperators = lowestByOperator(
    rates.filter(
      (row) => (row.audience === "public" || row.audience === "nonresident") && row.use === "meeting",
    ),
    listings,
  );
  const meeting = summarizeCosts(meetingOperators.map((row) => row.rate.rate_usd_per_hour));

  const metroBuckets = new Map();
  for (const row of headlineRows(rates)) {
    const listing = listingById.get(row.venue_id);
    if (!listing) continue;
    const domain = operatorDomain(row.source_url);
    if (!domain) continue;
    if (!metroBuckets.has(listing.metro)) metroBuckets.set(listing.metro, new Map());
    const byDomain = metroBuckets.get(listing.metro);
    const current = byDomain.get(domain);
    if (!current || row.rate_usd_per_hour < current) byDomain.set(domain, row.rate_usd_per_hour);
  }
  const metros = METROS.map(([id]) => {
    const values = [...(metroBuckets.get(id) || new Map()).values()];
    return {
      id,
      label: metroLabel(id),
      published: values.length >= MIN_OPERATORS,
      ...summarizeCosts(values),
    };
  }).filter((row) => row.n > 0);

  const metrosWithRates = new Set(
    rates.map((row) => listingById.get(row.venue_id)?.metro).filter(Boolean),
  );

  return {
    rates,
    operators,
    overall,
    minHourOperators,
    minHours,
    booking,
    bands,
    weekdayWeekend,
    resident,
    nonprofit,
    meetingOperators,
    meeting,
    metros,
    publishedMetros: metros.filter((row) => row.published),
    skippedMetros: metros.filter((row) => !row.published),
    venueCount: new Set(rates.map((row) => row.venue_id)).size,
    operatorCount: new Set(rates.map((row) => operatorDomain(row.source_url)).filter(Boolean)).size,
    metroCount: metrosWithRates.size,
    rateCount: rates.length,
    startingAt: rates.filter((row) => row.rate_note === "starting_at").length,
    weekdayLowest: operators.filter((row) => row.rate.days === "weekday").length,
    weekendLowest: operators.filter((row) => row.rate.days === "weekend").length,
  };
}

function pairKey(row) {
  return [row.venue_id, row.space || "", row.audience, row.use].join("\0");
}

function weekdayWeekendStats(rates) {
  const groups = new Map();
  for (const row of rates) {
    if (row.days !== "weekday" && row.days !== "weekend") continue;
    const key = pairKey(row);
    if (!groups.has(key)) groups.set(key, { weekday: [], weekend: [], domain: operatorDomain(row.source_url) });
    groups.get(key)[row.days].push(row.rate_usd_per_hour);
  }
  const byOperator = new Map();
  let pairCount = 0;
  for (const group of groups.values()) {
    if (!group.weekday.length || !group.weekend.length || !group.domain) continue;
    const weekday = Math.min(...group.weekday);
    const weekend = Math.min(...group.weekend);
    if (weekday <= 0) continue;
    pairCount += 1;
    if (!byOperator.has(group.domain)) byOperator.set(group.domain, []);
    byOperator.get(group.domain).push(weekend / weekday);
  }
  const ratios = [...byOperator.values()].map((values) => median(values));
  return {
    pairCount,
    ...summarizeCosts(ratios),
    ratios,
  };
}

function comparableAudienceStats(rates, audience) {
  const groups = new Map();
  for (const row of rates) {
    if (row.audience !== "public" && row.audience !== audience) continue;
    const key = [row.venue_id, row.space || "", row.days || "", row.use].join("\0");
    if (!groups.has(key)) {
      groups.set(key, { public: [], other: [], domain: operatorDomain(row.source_url) });
    }
    const group = groups.get(key);
    if (row.audience === "public") group.public.push(row.rate_usd_per_hour);
    else group.other.push(row.rate_usd_per_hour);
  }
  const byOperator = new Map();
  let pairCount = 0;
  for (const group of groups.values()) {
    if (!group.public.length || !group.other.length || !group.domain) continue;
    const publicRate = Math.min(...group.public);
    const otherRate = Math.min(...group.other);
    if (publicRate <= 0) continue;
    pairCount += 1;
    if (!byOperator.has(group.domain)) byOperator.set(group.domain, []);
    byOperator.get(group.domain).push(otherRate / publicRate);
  }
  const ratios = [...byOperator.values()].map((values) => median(values));
  return {
    audience,
    pairCount,
    published: ratios.length >= MIN_OPERATORS,
    ...summarizeCosts(ratios),
    ratios,
  };
}

export function findRate(rates, venueId, space) {
  return rates.find((row) => row.venue_id === venueId && (row.space || "") === (space || ""));
}

export function hourlyRateAmounts(rates) {
  const amounts = new Set();
  for (const row of rates) amounts.add(row.rate_usd_per_hour);
  return amounts;
}

export function filterRepeatedHourlyPriceLines(lines, rates) {
  if (!rates.length) return lines;
  const amounts = hourlyRateAmounts(rates);
  return lines.filter((line) => {
    const found = [...String(line).matchAll(/\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?/g)].map((match) =>
      Number(match[1].replaceAll(",", "")),
    );
    return !found.some((amount) => amounts.has(amount));
  });
}

function rateText(row) {
  const amount = rateMoney(row.rate_usd_per_hour);
  const prefix = row.rate_note === "starting_at" ? `from ${amount}` : amount;
  return `${prefix} per hour`;
}

function daysText(row) {
  if (row.days === "weekday") return "Weekday";
  if (row.days === "weekend") return "Weekend";
  return "";
}

function guestsText(row) {
  const bits = [];
  if (row.seated != null) bits.push(`${fmt(row.seated)} seated`);
  if (row.standing != null) bits.push(`${fmt(row.standing)} standing`);
  if (row.max_guests != null) bits.push(`${fmt(row.max_guests)} guests`);
  return bits.join(", ");
}

function minHoursText(row) {
  return row.min_hours == null ? "" : fmt(row.min_hours);
}

export function renderHourlyRateSection(rates) {
  if (!rates.length) return "";
  const columns = [
    ["space", "Space", (row) => (row.space ? esc(row.space) : "")],
    ["rate", "Rate", (row) => esc(rateText(row))],
    ["days", "Days", (row) => esc(daysText(row))],
    ["audience", "Who the rate is for", (row) => esc(AUDIENCE_LABEL[row.audience] || row.audience)],
    ["min", "Minimum hours", (row) => esc(minHoursText(row))],
    ["guests", "Guests", (row) => esc(guestsText(row))],
  ].filter(([, , getter]) => rates.some((row) => getter(row)));
  const sources = [...new Set(rates.map((row) => safeUrl(row.source_url)).filter(Boolean))];
  const checked = rates[0].date_checked || RATE_CHECK_DATE;
  const cards = rates
    .map((row) => {
      const title = row.space ? esc(row.space) : "Hourly rate";
      const bits = columns
        .filter(([key]) => key !== "space")
        .map(([, label, getter]) => {
          const value = getter(row);
          return value ? `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>` : "";
        })
        .join("");
      return `<article class="pkg-card"><h3>${title}</h3><dl>${bits}</dl></article>`;
    })
    .join("");
  const table = `<div class="table-scroll pkg-table"><table>
<thead><tr>${columns.map(([, label]) => `<th scope="col">${esc(label)}</th>`).join("")}</tr></thead>
<tbody>${rates
    .map(
      (row) =>
        `<tr>${columns
          .map(([key, , getter], index) =>
            index === 0 ? `<th scope="row">${getter(row) || "—"}</th>` : `<td>${getter(row) || "—"}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("")}</tbody></table></div>`;
  const sourceHtml = sources.length
    ? `Source: ${sources.map((source) => `<a href="${esc(source)}">${esc(source)}</a>`).join(", ")}. Checked ${esc(checked)}.`
    : `Checked ${esc(checked)}.`;
  return `<section class="card-sec packages hourly-rates" aria-labelledby="hourly-rates-h">
<h2 id="hourly-rates-h">Hourly rental rates</h2>
<p class="note pkg-lead">Rates copied from the venue’s own page on ${esc(checked)}. Confirm the current price with the venue. A blank cell means the page did not say.</p>
${table}
<div class="pkg-cards">${cards}</div>
<p class="note">${sourceHtml} These figures are not a quote.</p>
</section>`;
}

export function defaultHourlyRatesPath(root) {
  return path.join(root, "data/hourly-rates.csv");
}
