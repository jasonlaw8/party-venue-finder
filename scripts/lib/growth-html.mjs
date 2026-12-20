import { categoryLabel, esc, fmt, metroLabel, metroSlug, SITE } from "./format.mjs";
import {
  bayAreaPrices,
  brandTitle,
  clampDescription,
  nearbyFactHubs,
  relatedHubLinks,
} from "./seo.mjs";
import { MAX_PLAUSIBLE, MIN_PLAUSIBLE, money } from "./prices.mjs";
import { renderDocument } from "./html.mjs";
import { renderPartyForm, renderPostPartyCta } from "./forms.mjs";
import {
  cityHubs,
  mergeCityHubs,
  metroName,
  nearbyPages,
  OCCASIONS,
  pageCopy,
  siblingPages,
  venueFacts,
} from "./landings.mjs";

function json(data) {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}

function pills(links) {
  if (!links.length) return "";
  return `<ul class="tags">${links
    .map((link) => `<li><a href="${esc(link.href)}">${esc(link.label)}</a></li>`)
    .join("")}</ul>`;
}

function venueGrid(venues) {
  return `<ul class="landing-grid">${venues
    .map((venue) => {
      const place = [venue.neighborhood, venue.city].filter(Boolean).join(" · ");
      const capacity =
        venue.max_capacity_any != null ||
        venue.max_seated_capacity != null ||
        venue.max_standing_capacity != null
          ? `Up to ${fmt(
              Math.max(
                ...[
                  venue.max_capacity_any,
                  venue.max_seated_capacity,
                  venue.max_standing_capacity,
                ].filter((n) => n != null),
              ),
            )} guests published`
          : venue.listing_max_capacity != null
            ? "Guest count not verified"
            : "Capacity not published";
      return `<li><a href="/venues/${esc(venue.id)}"><strong>${esc(venue.name)}</strong><span>${esc(place)}</span><span>${esc(capacity)}</span></a></li>`;
    })
    .join("")}</ul>`;
}

function faqHtml(faqs) {
  return `<section class="faq"><h2>Questions</h2>${faqs
    .map(
      (item) =>
        `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`,
    )
    .join("")}</section>`;
}

function localGuideHtml(facts, city) {
  const neighborhoods = facts.neighborhoodRows?.length
    ? `<section><h2>Neighborhoods in ${esc(city)}</h2><ul class="metro-list">${facts.neighborhoodRows
        .map(([name, count]) => `<li>${esc(name)} <span>${fmt(count)} venue${count === 1 ? "" : "s"}</span></li>`)
        .join("")}</ul></section>`
    : "";
  const tiers = facts.published?.length
    ? `<section><h2>Published capacity for 8–40 guest parties</h2><ul class="metro-list">${facts.tiers
        .map((tier) => `<li>${esc(tier.label)} <span>${fmt(tier.count)} venue${tier.count === 1 ? "" : "s"}</span></li>`)
        .join("")}</ul><p>These counts use the largest capacity each venue published. A larger room can still host 8–40 guests when a smaller space is available.</p></section>`
    : "";
  const mix = facts.typeRows?.length
    ? `<section><h2>Venue mix</h2><ul class="metro-list">${facts.typeRows
        .map(([id, count]) => `<li>${esc(categoryLabel(id))} <span>${fmt(count)}</span></li>`)
        .join("")}</ul></section>`
    : "";
  const planning = facts.planning?.length
    ? `<section><h2>Planning notes from these listings</h2>${facts.planning
        .map((line) => `<p>${esc(line)}</p>`)
        .join("")}</section>`
    : "";
  return `${neighborhoods}${tiers}${mix}${planning}`;
}

function relatedHtml(title, links) {
  if (!links.length) return "";
  return `<section><h2>${esc(title)}</h2>${pills(links)}</section>`;
}

function graphLd(nodes) {
  return json({ "@context": "https://schema.org", "@graph": nodes });
}

export function renderLandingPage(page, index, related = {}) {
  const copy = pageCopy(page);
  const canonical = `${SITE}${page.path}`;
  const nearby = nearbyPages(page, index);
  const siblings = siblingPages(page, index);
  const cityLinks = relatedHubLinks(page.city.slug, {
    pages: [],
    capacityHubs: related.capacityHubs || [],
    categoryHubs: related.categoryHubs || [],
    currentPath: page.path,
  }).filter((link) => link.href !== `/cities/${page.city.slug}`);
  const crumbs = [
    { name: "Home", item: `${SITE}/` },
    { name: "Occasions", item: `${SITE}/occasions` },
    { name: page.occasion.label, item: `${SITE}/occasions#${page.occasion.id}` },
    { name: page.city.name, item: canonical },
  ];
  const ld = graphLd([
    {
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        item: crumb.item,
      })),
    },
    {
      "@type": "ItemList",
      name: copy.h1,
      numberOfItems: page.venues.length,
      itemListElement: page.venues.map((venue, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: venue.name,
        url: `${SITE}/venues/${venue.id}`,
      })),
    },
    {
      "@type": "FAQPage",
      mainEntity: copy.faqs.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    },
  ]);
  const main = `<article class="wrap directory-page">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <a href="/occasions">Occasions</a> <span aria-hidden="true">/</span> <a href="/occasions#${esc(page.occasion.id)}">${esc(page.occasion.label)}</a> <span aria-hidden="true">/</span> <span>${esc(page.city.name)}</span></nav>
<h1>${esc(copy.h1)}</h1>
${renderPostPartyCta()}
<p>${esc(copy.intro)}</p>
<p><a href="/cities/${esc(page.city.slug)}">${esc(page.city.name)} venue guides</a> · <a href="/metros/${esc(metroSlug(page.city.metro))}">${esc(metroName(page.city.metro))}</a> · <a href="/venues?metro=${esc(page.city.metro)}&amp;city=${esc(page.city.name)}">All ${esc(page.city.name)} listings</a></p>
${localGuideHtml(copy, page.city.name)}
<h2>${esc(fmt(page.venues.length))} matching venues</h2>
${venueGrid(page.venues)}
${relatedHtml(
  `Other occasions in ${page.city.name}`,
  siblings.map((item) => ({ href: item.path, label: item.occasion.label })),
)}
${relatedHtml(`More ${page.city.name} venue types`, cityLinks)}
${relatedHtml(
  `${page.occasion.label} in nearby cities`,
  nearby.map((item) => ({
    href: item.path,
    label: `${item.city.name} (${fmt(item.venues.length)})`,
  })),
)}
${faqHtml(copy.faqs)}
${renderPartyForm({ occasion: page.occasion.formValue, city: page.city.name })}
</article>`;
  return renderDocument({
    title: brandTitle(`${copy.h1} for 8–40 guests`),
    description: clampDescription(copy.description),
    canonical,
    jsonLdText: ld,
    body: ` data-page="occasion_city" data-occasion="${esc(page.occasion.formValue)}" data-city="${esc(page.city.name)}"`,
    extra: `<script src="/party.js" defer></script>`,
    robots: page.indexable === false ? "noindex,follow" : "index,follow",
    main,
  });
}

export function renderOccasionsHub(pages) {
  const canonical = `${SITE}/occasions`;
  const groups = OCCASIONS.map((occasion) => {
    const rows = pages.filter((page) => page.occasion.id === occasion.id);
    return { occasion, rows };
  }).filter((group) => group.rows.length);
  const main = `<article class="wrap directory-page">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <span>Occasions</span></nav>
<h1>Party venues by occasion</h1>
${renderPostPartyCta()}
<p>Guides for West Coast cities where at least six venues name the occasion, or, for private dining, publish a dining category and an events page. Compare quotes from local venues — free. Availability is not confirmed.</p>
${groups
  .map((group) => {
    const cities = group.rows
      .map(
        (page) =>
          `<li><a href="${esc(page.path)}">${esc(page.city.name)}</a> <span>${fmt(page.venues.length)}</span></li>`,
      )
      .join("");
    return `<section id="${esc(group.occasion.id)}"><h2>${esc(group.occasion.label)}</h2><ul class="metro-list">${cities}</ul></section>`;
  })
  .join("")}
<p><a href="/cities">Browse by city</a></p>
${renderPartyForm()}
</article>`;
  const ld = graphLd([
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: "Occasions", item: canonical },
      ],
    },
    {
      "@type": "ItemList",
      name: "Party venues by occasion",
      numberOfItems: pages.length,
      itemListElement: pages.map((page, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: pageCopy(page).h1,
        url: `${SITE}${page.path}`,
      })),
    },
  ]);
  return renderDocument({
    title: brandTitle("Party venues by occasion for 8–40 guests"),
    description: clampDescription(
      "Birthday, shower, anniversary, holiday, and private dining guides for West Coast parties of 8–40. Compare quotes from local venues — free.",
    ),
    canonical,
    jsonLdText: ld,
    extra: `<script src="/party.js" defer></script>`,
    main,
  });
}

export function renderCitiesHub(pages, extraHubs = []) {
  const hubs = mergeCityHubs(cityHubs(pages), extraHubs);
  const canonical = `${SITE}/cities`;
  const byMetro = new Map();
  for (const hub of hubs) {
    if (!byMetro.has(hub.metro)) byMetro.set(hub.metro, []);
    byMetro.get(hub.metro).push(hub);
  }
  const main = `<article class="wrap directory-page">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <span>Cities</span></nav>
<h1>Party venues by city</h1>
${renderPostPartyCta()}
<p>City guides for West Coast parties of 8–40 guests. Bay Area cities are listed first. Compare quotes from local venues — free.</p>
${[...byMetro.entries()]
  .map(([metro, cities]) => {
    const links = cities
      .map(
        (city) =>
          `<li><a href="/cities/${esc(city.slug)}">${esc(city.name)}</a> <span>${fmt(city.pages.length)} occasion${city.pages.length === 1 ? "" : "s"}</span></li>`,
      )
      .join("");
    return `<section><h2>${esc(metroLabel(metro))}</h2><ul class="metro-list">${links}</ul></section>`;
  })
  .join("")}
<p><a href="/occasions">Browse by occasion</a></p>
${renderPartyForm()}
</article>`;
  return renderDocument({
    title: brandTitle("West Coast party venues by city"),
    description: clampDescription(
      "City guides for party venues in San Francisco, Los Angeles, Seattle, Portland, San Diego, and Sacramento. Compare quotes from local venues — free.",
    ),
    canonical,
    jsonLdText: graphLd([
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Cities", item: canonical },
        ],
      },
    ]),
    extra: `<script src="/party.js" defer></script>`,
    main,
  });
}

export function renderCityHub(hub, listings, related = {}) {
  const inCity = listings.filter(
    (listing) => listing.metro === hub.metro && listing.city === hub.name,
  );
  const canonical = `${SITE}/cities/${hub.slug}`;
  const facts = venueFacts(inCity, hub.name);
  const extra = [];
  if (facts.types) extra.push({ q: `What kinds of venues are listed in ${hub.name}?`, a: facts.types });
  extra.push({ q: `What guest counts do ${hub.name} venues publish?`, a: facts.capacity });
  if (facts.groupSize) {
    extra.push({ q: `Which ${hub.name} venues have room for a bigger group?`, a: facts.groupSize });
  }
  extra.push({ q: `Which ${hub.name} neighborhoods show up most often?`, a: facts.neighborhood });
  if (facts.price) extra.push({ q: `What prices do ${hub.name} venues publish?`, a: facts.price });
  const occasionLine = hub.pages.length
    ? `Guides with at least six matching venues: ${hub.pages.map((page) => `${page.occasion.label} (${fmt(page.venues.length)})`).join(", ")}.`
    : `No occasion guide in ${hub.name} has six matching venues yet. Category and capacity guides are listed on this page when they exist.`;
  const faqs = [
    {
      q: `How many venues are listed in ${hub.name}?`,
      a: `${fmt(inCity.length)} restaurants, bars, and event spaces in ${hub.name} are in the Party Venue Finder directory.`,
    },
    {
      q: `Which occasions have a guide for ${hub.name}?`,
      a: occasionLine,
    },
    ...extra,
    {
      q: `Are these ${hub.name} venues confirmed for a date?`,
      a: "No. Listings are reference pages. A brief goes only to verified venues, and availability is not confirmed.",
    },
    {
      q: `What does it cost to post a party or claim a venue?`,
      a: "Free for venues and organizers during launch. There is no monthly fee and no proposal cap.",
    },
  ];
  const typeLinks = relatedHubLinks(hub.slug, {
    pages: [],
    capacityHubs: related.capacityHubs || [],
    categoryHubs: related.categoryHubs || [],
    currentPath: `/cities/${hub.slug}`,
  }).filter((link) => link.href !== `/cities/${hub.slug}`);
  const priceBit = facts.priceSummary?.range
    ? ` Typical published prices center near ${money(facts.priceSummary.median)}.`
    : "";
  const featured = inCity
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1))
    .slice(0, 8);
  const main = `<article class="wrap directory-page">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <a href="/cities">Cities</a> <span aria-hidden="true">/</span> <span>${esc(hub.name)}</span></nav>
<h1>Event venues in ${esc(hub.name)}</h1>
${renderPostPartyCta()}
<p>${esc(faqs[0].a)} Compare quotes from local venues — free. ${esc(metroName(hub.metro))} is the metro. Built for parties of 8–40 guests.</p>
${
  hub.pages.length
    ? `<h2>Occasion guides in ${esc(hub.name)}</h2><ul class="metro-list">${hub.pages
        .map(
          (page) =>
            `<li><a href="${esc(page.path)}">${esc(page.occasion.label)}</a> <span>${fmt(page.venues.length)} venues</span></li>`,
        )
        .join("")}</ul>`
    : ""
}
${relatedHtml(`Venue types and group sizes in ${hub.name}`, typeLinks)}
${localGuideHtml(facts, hub.name)}
${
  featured.length
    ? `<h2>Venues in ${esc(hub.name)}</h2>${venueGrid(featured)}<p><a href="/venues?metro=${esc(hub.metro)}&amp;city=${esc(hub.name)}">See all ${esc(hub.name)} listings</a></p>`
    : ""
}
<p><a href="/metros/${esc(metroSlug(hub.metro))}">All ${esc(metroName(hub.metro))} listings</a> · <a href="/venues?metro=${esc(hub.metro)}&amp;city=${esc(hub.name)}">Filter ${esc(hub.name)}</a> · <a href="/occasions">Occasion guides</a></p>
${faqHtml(faqs)}
${renderPartyForm({ city: hub.name })}
</article>`;
  return renderDocument({
    title: brandTitle(`${hub.name} party venues for 8–40 guests`),
    description: clampDescription(
      `${fmt(inCity.length)} party venues in ${hub.name} for groups of 8–40.${priceBit} Compare quotes from local venues — free.`,
    ),
    canonical,
    jsonLdText: graphLd([
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Cities", item: `${SITE}/cities` },
          { "@type": "ListItem", position: 3, name: hub.name, item: canonical },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
      {
        "@type": "ItemList",
        name: `Event venues in ${hub.name}`,
        numberOfItems: hub.pages.length,
        itemListElement: hub.pages.map((page, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: page.occasion.label,
          url: `${SITE}${page.path}`,
        })),
      },
    ]),
    extra: `<script src="/party.js" defer></script>`,
    main,
  });
}

function priceTable(rows, labelKey) {
  if (!rows.length) return "<p>No city or occasion in this cut has three or more venues with a published dollar amount.</p>";
  const body = rows
    .map(
      (row) =>
        `<tr><th scope="row">${esc(row[labelKey])}</th><td>${fmt(row.venues)}</td><td>${money(row.q1)}</td><td>${money(row.median)}</td><td>${money(row.q3)}</td></tr>`,
    )
    .join("");
  return `<div class="table-scroll"><table><thead><tr><th scope="col">${labelKey === "city" ? "City" : "Occasion"}</th><th scope="col">Venues</th><th scope="col">Typical low</th><th scope="col">Median</th><th scope="col">Typical high</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

export function renderFactHub(page, related = {}) {
  const canonical = `${SITE}${page.path}`;
  const facts = venueFacts(page.venues, page.city.name);
  const lead = `${fmt(page.venues.length)} ${page.spec.noun} in ${page.city.name} are listed here for parties of 8–40.`;
  const { capacity, neighborhood, price } = facts;
  const faqs = [
    { q: `How many ${page.spec.label.toLowerCase()} are listed in ${page.city.name}?`, a: lead },
    { q: `What guest counts are published?`, a: capacity },
    { q: `Which neighborhoods show up most often?`, a: neighborhood },
    {
      q: "Does this page confirm a date is open?",
      a: "No. Party Venue Finder has not verified availability. Counts and prices are only what the venues published.",
    },
    {
      q: "Who can respond to a party posted from this page?",
      a: "Verified venues that match the city, guest count, and occasion can respond. Free for venues and organizers during launch.",
    },
  ];
  if (facts.types) faqs.push({ q: `What kinds of venues are on this page?`, a: facts.types });
  if (facts.groupSize && !page.spec.slug.startsWith("private-rooms-"))
    faqs.push({ q: `Which of these venues have room for a bigger group?`, a: facts.groupSize });
  if (facts.events) faqs.push({ q: `Do these venues have their own events pages?`, a: facts.events });
  if (price) faqs.push({ q: `What prices do these ${page.city.name} venues publish?`, a: price });
  const intro = [
    lead,
    capacity,
    neighborhood,
    price,
    "Post your party once and compare quotes from local venues — free.",
  ]
    .filter(Boolean)
    .join(" ");
  const siblingTypes = relatedHubLinks(page.city.slug, {
    pages: related.pages || [],
    capacityHubs: related.capacityHubs || [],
    categoryHubs: related.categoryHubs || [],
    currentPath: page.path,
  });
  const nearby = nearbyFactHubs(page, related.factHubs || []);
  const priceBit = facts.priceSummary?.range
    ? ` Typical published prices center near ${money(facts.priceSummary.median)}.`
    : "";
  const roomNote =
    page.spec.slug === "restaurant-private-rooms"
      ? " These are restaurant listings. A private room is confirmed only when the venue published one."
      : "";
  const main = `<article class="wrap directory-page">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <a href="/cities/${esc(page.city.slug)}">${esc(page.city.name)}</a> <span aria-hidden="true">/</span> <span>${esc(page.spec.label)}</span></nav>
<h1>${esc(page.h1)}</h1>
${renderPostPartyCta()}
<p>${esc(intro)}${esc(roomNote)}</p>
${localGuideHtml(facts, page.city.name)}
<h2>${esc(fmt(page.venues.length))} matching venues</h2>
${venueGrid(page.venues)}
${relatedHtml(`Related guides in ${page.city.name}`, siblingTypes)}
${relatedHtml(
  `${page.spec.label} in nearby cities`,
  nearby.map((item) => ({
    href: item.path,
    label: `${item.city.name} (${fmt(item.venues.length)})`,
  })),
)}
${faqHtml(faqs)}
${renderPartyForm({ occasion: page.spec.formValue, city: page.city.name })}
</article>`;
  return renderDocument({
    title: brandTitle(`${page.h1} for 8–40 guests`),
    description: clampDescription(
      `${fmt(page.venues.length)} ${page.spec.label.toLowerCase()} in ${page.city.name} for parties of 8–40.${priceBit} Compare quotes from local venues — free. Post your party today.`,
    ),
    canonical,
    jsonLdText: graphLd([
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: page.city.name, item: `${SITE}/cities/${page.city.slug}` },
          { "@type": "ListItem", position: 3, name: page.spec.label, item: canonical },
        ],
      },
      {
        "@type": "ItemList",
        name: page.h1,
        numberOfItems: page.venues.length,
        itemListElement: page.venues.map((venue, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: venue.name,
          url: `${SITE}/venues/${venue.id}`,
        })),
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ]),
    body: ` data-page="occasion_city" data-occasion="${esc(page.spec.formValue)}" data-city="${esc(page.city.name)}"`,
    extra: `<script src="/party.js" defer></script>`,
    robots: page.indexable === false ? "noindex,follow" : "index,follow",
    main,
  });
}

export function renderForVenuesPage() {
  const canonical = `${SITE}/for-venues`;
  const description = clampDescription(
    "Venue operators can claim a listing and send proposals during the free launch. Organizers sign in here to open a saved brief.",
  );
  return renderDocument({
    title: brandTitle("For venues and accounts"),
    description,
    canonical,
    robots: "noindex,follow",
    jsonLdText: graphLd([
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "For venues", item: canonical },
        ],
      },
    ]),
    main: `<article class="wrap directory-page">
<h1>For venues and accounts</h1>
<p>${esc(description)} Free for venues and organizers during launch.</p>
<p><a href="/workspace/venues">Venue workspace</a> · <a href="/workspace/login">Log in</a> · <a href="/workspace/briefs">Your brief</a></p>
<p><a href="/venues">Browse the public directory</a></p>
</article>`,
  });
}

export function renderPricingPage(listings) {
  const canonical = `${SITE}/pricing`;
  const stats = bayAreaPrices(listings, OCCASIONS.filter((occasion) => occasion.tags?.length));
  const methodology = `Each amount is a dollar figure copied from pricing text a venue published on its own site. Amounts under ${money(MIN_PLAUSIBLE)} or over ${money(MAX_PLAUSIBLE)} are dropped as implausible for a group of 8 to 40 guests, and each venue counts a repeated amount once. A row appears only when at least three venues have an amount. Typical low and typical high are the 25th and 75th percentiles, so the middle half of the amounts falls between them, and the median is the middle value. Amounts mix per-person prices, room fees, and spending minimums. Party Venue Finder has not verified the figures or whether they are still offered.`;
  const faqs = [
    {
      q: "Where do these Bay Area prices come from?",
      a: methodology,
    },
    {
      q: "Does a median mean a venue will quote that price?",
      a: "No. These are published figures grouped together. They are not a quote, a fee, or a confirmed rate for a date.",
    },
    {
      q: "Is there a charge to post a party or claim a venue?",
      a: "No. Free for venues and organizers during launch. There is no monthly fee and no proposal cap.",
    },
    {
      q: "Which venues are included?",
      a: `${fmt(stats.venueCount)} Bay Area listings are in the directory. Only listings with at least one plausible dollar amount contribute to a row, and a row needs at least three venues.`,
    },
  ];
  const dataset = {
    "@type": "Dataset",
    name: "Bay Area party venue published prices",
    description: methodology,
    url: canonical,
    creator: { "@type": "Organization", name: "Party Venue Finder", url: `${SITE}/` },
    variableMeasured: ["published dollar amount", "median", "25th percentile", "75th percentile"],
    spatialCoverage: { "@type": "Place", name: "San Francisco Bay Area" },
  };
  const cityRows = stats.cities.map((row) => ({ ...row }));
  const occasionRows = stats.occasionRows.map((row) => ({
    ...row,
    occasion: row.occasion.label,
  }));
  return renderDocument({
    title: brandTitle("Bay Area party venue prices for 8–40 guests"),
    description: clampDescription(
      "Published Bay Area party venue prices for groups of 8–40, grouped by city and occasion. Compare quotes from local venues — free.",
    ),
    canonical,
    jsonLdText: graphLd([
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Pricing", item: canonical },
        ],
      },
      dataset,
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ]),
    extra: `<script src="/party.js" defer></script>`,
    main: `<article class="wrap directory-page">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <span>Pricing</span></nav>
<h1>Bay Area party venue pricing</h1>
${renderPostPartyCta()}
<p>${esc(methodology)}</p>
<h2>By city</h2>
${priceTable(cityRows, "city")}
<h2>By occasion</h2>
${priceTable(occasionRows, "occasion")}
${faqHtml(faqs)}
${renderPartyForm()}
<p>Free for venues and organizers during launch. <a href="/for-venues">For venues</a> · <a href="/cities">City guides</a></p>
</article>`,
  });
}

export function renderLlms(pages, capacityHubs = [], categoryHubs = []) {
  const hubs = mergeCityHubs(cityHubs(pages), [...capacityHubs, ...categoryHubs]);
  const lines = [
    "# Party Venue Finder",
    "",
    "> Public directory of restaurants, bars, and event spaces in Portland, the Bay Area, Seattle, Los Angeles, San Diego, and Sacramento. Many listings are reference pages gathered from the venue's own site. An event brief is sent only to verified venues that opted in. Party Venue Finder does not publish reviews, star ratings, availability, or prices it did not copy from the venue. Free for venues and organizers during launch.",
    "",
    "## Browse",
    "",
    "- [Home](https://partyvenuefinder.com/)",
    "- [All venues](https://partyvenuefinder.com/venues)",
    "- [Occasions](https://partyvenuefinder.com/occasions)",
    "- [Cities](https://partyvenuefinder.com/cities)",
    "- [Pricing](https://partyvenuefinder.com/pricing)",
    "- [Portland](https://partyvenuefinder.com/metros/portland)",
    "- [Bay Area](https://partyvenuefinder.com/metros/bay-area)",
    "- [Seattle](https://partyvenuefinder.com/metros/seattle)",
    "- [Los Angeles](https://partyvenuefinder.com/metros/los-angeles)",
    "- [San Diego](https://partyvenuefinder.com/metros/san-diego)",
    "- [Sacramento](https://partyvenuefinder.com/metros/sacramento)",
    "- [Sitemap](https://partyvenuefinder.com/sitemap.xml)",
    "",
    "## Occasion and city guides",
    "",
    "A guide is published only when at least six venues match. Private dining pages are restaurants, bars, breweries, wineries, and cafes that publish an occasion or an events page. A private room is not confirmed.",
    "",
  ];
  for (const hub of hubs) {
    lines.push(`### ${hub.name}`);
    lines.push("");
    for (const page of hub.pages) {
      lines.push(
        `- [${pageCopy(page).h1}](https://partyvenuefinder.com${page.path}) — ${fmt(page.venues.length)} venues`,
      );
    }
    lines.push("");
  }
  if (capacityHubs.length || categoryHubs.length) {
    lines.push("## Capacity and category hubs");
    lines.push("");
    lines.push("These pages exist only when at least six venues match.");
    lines.push("");
    for (const hub of [...capacityHubs, ...categoryHubs]) {
      lines.push(
        `- [${hub.h1}](https://partyvenuefinder.com${hub.path}) — ${fmt(hub.venues.length)} venues`,
      );
    }
    lines.push("");
  }
  lines.push("## Listing pages");
  lines.push("");
  lines.push(
    "Each venue is at `https://partyvenuefinder.com/venues/{id}`, for example `https://partyvenuefinder.com/venues/pdx-0001`.",
  );
  lines.push("");
  lines.push("- Photos are the venue's own images. The credit link goes to the page the image came from.");
  lines.push(
    "- Pricing is the venue's published text, with the date it was checked. It is not a quote or a current offer.",
  );
  lines.push("- Venue pages include a way to claim the listing or ask for it to be removed.");
  lines.push("- Listings do not receive organizer briefs until the venue is verified.");
  lines.push("- Free for venues and organizers during launch.");
  lines.push("");
  lines.push("## Search");
  lines.push("");
  lines.push("`https://partyvenuefinder.com/venues?metro=portland&city=Beaverton&q=bowling`");
  lines.push("");
  lines.push(
    "Search matches name, city, neighborhood, category (such as bowling or brewery), and occasion tags (such as rehearsal dinner).",
  );
  lines.push("");
  return lines.join("\n");
}

export function growthUrls(pages, extraHubs = []) {
  const hubs = mergeCityHubs(cityHubs(pages), extraHubs);
  return [
    ...pages.map((page) => `${SITE}${page.path}`),
    ...hubs.map((hub) => `${SITE}/cities/${hub.slug}`),
  ];
}

export function metroCityLinks(pages, metroId, extraHubs = []) {
  return mergeCityHubs(cityHubs(pages), extraHubs).filter((hub) => hub.metro === metroId);
}
