import { categoryLabel, fmt, metroLabel } from "./format.mjs";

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

function money(n) {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

function dollarAmounts(text) {
  const amounts = [];
  const re = /\$\s?(\d{1,3}(?:,\d{3})*|\d+)(?:\.\d{1,2})?/g;
  let match;
  while ((match = re.exec(text || ""))) {
    const n = Number(match[1].replaceAll(",", ""));
    if (n >= 8 && n <= 20000 && !(n >= 1990 && n <= 2030)) amounts.push(n);
  }
  return amounts;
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

export function pageFacts(page) {
  const published = page.venues.map(publishedCapacity).filter((n) => n != null);
  const unverified = page.venues.filter(
    (venue) => publishedCapacity(venue) == null && venue.listing_max_capacity != null,
  ).length;
  const neighborhoods = new Map();
  for (const venue of page.venues) {
    if (!venue.neighborhood) continue;
    neighborhoods.set(venue.neighborhood, (neighborhoods.get(venue.neighborhood) || 0) + 1);
  }
  const topNeighborhoods = [...neighborhoods.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3);
  const priced = page.venues.filter((venue) => (venue.published_pricing_text || "").trim());
  const amounts = priced.flatMap((venue) => dollarAmounts(venue.published_pricing_text));
  let capacity = `None of these ${page.city.name} listings include a guest count published by the venue.`;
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
  let price = "";
  if (priced.length) {
    price = `${fmt(priced.length)} of these venues publish a price or minimum on their own site.`;
    if (amounts.length >= 2) {
      price += ` The amounts on those pages run from ${money(Math.min(...amounts))} to ${money(Math.max(...amounts))}.`;
    }
    price += " Party Venue Finder has not verified them.";
  }
  const lead = occasionLead(page);
  const intro = [
    lead,
    capacity,
    neighborhood,
    price,
    "These are reference listings. Availability is not confirmed. A party brief goes only to verified venues. Free for venues and organizers during launch.",
  ]
    .filter(Boolean)
    .join(" ");
  return { lead, capacity, neighborhood, price, intro, h1: h1Text(page), priced: priced.length };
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
      a: "Verified venues that match the city, guest count, and occasion can respond. Unclaimed listings on this page are not contacted. Free for venues and organizers during launch.",
    },
  ];
  if (facts.price) {
    faqs.push({
      q: `What prices do these ${city} venues publish?`,
      a: facts.price,
    });
  }
  const description =
    facts.intro.length <= 180
      ? facts.intro
      : facts.intro.slice(0, 179).replace(/\s+\S*$/, "") + "…";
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
