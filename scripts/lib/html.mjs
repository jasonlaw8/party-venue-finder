import { isCompetitorUrl, publicSpaces } from "./clean.mjs";
import { renderMetroHubChips, renderPlanningGuidesBlock } from "./discovery-links.mjs";
import {
  isSearchOpportunityHub,
  opportunityBundle,
  renderOpportunityComparison,
  renderOpportunityPlanning,
} from "./search-opportunity-hubs.mjs";
import { renderClaimLink, renderClaimSection, renderPartyForm, renderPostPartyAgain, renderPostPartyCta } from "./forms.mjs";
import { defaultPartyOption, venueFacts } from "./landings.mjs";
import {
  metroFaqs,
  metroFeaturedVenues,
  metroGuideDescription,
  metroGuideH1,
  metroGuideTitle,
  metroPlanning,
} from "./metro-guides.mjs";
import {
  SITE,
  capacityParagraphs,
  cardCapacity,
  categoryLabel,
  esc,
  fmt,
  jsonLd,
  metroLabel,
  metroSlug,
  safeEmail,
  safeUrl,
  telHref,
} from "./format.mjs";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "./contact.mjs";
import {
  brandTitle,
  citySlug,
  clampDescription,
  distinctListingSummary,
  distinctNeighborhood,
  formattedAddress,
  locationLine,
  venueOverview,
} from "./seo.mjs";
import { venuePriceLines } from "./prices.mjs";
import { gscVenueSeo } from "./gsc-venue-seo.mjs";
import { filterRepeatedPriceLines, renderPackageSection } from "./birthday-packages.mjs";
import { filterRepeatedHourlyPriceLines, renderHourlyRateSection } from "./hourly-rates.mjs";
import { renderOutsideFoodSection } from "./outside-food-rules.mjs";
import {
  capacityLabel,
  chipLinks,
  crumbs,
  icon,
  iconSprite,
  kindOf,
  priceLabel,
  publishedMax,
  statTiles,
  stickyCta,
  venueCard,
} from "./ui.mjs";

const SOURCE_LABELS = {
  venue_site: "Venue website",
  openstreetmap: "OpenStreetMap",
  nominatim: "Nominatim",
  web_search: "Web search",
};

const NAV = [
  ["/venues", "Venues"],
  ["/occasions", "Occasions"],
  ["/cities", "Cities"],
  ["/pricing", "Pricing"],
  ["/guides", "Guides"],
  ["/for-venues", "For venues"],
];

export function shellHeader({ active = "", ctaHref = "/#brief" } = {}) {
  const links = NAV.map(
    ([href, label]) => `<a href="${href}"${href === active ? ' aria-current="page"' : ""}>${label}</a>`,
  ).join("");
  return `${iconSprite()}
<a class="skip" href="#main">Skip to content</a>
<header class="mast">
<div class="nav wrap">
<a class="brand" href="/" aria-label="Party Venue Finder home"><img src="/icon.svg" alt="" width="36" height="36">Party Venue Finder</a>
<nav class="nav-links" aria-label="Main navigation">${links}</nav>
<div class="nav-end">
<a class="btn btn-sm nav-cta" href="${ctaHref}">Post your party</a>
<details class="menu"><summary aria-label="Menu">${icon("menu", "i-open")}${icon("close", "i-close")}</summary>
<div class="menu-panel"><nav aria-label="Mobile navigation">${links}</nav><a class="btn" href="${ctaHref}">Post your party — free</a></div>
</details>
</div>
</div>
</header>`;
}

const FOOT_OCCASIONS = [
  ["/occasions#birthday", "Birthday parties"],
  ["/occasions#team-offsite", "Team offsites"],
  ["/occasions#holiday", "Holiday parties"],
  ["/occasions#rehearsal", "Rehearsal dinners"],
  ["/occasions#shower", "Baby and bridal showers"],
  ["/occasions#private-dining", "Private dining"],
];
const FOOT_CITIES = [
  ["/cities/los-angeles", "Los Angeles"],
  ["/cities/san-francisco", "San Francisco"],
  ["/cities/seattle", "Seattle"],
  ["/cities/san-diego", "San Diego"],
  ["/cities/portland", "Portland"],
  ["/cities/sacramento", "Sacramento"],
  ["/cities/new-york", "New York"],
  ["/cities/chicago", "Chicago"],
  ["/cities/austin", "Austin"],
  ["/cities/miami", "Miami"],
  ["/cities/dallas", "Dallas"],
  ["/cities/denver", "Denver"],
  ["/cities/nashville", "Nashville"],
  ["/cities/boston", "Boston"],
  ["/cities/atlanta", "Atlanta"],
  ["/cities/phoenix", "Phoenix"],
  ["/cities/washington", "Washington"],
  ["/cities/philadelphia", "Philadelphia"],
  ["/cities/houston", "Houston"],
  ["/cities/las-vegas", "Las Vegas"],
  ["/cities/new-orleans", "New Orleans"],
  ["/cities/minneapolis", "Minneapolis"],
  ["/cities/charlotte", "Charlotte"],
  ["/cities/tampa", "Tampa"],
  ["/cities/orlando", "Orlando"],
  ["/cities/san-antonio", "San Antonio"],
];
const FOOT_BROWSE = [
  ["/venues", "All venues"],
  ["/occasions", "All occasions"],
  ["/cities", "All cities"],
  ["/pricing", "Published prices"],
  ["/guides", "Planning guides"],
  ["/for-venues", "For venues"],
];

export function shellFooter() {
  const col = (title, items) =>
    `<div><h2>${title}</h2><ul>${items.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join("")}</ul></div>`;
  return `<footer class="site-foot">
<div class="wrap">
<div class="foot-top">
<div class="foot-brand"><a class="brand" href="/"><img src="/icon.svg" alt="" width="32" height="32">Party Venue Finder</a><p>Post your party, group dinner or company outing once. Free to post. Venues are joining — contact venues directly too.</p><p>Free for venues and organizers during launch.</p><p>Listing help: <a class="foot-mail" href="${SUPPORT_MAILTO}">${SUPPORT_EMAIL}</a></p></div>
<div class="foot-cols">${col("Occasions", FOOT_OCCASIONS)}${col("Cities", FOOT_CITIES)}${col("Browse", FOOT_BROWSE)}</div>
</div>
<div class="foot-bottom"><span>Capacities and prices come from the venue’s own site when published. Some addresses, neighborhoods, and hours come from OpenStreetMap. Availability and prices are not confirmed.</span><a href="${SUPPORT_MAILTO}">${SUPPORT_EMAIL}</a><a href="#main">Back to top ↑</a></div>
</div>
</footer>`;
}

export function renderDocument({
  title,
  description,
  canonical,
  jsonLdText,
  extra = "",
  main,
  body = "",
  robots = "index,follow",
  image = "/og-default.png",
  imageSized = true,
  active = "",
  sticky = "",
}) {
  const ld = jsonLdText
    ? `<script type="application/ld+json">${jsonLdText}</script>`
    : "";
  const imageUrl = image.startsWith("http") ? image : `${SITE}${image}`;
  const size = imageSized
    ? `<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">`
    : "";
  const ctaHref = main.includes('id="post-party"') ? "#post-party" : "/#brief";
  const stickyHtml =
    sticky && !main.includes('id="post-party"') ? sticky.replaceAll('href="#post-party"', 'href="/#brief"') : sticky;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#FBF7F1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="PartyVenueFinder.com">
<meta property="og:image" content="${esc(imageUrl)}">
${size}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(imageUrl)}">
<meta name="robots" content="${esc(robots)}">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/dm-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/bricolage-grotesque-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site.css">
${ld}
</head>
<body${body}${sticky ? ' class="has-sticky"' : ""}>
${shellHeader({ active, ctaHref })}
<main id="main">
${main}
</main>
${shellFooter()}
${stickyHtml}
<script src="/analytics.js" defer></script>
${extra}
</body>
</html>
`;
}

function externalLink(url, label) {
  const href = safeUrl(url);
  if (!href) return "";
  return `<a href="${esc(href)}">${esc(label)}</a>`;
}

function samePublicUrl(left, right) {
  const a = safeUrl(left).replace(/\/+$/, "");
  const b = safeUrl(right).replace(/\/+$/, "");
  return Boolean(a) && a === b;
}

function publishedMaxText(listing) {
  const values = [listing.max_capacity_any, listing.max_seated_capacity, listing.max_standing_capacity].filter(
    (n) => n != null,
  );
  return values.length ? fmt(Math.max(...values)) : "";
}

function needsOsm(listing) {
  const blob = `${listing.address_source || ""} ${listing.latlng_source || ""}`.toLowerCase();
  return blob.includes("osm") || blob.includes("nominatim");
}

function spaceNote(space) {
  if (space.confidence === "listing_name_only")
    return "Room name from a listing. Capacity was not published by the venue.";
  return "";
}

export function renderVenuePage(listing, spaces, images, sources, context = {}) {
  const packages = context.packages || [];
  const hourlyRates = context.hourlyRates || [];
  const outsideFoodRules = context.outsideFoodRules || [];
  spaces = publicSpaces(spaces);
  images = [...images].sort(
    (a, b) =>
      (a.kind === "og_image" ? 0 : 1) - (b.kind === "og_image" ? 0 : 1) ||
      a.image_url.localeCompare(b.image_url),
  );
  const canonical = `${SITE}/venues/${listing.id}`;
  const cityHub = (context.guides || []).find((guide) => guide.href === `/cities/${citySlug(listing.city)}`);
  const facts = [];
  const add = (label, html) => {
    if (html) facts.push(`<div><dt>${label}</dt><dd>${html}</dd></div>`);
  };
  const links = [];
  const addLink = (html, ico) => {
    if (html) links.push(`<li>${icon(ico)}${html}</li>`);
  };
  const address = formattedAddress(listing);
  add("Address", esc(address));
  if (distinctNeighborhood(listing)) add("Neighborhood", esc(listing.neighborhood));
  add("Metro", `<a href="/metros/${metroSlug(listing.metro)}">${esc(metroLabel(listing.metro))}</a>`);
  add("Category", esc(categoryLabel(listing.category)));
  if (listing.hours_text) add("Hours", esc(listing.hours_text));
  if (listing.accessibility_notes) add("Accessibility", esc(listing.accessibility_notes));
  if (listing.age_policy) add("Age", esc(listing.age_policy));
  if (listing.age_text && listing.age_text.length <= 180) add("Age note", esc(listing.age_text));
  addLink(externalLink(listing.website_url, "Official website"), "link");
  addLink(externalLink(listing.inquiry_url, "Inquiry form"), "link");
  if (!samePublicUrl(listing.inquiry_url, listing.events_page_url))
    addLink(externalLink(listing.events_page_url, "Events page"), "link");
  addLink(externalLink(listing.gallery_url, "Photo gallery"), "camera");
  if (listing.phone) {
    const tel = telHref(listing.phone);
    addLink(tel ? `<a href="${esc(tel)}">${esc(listing.phone)}</a>` : esc(listing.phone), "phone");
  }
  const email = safeEmail(listing.contact_email);
  if (email) addLink(`<a href="mailto:${esc(email)}">${esc(email)}</a>`, "send");
  else if (listing.contact_email) addLink(esc(listing.contact_email), "send");
  addLink(externalLink(listing.google_maps_search_url, "Search on Google Maps"), "pin");

  const capacity = capacityParagraphs(listing)
    .map((line) => `<p>${esc(line)}</p>`)
    .join("");
  const priceLines = filterRepeatedHourlyPriceLines(
    filterRepeatedPriceLines(venuePriceLines(listing), packages),
    hourlyRates,
  );
  const prices = priceLines.map((line) => `<li>${esc(line)}</li>`).join("");
  const tags = listing.occasion_tags
    .map((tag) => `<li>${esc(tag.replaceAll("_", " "))}</li>`)
    .join("");
  const photos = images
    .map((image, index) => {
      const page = safeUrl(image.source_page_url);
      const file = safeUrl(image.image_url);
      const credit = page
        ? `<a href="${esc(page)}">Credit: view on the venue’s page</a>`
        : "Source page unavailable";
      if (!file.startsWith("https://")) {
        const fileLink = file ? `<a href="${esc(file)}">Open the image file</a>` : "";
        return `<figure class="no-img"><figcaption>Photo published by ${esc(listing.name)}. ${fileLink} ${credit}</figcaption></figure>`;
      }
      return `<figure><img src="${esc(file)}" alt="Photo ${index + 1} published by ${esc(listing.name)}" loading="${index ? "lazy" : "eager"}" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('no-img');this.remove()"><figcaption>Photo published by ${esc(listing.name)}. ${credit}</figcaption></figure>`;
    })
    .join("");
  const spaceHtml = spaces
    .map((space) => {
      const name = space.name_published ? esc(space.name) : "Room name not published";
      const nums = [];
      if (space.seated_capacity != null) nums.push(`<span><strong>${fmt(space.seated_capacity)}</strong> seated</span>`);
      if (space.standing_capacity != null)
        nums.push(`<span><strong>${fmt(space.standing_capacity)}</strong> standing</span>`);
      if (space.max_capacity != null) nums.push(`<span><strong>${fmt(space.max_capacity)}</strong> up to</span>`);
      const evidence = space.capacity_evidence
        ? `<q>${esc(space.capacity_evidence)}</q>`
        : "";
      const source = isCompetitorUrl(space.source_url)
        ? ""
        : externalLink(space.source_url, "Source");
      const note = spaceNote(space);
      return `<li><div class="space-head"><span class="space-ico">${icon(kindOf(listing.category))}</span><p class="space-name">${name}</p>${
        nums.length ? `<p class="space-nums">${nums.join("")}</p>` : ""
      }</div>${note || evidence || source ? `<p class="space-note">${esc(note)} ${evidence} ${source}</p>` : ""}</li>`;
    })
    .join("");
  const sourceHtml = sources
    .filter(
      (source) =>
        source.url &&
        !isCompetitorUrl(source.url) &&
        source.source_type !== "nominatim" &&
        source.source_type !== "eventective_listing" &&
        source.source_type !== "partyslate_listing" &&
        !/nominatim\.openstreetmap\.org/i.test(source.url),
    )
    .map((source) => {
      const label = SOURCE_LABELS[source.source_type] || source.source_type;
      const link = externalLink(source.url, source.url);
      return `<li>${esc(label)}${link ? `: ${link}` : ""}</li>`;
    })
    .join("");
  const kind = kindOf(listing.category);
  const place = locationLine(listing);
  const crumbItems = [
    { href: "/", label: "Home" },
    { href: "/venues", label: "Venues" },
  ];
  crumbItems.push({ href: `/metros/${metroSlug(listing.metro)}`, label: metroLabel(listing.metro) });
  if (cityHub) crumbItems.push({ href: cityHub.href, label: listing.city });
  else if (listing.city) crumbItems.push({ label: listing.city });
  crumbItems.push({ label: listing.name });
  const gallery = photos
    ? `<div class="gallery-wrap wrap"><div class="gallery" tabindex="0" aria-label="Photos from the venue’s site">${photos}</div></div>`
    : `<div class="wrap"><div class="no-photos t-${kind}">${icon(kind)}<span>No photos on this listing yet.${
        safeUrl(listing.gallery_url) ? ` <a href="${esc(safeUrl(listing.gallery_url))}">See photos on the venue’s site</a>` : ""
      }</span></div></div>`;
  const price = priceLines.slice(0, 2).join(" · ");
  const overview = venueOverview(listing, spaces, priceLines);
  const storedSummary = distinctListingSummary(listing.summary);

  const main = `<article class="venue-detail" data-listing="${esc(listing.id)}">
<div class="wrap">${crumbs(crumbItems)}</div>
<header class="wrap v-head">
<p class="pill t-${kind}">${icon(kind)}${esc(categoryLabel(listing.category))}</p>
<h1>${esc(gscVenueSeo(listing)?.h1 || listing.name)}</h1>
<p class="v-meta">${place ? `<span>${icon("pin")}${esc(place)}</span>` : ""}<span>${icon("users")}${esc(capacityLabel(listing))}</span>${
    price ? `<span>${icon("dollar")}${esc(price)}</span>` : ""
  }</p>
${renderClaimLink()}
${renderPostPartyCta({ venueName: listing.name, city: listing.city })}
<p class="note">Availability is not confirmed.</p>
</header>
${photos ? `<section class="photos" aria-labelledby="photos-h"><h2 id="photos-h" class="wrap sr-only">Photos from the venue’s site</h2>${gallery}</section>` : gallery}
<div class="wrap layout">
<div class="main-col">
<p class="summary">${esc(overview)}</p>
${storedSummary && storedSummary !== overview ? `<p class="note">${esc(storedSummary)}</p>` : ""}
${facts.length ? `<section><h2>At a glance</h2><dl class="facts">${facts.join("")}</dl></section>` : ""}
${capacity ? `<section class="card-sec"><h2>Capacity</h2>${capacity}</section>` : ""}
${
  prices
    ? `<section class="card-sec"><h2>Pricing</h2><ul class="price-list">${prices}</ul><p class="note">Typed figures copied from pricing text published by the venue, checked ${esc(listing.date_checked)}. Not a quote.</p></section>`
    : ""
}
${renderPackageSection(packages)}
${renderHourlyRateSection(hourlyRates)}
${renderOutsideFoodSection(outsideFoodRules)}
${tags ? `<section><h2>Occasions named by the venue</h2><ul class="tags">${tags}</ul></section>` : ""}
${
  spaceHtml
    ? `<section><h2>Spaces</h2><ul class="spaces">${spaceHtml}</ul></section>`
    : ""
}
${links.length ? `<section><h2>Contact and links</h2><ul class="link-list">${links.join("")}</ul></section>` : ""}
${renderClaimSection(listing)}
${
  (context.guides || []).length
    ? `<section><h2>Related guides in ${esc(listing.city)}</h2>${chipLinks((context.guides || []).map((guide) => ({ href: guide.href, label: guide.label })))}</section>`
    : ""
}
${
  (context.related || []).length
    ? `<section><h2>Related venues</h2><ul class="related">${(context.related || [])
        .map(
          (item) =>
            `<li><a href="/venues/${esc(item.id)}"><strong>${esc(item.name)}</strong> <span>${esc(
              locationLine(item),
            )}</span></a></li>`,
        )
        .join("")}</ul></section>`
    : ""
}
${sourceHtml ? `<details class="sources-box"><summary>Sources</summary><ul class="sources">${sourceHtml}</ul></details>` : ""}
${
  needsOsm(listing)
    ? `<p class="note">Address, neighborhood, hours, or map coordinates may come from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, under the Open Database License.</p>`
    : ""
}
<p class="note">Details checked ${esc(listing.date_checked || "on an unknown date")}.</p>
</div>
<aside class="side">
${renderPartyForm({
  occasion: defaultPartyOption(listing),
  city: listing.city,
  listingId: listing.id,
  venueName: listing.name,
})}
</aside>
</div>
</article>`;

  const photo = images.find((image) => safeUrl(image.image_url).startsWith("https://"));
  return renderDocument({
    title: context.title || brandTitle(`${listing.name} in ${listing.city}`),
    description:
      context.description ||
      clampDescription(overview),
    canonical,
    jsonLdText: jsonLd(listing, images, {
      cityHref: cityHub ? `${SITE}${cityHub.href}` : "",
      cityName: listing.city,
      description: context.description || overview,
      priceLines: priceLines,
    }),
    robots: context.indexable === false ? "noindex,follow" : "index,follow",
    image: photo ? safeUrl(photo.image_url) : "/og-default.png",
    imageSized: !photo,
    body: ` data-page="venue" data-venue-id="${esc(listing.id)}" data-city="${esc(listing.city)}"`,
    active: "/venues",
    sticky: stickyCta(
      publishedMaxText(listing) ? `Planning for up to ${publishedMaxText(listing)}?` : "Planning a party here?",
      "No account needed",
    ),
    extra: `<script src="/party-match.js" defer></script><script src="/party.js" defer></script><script src="/venues/venue.js" defer></script>`,
    main,
  });
}

export function catalogRecord(listing, images) {
  const image = [...images]
    .sort((a, b) => (a.kind === "og_image" ? 0 : 1) - (b.kind === "og_image" ? 0 : 1))
    .find((item) => safeUrl(item.image_url).startsWith("https://"));
  return {
    id: listing.id,
    name: listing.name,
    metro: listing.metro,
    city: listing.city,
    neighborhood: listing.neighborhood || "",
    category: listing.category || "",
    summary: listing.summary || "",
    max_capacity_any: listing.max_capacity_any,
    max_seated_capacity: listing.max_seated_capacity,
    max_standing_capacity: listing.max_standing_capacity,
    capacity_line: cardCapacity(listing),
    occasion_tags: listing.occasion_tags,
    image: image ? safeUrl(image.image_url) : "",
    price_label: priceLabel(listing),
  };
}

function metroFaqHtml(faqs) {
  return `<section class="faq"><h2>Questions</h2>${faqs
    .map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`)
    .join("")}</section>`;
}

function metroRelatedHtml(title, links) {
  if (!links.length) return "";
  return `<section><h2>${esc(title)}</h2>${chipLinks(links)}</section>`;
}

function metroOccasionLinks(metroId, pages = []) {
  return pages
    .filter((page) => page.city?.metro === metroId && page.indexable !== false)
    .sort((a, b) => b.venues.length - a.venues.length || a.city.name.localeCompare(b.city.name))
    .slice(0, 10)
    .map((page) => ({
      href: page.path,
      label: `${page.occasion.label} in ${page.city.name}`,
      count: page.venues.length,
    }));
}

function metroCategoryLinks(metroId, hubs = []) {
  return hubs
    .filter((hub) => hub.city?.metro === metroId && hub.indexable !== false)
    .sort((a, b) => b.venues.length - a.venues.length || a.path.localeCompare(b.path))
    .slice(0, 10)
    .map((hub) => ({
      href: hub.path,
      label: hub.spec?.label
        ? `${hub.spec.label} in ${hub.city.name}`
        : hub.h1 || "Guide",
      count: hub.venues.length,
    }));
}

function metroCityHubSlugs(metroId, related = {}) {
  const slugs = new Set();
  for (const page of related.pages || []) {
    if (page.indexable === false) continue;
    if (page.city?.metro === metroId && page.city.slug) slugs.add(page.city.slug);
  }
  for (const hub of [...(related.capacityHubs || []), ...(related.categoryHubs || [])]) {
    if (hub.indexable === false) continue;
    if (hub.city?.metro === metroId && hub.city.slug) slugs.add(hub.city.slug);
  }
  return slugs;
}

function metroPrefillCity(label, listings) {
  return listings.some((listing) => listing.city === label) ? label : "";
}

function metroHubVenueIds(related = {}) {
  const ids = new Set();
  for (const page of [...(related.pages || []), ...(related.capacityHubs || []), ...(related.categoryHubs || [])]) {
    if (page.indexable === false) continue;
    for (const venue of page.venues || []) ids.add(venue.id);
  }
  return ids;
}

function metroListingPlace(listing) {
  const hood = String(listing.neighborhood || "").trim();
  const city = String(listing.city || "").trim();
  if (hood && hood.toLowerCase() !== city.toLowerCase()) return `${city} · ${hood}`;
  return city;
}

export function renderMetroPage(metroId, listings, cityLinks = [], related = {}) {
  const label = metroLabel(metroId);
  const slug = metroSlug(metroId);
  const canonical = `${SITE}/metros/${slug}`;
  const thin = related.thin || new Set();
  const cityHubSlugs = metroCityHubSlugs(metroId, related);
  const hubVenueIds = metroHubVenueIds(related);
  const listed = [];
  const summarized = new Map();
  for (const listing of listings) {
    const indexable = !thin.has(listing.id);
    const cityHasHub = cityHubSlugs.has(citySlug(listing.city));
    const onHub = hubVenueIds.has(listing.id);
    if (indexable || (!cityHasHub && !onHub)) {
      listed.push(listing);
      continue;
    }
    if (!summarized.has(listing.city)) summarized.set(listing.city, []);
    summarized.get(listing.city).push(listing);
  }
  const cities = new Map();
  for (const listing of listings) cities.set(listing.city, (cities.get(listing.city) || 0) + 1);
  const top = [...cities.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([city]) => city);
  const items = listed
    .map(
      (listing) =>
        `<li><a href="/venues/${esc(listing.id)}">${esc(listing.name)}</a> <span>${esc(metroListingPlace(listing))}</span></li>`,
    )
    .join("");
  const summaryItems = [...summarized.entries()]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([city, rows]) => {
      const href = `/cities/${citySlug(city)}`;
      const noun = rows.length === 1 ? "listing" : "listings";
      return `<li><a href="${esc(href)}">${esc(city)}</a> <span>${fmt(rows.length)} more ${noun}</span></li>`;
    })
    .join("");
  const facts = venueFacts(listings, label);
  const fallbackDescription = `${listings.length.toLocaleString("en-US")} restaurants, bars, and event spaces in ${label} for parties of 8–40. Compare quotes from local venues — free.`;
  const opportunity = isSearchOpportunityHub(`/metros/${slug}`)
    ? opportunityBundle(`/metros/${slug}`, listings)
    : null;
  const description = opportunity ? opportunity.description : metroGuideDescription(metroId, fallbackDescription);
  const h1 = metroGuideH1(metroId, `Event venues in ${label}`);
  const planning = opportunity ? [] : metroPlanning(metroId);
  const featured = metroFeaturedVenues(metroId, listings, related.thin || new Set());
  const occasionLinks = metroOccasionLinks(metroId, related.pages || []);
  const categoryLinks = metroCategoryLinks(metroId, [
    ...(related.categoryHubs || []),
    ...(related.capacityHubs || []),
  ]);
  const faqs = opportunity
    ? opportunity.faqs
    : [
        {
          q: `How many venues are listed in ${label}?`,
          a: `${fmt(listings.length)} restaurants, bars, and event spaces in ${label} are in the Party Venue Finder directory.`,
        },
        {
          q: `How does posting a party in ${label} work?`,
          a: "Post the occasion, city, date, guest count, and budget once. Free to post. Venues are joining, so a reply is not guaranteed. Contact venues directly too.",
        },
        ...metroFaqs(metroId),
        {
          q: `What guest counts do these ${label} venues publish?`,
          a: facts.capacity,
        },
        {
          q: `Does this page confirm that a date is open?`,
          a: "No. Party Venue Finder has not verified availability. Capacities and prices on this page are only what the venues published on their own sites.",
        },
      ];
  const jsonLdText = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Venues", item: `${SITE}/venues` },
          { "@type": "ListItem", position: 3, name: label, item: canonical },
        ],
      },
      {
        "@type": "ItemList",
        name: `Event venues in ${label}`,
        numberOfItems: listed.length,
        itemListElement: listed.slice(0, 100).map((listing, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: listing.name,
          url: `${SITE}/venues/${listing.id}`,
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
    ],
  }).replaceAll("<", "\\u003c");
  const caps = listings.map(publishedMax).filter((n) => n != null);
  const main = `<section class="page-hero"><div class="wrap">
${crumbs([{ href: "/", label: "Home" }, { href: "/venues", label: "Venues" }, { label }])}
<h1>${esc(h1)}</h1>
<p class="lede">${esc(opportunity ? opportunity.lede : `${description} Venues are joining. Contact venues directly too. Availability and prices are not confirmed on this page.`)}</p>
${renderPostPartyCta({ city: label })}
</div></section>
<div class="wrap layout">
<div class="main-col">
<section aria-label="At a glance">${statTiles([
    { value: fmt(listings.length), label: `venues listed in ${label}` },
    caps.length ? { value: `${fmt(caps.length)}`, label: "publish a guest count" } : null,
    facts.neighborhoodRows?.[0]
      ? { value: facts.neighborhoodRows[0][0], label: "most-named neighborhood" }
      : null,
    { value: "8–40", label: "guest range this site is built around" },
  ])}</section>
${opportunity ? renderOpportunityComparison(opportunity) : ""}
${opportunity ? renderOpportunityPlanning(opportunity) : ""}
<p>Cities include ${esc(top.join(", "))}. <a href="/venues?metro=${esc(metroId)}">Filter ${esc(label)} venues</a> · <a href="/cities">City guides</a> · <a href="/occasions">Occasion guides</a></p>
${
  planning.length
    ? `<section class="about" aria-labelledby="plan-h"><h2 id="plan-h">Planning a party in ${esc(label)}</h2>${planning
        .map((line) => `<p>${esc(line)}</p>`)
        .join("")}</section>`
    : ""
}
${
  featured.length
    ? `<section aria-labelledby="feat-metro-h"><h2 id="feat-metro-h">Featured ${esc(label)} venues</h2><ul class="vlist">${featured
        .map(venueCard)
        .join("")}</ul></section>`
    : ""
}
${
  cityLinks.length
    ? `<section><h2>City hubs</h2>${chipLinks(cityLinks.map((city) => ({ href: `/cities/${city.slug}`, label: city.name })))}</section>`
    : ""
}
${metroRelatedHtml(`Occasion guides in ${label}`, occasionLinks)}
${metroRelatedHtml(`Category and group-size guides`, categoryLinks)}
${renderPlanningGuidesBlock()}
${renderMetroHubChips(related.listings || listings, { excludeId: metroId })}
${metroFaqHtml(faqs)}
<section><h2>${esc(fmt(listed.length))} ${listed.length === 1 ? "venue" : "venues"} with event details in ${esc(label)}</h2><ul class="metro-list cols">${items}</ul></section>
${
  summaryItems
    ? `<section><h2>More listings by city</h2><p>These venues have fewer published details. Browse them by city.</p><ul class="metro-list">${summaryItems}</ul></section>`
    : ""
}
${renderPostPartyAgain({ city: label })}
</div>
<aside class="side">${renderPartyForm({ city: metroPrefillCity(label, listings) })}</aside>
</div>`;
  return renderDocument({
    title: brandTitle(opportunity ? opportunity.title : metroGuideTitle(metroId, `${label} party venues for 8–40 guests`)),
    description: opportunity ? opportunity.description : clampDescription(description),
    canonical,
    jsonLdText,
    active: "/venues",
    sticky: stickyCta(opportunity ? opportunity.sticky : `Planning a party in ${label}?`, "No account needed"),
    extra: `<script src="/party-match.js" defer></script><script src="/party.js" defer></script>`,
    main,
  });
}

export function renderRobots() {
  const agents = [
    "*",
    "GPTBot",
    "ChatGPT-User",
    "OAI-SearchBot",
    "Google-Extended",
    "Googlebot",
    "Bingbot",
    "ClaudeBot",
    "anthropic-ai",
    "PerplexityBot",
    "CCBot",
    "Applebot",
    "Applebot-Extended",
  ];
  const blocks = agents
    .map(
      (agent) => `User-agent: ${agent}
Allow: /
Disallow: /workspace
Disallow: /api/`,
    )
    .join("\n\n");
  return `${blocks}

Sitemap: ${SITE}/sitemap.xml

# ${SITE}/llms.txt
`;
}
