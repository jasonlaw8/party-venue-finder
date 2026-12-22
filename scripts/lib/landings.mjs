import { categoryLabel, fmt, metroLabel } from "./format.mjs";
import { priceSentence, summarizePrices } from "./prices.mjs";

export const MIN_VENUES = 6;

export const PARTY_OPTIONS = [
  ["Birthday party", "Birthday or celebration"],
  ["Team offsite", "Company outing"],
  ["Holiday party", "Other gathering"],
  ["Rehearsal dinner", "Wedding-related event"],
  ["Baby or bridal shower", "Birthday or celebration"],
  ["Graduation", "Birthday or celebration"],
  ["Anniversary", "Birthday or celebration"],
  ["Private dining", "Group dinner"],
  ["Group dinner", "Group dinner"],
  ["Other gathering", "Other gathering"],
];

const DINING_CATEGORIES = [
  "restaurant",
  "bar_pub",
  "brewery_taproom",
  "winery_wine_bar",
  "distillery_cidery",
  "cafe",
];

export const OCCASIONS = [
  {
    id: "birthday",
    slug: "birthday-party-venues",
    label: "Birthday parties",
    noun: "birthday party venues",
    formValue: "Birthday party",
    tags: ["birthday", "kids_party"],
    mode: "tags",
  },
  {
    id: "team-offsite",
    slug: "team-offsite-venues",
    label: "Team offsites",
    noun: "team offsite venues",
    formValue: "Team offsite",
    tags: ["corporate_event", "team_outing"],
    mode: "tags",
  },
  {
    id: "holiday",
    slug: "holiday-party-venues",
    label: "Holiday parties",
    noun: "holiday party venues",
    formValue: "Holiday party",
    tags: ["holiday_party"],
    mode: "tags",
  },
  {
    id: "rehearsal",
    slug: "rehearsal-dinner-venues",
    label: "Rehearsal dinners",
    noun: "rehearsal dinner venues",
    formValue: "Rehearsal dinner",
    tags: ["rehearsal_dinner"],
    mode: "tags",
  },
  {
    id: "shower",
    slug: "baby-bridal-shower-venues",
    label: "Baby and bridal showers",
    noun: "baby and bridal shower venues",
    formValue: "Baby or bridal shower",
    tags: ["baby_shower", "bridal_shower"],
    mode: "tags",
  },
  {
    id: "graduation",
    slug: "graduation-party-venues",
    label: "Graduation parties",
    noun: "graduation party venues",
    formValue: "Graduation",
    tags: ["graduation"],
    mode: "tags",
  },
  {
    id: "anniversary",
    slug: "anniversary-party-venues",
    label: "Anniversaries",
    noun: "anniversary venues",
    formValue: "Anniversary",
    tags: ["anniversary"],
    mode: "tags",
  },
  {
    id: "private-dining",
    slug: "private-dining-venues",
    label: "Private dining",
    noun: "private dining venues",
    formValue: "Private dining",
    tags: [],
    categories: DINING_CATEGORIES,
    mode: "dining",
  },
];

const METRO_ORDER = [
  "bay_area",
  "los_angeles",
  "san_diego",
  "portland",
  "seattle",
  "sacramento",
  "new_york",
  "chicago",
  "austin",
  "miami",
  "dallas_fort_worth",
  "denver",
  "nashville",
  "boston",
  "atlanta",
  "phoenix",
  "washington_dc",
  "philadelphia",
  "houston",
  "las_vegas",
  "new_orleans",
  "minneapolis",
  "charlotte",
  "tampa",
  "orlando",
  "san_antonio",
];

const CITY_ORDER = [
  "San Francisco",
  "Oakland",
  "San Jose",
  "Berkeley",
  "Palo Alto",
  "San Mateo",
  "Walnut Creek",
  "Los Angeles",
  "San Diego",
  "Portland",
  "Seattle",
  "Sacramento",
  "New York",
  "Chicago",
  "Austin",
  "Miami",
  "Dallas",
  "Fort Worth",
  "Denver",
  "Nashville",
  "Boston",
  "Atlanta",
  "Phoenix",
  "Scottsdale",
  "Washington",
  "Philadelphia",
  "Houston",
  "Las Vegas",
  "New Orleans",
  "Minneapolis",
  "Saint Paul",
  "Charlotte",
  "Tampa",
  "Saint Petersburg",
  "Orlando",
  "San Antonio",
];

export function citySlug(name) {
  return String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function venueMatches(listing, occasion) {
  if (occasion.mode === "dining") {
    return (
      occasion.categories.includes(listing.category) &&
      (listing.occasion_tags.length > 0 || Boolean(listing.events_page_url))
    );
  }
  return listing.occasion_tags.some((tag) => occasion.tags.includes(tag));
}

export function publishedCapacity(listing) {
  const nums = [
    listing.max_capacity_any,
    listing.max_seated_capacity,
    listing.max_standing_capacity,
  ].filter((n) => n != null && n !== "");
  if (!nums.length) return null;
  return Math.max(...nums.map(Number));
}

function median(nums) {
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function cityRank(city) {
  const metro = METRO_ORDER.indexOf(city.metro);
  const pref = CITY_ORDER.indexOf(city.name);
  return [metro < 0 ? 99 : metro, pref < 0 ? 50 : pref, city.name];
}

function compareRank(a, b) {
  const left = cityRank(a);
  const right = cityRank(b);
  for (let i = 0; i < left.length; i++) {
    if (left[i] < right[i]) return -1;
    if (left[i] > right[i]) return 1;
  }
  return 0;
}

export function selectLandings(listings, min = MIN_VENUES) {
  const groups = new Map();
  for (const listing of listings) {
    const slug = citySlug(listing.city);
    if (!slug) continue;
    const key = `${listing.metro}\0${slug}`;
    if (!groups.has(key)) {
      groups.set(key, {
        name: listing.city,
        slug,
        metro: listing.metro,
        listings: [],
      });
    }
    groups.get(key).listings.push(listing);
  }
  const pages = [];
  for (const city of groups.values()) {
    for (const occasion of OCCASIONS) {
      const venues = city.listings
        .filter((listing) => venueMatches(listing, occasion))
        .sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
      if (venues.length < min) continue;
      pages.push({
        occasion,
        city: { name: city.name, slug: city.slug, metro: city.metro },
        venues,
        path: `/${occasion.slug}/${city.slug}`,
      });
    }
  }
  const occasionIndex = new Map(OCCASIONS.map((occasion, index) => [occasion.id, index]));
  pages.sort((a, b) => {
    const city = compareRank(a.city, b.city);
    if (city) return city;
    return occasionIndex.get(a.occasion.id) - occasionIndex.get(b.occasion.id);
  });
  return pages;
}

export function indexLandings(pages) {
  const byCity = new Map();
  const byOccasionMetro = new Map();
  for (const page of pages) {
    if (!byCity.has(page.city.slug)) byCity.set(page.city.slug, []);
    byCity.get(page.city.slug).push(page);
    const key = `${page.occasion.id}\0${page.city.metro}`;
    if (!byOccasionMetro.has(key)) byOccasionMetro.set(key, []);
    byOccasionMetro.get(key).push(page);
  }
  return { byCity, byOccasionMetro };
}

export function cityHubs(pages) {
  const map = new Map();
  for (const page of pages) {
    if (!map.has(page.city.slug)) {
      map.set(page.city.slug, { ...page.city, pages: [] });
    }
    map.get(page.city.slug).pages.push(page);
  }
  return [...map.values()].sort(compareRank);
}

export function mergeCityHubs(occasionHubs, extraPages = []) {
  const map = new Map(
    occasionHubs.map((hub) => [hub.slug, { ...hub, pages: [...hub.pages] }]),
  );
  for (const page of extraPages) {
    const city = page.city;
    if (!city?.slug || map.has(city.slug)) continue;
    map.set(city.slug, { name: city.name, slug: city.slug, metro: city.metro, pages: [] });
  }
  return [...map.values()].sort(compareRank);
}

function listNames(items) {
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function occasionLead(page) {
  const { occasion, venues, city } = page;
  const n = venues.length;
  if (occasion.id === "birthday") {
    const kids = venues.filter((venue) => venue.occasion_tags.includes("kids_party")).length;
    const named = kids ? "a birthday or a kids party" : "a birthday";
    return `${fmt(n)} venues in ${city.name} name ${named} on their own site.`;
  }
  if (occasion.id === "team-offsite") {
    const corporate = venues.filter((venue) =>
      venue.occasion_tags.includes("corporate_event"),
    ).length;
    const outing = venues.filter((venue) => venue.occasion_tags.includes("team_outing")).length;
    return `${fmt(n)} venues in ${city.name} name a corporate event or a team outing (${fmt(corporate)} corporate, ${fmt(outing)} team outing; a venue can name both).`;
  }
  if (occasion.id === "shower") {
    const baby = venues.filter((venue) => venue.occasion_tags.includes("baby_shower")).length;
    const bridal = venues.filter((venue) => venue.occasion_tags.includes("bridal_shower")).length;
    return `${fmt(n)} venues in ${city.name} name a baby shower or a bridal shower (${fmt(baby)} baby shower, ${fmt(bridal)} bridal shower).`;
  }
  if (occasion.id === "private-dining") {
    const counts = new Map();
    for (const venue of venues) {
      counts.set(venue.category, (counts.get(venue.category) || 0) + 1);
    }
    const top = [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 3)
      .map(([id, count]) => `${categoryLabel(id)} (${fmt(count)})`);
    return `${fmt(n)} restaurants, bars, and similar listings in ${city.name} publish an occasion or an events page (${top.join(", ")}). A private room is not confirmed.`;
  }
  const tag = occasion.tags[0].replaceAll("_", " ");
  return `${fmt(n)} venues in ${city.name} name a ${tag} on their own site.`;
}

function topCounts(items, limit) {
  const counts = new Map();
  for (const item of items) counts.set(item, (counts.get(item) || 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
    .slice(0, limit);
}

// Facts computed only from the listing rows passed in. Nothing here is invented.
export function venueFacts(venues, place) {
  const published = venues.map(publishedCapacity).filter((n) => n != null);
  const unverified = venues.filter(
    (venue) => publishedCapacity(venue) == null && venue.listing_max_capacity != null,
  ).length;
  const topNeighborhoods = topCounts(
    venues.map((venue) => venue.neighborhood).filter(Boolean),
    3,
  );
  const types = topCounts(venues.map((venue) => venue.category).filter(Boolean), 4)
    .map(([id, count]) => `${categoryLabel(id)} (${fmt(count)})`);
  const summary = summarizePrices(venues);
  let capacity = `None of these ${place} listings include a guest count published by the venue.`;
  if (published.length === 1) {
    capacity = `1 venue publishes a capacity of ${fmt(published[0])} guests.`;
  } else if (published.length > 1) {
    const min = Math.min(...published);
    const max = Math.max(...published);
    capacity =
      min === max
        ? `${fmt(published.length)} venues publish a capacity of ${fmt(min)} guests.`
        : `${fmt(published.length)} venues publish a capacity. Those figures run from ${fmt(min)} to ${fmt(max)} guests, with a median of ${fmt(median(published))}.`;
  }
  if (unverified) {
    capacity += ` ${fmt(unverified)} other listing${unverified === 1 ? "" : "s"} only show an unverified third-party guest count.`;
  }
  const neighborhood = topNeighborhoods.length
    ? `Neighborhoods named most often: ${topNeighborhoods
        .map(([name, count]) => `${name} (${fmt(count)})`)
        .join(", ")}.`
    : "These listings do not name a neighborhood.";
  const at20 = published.filter((n) => n >= 20).length;
  const at40 = published.filter((n) => n >= 40).length;
  const groupSize = published.length
    ? `${fmt(at20)} of the ${fmt(published.length)} venues with a published capacity list room for at least 20 guests, and ${fmt(at40)} for at least 40. Check each venue page for the room and layout.`
    : "";
  const withEvents = venues.filter((venue) => venue.events_page_url).length;
  const events = withEvents && withEvents < venues.length
    ? `${fmt(withEvents)} of these ${fmt(venues.length)} listings link to an events or private-party page on the venue's own site.`
    : "";
  const neighborhoodRows = topCounts(
    venues.map((venue) => venue.neighborhood).filter(Boolean),
    8,
  );
  const typeRows = topCounts(venues.map((venue) => venue.category).filter(Boolean), 6);
  const tiers = [
    ["8–15 guests", 8, 15],
    ["16–24 guests", 16, 24],
    ["25–40 guests", 25, 40],
    ["41 or more guests", 41, Infinity],
  ].map(([label, min, max]) => ({
    label,
    count: published.filter((n) => n >= min && n <= max).length,
  }));
  const fitSmall = published.filter((n) => n >= 8 && n <= 40).length;
  const fitLarge = published.filter((n) => n > 40).length;
  const planning = [];
  if (published.length) {
    planning.push(
      `${fmt(fitSmall)} venue${fitSmall === 1 ? "" : "s"} ${fitSmall === 1 ? "publishes" : "publish"} a largest capacity between 8 and 40 guests, which is the group size this site is built around. ${fmt(fitLarge)} ${fitLarge === 1 ? "publishes" : "publish"} 41 or more, which can still work when a smaller room is available.`,
    );
  } else {
    planning.push(
      "Ask each venue for a seated count for 8–40 guests. Many listings here have not published a capacity on their own site.",
    );
  }
  if (summary.range) {
    planning.push(
      `Published dollar amounts on this page cluster around a median of $${Math.round(summary.median).toLocaleString("en-US")}. Those figures mix per-person prices, room fees, and minimums, so treat them as a planning range and ask venues to quote the same guest count.`,
    );
  }
  if (neighborhoodRows.length) {
    planning.push(
      `Start with the neighborhoods that appear most often, then post one party so matching venues can reply with a room, a time, and a price.`,
    );
  } else {
    planning.push(
      "These listings do not name a neighborhood, so compare venues by published capacity, category, and pricing text, then post one party for quotes.",
    );
  }
  return {
    published,
    capacity,
    neighborhood,
    neighborhoodRows,
    typeRows,
    tiers,
    types: types.length ? `Listing types: ${types.join(", ")}.` : "",
    groupSize,
    events,
    price: priceSentence(summary),
    priceSummary: summary,
    priced: summary.venues,
    planning,
    fitSmall,
    fitLarge,
  };
}

export function pageFacts(page) {
  const city = page.city.name;
  const facts = venueFacts(page.venues, city);
  const { capacity, neighborhood, price } = facts;
  const lead = occasionLead(page);
  const intro = [
    lead,
    capacity,
    neighborhood,
    price,
    "Post your party once and compare quotes from local venues — free. These are reference listings. Availability is not confirmed. A party brief goes only to verified venues.",
  ]
    .filter(Boolean)
    .join(" ");
  return { ...facts, lead, intro, h1: h1Text(page) };
}

function h1Text(page) {
  const city = page.city.name;
  const labels = {
    birthday: `Birthday party venues in ${city}`,
    "team-offsite": `Team offsite venues in ${city}`,
    holiday: `Holiday party venues in ${city}`,
    rehearsal: `Rehearsal dinner venues in ${city}`,
    shower: `Baby and bridal shower venues in ${city}`,
    graduation: `Graduation party venues in ${city}`,
    anniversary: `Anniversary venues in ${city}`,
    "private-dining": `Private dining venues in ${city}`,
  };
  return labels[page.occasion.id] || `${page.occasion.label} in ${city}`;
}

export function pageCopy(page) {
  const facts = pageFacts(page);
  const city = page.city.name;
  const noun = page.occasion.noun;
  const faqs = [
    {
      q: `How many ${noun} are listed in ${city}?`,
      a: facts.lead,
    },
    {
      q: `What guest counts do these ${city} venues publish?`,
      a: facts.capacity,
    },
    {
      q: `Which ${city} neighborhoods show up most often?`,
      a: facts.neighborhood,
    },
    {
      q: `Does this page confirm that a date is open?`,
      a: "No. Party Venue Finder has not verified availability. Capacities and prices on this page are only what the venues published on their own sites.",
    },
    {
      q: `Who is contacted if I post a party in ${city}?`,
      a: "Verified venues that match the city, guest count, and occasion can respond. A brief goes only to verified venues. Free for venues and organizers during launch.",
    },
  ];
  if (facts.types) faqs.push({ q: `What kinds of ${city} venues are on this page?`, a: facts.types });
  if (facts.groupSize) {
    faqs.push({ q: `Which of these ${city} venues have room for a bigger group?`, a: facts.groupSize });
  }
  if (facts.events) {
    faqs.push({ q: `Do these ${city} venues have their own events pages?`, a: facts.events });
  }
  if (facts.price) {
    faqs.push({
      q: `What prices do these ${city} venues publish?`,
      a: facts.price,
    });
  }
  const priceBit = facts.priceSummary?.range
    ? ` Typical published prices center near $${Math.round(facts.priceSummary.median).toLocaleString("en-US")}.`
    : "";
  const description = `${fmt(page.venues.length)} ${noun} in ${city} for parties of 8–40.${priceBit} Compare quotes from local venues — free.`;
  return { ...facts, faqs, description };
}

export function defaultPartyOption(listing) {
  const tags = new Set(listing.occasion_tags || []);
  if (tags.has("birthday") || tags.has("kids_party")) return "Birthday party";
  if (tags.has("corporate_event") || tags.has("team_outing")) return "Team offsite";
  if (tags.has("holiday_party")) return "Holiday party";
  if (tags.has("rehearsal_dinner")) return "Rehearsal dinner";
  if (tags.has("baby_shower") || tags.has("bridal_shower")) return "Baby or bridal shower";
  if (tags.has("graduation")) return "Graduation";
  if (tags.has("anniversary")) return "Anniversary";
  if (DINING_CATEGORIES.includes(listing.category)) return "Private dining";
  return "Group dinner";
}

export function nearbyPages(page, index, limit = 8) {
  const key = `${page.occasion.id}\0${page.city.metro}`;
  return (index.byOccasionMetro.get(key) || [])
    .filter((item) => item.city.slug !== page.city.slug)
    .sort((a, b) => b.venues.length - a.venues.length || a.city.name.localeCompare(b.city.name))
    .slice(0, limit);
}

export function siblingPages(page, index) {
  return (index.byCity.get(page.city.slug) || []).filter(
    (item) => item.occasion.id !== page.occasion.id,
  );
}

export function metroName(id) {
  return metroLabel(id);
}

export function describeList(items) {
  return listNames(items);
}
