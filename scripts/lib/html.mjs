import { isCompetitorUrl } from "./clean.mjs";
import { renderClaimSection, renderPartyForm, renderPostPartyCta } from "./forms.mjs";
import { defaultPartyOption } from "./landings.mjs";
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
import { brandTitle, citySlug, clampDescription } from "./seo.mjs";

const SOURCE_LABELS = {
  venue_site: "Venue website",
  openstreetmap: "OpenStreetMap",
  nominatim: "Nominatim",
  eventective_listing: "Eventective listing",
  partyslate_listing: "PartySlate listing",
  web_search: "Web search",
};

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
}) {
  const ld = jsonLdText
    ? `<script type="application/ld+json">${jsonLdText}</script>`
    : "";
  const imageUrl = image.startsWith("http") ? image : `${SITE}${image}`;
  const size = imageSized
    ? `<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">`
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${esc(imageUrl)}">
${size}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(imageUrl)}">
<meta name="robots" content="${esc(robots)}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/dm-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/venues.css">
${ld}
</head>
<body${body}>
<a class="skip" href="#main">Skip to content</a>
<header class="mast">
<div class="nav wrap">
<a class="brand" href="/" aria-label="Party Venue Finder home"><img src="/icon.svg" alt="" width="36" height="36">Party Venue Finder</a>
<nav aria-label="Main navigation">
<a href="/venues">Venues</a>
<a href="/cities">Cities</a>
<a href="/occasions">Occasions</a>
<a href="/pricing">Pricing</a>
<a href="/for-venues">For venues</a>
</nav>
</div>
</header>
<main id="main">
${main}
</main>
<footer>
<div class="wrap footer-inner">
<strong>Party Venue Finder</strong>
<a href="/venues">Browse venues</a>
<a href="/cities">Cities</a>
<a href="/occasions">Occasions</a>
<a href="/pricing">Pricing</a>
<a href="/for-venues">For venues</a>
<a href="#main">Back to top ↑</a>
</div>
</footer>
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
  const address = [
    listing.address_line1,
    [listing.city, listing.region_code].filter(Boolean).join(", "),
    listing.postal_code,
  ]
    .filter(Boolean)
    .join(", ");
  add("Address", esc(address));
  if (listing.neighborhood) add("Neighborhood", esc(listing.neighborhood));
  add("Metro", `<a href="/metros/${metroSlug(listing.metro)}">${esc(metroLabel(listing.metro))}</a>`);
  add("Category", esc(categoryLabel(listing.category)));
  if (listing.phone) {
    const tel = telHref(listing.phone);
    add(
      "Phone",
      tel ? `<a href="${esc(tel)}">${esc(listing.phone)}</a>` : esc(listing.phone),
    );
  }
  const email = safeEmail(listing.contact_email);
  if (email) add("Email", `<a href="mailto:${esc(email)}">${esc(email)}</a>`);
  else if (listing.contact_email) add("Email", esc(listing.contact_email));
  const website = externalLink(listing.website_url, "Official website");
  if (website) add("Website", website);
  const inquiry = externalLink(listing.inquiry_url, "Inquiry form");
  if (inquiry) add("Inquiry", inquiry);
  const events = externalLink(listing.events_page_url, "Events page");
  if (events) add("Events", events);
  const gallery = externalLink(listing.gallery_url, "Photo gallery");
  if (gallery) add("Gallery", gallery);
  const map = externalLink(listing.google_maps_search_url, "Search on Google Maps");
  if (map) add("Map", map);
  if (listing.hours_text) add("Hours", esc(listing.hours_text));
  if (listing.accessibility_notes) add("Accessibility", esc(listing.accessibility_notes));
  if (listing.age_policy) add("Age", esc(listing.age_policy));
  if (listing.age_text && listing.age_text.length <= 180) add("Age note", esc(listing.age_text));

  const capacity = capacityParagraphs(listing)
    .map((line) => `<p>${esc(line)}</p>`)
    .join("");
  const prices = (listing.published_pricing_text || "")
    .split("||")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<li>${esc(line)}</li>`)
    .join("");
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
        return `<figure><figcaption>Photo published by ${esc(listing.name)}. ${fileLink} ${credit}</figcaption></figure>`;
      }
      return `<figure><img src="${esc(file)}" alt="Photo ${index + 1} published by ${esc(listing.name)}" loading="lazy" referrerpolicy="no-referrer"><figcaption>Photo published by ${esc(listing.name)}. ${credit}</figcaption></figure>`;
    })
    .join("");
  const spaceHtml = spaces
    .map((space) => {
      const bits = [];
      if (space.name_published) bits.push(esc(space.name));
      else bits.push("Room name not published");
      if (space.seated_capacity != null) bits.push(`seated ${fmt(space.seated_capacity)}`);
      if (space.standing_capacity != null)
        bits.push(`standing ${fmt(space.standing_capacity)}`);
      if (space.max_capacity != null) bits.push(`up to ${fmt(space.max_capacity)}`);
      const evidence = space.capacity_evidence
        ? `<q>${esc(space.capacity_evidence)}</q>`
        : "";
      const source = isCompetitorUrl(space.source_url)
        ? ""
        : externalLink(space.source_url, "Source");
      const note = spaceNote(space);
      return `<li><p>${bits.join(" · ")}</p>${
        note || evidence || source ? `<p>${esc(note)} ${evidence} ${source}</p>` : ""
      }</li>`;
    })
    .join("");
  const sourceHtml = sources
    .filter((source) => source.url && !isCompetitorUrl(source.url))
    .map((source) => {
      const label = SOURCE_LABELS[source.source_type] || source.source_type;
      const link = externalLink(source.url, source.url);
      return `<li>${esc(label)}${link ? `: ${link}` : ""}</li>`;
    })
    .join("");

  const main = `<article class="wrap venue-detail" data-listing="${esc(listing.id)}">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <a href="/venues">Venues</a> <span aria-hidden="true">/</span> <a href="/metros/${metroSlug(listing.metro)}">${esc(metroLabel(listing.metro))}</a>${
    cityHub
      ? ` <span aria-hidden="true">/</span> <a href="${esc(cityHub.href)}">${esc(listing.city)}</a>`
      : listing.city
        ? ` <span aria-hidden="true">/</span> <span>${esc(listing.city)}</span>`
        : ""
  } <span aria-hidden="true">/</span> <span>${esc(listing.name)}</span></nav>
<h1>${esc(listing.name)}</h1>
${renderPostPartyCta()}
<p class="summary">${esc(listing.summary || "")}</p>
<p class="note">Reference listing for a party of 8–40. Availability is not confirmed. Compare quotes from local venues — free.</p>
${facts.length ? `<dl class="facts">${facts.join("")}</dl>` : ""}
${capacity ? `<section><h2>Capacity</h2>${capacity}</section>` : ""}
${
  prices
    ? `<section><h2>Pricing</h2><ul>${prices}</ul><p>Pricing text as published by the venue, checked ${esc(listing.date_checked)}.</p></section>`
    : ""
}
${tags ? `<section><h2>Occasions named by the venue</h2><ul class="tags">${tags}</ul></section>` : ""}
${
  spaceHtml
    ? `<section><h2>Spaces</h2><ul class="spaces">${spaceHtml}</ul></section>`
    : ""
}
${photos ? `<section><h2>Photos from the venue’s site</h2><div class="photo-grid">${photos}</div></section>` : ""}
${sourceHtml ? `<section><h2>Sources</h2><ul class="sources">${sourceHtml}</ul></section>` : ""}
${
  needsOsm(listing)
    ? `<p class="note">Some address, neighborhood, hours, or map coordinates come from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors and Nominatim, under the Open Database License.</p>`
    : ""
}
<p class="note">Details checked ${esc(listing.date_checked || "on an unknown date")}.</p>
${
  (context.guides || []).length
    ? `<section><h2>Related guides in ${esc(listing.city)}</h2>${`<ul class="tags">${(context.guides || [])
        .map((guide) => `<li><a href="${esc(guide.href)}">${esc(guide.label)}</a></li>`)
        .join("")}</ul>`}</section>`
    : ""
}
${
  (context.related || []).length
    ? `<section><h2>Related venues</h2><ul class="related">${(context.related || [])
        .map(
          (item) =>
            `<li><a href="/venues/${esc(item.id)}">${esc(item.name)}</a> <span>${esc(
              [item.neighborhood, item.city].filter(Boolean).join(", "),
            )}</span></li>`,
        )
        .join("")}</ul></section>`
    : ""
}
${renderClaimSection(listing)}
${renderPartyForm({
  occasion: defaultPartyOption(listing),
  city: listing.city,
  listingId: listing.id,
})}
</article>`;

  const photo = images.find((image) => safeUrl(image.image_url).startsWith("https://"));
  return renderDocument({
    title: context.title || brandTitle(`${listing.name} in ${listing.city} for 8–40 guests`),
    description:
      context.description ||
      clampDescription(
        `${listing.name} in ${listing.city} for parties of 8–40. Compare quotes from local venues — free.`,
      ),
    canonical,
    jsonLdText: jsonLd(listing, images, {
      cityHref: cityHub ? `${SITE}${cityHub.href}` : "",
      cityName: listing.city,
    }),
    robots: context.indexable === false ? "noindex,follow" : "index,follow",
    image: photo ? safeUrl(photo.image_url) : "/og-default.png",
    imageSized: !photo,
    body: ` data-page="venue" data-venue-id="${esc(listing.id)}" data-city="${esc(listing.city)}"`,
    extra: `<script src="/party.js" defer></script><script src="/venues/venue.js" defer></script>`,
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
    listing_max_capacity: listing.listing_max_capacity,
    capacity_line: cardCapacity(listing),
    occasion_tags: listing.occasion_tags,
    image: image ? safeUrl(image.image_url) : "",
  };
}

export function renderMetroPage(metroId, listings, cityLinks = []) {
  const label = metroLabel(metroId);
  const slug = metroSlug(metroId);
  const canonical = `${SITE}/metros/${slug}`;
  const cities = new Map();
  for (const listing of listings) cities.set(listing.city, (cities.get(listing.city) || 0) + 1);
  const top = [...cities.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([city]) => city);
  const items = listings
    .map(
      (listing) =>
        `<li><a href="/venues/${esc(listing.id)}">${esc(listing.name)}</a> <span>${esc([listing.city, listing.neighborhood].filter(Boolean).join(" · "))}</span></li>`,
    )
    .join("");
  const description = `${listings.length.toLocaleString("en-US")} restaurants, bars, and event spaces in ${label} for parties of 8–40. Compare quotes from local venues — free.`;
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
        numberOfItems: listings.length,
        itemListElement: listings.slice(0, 100).map((listing, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: listing.name,
          url: `${SITE}/venues/${listing.id}`,
        })),
      },
    ],
  }).replaceAll("<", "\\u003c");
  const main = `<div class="wrap directory-page">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <a href="/venues">Venues</a> <span aria-hidden="true">/</span> <span>${esc(label)}</span></nav>
<h1>Event venues in ${esc(label)}</h1>
${renderPostPartyCta()}
<p>${esc(description)} Verified venues can still reply to a brief. Availability and prices are not confirmed on this page.</p>
<p>Cities include ${esc(top.join(", "))}.</p>
<p><a href="/venues?metro=${esc(metroId)}">Filter ${esc(label)} venues</a> · <a href="/cities">City guides</a> · <a href="/occasions">Occasion guides</a></p>
${
  cityLinks.length
    ? `<h2>Cities</h2><ul class="tags">${cityLinks
        .map(
          (city) =>
            `<li><a href="/cities/${esc(city.slug)}">${esc(city.name)}</a></li>`,
        )
        .join("")}</ul>`
    : ""
}
<ul class="metro-list">${items}</ul>
${renderPartyForm()}
</div>`;
  return renderDocument({
    title: brandTitle(`${label} party venues for 8–40 guests`),
    description: clampDescription(description),
    canonical,
    jsonLdText,
    extra: `<script src="/party.js" defer></script>`,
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
