import { isLogoImage } from "./clean.mjs";
import { categoryLabel, esc, fmt, metroSlug, SITE } from "./format.mjs";
import { citySlug, MIN_VENUES, publishedCapacity } from "./landings.mjs";

export const TITLE_SUFFIX = " | PartyVenueFinder.com";

const THIN_FACT_LIMIT = 2;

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
    " Availability is not confirmed.",
    " Party Venue Finder has not verified the details.",
    " Reference listing for the West Coast directory.",
  ];
  for (const pad of pads) {
    if (value.length >= 120) break;
    value = `${value}${pad}`.replace(/\s+/g, " ").trim();
  }
  if (value.length > 155) {
    const cut = value.slice(0, 155);
    const word = cut.replace(/\s+\S*$/, "").trim();
    value = word.length >= 120 ? word : cut.trim();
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
      titles.set(group[0].id, brandTitle(`${group[0].name} in ${group[0].city}`));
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
        titles.set(rows[0].id, brandTitle(`${rows[0].name}, ${rows[0].neighborhood}`));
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
    const parts = [`${listing.name} in ${place} is a ${kind} listing.`];
    if (cap) parts.push(`A published capacity reaches ${fmt(cap)} guests.`);
    else parts.push("A guest count is shown only when the venue published one.");
    if ((listing.published_pricing_text || "").trim())
      parts.push("The venue also published a price or minimum.");
    parts.push("Availability is not confirmed.");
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

export function dollarAmounts(text) {
  const amounts = [];
  const re = /\$\s?(\d{1,3}(?:,\d{3})*|\d+)(?:\.\d{1,2})?/g;
  let match;
  while ((match = re.exec(text || ""))) {
    const n = Number(match[1].replaceAll(",", ""));
    if (n >= 8 && n <= 20000 && !(n >= 1990 && n <= 2030)) amounts.push(n);
  }
  return amounts;
}

function median(nums) {
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function priceSummary(amounts) {
  if (amounts.length < 3) return null;
  return {
    count: amounts.length,
    low: Math.min(...amounts),
    high: Math.max(...amounts),
    median: median(amounts),
  };
}

export function bayAreaPrices(listings, occasions) {
  const rows = listings.filter((listing) => listing.metro === "bay_area");
  const byCity = new Map();
  const byOccasion = new Map();
  for (const listing of rows) {
    const amounts = dollarAmounts(listing.published_pricing_text);
    if (!amounts.length) continue;
    if (!byCity.has(listing.city)) byCity.set(listing.city, []);
    byCity.get(listing.city).push(...amounts);
    for (const occasion of occasions) {
      if (!listing.occasion_tags.some((tag) => occasion.tags.includes(tag))) continue;
      if (!byOccasion.has(occasion.id)) byOccasion.set(occasion.id, { occasion, amounts: [] });
      byOccasion.get(occasion.id).amounts.push(...amounts);
    }
  }
  const cities = [...byCity.entries()]
    .map(([city, amounts]) => ({ city, ...priceSummary(amounts) }))
    .filter((row) => row.count)
    .sort((a, b) => a.city.localeCompare(b.city));
  const occasionRows = [...byOccasion.values()]
    .map((row) => ({ ...row, ...priceSummary(row.amounts) }))
    .filter((row) => row.count)
    .sort((a, b) => a.occasion.label.localeCompare(b.occasion.label));
  return { cities, occasionRows, venueCount: rows.length };
}

export function latestChecked(listings) {
  const dates = listings.map((listing) => listing.date_checked).filter(Boolean).sort();
  return dates.at(-1) || "2026-12-06";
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

export function collectSitemapEntries({ listings, pages, hubs, capacityHubs, categoryHubs, thin }) {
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
    ...pages.map((page) => [page.path, latestChecked(page.venues)]),
    ...hubs.map((hub) => [`/cities/${hub.slug}`, lastmod]),
    ...capacityHubs.map((hub) => [hub.path, latestChecked(hub.venues)]),
    ...categoryHubs.map((hub) => [hub.path, latestChecked(hub.venues)]),
  ];
  const staticEntries = paths.map(([pathName, date]) => ({ loc: `${SITE}${pathName}`, lastmod: date }));
  const metroEntries = new Map();
  for (const listing of listings) {
    if (thin.has(listing.id)) continue;
    if (!metroEntries.has(listing.metro)) metroEntries.set(listing.metro, []);
    metroEntries.get(listing.metro).push({
      loc: `${SITE}/venues/${listing.id}`,
      lastmod: listing.date_checked || lastmod,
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
    for (const page of guidesByCity.get(citySlug(listing.city)) || []) {
      if (!page.venues?.some((venue) => venue.id === listing.id)) continue;
      guides.push({
        href: page.path,
        label: page.occasion?.label || page.spec?.label || "Guide",
      });
      if (guides.length >= 6) break;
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
