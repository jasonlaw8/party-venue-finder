import { isLogoImage } from "./clean.mjs";
import { categoryLabel, esc, fmt, metroSlug, SITE } from "./format.mjs";
import { citySlug, MIN_VENUES, publishedCapacity } from "./landings.mjs";
import { dollarAmounts, summarizePrices } from "./prices.mjs";

export const TITLE_SUFFIX = " | PartyVenueFinder.com";
export const CONTENT_LASTMOD = new Date().toISOString().slice(0, 10);

const THIN_FACT_LIMIT = 2;

export function indefinite(noun) {
  const text = String(noun || "").trim();
  return /^[aeiou]/i.test(text) ? `an ${text}` : `a ${text}`;
}

export function fresherDate(...dates) {
  return dates.filter(Boolean).sort().at(-1) || CONTENT_LASTMOD;
}

export function isThinListing(listing, counts = {}) {
  const facts = [
    listing.max_capacity_any != null ||
      listing.max_seated_capacity != null ||
      listing.max_standing_capacity != null,
    Boolean((listing.published_pricing_text || "").trim()),
    listing.occasion_tags.length > 0,
    (counts.spaces || 0) > 0,
    (counts.images || 0) > 0,
    Boolean(listing.neighborhood),
  ].filter(Boolean).length;
  return facts <= THIN_FACT_LIMIT;
}

export function brandTitle(lead) {
  const text = String(lead || "").replace(/\s+/g, " ").trim();
  return `${text}${TITLE_SUFFIX}`;
}

export function clampDescription(text) {
  let value = String(text || "").replace(/\s+/g, " ").trim();
  const pads = [
    " Compare quotes from local venues — free.",
    " Built for parties of 8–40 guests.",
    " Free for organizers during launch.",
  ];
  for (const pad of pads) {
    if (value.length >= 120) break;
    if (value.includes(pad.trim())) continue;
    value = `${value}${pad}`.replace(/\s+/g, " ").trim();
  }
  if (value.length > 155) {
    const cut = value.slice(0, 155);
    const sentence = cut.replace(/[^.!?]*$/, "").trim();
    const word = cut.replace(/\s+\S*$/, "").trim();
    if (sentence.length >= 120) value = sentence;
    else value = word.length >= 120 ? word : cut.trim();
  }
  return value;
}

export function assignVenueTitles(listings) {
  const groups = new Map();
  for (const listing of listings) {
    const key = `${listing.name}\0${listing.city}`.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(listing);
  }
  const titles = new Map();
  for (const group of groups.values()) {
    if (group.length === 1) {
      titles.set(group[0].id, brandTitle(`${group[0].name} in ${group[0].city} for 8–40 guests`));
      continue;
    }
    const byHood = new Map();
    for (const listing of group) {
      const hood = listing.neighborhood || "";
      if (!byHood.has(hood)) byHood.set(hood, []);
      byHood.get(hood).push(listing);
    }
    for (const rows of byHood.values()) {
      if (rows.length === 1 && rows[0].neighborhood) {
        titles.set(rows[0].id, brandTitle(`${rows[0].name}, ${rows[0].neighborhood} for 8–40 guests`));
      } else {
        for (const listing of rows) {
          const place = listing.neighborhood || listing.city;
          titles.set(listing.id, brandTitle(`${listing.name}, ${place} (${listing.id})`));
        }
      }
    }
  }
  const seen = new Map();
  for (const [id, title] of titles) {
    if (!seen.has(title)) seen.set(title, []);
    seen.get(title).push(id);
  }
  const byId = new Map(listings.map((listing) => [listing.id, listing]));
  for (const ids of seen.values()) {
    if (ids.length === 1) continue;
    for (const id of ids) {
      const listing = byId.get(id);
      titles.set(id, brandTitle(`${listing.name} ${listing.id}`));
    }
  }
  return titles;
}

export function assignVenueDescriptions(listings) {
  const drafts = new Map();
  for (const listing of listings) {
    const place = listing.neighborhood
      ? `${listing.neighborhood}, ${listing.city}`
      : listing.city;
    const kind = categoryLabel(listing.category).toLowerCase();
    const cap = publishedCapacity(listing);
    const parts = [`${listing.name} is ${indefinite(kind)} in ${place} for parties of 8–40.`];
    if (cap) parts.push(`Published capacity reaches ${fmt(cap)} guests.`);
    parts.push("Compare quotes from local venues — free.");
    drafts.set(listing.id, clampDescription(parts.join(" ")));
  }
  const seen = new Map();
  for (const [id, text] of drafts) {
    if (!seen.has(text)) seen.set(text, []);
    seen.get(text).push(id);
  }
  for (const [text, ids] of seen) {
    if (ids.length === 1) continue;
    for (const id of ids) {
      const tagged = clampDescription(text.replace(/\.$/, "") + ` Ref ${id}.`);
      drafts.set(id, tagged.length >= 120 ? tagged : clampDescription(`${text} Ref ${id}.`));
    }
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

export function bayAreaPrices(listings, occasions) {
  const rows = listings.filter((listing) => listing.metro === "bay_area");
  const byCity = new Map();
  const byOccasion = new Map();
  for (const listing of rows) {
    if (!dollarAmounts(listing.published_pricing_text).length) continue;
    if (!byCity.has(listing.city)) byCity.set(listing.city, []);
    byCity.get(listing.city).push(listing);
    for (const occasion of occasions) {
      if (!listing.occasion_tags.some((tag) => occasion.tags.includes(tag))) continue;
      if (!byOccasion.has(occasion.id)) byOccasion.set(occasion.id, { occasion, venues: [] });
      byOccasion.get(occasion.id).venues.push(listing);
    }
  }
  const cities = [...byCity.entries()]
    .map(([city, venues]) => ({ city, ...summarizePrices(venues) }))
    .filter((row) => row.range)
    .sort((a, b) => a.city.localeCompare(b.city));
  const occasionRows = [...byOccasion.values()]
    .map((row) => ({ occasion: row.occasion, ...summarizePrices(row.venues) }))
    .filter((row) => row.range)
    .sort((a, b) => a.occasion.label.localeCompare(b.occasion.label));
  return { cities, occasionRows, venueCount: rows.length };
}

export function latestChecked(listings) {
  const dates = listings.map((listing) => listing.date_checked).filter(Boolean).sort();
  return fresherDate(dates.at(-1), CONTENT_LASTMOD);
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

export function classifyHubs(pages, capacityHubs, categoryHubs) {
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
  const lastmod = latestChecked(listings);
  const paths = [
    ["/", lastmod],
    ["/venues", lastmod],
    ["/occasions", lastmod],
    ["/cities", lastmod],
    ["/pricing", lastmod],
    ["/metros/portland", lastmod],
    ["/metros/bay-area", lastmod],
    ["/metros/seattle", lastmod],
    ["/metros/los-angeles", lastmod],
    ["/metros/san-diego", lastmod],
    ["/metros/sacramento", lastmod],
    ...pages
      .filter((page) => !noindexHubs.has(page.path))
      .map((page) => [page.path, fresherDate(latestChecked(page.venues), CONTENT_LASTMOD)]),
    ...hubs.map((hub) => [`/cities/${hub.slug}`, lastmod]),
    ...capacityHubs
      .filter((hub) => !noindexHubs.has(hub.path))
      .map((hub) => [hub.path, fresherDate(latestChecked(hub.venues), CONTENT_LASTMOD)]),
    ...categoryHubs
      .filter((hub) => !noindexHubs.has(hub.path))
      .map((hub) => [hub.path, fresherDate(latestChecked(hub.venues), CONTENT_LASTMOD)]),
  ];
  const staticEntries = paths.map(([pathName, date]) => ({ loc: `${SITE}${pathName}`, lastmod: date }));
  const metroEntries = new Map();
  for (const listing of listings) {
    if (thin.has(listing.id)) continue;
    if (!metroEntries.has(listing.metro)) metroEntries.set(listing.metro, []);
    metroEntries.get(listing.metro).push({
      loc: `${SITE}/venues/${listing.id}`,
      lastmod: fresherDate(listing.date_checked, CONTENT_LASTMOD),
    });
  }
  return { staticEntries, metroEntries, lastmod };
}

export function buildSitemaps({ listings, staticEntries, metroEntries }) {
  const lastmod = latestChecked(listings);
  const files = [
    {
      name: "sitemap-static.xml",
      lastmod,
      body: renderUrlSet(staticEntries),
    },
  ];
  for (const [id, , slug] of [
    ["portland", "Portland", "portland"],
    ["bay_area", "Bay Area", "bay-area"],
    ["seattle", "Seattle", "seattle"],
    ["los_angeles", "Los Angeles", "los-angeles"],
    ["san_diego", "San Diego", "san-diego"],
    ["sacramento", "Sacramento", "sacramento"],
  ]) {
    const entries = metroEntries.get(id) || [];
    files.push({
      name: `sitemap-${slug}.xml`,
      lastmod: entries.reduce((max, entry) => (entry.lastmod > max ? entry.lastmod : max), lastmod),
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

export function prepareVenueContext(listings, spaceCounts, imageCounts, guidePages, cityHubSlugs) {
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
  const titles = assignVenueTitles(listings);
  const descriptions = assignVenueDescriptions(listings);
  const byCity = new Map();
  const byMetro = new Map();
  for (const listing of listings) {
    const annotated = { ...listing, indexable: !thin.has(listing.id) };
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
      indexable: !thin.has(listing.id),
    };
  }
  return { thin, titles, descriptions, contextFor };
}

export function cityPath(city) {
  return `/cities/${citySlug(city)}`;
}

export function metroPath(metro) {
  return `/metros/${metroSlug(metro)}`;
}

export { citySlug };
