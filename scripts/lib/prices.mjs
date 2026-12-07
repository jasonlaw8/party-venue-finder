// Robust handling of dollar amounts copied from venue-published pricing text.
// The text mixes per-person menu prices, flat room rentals, deposits and minimums, so
// implausible values are dropped and ranges are reported as the middle half of the data.
export const MIN_PLAUSIBLE = 15;
export const MAX_PLAUSIBLE = 10000;
export const MIN_VENUES_FOR_RANGE = 3;

export function money(n) {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export function dollarAmounts(text) {
  const seen = new Set();
  const re = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?/g;
  let match;
  while ((match = re.exec(text || ""))) {
    const n = Number(match[1].replaceAll(",", ""));
    if (n < MIN_PLAUSIBLE || n > MAX_PLAUSIBLE) continue;
    if (n >= 1990 && n <= 2030) continue;
    seen.add(n);
  }
  return [...seen];
}

function quantile(sorted, p) {
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

// venues: listings (or any objects with published_pricing_text). Each venue contributes
// its distinct plausible amounts once, so repeated menu lines cannot dominate a range.
export function summarizePrices(venues) {
  const amounts = [];
  let venueCount = 0;
  for (const venue of venues) {
    const own = dollarAmounts(venue.published_pricing_text);
    if (!own.length) continue;
    venueCount += 1;
    amounts.push(...own);
  }
  if (venueCount < MIN_VENUES_FOR_RANGE || amounts.length < 3) {
    return { venues: venueCount, count: amounts.length, range: false };
  }
  const sorted = [...amounts].sort((a, b) => a - b);
  return {
    venues: venueCount,
    count: sorted.length,
    range: true,
    q1: Math.round(quantile(sorted, 0.25)),
    median: Math.round(quantile(sorted, 0.5)),
    q3: Math.round(quantile(sorted, 0.75)),
  };
}

export function priceSentence(summary) {
  if (!summary.venues) return "";
  const who = `${summary.venues.toLocaleString("en-US")} of these venues publish a dollar amount between ${money(MIN_PLAUSIBLE)} and ${money(MAX_PLAUSIBLE)} on their own site.`;
  if (!summary.range) return `${who} That is too few to show a typical range, so check each venue page. Party Venue Finder has not verified the figures.`;
  return `${who} The middle half of those amounts runs from ${money(summary.q1)} to ${money(summary.q3)}, with a median of ${money(summary.median)}. Amounts mix per-person prices, room fees, and spending minimums, so they are not quotes. Party Venue Finder has not verified them.`;
}
