import { isLogoImage, publicSpaces } from "./clean.mjs";
import { categoryLabel, esc, fmt, METROS, metroSlug, SITE } from "./format.mjs";
import { citySlug, MIN_VENUES, publishedCapacity } from "./landings.mjs";
import { hasTypedPrice, venuePriceLines } from "./prices.mjs";
import { gscVenueSeo } from "./gsc-venue-seo.mjs";

export const TITLE_SUFFIX = " | PartyVenueFinder.com";

// Committed template revision dates. lastmod moves only when source data or one of
// these dates changes. Do not derive these from the build clock or git history.
export const TEMPLATE_LASTMOD = {
  venue: "2026-12-23",
  guide: "2026-12-23",
  metro: "2026-12-23",
  static: "2026-12-23",
  editorial: "2026-12-23",
};

const THIN_FACT_LIMIT = 2;

export function indefinite(noun) {
  const text = String(noun || "").trim();
  return /^[aeiou]/i.test(text) ? `an ${text}` : `a ${text}`;
}

export function fresherDate(...dates) {
  return dates.filter(Boolean).sort().at(-1) || "";
}

const LISTING_CAPACITY_COPY =
  /published listing|listing shows|listed around|capacity listed|eventective/i;

export function listingSummaryIsVenueSafe(summary) {
  return Boolean(summary) && !LISTING_CAPACITY_COPY.test(summary);
}

const TEMPLATED_SUMMARY_SENTENCE =
  /^(?:venue'?s website publishes event capacity up to [\d,]+ guests|published pricing or minimum info available|published rental or minimum details available|hosts private events for up to [\d,]+ guests|event capacity listed around [\d,]+ guests|a published listing shows(?: max)? capacity [\d,]+|dedicated private events and group booking options|(?:event space|hotel\/event space|restaurant|bar(?: and lounge)?|brewery\/taproom|winery|cafe|bowling\/arcade venue|escape room venue) in [A-Za-z .'-]+, [A-Z]{2})$/i;

export function distinctListingSummary(summary) {
  if (!listingSummaryIsVenueSafe(summary)) return "";
  const kept = String(summary)
    .split(/(?<=\.)\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .filter((sentence) => !TEMPLATED_SUMMARY_SENTENCE.test(sentence.replace(/\.$/, "")));
  return kept.join(" ").trim();
}

export function spaceCapacity(space) {
  const nums = [space.max_capacity, space.seated_capacity, space.standing_capacity].filter(
    (n) => n != null && n !== "",
  );
  return nums.length ? Math.max(...nums.map(Number)) : null;
}

export function namedSpaces(spaces = []) {
  return publicSpaces(spaces).filter(
    (space) =>
      space.name_published &&
      space.name &&
      space.name !== "(name not published)" &&
      space.name !== "Room name not published",
  );
}

export function supportedPartyFit(listing, spaces = []) {
  const caps = [];
  const venueCap = publishedCapacity(listing);
  if (venueCap != null) caps.push(venueCap);
  for (const space of publicSpaces(spaces)) {
    const cap = spaceCapacity(space);
    if (cap != null) caps.push(cap);
  }
  if (!caps.length) return "";
  const max = Math.max(...caps);
  if (max < 8) return "";
  if (max >= 40) return "Published capacity supports a party of 8–40 guests.";
  return `Published capacity supports a party of 8–${fmt(max)} guests.`;
}

function joinList(items) {
  if (items.length <= 1) return items[0] || "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}

export function distinctNeighborhood(listing) {
  const hood = String(listing?.neighborhood || "").trim();
  const city = String(listing?.city || "").trim();
  if (!hood) return "";
  if (hood.toLowerCase() === city.toLowerCase()) return "";
  return hood;
}

export function locationLine(listing, separator = ", ") {
  return [distinctNeighborhood(listing), listing.city].filter(Boolean).join(separator);
}

export function streetWithoutRepeatedCity(listing) {
  const street = String(listing?.address_line1 || "").trim();
  const city = String(listing?.city || "").trim();
  if (!street || !city) return street;
  if (street.toLowerCase() === city.toLowerCase()) return "";
  const escaped = city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const comma = new RegExp(`(?:,\\s*)${escaped}$`, "i");
  if (comma.test(street)) return street.replace(comma, "").trim();
  const spaced = new RegExp(`\\s+${escaped}$`, "i");
  if (spaced.test(street) && /\d/.test(street)) return street.replace(spaced, "").trim();
  return street;
}

export function formattedAddress(listing) {
  const street = streetWithoutRepeatedCity(listing);
  const city = String(listing?.city || "").trim();
  const streetEndsWithCity =
    Boolean(street && city) &&
    new RegExp(`(?:^|[\\s,])${city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i").test(street);
  return [
    street,
    streetEndsWithCity ? listing.region_code : [listing.city, listing.region_code].filter(Boolean).join(", "),
    listing.postal_code,
  ]
    .filter(Boolean)
    .join(", ");
}

export function venueOverview(listing, spaces = [], priceLines = null) {
  const kind = categoryNoun(listing);
  const place = locationLine(listing);
  const sentences = [`${listing.name} is ${indefinite(kind)} in ${place}.`];
  const rooms = namedSpaces(spaces);
  if (rooms.length) {
    const shown = rooms.slice(0, 4).map((space) => {
      const cap = spaceCapacity(space);
      return cap != null ? `${space.name} (up to ${fmt(cap)} guests)` : space.name;
    });
    const extraCount = rooms.length - shown.length;
    const roomText =
      extraCount > 0
        ? `${shown.join(", ")}, and ${fmt(extraCount)} more named ${extraCount === 1 ? "room" : "rooms"}`
        : joinList(shown);
    sentences.push(`Named rooms include ${roomText}.`);
  }
  const cap = publishedCapacity(listing);
  if (cap != null) sentences.push(`The venue publishes capacity up to ${fmt(cap)} guests.`);
  const prices = priceLines || venuePriceLines(listing);
  if (prices.length) {
    sentences.push(publishedPriceSentence(prices));
  }
  if (listing.occasion_tags.length) {
    const labels = listing.occasion_tags.slice(0, 6).map(occasionPhrase);
    sentences.push(`The venue lists ${joinList(labels)} among its events.`);
  }
  const fit = supportedPartyFit(listing, spaces);
  if (fit) sentences.push(fit);
  return sentences.join(" ");
}

const OCCASION_PHRASES = {
  birthday: "birthdays",
  kids_party: "kids' parties",
  corporate_event: "corporate events",
  team_outing: "team outings",
  holiday_party: "holiday parties",
  rehearsal_dinner: "rehearsal dinners",
  baby_shower: "baby showers",
  bridal_shower: "bridal showers",
  graduation: "graduations",
  anniversary: "anniversaries",
  happy_hour: "happy hours",
  celebration_of_life: "celebrations of life",
  wedding_reception: "wedding receptions",
  bachelor_bachelorette: "bachelor and bachelorette parties",
  retirement: "retirements",
  fundraiser: "fundraisers",
  reunion: "reunions",
  engagement_party: "engagement parties",
  meeting_workshop: "meetings and workshops",
  tasting_event: "tasting events",
};

function occasionPhrase(tag) {
  return OCCASION_PHRASES[tag] || String(tag || "").replaceAll("_", " ");
}

export function venuePlace(listing) {
  const city = listing.city;
  const hood = String(listing.neighborhood || "").trim();
  if (!hood) return city;
  const name = String(listing.name || "").toLowerCase();
  if (name.includes(hood.toLowerCase())) return city;
  if (!distinctNeighborhood(listing)) return city;
  return `${hood}, ${city}`;
}

function venueTitleClause(listing, spaces = []) {
  const cap = publishedCapacity(listing);
  const rooms = namedSpaces(spaces);
  if (cap != null) return `up to ${fmt(cap)} guests`;
  if (rooms.length) return `${fmt(rooms.length)} named ${rooms.length === 1 ? "room" : "rooms"}`;
  if (hasTypedPrice(listing)) return "published pricing";
  return "";
}

function venueTitleLead(listing, spaces = [], { neighborhood = true, clause = true } = {}) {
  const place = neighborhood ? venuePlace(listing) : listing.city;
  const parts = [`${listing.name} in ${place}`];
  const extra = clause ? venueTitleClause(listing, spaces) : "";
  if (extra) parts.push(extra);
  return parts.join(", ");
}

function shortenedVenueTitle(listing, spaces = []) {
  const full = venueTitleLead(listing, spaces);
  let title = brandTitle(full);
  if (title.length <= TITLE_LIMIT) return title;
  const withoutHood = venueTitleLead(listing, spaces, { neighborhood: false, clause: true });
  title = brandTitle(withoutHood);
  if (title.length <= TITLE_LIMIT) return title;
  return brandTitle(venueTitleLead(listing, spaces, { neighborhood: false, clause: false }));
}

function categoryNoun(listing) {
  const label = categoryLabel(listing.category).toLowerCase() || "venue";
  if ((listing.category || "").startsWith("activity")) return `${label} venue`;
  return label;
}

const DESCRIPTION_LIMIT = 155;
const DESCRIPTION_MIN = 120;

function ensureSentence(text) {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  if (!value) return "";
  return /[.!?]$/.test(value) ? value : `${value}.`;
}

const SENTENCE_ABBREVIATION =
  /(?:^|[\s(])(?:St|Mr|Mrs|Ms|Dr|Jr|Sr|Ave|Blvd|Rd|Mt|Ft|Prof|Gen|Sgt|vs|etc|Inc|Ltd|Co)\.$/i;

export function endsWithAbbreviation(text) {
  return SENTENCE_ABBREVIATION.test(String(text || "").trim());
}

export function splitSentences(text) {
  const raw = String(text || "").replace(/\s+/g, " ").trim();
  if (!raw) return [];
  const parts = [];
  let buffer = "";
  for (const piece of raw.split(/(?<=[.!?])\s+/)) {
    buffer = buffer ? `${buffer} ${piece}` : piece;
    if (endsWithAbbreviation(buffer)) continue;
    parts.push(ensureSentence(buffer));
    buffer = "";
  }
  if (buffer) parts.push(ensureSentence(buffer));
  return parts.filter(Boolean);
}

function joinShortList(items) {
  if (items.length <= 1) return items[0] || "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

export function shortenListFromItems(lead, items, tail, limit) {
  const labels = (items || []).map((item) => String(item || "").trim()).filter(Boolean);
  for (let count = Math.min(labels.length, 3); count >= 1; count -= 1) {
    const shortened = ensureSentence(`${lead}${joinShortList(labels.slice(0, count))}${tail}`);
    if (shortened.length <= limit && !endsWithAbbreviation(shortened)) return shortened;
  }
  return "";
}

function listHintForSentence(sentence, lists = []) {
  const value = ensureSentence(sentence);
  return (
    lists.find((list) => ensureSentence(list.sentence || `${list.lead}${joinList(list.items)}${list.tail}`) === value) ||
    null
  );
}

export function fitCompleteDescription(text, pads = [], lists = []) {
  const sentences = splitSentences(text);
  let value = "";
  for (const sentence of sentences) {
    const next = value ? `${value} ${sentence}` : sentence;
    if (next.length <= DESCRIPTION_LIMIT) {
      value = next;
      continue;
    }
    const room = DESCRIPTION_LIMIT - (value ? value.length + 1 : 0);
    const hint = listHintForSentence(sentence, lists);
    const shortened = hint ? shortenListFromItems(hint.lead, hint.items, hint.tail, room) : "";
    if (shortened) {
      value = value ? `${value} ${shortened}` : shortened;
    }
    break;
  }
  if (!value && sentences[0]) {
    const hint = listHintForSentence(sentences[0], lists);
    value = (hint ? shortenListFromItems(hint.lead, hint.items, hint.tail, DESCRIPTION_LIMIT) : "") || sentences[0];
    if (value.length > DESCRIPTION_LIMIT || endsWithAbbreviation(value)) {
      const fitted = splitSentences(value).filter(
        (sentence) => sentence.length <= DESCRIPTION_LIMIT && !endsWithAbbreviation(sentence),
      );
      value = fitted[0] || "";
    }
  }
  for (const pad of pads) {
    if (value.length >= DESCRIPTION_MIN) break;
    const piece = ensureSentence(pad);
    if (!piece || value.includes(piece.replace(/\.$/, ""))) continue;
    const next = `${value} ${piece}`.replace(/\s+/g, " ").trim();
    if (next.length <= DESCRIPTION_LIMIT) value = next;
  }
  if (value.length > DESCRIPTION_LIMIT) {
    const kept = [];
    for (const sentence of splitSentences(value)) {
      const next = kept.length ? `${kept.join(" ")} ${sentence}` : sentence;
      if (next.length > DESCRIPTION_LIMIT || endsWithAbbreviation(sentence)) break;
      kept.push(sentence);
    }
    value = kept.join(" ");
  }
  value = ensureSentence(value);
  if (endsWithAbbreviation(value)) {
    const kept = splitSentences(value).filter((sentence) => !endsWithAbbreviation(sentence));
    value = kept.join(" ");
  }
  return value;
}

export function venueDescriptionLists(listing, spaces = []) {
  const lists = [];
  const rooms = namedSpaces(spaces);
  if (rooms.length) {
    const items = rooms.slice(0, 4).map((space) => {
      const cap = spaceCapacity(space);
      return cap != null ? `${space.name} (up to ${fmt(cap)} guests)` : space.name;
    });
    const extraCount = rooms.length - items.length;
    const roomText =
      extraCount > 0
        ? `${items.join(", ")}, and ${fmt(extraCount)} more named ${extraCount === 1 ? "room" : "rooms"}`
        : joinList(items);
    lists.push({
      lead: "Named rooms include ",
      items,
      tail: "",
      sentence: `Named rooms include ${roomText}.`,
    });
  }
  if (listing.occasion_tags.length) {
    const items = listing.occasion_tags.slice(0, 6).map(occasionPhrase);
    lists.push({
      lead: "The venue lists ",
      items,
      tail: " among its events",
      sentence: `The venue lists ${joinList(items)} among its events.`,
    });
  }
  return lists;
}

export function publishedPriceSentence(prices) {
  const shown = (prices || []).slice(0, 2).filter(Boolean);
  if (!shown.length) return "";
  if (shown.every((line) => /^from\s+\$/i.test(line))) {
    return `Published prices start ${shown.join("; ")}.`;
  }
  return `Published prices include ${shown.join("; ")}.`;
}

function clampVenueDescription(text, listing, spaces = []) {
  const address = formattedAddress(listing);
  const pads = [
    address ? `${address}.` : "",
    listing.date_checked ? `Details checked ${listing.date_checked}.` : "",
    `${categoryLabel(listing.category) || "Venue"} listing in ${listing.city}.`,
    "Availability is not confirmed.",
  ].filter(Boolean);
  const fitted = fitCompleteDescription(text, pads, venueDescriptionLists(listing, spaces));
  const priceSentence = splitSentences(text).find((sentence) => /^Published prices /i.test(sentence));
  if (!priceSentence || fitted.includes(priceSentence.replace(/\.$/, ""))) return fitted;
  // Restore a dropped starting price. Do not reinsert a closed hourly range that the
  // venue page lists as separate room rates.
  if (!/\bfrom \$/i.test(priceSentence)) return fitted;
  const lead = splitSentences(text)[0] || "";
  const compact = fitCompleteDescription(`${lead} ${priceSentence}`, pads, []);
  return /Published prices /i.test(compact) ? compact : fitted;
}

export function isThinListing(listing, counts = {}) {
  const facts = [
    listing.max_capacity_any != null ||
      listing.max_seated_capacity != null ||
      listing.max_standing_capacity != null,
    hasTypedPrice(listing),
    listing.occasion_tags.length > 0,
    (counts.spaces || 0) > 0,
    (counts.images || 0) > 0,
    Boolean(listing.neighborhood),
  ].filter(Boolean).length;
  return facts <= THIN_FACT_LIMIT;
}

export const TITLE_LIMIT = 60;

export function brandTitle(lead) {
  const text = String(lead || "").replace(/\s+/g, " ").trim();
  const full = `${text}${TITLE_SUFFIX}`;
  return full.length > TITLE_LIMIT ? text : full;
}

export function clampDescription(text) {
  return fitCompleteDescription(text, [
    "Compare quotes from local venues — free.",
    "Built for parties of 8–40 guests.",
    "Free for organizers during launch.",
  ]);
}

function collideGroups(drafts) {
  const seen = new Map();
  for (const [id, text] of drafts) {
    if (!seen.has(text)) seen.set(text, []);
    seen.get(text).push(id);
  }
  return [...seen.values()].filter((ids) => ids.length > 1);
}

function disambiguateTitles(listings, titles, spacesById) {
  const byId = new Map(listings.map((listing) => [listing.id, listing]));
  const rewrite = (id, extra) => {
    const listing = byId.get(id);
    const lead = venueTitleLead(listing, spacesById.get(id) || []);
    titles.set(
      id,
      brandTitle(extra ? `${listing.name} in ${listing.city}, ${extra}` : lead),
    );
  };
  for (const ids of collideGroups(titles)) {
    for (const id of ids) {
      const listing = byId.get(id);
      const spaces = spacesById.get(id) || [];
      const withHood = brandTitle(venueTitleLead(listing, spaces, { neighborhood: true, clause: true }));
      if (listing.neighborhood) titles.set(id, withHood);
    }
  }
  for (const ids of collideGroups(titles)) {
    for (const id of ids) {
      const listing = byId.get(id);
      const spaces = spacesById.get(id) || [];
      titles.set(id, brandTitle(venueTitleLead(listing, spaces, { neighborhood: false, clause: true })));
    }
  }
  for (const ids of collideGroups(titles)) {
    for (const id of ids) {
      const listing = byId.get(id);
      if (listing.address_line1) rewrite(id, listing.address_line1);
    }
  }
  for (const ids of collideGroups(titles)) {
    for (const id of ids) {
      const listing = byId.get(id);
      const extra = [listing.address_line1, listing.postal_code].filter(Boolean).join(", ");
      if (extra) rewrite(id, extra);
    }
  }
  return titles;
}

function disambiguateDescriptions(listings, drafts, spacesById) {
  const byId = new Map(listings.map((listing) => [listing.id, listing]));
  const rewrite = (id, extra) => {
    const listing = byId.get(id);
    const overview = venueOverview(listing, spacesById.get(id) || []);
    const text = extra
      ? `${listing.name} at ${extra} is ${overview.slice(`${listing.name} is `.length)}`
      : overview;
    drafts.set(id, clampVenueDescription(text, listing, spacesById.get(id) || []));
  };
  for (const ids of collideGroups(drafts)) {
    for (const id of ids) {
      const listing = byId.get(id);
      if (listing.address_line1) rewrite(id, listing.address_line1);
    }
  }
  for (const ids of collideGroups(drafts)) {
    for (const id of ids) {
      const listing = byId.get(id);
      const extra = [listing.address_line1, listing.postal_code].filter(Boolean).join(", ");
      if (extra) rewrite(id, extra);
    }
  }
  return drafts;
}

export function assignVenueTitles(listings, spacesById = new Map()) {
  const titles = new Map();
  for (const listing of listings) {
    titles.set(listing.id, shortenedVenueTitle(listing, spacesById.get(listing.id) || []));
  }
  disambiguateTitles(listings, titles, spacesById);
  for (const listing of listings) {
    const seo = gscVenueSeo(listing);
    if (seo) titles.set(listing.id, brandTitle(seo.title));
  }
  return titles;
}

export function assignVenueDescriptions(listings, spacesById = new Map()) {
  const drafts = new Map();
  for (const listing of listings) {
    drafts.set(
      listing.id,
      clampVenueDescription(
        venueOverview(listing, spacesById.get(listing.id) || []),
        listing,
        spacesById.get(listing.id) || [],
      ),
    );
  }
  disambiguateDescriptions(listings, drafts, spacesById);
  for (const listing of listings) {
    const seo = gscVenueSeo(listing);
    if (seo) drafts.set(listing.id, seo.description);
  }
  return drafts;
}

export function relatedVenues(listing, peers) {
  const cap = publishedCapacity(listing);
  const tags = new Set(listing.occasion_tags);
  return peers
    .filter((item) => item.id !== listing.id)
    .map((item) => {
      let score = item.indexable ? 2 : 0;
      for (const tag of item.occasion_tags) if (tags.has(tag)) score += 2;
      const other = publishedCapacity(item);
      if (cap && other) {
        const gap = Math.abs(cap - other) / Math.max(cap, other);
        if (gap <= 0.25) score += 3;
        else if (gap <= 0.5) score += 1;
      }
      if (item.neighborhood && item.neighborhood === listing.neighborhood) score += 1;
      if (item.city === listing.city) score += 2;
      return { item, score };
    })
    .sort(
      (a, b) =>
        b.score - a.score || a.item.name.localeCompare(b.item.name) || (a.item.id < b.item.id ? -1 : 1),
    )
    .slice(0, 6)
    .map((row) => row.item);
}

export const CAPACITY_BANDS = [
  {
    id: "10-20",
    slug: "private-rooms-10-20",
    label: "Private rooms for 10–20 guests",
    noun: "venues that publish a capacity from 10 to 20 guests",
    min: 10,
    max: 20,
    formValue: "Private dining",
  },
  {
    id: "20-40",
    slug: "private-rooms-20-40",
    label: "Private rooms for 20–40 guests",
    noun: "venues that publish a capacity from 20 to 40 guests",
    min: 20,
    max: 40,
    formValue: "Private dining",
  },
];

export const CATEGORY_HUBS = [
  {
    id: "restaurant-rooms",
    slug: "restaurant-private-rooms",
    label: "Restaurant private rooms",
    noun: "restaurant listings",
    categories: ["restaurant"],
    formValue: "Private dining",
  },
  {
    id: "bars",
    slug: "bars",
    label: "Bars",
    noun: "bar listings",
    categories: ["bar_pub"],
    formValue: "Group dinner",
  },
  {
    id: "breweries",
    slug: "breweries-wineries",
    label: "Breweries and wineries",
    noun: "brewery, winery, and distillery listings",
    categories: ["brewery_taproom", "winery_wine_bar", "distillery_cidery"],
    formValue: "Group dinner",
  },
  {
    id: "event-spaces",
    slug: "event-spaces",
    label: "Event spaces",
    noun: "event space listings",
    categories: ["event_space", "hotel_event_space"],
    formValue: "Other gathering",
  },
];

function hubPages(listings, specs, match) {
  const groups = new Map();
  for (const listing of listings) {
    const slug = citySlug(listing.city);
    if (!slug) continue;
    const key = `${listing.metro}\0${slug}`;
    if (!groups.has(key)) {
      groups.set(key, { name: listing.city, slug, metro: listing.metro, listings: [] });
    }
    groups.get(key).listings.push(listing);
  }
  const pages = [];
  for (const city of groups.values()) {
    for (const spec of specs) {
      const venues = city.listings
        .filter((listing) => match(listing, spec))
        .sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
      if (venues.length < MIN_VENUES) continue;
      pages.push({
        spec,
        city: { name: city.name, slug: city.slug, metro: city.metro },
        venues,
        path: `/${spec.slug}/${city.slug}`,
        h1: `${spec.label} in ${city.name}`,
      });
    }
  }
  return pages;
}

export function selectCapacityHubs(listings) {
  return hubPages(listings, CAPACITY_BANDS, (listing, band) => {
    const cap = publishedCapacity(listing);
    return cap != null && cap >= band.min && cap <= band.max;
  });
}

export function selectCategoryHubs(listings) {
  return hubPages(listings, CATEGORY_HUBS, (listing, hub) => hub.categories.includes(listing.category));
}


export function latestChecked(listings, templateDate = "") {
  const dates = listings.map((listing) => listing.date_checked).filter(Boolean).sort();
  return fresherDate(dates.at(-1), templateDate);
}

export function renderUrlSet(entries) {
  const body = entries
    .map(
      (entry) =>
        `  <url><loc>${esc(entry.loc)}</loc><lastmod>${esc(entry.lastmod)}</lastmod></url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export function renderSitemapIndex(files) {
  const body = files
    .map(
      (file) =>
        `  <sitemap><loc>${SITE}/${file.name}</loc><lastmod>${esc(file.lastmod)}</lastmod></sitemap>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`;
}

const KEEP_HUB_PATHS = new Set([
  "/event-spaces/manhattan-beach",
  "/baby-bridal-shower-venues/san-jose",
  "/restaurant-private-rooms/los-altos",
  "/birthday-party-venues/oakland",
  "/birthday-party-venues/manhattan-beach",
]);

const HUB_PRIORITY = [
  "birthday",
  "shower",
  "anniversary",
  "event-spaces",
  "restaurant-rooms",
  "holiday",
  "rehearsal",
  "graduation",
  "team-offsite",
  "private-dining",
  "bars",
  "breweries",
  "10-20",
  "20-40",
];

function hubKind(page) {
  return page.occasion?.id || page.spec?.id || "";
}

function venueIds(page) {
  return new Set((page.venues || []).map((venue) => venue.id));
}

function jaccard(left, right) {
  let inter = 0;
  for (const id of left) if (right.has(id)) inter += 1;
  const union = left.size + right.size - inter;
  return union ? inter / union : 0;
}

function hubFactsScore(page) {
  const venues = page.venues || [];
  const hoods = venues.filter((venue) => venue.neighborhood).length;
  const caps = venues.filter((venue) => publishedCapacity(venue) != null).length;
  return venues.length * 3 + hoods + caps;
}

export function isThinHub(page) {
  if (KEEP_HUB_PATHS.has(page.path)) return false;
  const venues = page.venues || [];
  const hoods = venues.filter((venue) => venue.neighborhood).length;
  const caps = venues.filter((venue) => publishedCapacity(venue) != null).length;
  if (venues.length <= 6 && (hoods < 2 || caps < 3)) return true;
  if (venues.length <= 8 && hoods === 0 && caps < 3) return true;
  return false;
}

export function classifyHubs(pages, capacityHubs, categoryHubs, options = {}) {
  const all = [...pages, ...capacityHubs, ...categoryHubs];
  const noindex = new Set();
  for (const page of all) {
    if (isThinHub(page)) noindex.add(page.path);
  }
  const byCity = new Map();
  for (const page of all) {
    if (!byCity.has(page.city.slug)) byCity.set(page.city.slug, []);
    byCity.get(page.city.slug).push(page);
  }
  for (const hubs of byCity.values()) {
    for (let i = 0; i < hubs.length; i += 1) {
      for (let j = i + 1; j < hubs.length; j += 1) {
        const left = hubs[i];
        const right = hubs[j];
        if (jaccard(venueIds(left), venueIds(right)) < 0.92) continue;
        const leftRank = HUB_PRIORITY.indexOf(hubKind(left));
        const rightRank = HUB_PRIORITY.indexOf(hubKind(right));
        const leftScore = (leftRank < 0 ? 50 : leftRank) * 1000 - hubFactsScore(left);
        const rightScore = (rightRank < 0 ? 50 : rightRank) * 1000 - hubFactsScore(right);
        const weaker = leftScore > rightScore ? left : right;
        if (!KEEP_HUB_PATHS.has(weaker.path)) noindex.add(weaker.path);
      }
    }
  }
  const baselineNoindex = new Set(noindex);
  const indexableVenueIds = options.indexableVenueIds;
  const allowlistPaths = options.allowlistPaths || new Set();
  if (indexableVenueIds) {
    const indexableCount = (venues) =>
      (venues || []).filter((venue) => indexableVenueIds.has(venue.id)).length;
    for (const page of all) {
      if (indexableCount(page.venues) < 3) noindex.add(page.path);
    }
    for (const hub of options.cityHubs || []) {
      const hubPath = `/cities/${hub.slug}`;
      const cityVenues = (options.listings || []).filter(
        (listing) => listing.metro === hub.metro && citySlug(listing.city) === hub.slug,
      );
      if (indexableCount(cityVenues) < 3) noindex.add(hubPath);
    }
    const keepIndexable = new Set([
      ...allowlistPaths,
      ...(options.keepIndexablePaths || []),
    ]);
    for (const urlPath of keepIndexable) {
      if (!baselineNoindex.has(urlPath)) noindex.delete(urlPath);
    }
  }
  return noindex;
}

export function collectSitemapEntries({
  listings,
  pages,
  hubs,
  capacityHubs,
  categoryHubs,
  thin,
  noindexHubs = new Set(),
}) {
  const staticLastmod = latestChecked(listings, TEMPLATE_LASTMOD.static);
  const listingsByMetro = new Map();
  for (const listing of listings) {
    if (!listingsByMetro.has(listing.metro)) listingsByMetro.set(listing.metro, []);
    listingsByMetro.get(listing.metro).push(listing);
  }
  const paths = [
    ["/", staticLastmod],
    ["/venues", staticLastmod],
    ["/occasions", staticLastmod],
    ["/cities", staticLastmod],
    ["/pricing", latestChecked(listings, TEMPLATE_LASTMOD.static)],
    ["/guides", TEMPLATE_LASTMOD.editorial],
    ["/guides/private-dining-cost-for-20-guests", TEMPLATE_LASTMOD.editorial],
    ["/guides/private-room-vs-restaurant-buyout", TEMPLATE_LASTMOD.editorial],
    ["/guides/questions-to-ask-before-booking-a-party-venue", TEMPLATE_LASTMOD.editorial],
    ["/guides/food-and-beverage-minimums-explained", TEMPLATE_LASTMOD.editorial],
    ["/guides/seated-vs-standing-capacity", "2026-12-23"],
    ["/guides/private-room-for-20-guests", "2026-12-24"],
    ["/guides/private-dining-room-for-20-guests", "2026-12-27"],
    ["/guides/kids-birthday-party-venue-cost", "2026-12-25"],
    ["/guides/event-space-hourly-rental-cost", "2026-12-26"],
    ["/guides/party-venues-that-allow-outside-food", "2026-12-26"],
    ...METROS.map(([id, , slug]) => [
      `/metros/${slug}`,
      latestChecked(listingsByMetro.get(id) || [], TEMPLATE_LASTMOD.metro),
    ]),
    ...pages
      .filter((page) => !noindexHubs.has(page.path))
      .map((page) => [page.path, latestChecked(page.venues, TEMPLATE_LASTMOD.guide)]),
    ...hubs
      .filter((hub) => !noindexHubs.has(`/cities/${hub.slug}`))
      .map((hub) => {
        const cityListings = listings.filter((listing) => citySlug(listing.city) === hub.slug);
        return [`/cities/${hub.slug}`, latestChecked(cityListings, TEMPLATE_LASTMOD.guide)];
      }),
    ...capacityHubs
      .filter((hub) => !noindexHubs.has(hub.path))
      .map((hub) => [hub.path, latestChecked(hub.venues, TEMPLATE_LASTMOD.guide)]),
    ...categoryHubs
      .filter((hub) => !noindexHubs.has(hub.path))
      .map((hub) => [hub.path, latestChecked(hub.venues, TEMPLATE_LASTMOD.guide)]),
  ];
  const staticEntries = paths.map(([pathName, date]) => ({ loc: `${SITE}${pathName}`, lastmod: date }));
  const metroEntries = new Map();
  for (const listing of listings) {
    if (thin.has(listing.id)) continue;
    if (!metroEntries.has(listing.metro)) metroEntries.set(listing.metro, []);
    metroEntries.get(listing.metro).push({
      loc: `${SITE}/venues/${listing.id}`,
      lastmod: fresherDate(listing.date_checked, TEMPLATE_LASTMOD.venue),
    });
  }
  return { staticEntries, metroEntries, lastmod: staticLastmod };
}

export function buildSitemaps({ staticEntries, metroEntries }) {
  const files = [
    {
      name: "sitemap-static.xml",
      lastmod: staticEntries.reduce((max, entry) => (entry.lastmod > max ? entry.lastmod : max), ""),
      body: renderUrlSet(staticEntries),
    },
  ];
  for (const [id, , slug] of METROS) {
    const entries = metroEntries.get(id) || [];
    files.push({
      name: `sitemap-${slug}.xml`,
      lastmod: entries.reduce((max, entry) => (entry.lastmod > max ? entry.lastmod : max), TEMPLATE_LASTMOD.venue),
      body: renderUrlSet(entries),
    });
  }
  return { index: renderSitemapIndex(files), files };
}

export function relatedHubLinks(citySlugValue, { pages = [], capacityHubs = [], categoryHubs = [], currentPath = "" } = {}) {
  const links = [];
  const seen = new Set(currentPath ? [currentPath] : []);
  const push = (href, label) => {
    if (!href || seen.has(href)) return;
    seen.add(href);
    links.push({ href, label });
  };
  push(`/cities/${citySlugValue}`, "City guide");
  for (const page of pages.filter((item) => item.city.slug === citySlugValue && item.indexable !== false)) {
    push(page.path, page.occasion?.label || page.spec?.label || "Guide");
  }
  for (const hub of [...categoryHubs, ...capacityHubs].filter(
    (item) => item.city.slug === citySlugValue && item.indexable !== false,
  )) {
    push(hub.path, hub.spec.label);
  }
  return links;
}

export function nearbyFactHubs(page, hubs, limit = 8) {
  return hubs
    .filter((item) => item.spec.id === page.spec.id && item.city.slug !== page.city.slug && item.city.metro === page.city.metro)
    .sort((a, b) => b.venues.length - a.venues.length || a.city.name.localeCompare(b.city.name))
    .slice(0, limit);
}

export function prepareVenueContext(
  listings,
  spaceCounts,
  imageCounts,
  guidePages,
  cityHubSlugs,
  spacesById = new Map(),
  indexPolicy = {},
) {
  const thin = new Set();
  for (const listing of listings) {
    if (
      isThinListing(listing, {
        spaces: spaceCounts.get(listing.id) || 0,
        images: imageCounts.get(listing.id) || 0,
      })
    )
      thin.add(listing.id);
  }
  const richIds = indexPolicy.richIds;
  const allowlistVenueIds = indexPolicy.allowlistVenueIds || new Set();
  const noindex = new Set();
  const indexableIds = new Set();
  for (const listing of listings) {
    const currentlyIndexable = !thin.has(listing.id);
    const keep =
      currentlyIndexable &&
      (!richIds || richIds.has(listing.id) || allowlistVenueIds.has(listing.id));
    if (keep) indexableIds.add(listing.id);
    else noindex.add(listing.id);
  }
  const titles = assignVenueTitles(listings, spacesById);
  const descriptions = assignVenueDescriptions(listings, spacesById);
  const byCity = new Map();
  const byMetro = new Map();
  for (const listing of listings) {
    const annotated = { ...listing, indexable: indexableIds.has(listing.id) };
    const key = `${listing.metro}\0${listing.city}`;
    if (!byCity.has(key)) byCity.set(key, []);
    byCity.get(key).push(annotated);
    if (!byMetro.has(listing.metro)) byMetro.set(listing.metro, []);
    byMetro.get(listing.metro).push(annotated);
  }
  const guidesByCity = new Map();
  for (const page of guidePages) {
    if (!guidesByCity.has(page.city.slug)) guidesByCity.set(page.city.slug, []);
    guidesByCity.get(page.city.slug).push(page);
  }
  function contextFor(listing) {
    const cityPeers = byCity.get(`${listing.metro}\0${listing.city}`) || [];
    const metroPeers = (byMetro.get(listing.metro) || []).filter((item) => item.city !== listing.city);
    const pool = cityPeers.length >= 7 ? cityPeers : [...cityPeers, ...metroPeers];
    const guides = [];
    if (cityHubSlugs.has(citySlug(listing.city))) {
      guides.push({ href: `/cities/${citySlug(listing.city)}`, label: `${listing.city} venues` });
    }
    const cityGuides = guidesByCity.get(citySlug(listing.city)) || [];
    for (const page of cityGuides) {
      if (!page.venues?.some((venue) => venue.id === listing.id)) continue;
      guides.push({
        href: page.path,
        label: page.occasion?.label || page.spec?.label || "Guide",
      });
      if (guides.length >= 6) break;
    }
    if (guides.length < 6) {
      for (const page of cityGuides) {
        if (guides.some((guide) => guide.href === page.path)) continue;
        guides.push({
          href: page.path,
          label: page.occasion?.label || page.spec?.label || "Guide",
        });
        if (guides.length >= 6) break;
      }
    }
    return {
      title: titles.get(listing.id),
      description: descriptions.get(listing.id),
      related: relatedVenues(listing, pool),
      guides,
      indexable: indexableIds.has(listing.id),
    };
  }
  return { thin, noindex, indexableIds, titles, descriptions, contextFor };
}

export function cityPath(city) {
  return `/cities/${citySlug(city)}`;
}

export function metroPath(metro) {
  return `/metros/${metroSlug(metro)}`;
}

export { citySlug };
