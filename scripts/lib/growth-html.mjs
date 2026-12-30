import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "./contact.mjs";
import { renderPlanningGuidesBlock } from "./discovery-links.mjs";
import { categoryLabel, esc, fmt, metroLabel, metroSlug, SITE } from "./format.mjs";
import {
  cityGuide,
  featuredVenues,
  guideDescription,
  guideH1,
  guideTitle,
  localFaqs,
  localPlanning,
  nearbyCityLinks,
  templateGuideDescription,
  templateGuideTitle,
} from "./local-guides.mjs";
import {
  brandTitle,
  clampDescription,
  nearbyFactHubs,
  relatedHubLinks,
} from "./seo.mjs";
import {
  MIN_VENUES_FOR_RANGE,
  PRICE_TYPE_LABEL,
  money,
  nationalPriceReport,
  typedPriceBit,
} from "./prices.mjs";
import { renderEditorialGuide, renderGuidesIndex, EDITORIAL_GUIDES } from "./editorial.mjs";
import { renderDocument } from "./html.mjs";
import {
  isSearchOpportunityHub,
  opportunityBundle,
  renderOpportunityComparison,
  renderOpportunityLlmsSection,
  renderOpportunityPlanning,
} from "./search-opportunity-hubs.mjs";
import { renderPartyForm, renderPostPartyAgain, renderPostPartyCta } from "./forms.mjs";
import {
  OCCASION_IMAGES,
  TYPE_GROUPS,
  bars,
  chipLinks,
  crumbs,
  firstSentence,
  icon,
  kindOf,
  priceLabel,
  publishedMax,
  statTiles,
  stickyCta,
  venueCard,
} from "./ui.mjs";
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
  return chipLinks(links);
}

function rankVenues(venues) {
  const score = (venue) => (publishedMax(venue) != null ? 2 : 0) + (priceLabel(venue) ? 1 : 0);
  return venues
    .map((venue, index) => ({ venue, index }))
    .sort(
      (a, b) =>
        Number(b.venue.indexable !== false) - Number(a.venue.indexable !== false) ||
        score(b.venue) - score(a.venue) ||
        a.index - b.index,
    )
    .map((row) => row.venue);
}

function venueGrid(venues) {
  return `<ul class="vlist">${venues.map(venueCard).join("")}</ul>`;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function guideTiles(venues, facts, countLabel) {
  const caps = venues.map(publishedMax).filter((n) => n != null);
  const top = facts.neighborhoodRows?.[0];
  return statTiles([
    { value: fmt(venues.length), label: countLabel },
    caps.length
      ? { value: `${fmt(median(caps))} guests`, label: `median published capacity (${fmt(caps.length)} venues publish one)` }
      : null,
    facts.priceSummary?.range
      ? {
          value: `${money(facts.priceSummary.q1)}–${money(facts.priceSummary.q3)}`,
          label: `${PRICE_TYPE_LABEL[facts.priceSummary.type].toLowerCase()} middle half (n=${facts.priceSummary.n})`,
        }
      : null,
    top ? { value: top[0], label: `most-named neighborhood (${fmt(top[1])} venues)` } : null,
  ]);
}

// Venue list with type, size and pricing filters. The full list stays in the HTML for crawlers;
// guide.js shows the filters and pages through it 24 cards at a time.
function filterableList(venues, heading) {
  const ranked = rankVenues(venues);
  const kinds = new Map();
  for (const venue of ranked) {
    const kind = kindOf(venue.category);
    kinds.set(kind, (kinds.get(kind) || 0) + 1);
  }
  const typeChips = [...kinds.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([kind, count]) => `<button type="button" class="chip" data-kind="${kind}">${esc(TYPE_GROUPS[kind])} <span class="n">${fmt(count)}</span></button>`)
    .join("");
  const hasCaps = ranked.some((venue) => publishedMax(venue) != null);
  const hasPrices = ranked.some((venue) => priceLabel(venue));
  return `<section id="venues" class="results" aria-labelledby="venues-h">
<h2 id="venues-h">${esc(heading)}</h2>
<div class="filters-bar" id="guide-filters" hidden>
<div class="chip-row" role="group" aria-label="Venue type"><button type="button" class="chip on" data-kind="" aria-pressed="true">All <span class="n">${fmt(ranked.length)}</span></button>${kinds.size > 1 ? typeChips : ""}</div>
${
  hasCaps || hasPrices
    ? `<div class="chip-row" role="group" aria-label="Group size and pricing">${
        hasCaps
          ? `<button type="button" class="chip" data-size="10">10+ guests</button><button type="button" class="chip" data-size="20">20+ guests</button><button type="button" class="chip" data-size="40">40+ guests</button>`
          : ""
      }${hasPrices ? `<button type="button" class="chip" data-price="1">${icon("dollar")}Publishes pricing</button>` : ""}</div>`
    : ""
}
</div>
<p class="count" id="guide-count" role="status"></p>
<ul class="vlist" id="guide-list">${ranked.map(venueCard).join("")}</ul>
<div class="more-row"><button type="button" class="btn btn-line" id="guide-more" hidden>Show more venues</button></div>
</section>`;
}

function guideExtras(facts, city) {
  const blocks = [];
  if (facts.neighborhoodRows?.length) {
    blocks.push(`<div><h3>Neighborhoods</h3><ul class="chips static">${facts.neighborhoodRows
      .map(([name, count]) => `<li><span>${esc(name)} <span class="n">${fmt(count)}</span></span></li>`)
      .join("")}</ul></div>`);
  }
  if (facts.typeRows?.length) {
    blocks.push(`<div><h3>Venue mix</h3>${bars(facts.typeRows.map(([id, count]) => ({ label: categoryLabel(id), count })))}</div>`);
  }
  if (facts.published?.length) {
    blocks.push(`<div><h3>Published capacity</h3>${bars(facts.tiers.map((tier) => ({ label: tier.label, count: tier.count })))}<p class="note">Counts use the largest capacity each venue published. A larger room can still host 8–40 guests when a smaller space is available.</p></div>`);
  }
  if (!blocks.length) return "";
  return `<section class="local" aria-labelledby="local-h"><h2 id="local-h">Where to look in ${esc(city)}</h2><div class="local-grid">${blocks.join("")}</div></section>`;
}

function aboutHtml(intro, planning = []) {
  return `<section class="about" aria-labelledby="about-h"><h2 id="about-h">About these listings</h2><p>${esc(intro)}</p>${planning
    .map((line) => `<p>${esc(line)}</p>`)
    .join("")}</section>`;
}

function planningHtml(city, lines) {
  if (!lines.length) return "";
  return `<section class="about" aria-labelledby="plan-h"><h2 id="plan-h">Planning a party in ${esc(city)}</h2>${lines
    .map((line) => `<p>${esc(line)}</p>`)
    .join("")}</section>`;
}

function featuredHtml(title, venues) {
  if (!venues.length) return "";
  return `<section aria-labelledby="feat-local-h"><h2 id="feat-local-h">${esc(title)}</h2>${venueGrid(venues)}</section>`;
}

function mergeFaqs(base, extra) {
  const seen = new Set(base.map((item) => item.q));
  const faqs = [...base];
  for (const item of extra) {
    if (!item?.q || seen.has(item.q)) continue;
    seen.add(item.q);
    faqs.push(item);
  }
  return faqs;
}

function trustRow() {
  return `<ul class="trust"><li>${icon("doc")}<span><strong>Published by the venue.</strong> Capacities and typed prices come from each venue’s own site, with the date checked.</span></li><li>${icon("info")}<span><strong>Not a quote.</strong> Only amounts with a clear unit or label are shown, such as per person, per hour, or a food and beverage minimum.</span></li><li>${icon("shield")}<span><strong>Venues are joining.</strong> Free to post. Contact venues directly too.</span></li></ul>`;
}

function hero({ crumbItems, h1, lede, image, extra = "", cta = {} }) {
  return `<section class="page-hero${image ? " has-img" : ""}"><div class="wrap hero-grid">
<div class="hero-text">${crumbs(crumbItems)}
<h1>${esc(h1)}</h1>
${lede ? `<p class="lede">${esc(lede)}</p>` : ""}
${renderPostPartyCta(cta)}
${extra}
</div>
${image ? `<img class="hero-img" src="${esc(image)}" alt="" width="700" height="440" fetchpriority="high">` : ""}
</div></section>`;
}

function faqHtml(faqs) {
  return `<section class="faq"><h2>Questions</h2>${faqs
    .map(
      (item) =>
        `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`,
    )
    .join("")}</section>`;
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
  const opportunity = isSearchOpportunityHub(page.path) ? opportunityBundle(page.path, page.venues) : null;
  const faqs = opportunity ? opportunity.faqs : mergeFaqs(copy.faqs, localFaqs(page));
  const featured = featuredVenues(page, related.thin || new Set());
  const h1 = guideH1(page, copy.h1);
  const cityLinks = relatedHubLinks(page.city.slug, {
    pages: [],
    capacityHubs: related.capacityHubs || [],
    categoryHubs: related.categoryHubs || [],
    currentPath: page.path,
  }).filter((link) => link.href !== `/cities/${page.city.slug}`);
  const crumbs = [
    { name: "Home", item: `${SITE}/` },
    { name: metroName(page.city.metro), item: `${SITE}/metros/${metroSlug(page.city.metro)}` },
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
      name: h1,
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
  ]);
  const main = `${hero({
    crumbItems: [
      { href: "/", label: "Home" },
      { href: `/metros/${metroSlug(page.city.metro)}`, label: metroName(page.city.metro) },
      { href: "/occasions", label: "Occasions" },
      { href: `/occasions#${page.occasion.id}`, label: page.occasion.label },
      { label: page.city.name },
    ],
    h1,
    lede: opportunity
      ? opportunity.lede
      : `${firstSentence(copy.intro)} Compare what each one publishes, then post your party once.`,
    image: OCCASION_IMAGES[page.occasion.id],
    cta: { city: page.city.name },
  })}
<div class="wrap layout">
<div class="main-col">
<section aria-label="At a glance">${guideTiles(page.venues, copy, `venues name ${page.occasion.label.toLowerCase()} or a related event`)}</section>
${opportunity ? renderOpportunityComparison(opportunity) : ""}
${opportunity ? renderOpportunityPlanning(opportunity) : ""}
${filterableList(page.venues, `${fmt(page.venues.length)} matching venues`)}
${featuredHtml(`Featured ${page.city.name} venues`, featured)}
${renderPostPartyAgain({ city: page.city.name })}
${trustRow()}
${guideExtras(copy, page.city.name)}
${opportunity ? "" : planningHtml(page.city.name, localPlanning(page))}
${relatedHtml(
  `Other occasions in ${page.city.name}`,
  siblings.map((item) => ({ href: item.path, label: item.occasion.label, count: item.venues.length })),
)}
${relatedHtml(`More ${page.city.name} venue types`, cityLinks)}
${relatedHtml(
  `${page.occasion.label} in nearby cities`,
  nearby.map((item) => ({
    href: item.path,
    label: item.city.name,
    count: item.venues.length,
  })),
)}
${relatedHtml(`Nearby city guides`, nearbyCityLinks(page))}
<p class="hub-links"><a href="/cities/${esc(page.city.slug)}">${esc(page.city.name)} venue guides</a> · <a href="/metros/${esc(metroSlug(page.city.metro))}">${esc(metroName(page.city.metro))}</a> · <a href="/venues?metro=${esc(page.city.metro)}&amp;city=${esc(page.city.name)}">All ${esc(page.city.name)} listings</a></p>
${renderPlanningGuidesBlock()}
${aboutHtml(copy.intro, copy.planning)}
${faqHtml(faqs)}
</div>
<aside class="side">${renderPartyForm({ occasion: page.occasion.formValue, city: page.city.name })}</aside>
</div>`;
  return renderDocument({
    title: brandTitle(opportunity ? opportunity.title : guideTitle(page, templateGuideTitle(page))),
    description: opportunity
      ? opportunity.description
      : clampDescription(guideDescription(page, templateGuideDescription(page, copy))),
    canonical,
    jsonLdText: ld,
    body: ` data-page="occasion_city" data-occasion="${esc(page.occasion.formValue)}" data-city="${esc(page.city.name)}"`,
    active: "/occasions",
    sticky: stickyCta(opportunity ? opportunity.sticky : `Planning a ${page.occasion.formValue.toLowerCase()} in ${page.city.name}?`),
    extra: `<script src="/party-match.js" defer></script><script src="/party.js" defer></script><script src="/guide.js" defer></script>`,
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
  const main = `${hero({
    crumbItems: [{ href: "/", label: "Home" }, { label: "Occasions" }],
    h1: "Party venues by occasion",
    lede: "Guides for major US cities where at least six venues name the occasion, or, for private dining, publish a dining category and an events page. Compare quotes from local venues — free. Availability is not confirmed.",
  })}
<nav class="jump wrap" aria-label="Occasions">${chipLinks(groups.map((group) => ({ href: `#${group.occasion.id}`, label: group.occasion.label, count: group.rows.length })))}</nav>
<div class="wrap layout">
<div class="main-col">
${groups
  .map((group) => {
    const byMetro = new Map();
    for (const page of group.rows) {
      if (!byMetro.has(page.city.metro)) byMetro.set(page.city.metro, []);
      byMetro.get(page.city.metro).push(page);
    }
    const metros = [...byMetro.entries()]
      .map(([metro, rows]) => {
        const sorted = rows.slice().sort((a, b) => b.venues.length - a.venues.length || a.city.name.localeCompare(b.city.name));
        const chip = (page) =>
          `<li><a href="${esc(page.path)}">${esc(page.city.name)} <span class="n">${fmt(page.venues.length)}</span></a></li>`;
        const top = sorted.slice(0, 8).map(chip).join("");
        const rest = sorted.slice(8);
        return `<div class="metro-group"><h3>${esc(metroLabel(metro))}</h3><ul class="chips">${top}</ul>${
          rest.length
            ? `<details class="more-cities"><summary>${fmt(rest.length)} more ${esc(metroLabel(metro))} cities</summary><ul class="chips">${rest.map(chip).join("")}</ul></details>`
            : ""
        }</div>`;
      })
      .join("");
    return `<section id="${esc(group.occasion.id)}" class="occ-block"><div class="occ-head"><img src="${esc(OCCASION_IMAGES[group.occasion.id] || "/venue-room.webp")}" alt="" width="700" height="440" loading="lazy"><div><h2>${esc(group.occasion.label)}</h2><p>${fmt(group.rows.length)} city guide${group.rows.length === 1 ? "" : "s"}</p></div></div>${metros}</section>`;
  })
  .join("")}
<p class="hub-links"><a href="/cities">Browse by city</a> · <a href="/guides">Planning guides</a> · <a href="/pricing">Published prices</a></p>
</div>
<aside class="side">${renderPartyForm()}</aside>
</div>`;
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
      "Birthday, shower, anniversary, holiday, and private dining guides for parties of 8–40 in major US metros. Compare quotes from local venues — free.",
    ),
    canonical,
    jsonLdText: ld,
    active: "/occasions",
    sticky: stickyCta("Planning a party?"),
    extra: `<script src="/party-match.js" defer></script><script src="/party.js" defer></script>`,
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
  const main = `${hero({
    crumbItems: [{ href: "/", label: "Home" }, { label: "Cities" }],
    h1: "Party venues by city",
    lede: "City guides for parties of 8–40 guests in major US metros. Bay Area cities are listed first. Compare quotes from local venues — free.",
  })}
<div class="wrap layout">
<div class="main-col">
${[...byMetro.entries()]
  .map(
    ([metro, cities]) =>
      `<section class="metro-group card-sec"><h2>${esc(metroLabel(metro))}</h2><ul class="chips">${cities
        .map(
          (city) =>
            `<li><a href="/cities/${esc(city.slug)}">${esc(city.name)}${city.pages.length ? ` <span class="n">${fmt(city.pages.length)} guide${city.pages.length === 1 ? "" : "s"}</span>` : ""}</a></li>`,
        )
        .join("")}</ul></section>`,
  )
  .join("")}
<p class="hub-links"><a href="/occasions">Browse by occasion</a> · <a href="/guides">Planning guides</a></p>
</div>
<aside class="side">${renderPartyForm()}</aside>
</div>`;
  return renderDocument({
    title: brandTitle("Party venues by city in major US metros"),
    description: clampDescription(
      "City guides for party venues in 26 major US metros, including Minneapolis–St. Paul, Charlotte, Tampa, Orlando, and San Antonio. Compare quotes — free.",
    ),
    canonical,
    active: "/cities",
    sticky: stickyCta("Planning a party?"),
    jsonLdText: graphLd([
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Cities", item: canonical },
        ],
      },
    ]),
    extra: `<script src="/party-match.js" defer></script><script src="/party.js" defer></script>`,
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
  const opportunity = isSearchOpportunityHub(`/cities/${hub.slug}`)
    ? opportunityBundle(`/cities/${hub.slug}`, inCity)
    : null;
  const faqs = opportunity
    ? opportunity.faqs
    : mergeFaqs(
        [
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
            a: "No. Listings are reference pages. Venues are joining, and availability is not confirmed. Contact venues directly too.",
          },
          {
            q: `What does it cost to post a party or claim a venue?`,
            a: "Free for venues and organizers during launch. There is no monthly fee and no proposal cap.",
          },
        ],
        cityGuide(hub)?.faqs || [],
      );
  const typeLinks = relatedHubLinks(hub.slug, {
    pages: [],
    capacityHubs: related.capacityHubs || [],
    categoryHubs: related.categoryHubs || [],
    currentPath: `/cities/${hub.slug}`,
  }).filter((link) => link.href !== `/cities/${hub.slug}`);
  const priceBit = typedPriceBit(inCity);
  const featured = rankVenues(
    inCity.slice().sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1)),
  ).slice(0, 8);
  const listedCityVenues = inCity.slice().sort((a, b) => {
    const left = a.indexable === false ? 1 : 0;
    const right = b.indexable === false ? 1 : 0;
    return left - right || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1);
  });
  const caps = inCity.map(publishedMax).filter((n) => n != null);
  const occasionCards = hub.pages
    .slice()
    .sort((a, b) => b.venues.length - a.venues.length)
    .map(
      (page) =>
        `<li><a href="${esc(page.path)}"><img src="${esc(OCCASION_IMAGES[page.occasion.id] || "/venue-room.webp")}" alt="" width="700" height="440" loading="lazy"><span><strong>${esc(page.occasion.label)}</strong><span>${fmt(page.venues.length)} venues</span></span></a></li>`,
    )
    .join("");
  const main = `${hero({
    crumbItems: [
      { href: "/", label: "Home" },
      { href: `/metros/${metroSlug(hub.metro)}`, label: metroName(hub.metro) },
      { href: "/cities", label: "Cities" },
      { label: hub.name },
    ],
    h1: `Event venues in ${hub.name}`,
    lede: opportunity
      ? opportunity.lede
      : `${faqs[0].a} ${metroName(hub.metro)} metro. Built for parties of 8–40 guests. Compare quotes from local venues — free.`,
    image: "/venue-room.webp",
    cta: { city: hub.name },
  })}
<div class="wrap layout">
<div class="main-col">
<section aria-label="At a glance">${statTiles([
    { value: fmt(inCity.length), label: `venues listed in ${hub.name}` },
    caps.length ? { value: `${fmt(median(caps))} guests`, label: "median published capacity" } : null,
    caps.length ? { value: fmt(caps.filter((n) => n >= 20).length), label: "publish room for 20 or more" } : null,
    facts.neighborhoodRows?.[0] ? { value: facts.neighborhoodRows[0][0], label: "most-named neighborhood" } : null,
  ])}</section>
${opportunity ? renderOpportunityComparison(opportunity) : ""}
${opportunity ? renderOpportunityPlanning(opportunity) : ""}
${
  hub.pages.length
    ? `<section aria-labelledby="occ-h"><h2 id="occ-h">Occasion guides in ${esc(hub.name)}</h2><ul class="occ-cards">${occasionCards}</ul></section>`
    : ""
}
${relatedHtml(`Venue types and group sizes in ${hub.name}`, typeLinks)}
${
  featured.length
    ? `<section aria-labelledby="feat-h"><h2 id="feat-h">Venues in ${esc(hub.name)}</h2>${venueGrid(featured)}<p class="hub-links"><a href="/venues?metro=${esc(hub.metro)}&amp;city=${esc(hub.name)}">See all ${esc(hub.name)} listings</a></p></section>`
    : ""
}
${
  inCity.length
    ? `<section><h2>All ${esc(fmt(inCity.length))} ${esc(hub.name)} listings</h2><ul class="metro-list cols">${listedCityVenues
        .map((listing) => {
          const hood = String(listing.neighborhood || "").trim();
          const place =
            hood && hood.toLowerCase() !== String(listing.city || "").toLowerCase()
              ? `${listing.city} · ${hood}`
              : listing.city;
          return `<li><a href="/venues/${esc(listing.id)}">${esc(listing.name)}</a> <span>${esc(place)}</span></li>`;
        })
        .join("")}</ul></section>`
    : ""
}
${renderPostPartyAgain({ city: hub.name })}
${trustRow()}
${guideExtras(facts, hub.name)}
${opportunity ? "" : planningHtml(hub.name, cityGuide(hub)?.planning || [])}
${relatedHtml("Nearby city guides", cityGuide(hub)?.nearby || [])}
<p class="hub-links"><a href="/metros/${esc(metroSlug(hub.metro))}">All ${esc(metroName(hub.metro))} listings</a> · <a href="/venues?metro=${esc(hub.metro)}&amp;city=${esc(hub.name)}">Filter ${esc(hub.name)}</a> · <a href="/occasions">Occasion guides</a></p>
${renderPlanningGuidesBlock()}
${facts.planning?.length ? aboutHtml(occasionLine, facts.planning) : ""}
${faqHtml(faqs)}
</div>
<aside class="side">${renderPartyForm({ city: hub.name })}</aside>
</div>`;
  return renderDocument({
    title: brandTitle(opportunity ? opportunity.title : `${hub.name} party venues for 8–40 guests`),
    description: opportunity
      ? opportunity.description
      : clampDescription(
          `${fmt(inCity.length)} party venues in ${hub.name} for groups of 8–40.${priceBit} Compare quotes from local venues — free.`,
        ),
    canonical,
    active: "/cities",
    sticky: stickyCta(opportunity ? opportunity.sticky : `Planning a party in ${hub.name}?`),
    jsonLdText: graphLd([
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: metroName(hub.metro), item: `${SITE}/metros/${metroSlug(hub.metro)}` },
          { "@type": "ListItem", position: 3, name: "Cities", item: `${SITE}/cities` },
          { "@type": "ListItem", position: 4, name: hub.name, item: canonical },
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
    extra: `<script src="/party-match.js" defer></script><script src="/party.js" defer></script>`,
    robots: hub.indexable === false ? "noindex,follow" : "index,follow",
    main,
  });
}

function typedPriceTable(rows, label) {
  if (!rows.length) return `<p>No ${esc(label.toLowerCase())} row has at least ${MIN_VENUES_FOR_RANGE} venues with this price type.</p>`;
  const body = rows
    .map(
      (row) =>
        `<tr><th scope="row">${esc(row.label)}</th><td>${fmt(row.n)}</td><td>${money(row.q1)}</td><td>${money(row.median)}</td><td>${money(row.q3)}</td></tr>`,
    )
    .join("");
  return `<p class="note table-hint">On a narrow screen, scroll the table sideways to see the median and 75th percentile.</p><div class="table-scroll"><table><thead><tr><th scope="col">${esc(label)}</th><th scope="col">Venues (n)</th><th scope="col">25th percentile</th><th scope="col">Median</th><th scope="col">75th percentile</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

export function renderFactHub(page, related = {}) {
  const canonical = `${SITE}${page.path}`;
  const facts = venueFacts(page.venues, page.city.name);
  const lead = `${fmt(page.venues.length)} ${page.spec.noun} in ${page.city.name} are listed here for parties of 8–40.`;
  const { capacity, neighborhood, price } = facts;
  const opportunity = isSearchOpportunityHub(page.path) ? opportunityBundle(page.path, page.venues) : null;
  const faqs = opportunity
    ? opportunity.faqs
    : mergeFaqs(
        [
          { q: `How many ${page.spec.label.toLowerCase()} are listed in ${page.city.name}?`, a: lead },
          { q: `What guest counts are published?`, a: capacity },
          { q: `Which neighborhoods show up most often?`, a: neighborhood },
          {
            q: "Does this page confirm a date is open?",
            a: "No. Party Venue Finder has not verified availability. Counts and prices are only what the venues published.",
          },
          {
            q: "Who can respond to a party posted from this page?",
            a: "Free to post. Venues are joining, so a reply is not guaranteed. Contact venues directly too.",
          },
        ],
        localFaqs(page),
      );
  if (!opportunity) {
    if (facts.types) faqs.push({ q: `What kinds of venues are on this page?`, a: facts.types });
    if (facts.groupSize && !page.spec.slug.startsWith("private-rooms-"))
      faqs.push({ q: `Which of these venues have room for a bigger group?`, a: facts.groupSize });
    if (facts.events) faqs.push({ q: `Do these venues have their own events pages?`, a: facts.events });
    if (price) faqs.push({ q: `What prices do these ${page.city.name} venues publish?`, a: price });
  }
  const intro = [
    lead,
    capacity,
    neighborhood,
    price,
    "Post your party once and compare quotes from local venues — free.",
  ]
    .filter(Boolean)
    .join(" ");
  const featured = featuredVenues(page, related.thin || new Set());
  const h1 = guideH1(page, page.h1);
  const siblingTypes = relatedHubLinks(page.city.slug, {
    pages: related.pages || [],
    capacityHubs: related.capacityHubs || [],
    categoryHubs: related.categoryHubs || [],
    currentPath: page.path,
  });
  const nearby = nearbyFactHubs(page, related.factHubs || []);
  const roomNote =
    page.spec.slug === "restaurant-private-rooms"
      ? " These are restaurant listings. A private room is confirmed only when the venue published one."
      : "";
  const main = `${hero({
    crumbItems: [
      { href: "/", label: "Home" },
      { href: `/metros/${metroSlug(page.city.metro)}`, label: metroName(page.city.metro) },
      { href: `/cities/${page.city.slug}`, label: page.city.name },
      { label: page.spec.label },
    ],
    h1,
    lede: opportunity
      ? opportunity.lede
      : `${lead}${roomNote} Post your party once and compare quotes from local venues — free.`,
    cta: { city: page.city.name },
  })}
<div class="wrap layout">
<div class="main-col">
<section aria-label="At a glance">${guideTiles(page.venues, facts, `${page.spec.label.toLowerCase()} in this guide`)}</section>
${opportunity ? renderOpportunityComparison(opportunity) : ""}
${opportunity ? renderOpportunityPlanning(opportunity) : ""}
${filterableList(page.venues, `${fmt(page.venues.length)} matching venues`)}
${featuredHtml(`Featured ${page.city.name} venues`, featured)}
${renderPostPartyAgain({ city: page.city.name })}
${trustRow()}
${guideExtras(facts, page.city.name)}
${opportunity ? "" : planningHtml(page.city.name, localPlanning(page))}
${relatedHtml(`Related guides in ${page.city.name}`, siblingTypes)}
${relatedHtml(
  `${page.spec.label} in nearby cities`,
  nearby.map((item) => ({
    href: item.path,
    label: item.city.name,
    count: item.venues.length,
  })),
)}
${relatedHtml("Nearby city guides", nearbyCityLinks(page))}
${renderPlanningGuidesBlock()}
${aboutHtml(intro + roomNote, facts.planning)}
${faqHtml(faqs)}
</div>
<aside class="side">${renderPartyForm({ occasion: page.spec.formValue, city: page.city.name })}</aside>
</div>`;
  return renderDocument({
    title: brandTitle(opportunity ? opportunity.title : guideTitle(page, templateGuideTitle(page))),
    description: opportunity
      ? opportunity.description
      : clampDescription(guideDescription(page, templateGuideDescription(page, facts))),
    canonical,
    jsonLdText: graphLd([
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: metroName(page.city.metro), item: `${SITE}/metros/${metroSlug(page.city.metro)}` },
          { "@type": "ListItem", position: 3, name: page.city.name, item: `${SITE}/cities/${page.city.slug}` },
          { "@type": "ListItem", position: 4, name: page.spec.label, item: canonical },
        ],
      },
      {
        "@type": "ItemList",
        name: h1,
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
    active: "/cities",
    sticky: stickyCta(opportunity ? opportunity.sticky : `Planning a party in ${page.city.name}?`),
    extra: `<script src="/party-match.js" defer></script><script src="/party.js" defer></script><script src="/guide.js" defer></script>`,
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
    active: "/for-venues",
    main: `<section class="page-hero"><div class="wrap hero-grid">
<div class="hero-text">
<p class="eyebrow">For restaurants, bars and event spaces</p>
<h1>For venues and accounts</h1>
<p class="lede">${esc(description)} Free for venues and organizers during launch. Claim questions? Email <a href="${SUPPORT_MAILTO}">${SUPPORT_EMAIL}</a>.</p>
<div class="cta-bar"><a class="btn" href="/workspace/venues">Open the venue workspace ${icon("arrow")}</a><a class="btn btn-line" href="/workspace/login">Log in</a></div>
</div>
<div class="sample-brief" aria-label="Example party request">
<p class="sample-top"><span class="badge">Example request</span><span>${icon("clock")}Reply by Friday</span></p>
<p class="sample-title">Birthday dinner for 24</p>
<ul><li>${icon("pin")}Portland, any neighborhood</li><li>${icon("users")}24 guests, evening</li><li>${icon("dollar")}About $1,500, host pays</li></ul>
<p class="fine">Organizer contact details stay hidden until they choose an offer.</p>
</div>
</div></section>
<div class="wrap">
<section aria-labelledby="how-v"><h2 id="how-v">How it works for venues</h2>
<ol class="steps">
<li>${icon("search")}<strong>Find your listing</strong><span>Search the <a href="/venues">public directory</a> and open your venue page.</span></li>
<li>${icon("shield")}<strong>Claim it</strong><span>Use “Claim this listing — free” on the page. A reviewer checks that you run it. Need help? Email <a href="${SUPPORT_MAILTO}">${SUPPORT_EMAIL}</a>.</span></li>
<li>${icon("send")}<strong>Get matching briefs</strong><span>After a venue is verified, it can hear from organizers whose city, group size and occasion fit.</span></li>
<li>${icon("compare")}<strong>Send a proposal</strong><span>Quote your room, minimums and terms. The organizer compares and chooses.</span></li>
</ol>
</section>
<section aria-labelledby="after-claim">
<h2 id="after-claim">After you submit a claim</h2>
<p>The claim stays pending while it is reviewed. The public listing stays visible. Claiming does not send party briefs, hide the page, or charge a fee. Email <a href="${SUPPORT_MAILTO}">${SUPPORT_EMAIL}</a> with changes or questions.</p>
</section>
<section class="cards-2">
<div class="card-sec"><h2>Free during launch</h2><p>No monthly fee, no per-request fee and no proposal cap for venues or organizers.</p></div>
<div class="card-sec"><h2>Many locations?</h2><p>Import venues in bulk with the <a href="/venue-import.openapi.json">venue import API</a>. Imports are saved as drafts until you publish them.</p></div>
</section>
<p class="hub-links"><a href="/workspace/venues">Venue workspace</a> · <a href="/workspace/login">Log in</a> · <a href="/workspace/briefs">Your brief</a> · <a href="/venues">Browse the public directory</a></p>
</div>`,
  });
}

export function renderPricingPage(listings) {
  const canonical = `${SITE}/pricing`;
  const report = nationalPriceReport(listings, { metroLabel, categoryLabel });
  const nationalBits = report
    .filter((row) => row.national.range)
    .map(
      (row) =>
        `${PRICE_TYPE_LABEL[row.type].toLowerCase()} median starting price ${money(row.national.median)} (n=${fmt(row.national.n)})`,
    );
  const summary = nationalBits.length
    ? `Among venue brands or independent venues that publish a typed price, ${nationalBits.join("; ")}. Each location contributes its lowest classified amount of that type, and locations that share a website count once.`
    : "Too few venue brands publish a typed price to report a national starting-price median.";
  const methodology = `These tables use only dollar amounts that sit next to an explicit unit or label on the venue’s own site: per person, per hour, a food and beverage minimum, or a flat room rental. Unlabelled amounts, deposits, gift cards, contests, memberships, tickets, menu items, and add-on fees are left out. Each location contributes its lowest classified amount of that type, so the figures are starting prices. Locations that share a website domain count once per type and row, using the median of those locations’ starting prices. n is the number of venue brands or independent venues. A row appears only when at least ${MIN_VENUES_FOR_RANGE} brands contribute, and every row shows n. The 25th percentile, median, and 75th percentile describe those starting prices. They are not quotes and not a market average. The source text was collected in December 2026 from venue websites. Party Venue Finder has not verified that a figure is still offered.`;
  const faqs = [
    { q: "What do these published prices measure?", a: methodology },
    {
      q: "Does a median starting price mean a venue will quote that price?",
      a: "No. These are the lowest published figures from venue websites. They are not a quote, a fee schedule, or a confirmed rate for a date.",
    },
    {
      q: "Is there a charge to post a party or claim a venue?",
      a: "No. Free for venues and organizers during launch. There is no monthly fee and no proposal cap.",
    },
    {
      q: "Which venues are included?",
      a: `${fmt(listings.length)} listings are in the directory. Only venue brands or independent venues with a classified amount of that type contribute to a row, and a row needs at least ${MIN_VENUES_FOR_RANGE} of them.`,
    },
  ];
  const typeSections = report
    .map((row) => {
      const nationalRow = row.national.range
        ? typedPriceTable([{ label: "United States", ...row.national }], "Area")
        : `<p>Fewer than ${MIN_VENUES_FOR_RANGE} venues publish a classified ${esc(PRICE_TYPE_LABEL[row.type].toLowerCase())} (n=${fmt(row.national.n)}).</p>`;
      return `<section class="card-sec"><h2>${esc(PRICE_TYPE_LABEL[row.type])}</h2>
<p>${fmt(row.national.n)} venue brands or independent venues publish a classified ${esc(PRICE_TYPE_LABEL[row.type].toLowerCase())} starting price.</p>
${nationalRow}
<h3>By metro</h3>
${typedPriceTable(row.byMetro, "Metro")}
<h3>By venue category</h3>
${typedPriceTable(row.byCategory, "Category")}
</section>`;
    })
    .join("");
  const dataset = {
    "@type": "Dataset",
    name: "What party venues publish as prices",
    description: methodology,
    url: canonical,
    creator: { "@type": "Organization", name: "Party Venue Finder", url: `${SITE}/` },
    dateModified: "2026-12-22",
    variableMeasured: report
      .filter((row) => row.national.range)
      .map((row) => `${PRICE_TYPE_LABEL[row.type]} median starting price`),
    spatialCoverage: { "@type": "Place", name: "United States" },
  };
  return renderDocument({
    title: brandTitle("What party venues publish as prices"),
    description: clampDescription(
      "National median starting prices for published per-person, hourly, food-and-beverage minimum, and room-rental figures, with brand counts. Not quotes.",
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
    extra: `<script src="/party-match.js" defer></script><script src="/party.js" defer></script>`,
    active: "/pricing",
    sticky: stickyCta("Want real quotes?", "No account needed"),
    main: `${hero({
      crumbItems: [{ href: "/", label: "Home" }, { label: "Pricing" }],
      h1: "What party venues publish as prices",
      lede: summary,
    })}
<div class="wrap layout">
<div class="main-col">
<p class="note">Collected December 2026 from venue sites. Only venues that publish a typed price are counted. These figures are not quotes and not a market average.</p>
${typeSections}
<section class="about"><h2>How these numbers work</h2><p>${esc(methodology)}</p><p>Tax, service charge, and tip vary by venue. Ask what is included before you compare two published figures.</p></section>
${faqHtml(faqs)}
<p class="hub-links">Free for venues and organizers during launch. <a href="/guides">Planning guides</a> · <a href="/guides/food-and-beverage-minimums-explained">Food and beverage minimums</a> · <a href="/guides/seated-vs-standing-capacity">Seated vs standing capacity</a> · <a href="/guides/private-room-for-20-guests">Private room for 20 guests</a> · <a href="/guides/kids-birthday-party-venue-cost">Kids' birthday party venue cost</a> · <a href="/guides/event-space-hourly-rental-cost">Event space hourly rental cost</a> · <a href="/guides/party-venues-that-allow-outside-food">Party venues that allow outside food</a> · <a href="/for-venues">For venues</a> · <a href="/cities">City guides</a></p>
</div>
<aside class="side">${renderPartyForm()}</aside>
</div>`,
  });
}

export { renderEditorialGuide, renderGuidesIndex, EDITORIAL_GUIDES };

export function renderLlms(pages, capacityHubs = [], categoryHubs = [], listings = []) {
  const hubs = mergeCityHubs(cityHubs(pages), [...capacityHubs, ...categoryHubs]);
  const metroCounts = new Map();
  for (const listing of listings) {
    metroCounts.set(listing.metro, (metroCounts.get(listing.metro) || 0) + 1);
  }
  const metroLines = [
    ["portland", "Portland", "portland"],
    ["bay_area", "Bay Area", "bay-area"],
    ["seattle", "Seattle", "seattle"],
    ["los_angeles", "Los Angeles", "los-angeles"],
    ["san_diego", "San Diego", "san-diego"],
    ["sacramento", "Sacramento", "sacramento"],
    ["new_york", "New York City", "new-york"],
    ["chicago", "Chicago", "chicago"],
    ["austin", "Austin", "austin"],
    ["miami", "Miami", "miami"],
    ["dallas_fort_worth", "Dallas–Fort Worth", "dallas-fort-worth"],
    ["denver", "Denver", "denver"],
    ["nashville", "Nashville", "nashville"],
    ["boston", "Boston", "boston"],
    ["atlanta", "Atlanta", "atlanta"],
    ["phoenix", "Phoenix", "phoenix"],
    ["washington_dc", "Washington, DC", "washington-dc"],
    ["philadelphia", "Philadelphia", "philadelphia"],
    ["houston", "Houston", "houston"],
    ["las_vegas", "Las Vegas", "las-vegas"],
    ["new_orleans", "New Orleans", "new-orleans"],
    ["minneapolis", "Minneapolis–St. Paul", "minneapolis"],
    ["charlotte", "Charlotte", "charlotte"],
    ["tampa", "Tampa", "tampa"],
    ["orlando", "Orlando", "orlando"],
    ["san_antonio", "San Antonio", "san-antonio"],
  ].map(([id, label, slug]) => {
    const count = metroCounts.get(id);
    const suffix = count ? ` — ${fmt(count)} venues` : "";
    return `- [${label}](https://partyvenuefinder.com/metros/${slug})${suffix}`;
  });
  const keyOccasions = [];
  const seenMetroOccasion = new Set();
  for (const page of pages) {
    const key = `${page.city.metro}\0${page.occasion.id}`;
    if (seenMetroOccasion.has(key)) continue;
    const peers = pages.filter(
      (item) => item.city.metro === page.city.metro && item.occasion.id === page.occasion.id,
    );
    const top = peers.slice().sort((a, b) => b.venues.length - a.venues.length)[0];
    if (top.path !== page.path) continue;
    seenMetroOccasion.add(key);
    keyOccasions.push(top);
  }
  const lines = [
    "# Party Venue Finder",
    "",
    `> Public directory of restaurants, bars, and event spaces in 26 major US metros: Portland, the Bay Area, Seattle, Los Angeles, San Diego, Sacramento, New York City, Chicago, Austin, Miami, Dallas–Fort Worth, Denver, Nashville, Boston, Atlanta, Phoenix, Washington, DC, Philadelphia, Houston, Las Vegas, New Orleans, Minneapolis–St. Paul, Charlotte, Tampa, Orlando, and San Antonio. ${listings.length ? `${fmt(listings.length)} venues are listed. ` : ""}Capacities and typed prices come from the venue’s own site when published. Some addresses, neighborhoods, and hours come from OpenStreetMap. Organizers post a party once. Venues are joining, so a reply is not guaranteed. Contact venues directly too. Party Venue Finder does not publish reviews, star ratings, or availability. Free for venues and organizers during launch. Contact: ${SUPPORT_EMAIL}.`,
    "",
    "## How posting works",
    "",
    "- Organizers post a party, group dinner, or company outing once. The brief includes city, date, guest count, and budget.",
    "- Free to post. Venues are joining, so a reply is not guaranteed. Contact venues directly too. Reference listings stay public.",
    "- Organizers compare offers and choose a venue. Free for venues and organizers during launch.",
    `- Listing help and contact: ${SUPPORT_EMAIL}`,
    "",
    "## Browse",
    "",
    "- [Home](https://partyvenuefinder.com/)",
    "- [All venues](https://partyvenuefinder.com/venues)",
    "- [Occasions](https://partyvenuefinder.com/occasions)",
    "- [Cities](https://partyvenuefinder.com/cities)",
    "- [Pricing](https://partyvenuefinder.com/pricing)",
    "- [Planning guides](https://partyvenuefinder.com/guides)",
    "- [Private dining cost for 20 guests](https://partyvenuefinder.com/guides/private-dining-cost-for-20-guests)",
    "- [Private room vs restaurant buyout](https://partyvenuefinder.com/guides/private-room-vs-restaurant-buyout)",
    "- [Questions to ask before booking a party venue](https://partyvenuefinder.com/guides/questions-to-ask-before-booking-a-party-venue)",
    "- [Food and beverage minimums explained](https://partyvenuefinder.com/guides/food-and-beverage-minimums-explained)",
    "- [Seated vs standing capacity](https://partyvenuefinder.com/guides/seated-vs-standing-capacity)",
    "- [Private room for 20 guests](https://partyvenuefinder.com/guides/private-room-for-20-guests)",
    "- [Private dining room for 20 guests](https://partyvenuefinder.com/guides/private-dining-room-for-20-guests)",
    "- [Kids' birthday party venue cost](https://partyvenuefinder.com/guides/kids-birthday-party-venue-cost)",
    "- [Event space hourly rental cost](https://partyvenuefinder.com/guides/event-space-hourly-rental-cost)",
    "- [Party venues that allow outside food](https://partyvenuefinder.com/guides/party-venues-that-allow-outside-food)",
    ...metroLines,
    "- [Sitemap](https://partyvenuefinder.com/sitemap.xml)",
    "",
    ...renderOpportunityLlmsSection(),
    "## Key occasion guides",
    "",
    "The largest published occasion guide in each metro, when at least six venues match.",
    "",
    ...keyOccasions
      .slice()
      .sort((a, b) => a.city.metro.localeCompare(b.city.metro) || a.occasion.id.localeCompare(b.occasion.id))
      .map(
        (page) =>
          `- [${pageCopy(page).h1}](https://partyvenuefinder.com${page.path}) — ${fmt(page.venues.length)} venues`,
      ),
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
    "- Pricing is shown only when the venue published a typed starting figure, such as a per-person price, hourly rate, food and beverage minimum, or room rental. It is not a quote or a current offer.",
  );
  lines.push("- Venue pages include a way to claim the listing or ask for it to be removed.");
  lines.push("- Listings do not receive organizer briefs until the venue is verified.");
  lines.push("- Free for venues and organizers during launch.");
  lines.push(`- Contact and listing support: ${SUPPORT_EMAIL}`);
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
