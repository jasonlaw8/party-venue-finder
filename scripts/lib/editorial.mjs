import { publicSpaces } from "./clean.mjs";
import { esc, fmt, METROS, SITE } from "./format.mjs";
import { renderDocument } from "./html.mjs";
import { citySlug, brandTitle, clampDescription, isThinListing, selectCapacityHubs } from "./seo.mjs";
import { crumbs, stickyCta } from "./ui.mjs";
import { MIN_VENUES_FOR_RANGE, money, summarizeTyped, venuePriceLines } from "./prices.mjs";
import { exampleBlockedSpaceIds } from "./wrong-city.mjs";
import {
  birthdayCostStats,
  fifteenGuestCost,
  packageMoney,
  tenGuestCost,
} from "./birthday-packages.mjs";
import {
  findRate,
  hourlyCostStats,
  rateMoney,
  statedGuestCount,
  WORKED_EXAMPLE,
} from "./hourly-rates.mjs";
import {
  outsideFoodStats,
  ruleMoney,
  venueGuideItem,
} from "./outside-food-rules.mjs";

export const EDITORIAL_GUIDES = [
  {
    slug: "private-dining-cost-for-20-guests",
    path: "/guides/private-dining-cost-for-20-guests",
    title: "Private dining cost for 20 guests",
    h1: "What does private dining cost for 20 guests?",
  },
  {
    slug: "private-room-vs-restaurant-buyout",
    path: "/guides/private-room-vs-restaurant-buyout",
    title: "Private room vs restaurant buyout",
    h1: "Should you book a private room or a restaurant buyout?",
  },
  {
    slug: "questions-to-ask-before-booking-a-party-venue",
    path: "/guides/questions-to-ask-before-booking-a-party-venue",
    title: "Questions to ask before booking a party venue",
    h1: "What should you ask before booking a party venue?",
  },
  {
    slug: "food-and-beverage-minimums-explained",
    path: "/guides/food-and-beverage-minimums-explained",
    title: "Food and beverage minimums explained",
    h1: "What is a food and beverage minimum?",
  },
  {
    slug: "seated-vs-standing-capacity",
    path: "/guides/seated-vs-standing-capacity",
    title: "Seated vs standing capacity: how big a room do you need?",
    h1: "How many guests fit seated vs standing?",
    dateModified: "2026-12-23",
    note: "By Party Venue Finder. Figures below are computed from venue-published seated and standing capacities in this directory.",
  },
  {
    slug: "private-room-for-20-guests",
    path: "/guides/private-room-for-20-guests",
    title: "Private room for 20 guests",
    h1: "How do you book a private room for about 20 guests?",
    dateModified: "2026-12-24",
    note: "By Party Venue Finder. Figures below are computed from named rooms whose venue website publishes a capacity.",
  },
  {
    slug: "kids-birthday-party-venue-cost",
    path: "/guides/kids-birthday-party-venue-cost",
    title: "Kids' birthday party venue cost",
    h1: "How much does a kids' birthday party venue cost?",
    dateModified: "2026-12-25",
    note: "By Party Venue Finder. Figures below are computed from birthday party packages published on venue or operator websites.",
  },
  {
    slug: "event-space-hourly-rental-cost",
    path: "/guides/event-space-hourly-rental-cost",
    title: "Event space hourly rental cost",
    h1: "How much does it cost to rent an event space per hour?",
    dateModified: "2026-12-26",
    note: "By Party Venue Finder. Figures below are computed from hourly rental rates published on venue or operator websites.",
  },
  {
    slug: "party-venues-that-allow-outside-food",
    path: "/guides/party-venues-that-allow-outside-food",
    title: "Party venues that allow outside food",
    h1: "Which party venues let you bring your own food?",
    dateModified: "2026-12-26",
    note: "By Party Venue Finder. Figures below are computed from outside food, alcohol, and cake rules published on venue or operator websites.",
  },
];

function json(data) {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}

function venueLink(listings, id) {
  const venue = listings.find((row) => row.id === id);
  if (!venue) return "";
  const price = venuePriceLines(venue).join("; ");
  return `<a href="/venues/${esc(venue.id)}">${esc(venue.name)}</a> in ${esc(venue.city)}${
    price ? ` publishes ${esc(price)}` : ""
  }`;
}

function hubList(links) {
  return `<ul class="chips">${links
    .map((link) => `<li><a href="${esc(link.href)}">${esc(link.label)}</a></li>`)
    .join("")}</ul>`;
}

function articleShell({ guide, description, body, faqs = [] }) {
  const canonical = `${SITE}${guide.path}`;
  const graph = [
    {
      "@type": "Article",
      headline: guide.h1,
      description,
      url: canonical,
      dateModified: guide.dateModified || "2026-12-22",
      author: { "@type": "Organization", name: "Party Venue Finder", url: `${SITE}/` },
      publisher: { "@type": "Organization", name: "Party Venue Finder", url: `${SITE}/` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE}/guides` },
        { "@type": "ListItem", position: 3, name: guide.title, item: canonical },
      ],
    },
  ];
  if (faqs.length) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: faqs.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    });
  }
  return renderDocument({
    title: brandTitle(guide.title),
    description: clampDescription(description),
    canonical,
    jsonLdText: json({ "@context": "https://schema.org", "@graph": graph }),
    active: "/guides",
    sticky: stickyCta("Planning a party?"),
    extra: `<script src="/party-match.js" defer></script><script src="/party.js" defer></script>`,
    main: `<article class="guide-article">
<section class="page-hero"><div class="wrap">
${crumbs([{ href: "/", label: "Home" }, { href: "/guides", label: "Guides" }, { label: guide.title }])}
<p class="eyebrow">Party Venue Finder</p>
<h1>${esc(guide.h1)}</h1>
<p class="note">${esc(guide.note || "By Party Venue Finder. Figures below are computed from venue-published prices in this directory.")}</p>
</div></section>
<div class="wrap layout"><div class="main-col">
${body}
</div></div>
</article>`,
  });
}

function statsBlock(listings) {
  const perPerson = summarizeTyped(listings, "per_person");
  const minimum = summarizeTyped(listings, "food_beverage_minimum");
  const hourly = summarizeTyped(listings, "per_hour");
  const room = summarizeTyped(listings, "room_rental_flat");
  return { perPerson, minimum, hourly, room };
}

export function renderGuidesIndex(listings) {
  const stats = statsBlock(listings);
  const description =
    "Plain guides to private dining cost, seated versus standing capacity, booking questions, and food and beverage minimums from venue sites.";
  const cards = EDITORIAL_GUIDES.map(
    (guide) =>
      `<li><a href="${esc(guide.path)}"><strong>${esc(guide.title)}</strong><span>${esc(guide.h1)}</span></a></li>`,
  ).join("");
  return renderDocument({
    title: brandTitle("Party planning guides"),
    description: clampDescription(description),
    canonical: `${SITE}/guides`,
    jsonLdText: json({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
            { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE}/guides` },
          ],
        },
        {
          "@type": "ItemList",
          name: "Party planning guides",
          numberOfItems: EDITORIAL_GUIDES.length,
          itemListElement: EDITORIAL_GUIDES.map((guide, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: guide.title,
            url: `${SITE}${guide.path}`,
          })),
        },
      ],
    }),
    active: "/guides",
    sticky: stickyCta("Planning a party?"),
    extra: `<script src="/party-match.js" defer></script><script src="/party.js" defer></script>`,
    main: `<section class="page-hero"><div class="wrap">
${crumbs([{ href: "/", label: "Home" }, { label: "Guides" }])}
<h1>Party planning guides</h1>
<p class="lede">These guides answer common booking questions with worked examples and typed prices copied from venue sites. ${
      stats.minimum.range
        ? `The median food and beverage minimum starting price is ${money(stats.minimum.median)} (n=${fmt(stats.minimum.n)} venue brands or independent venues).`
        : ""
    }</p>
</div></section>
<div class="wrap">
<ul class="guide-index">${cards}</ul>
<p class="hub-links"><a href="/pricing">Published prices</a> · <a href="/occasions">Occasion guides</a> · <a href="/cities">City guides</a></p>
</div>`,
  });
}

export function renderEditorialGuide(slug, listings, extras = {}) {
  const guide = EDITORIAL_GUIDES.find((item) => item.slug === slug);
  if (!guide) throw new Error(`Unknown guide ${slug}`);
  const stats = statsBlock(listings);
  if (slug === "private-dining-cost-for-20-guests") return costGuide(guide, listings, stats);
  if (slug === "private-room-vs-restaurant-buyout") return roomGuide(guide, listings, stats);
  if (slug === "questions-to-ask-before-booking-a-party-venue") return questionsGuide(guide, listings, stats);
  if (slug === "seated-vs-standing-capacity") return capacityGuide(guide, listings, extras);
  if (slug === "private-room-for-20-guests") return twentyGuestRoomGuide(guide, listings, extras);
  if (slug === "kids-birthday-party-venue-cost") return birthdayCostGuide(guide, listings, extras);
  if (slug === "event-space-hourly-rental-cost") return hourlyCostGuide(guide, listings, extras);
  if (slug === "party-venues-that-allow-outside-food") return outsideFoodGuide(guide, listings, extras);
  return minimumGuide(guide, listings, stats);
}

function rateRound(value) {
  return rateMoney(value);
}

function ratioText(value) {
  if (value == null || !Number.isFinite(value)) return "";
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

function hourlyCostGuide(guide, listings, extras = {}) {
  const rates = extras.hourlyRates || [];
  const stats = hourlyCostStats(rates, listings);
  const overall = stats.overall;
  const publishedBands = stats.bands.filter((row) => row.published);
  const skippedBands = stats.bands.filter((row) => !row.published && row.n > 0);
  const exampleListing = listings.find((row) => row.id === WORKED_EXAMPLE.venue_id);
  const exampleRate = findRate(rates, WORKED_EXAMPLE.venue_id, WORKED_EXAMPLE.space);
  const exampleGuests = exampleRate ? statedGuestCount(exampleRate) : null;
  const exampleHours =
    exampleRate?.min_hours != null ? Math.max(WORKED_EXAMPLE.hours, exampleRate.min_hours) : WORKED_EXAMPLE.hours;
  const exampleTotal =
    exampleRate && exampleGuests != null && exampleGuests >= WORKED_EXAMPLE.guests
      ? exampleRate.rate_usd_per_hour * exampleHours
      : null;
  const examples = [
    "sfo-0843",
    "sea-0231",
    "pdx-0701",
    "nyc-0111",
    "den-0002",
    "atl-0113",
    "lax-0687",
    "tpa-0019",
  ]
    .map((id) => listings.find((row) => row.id === id))
    .filter(Boolean);
  const description = overall.n
    ? `Median hourly event-space rate is ${rateRound(overall.median)} per hour. The middle half runs from ${rateRound(overall.q1)} to ${rateRound(overall.q3)} across ${fmt(overall.n)} operators.`
    : "Hourly event-space rental rates copied from venue websites, with the method and limits.";
  const faqs = [
    {
      q: "What does the median hourly rate measure?",
      a: `It is the median of each operator's lowest public or nonresident hourly rate for event use or any use. In this set that median is ${rateRound(overall.median)} per hour (n=${fmt(overall.n)} operators). It is not a quote.`,
    },
    {
      q: "Why can a booking cost more than the median hourly rate?",
      a: "Each operator contributes its lowest qualifying rate. That rate is often a weekday price or a small room, so a weekend booking or a larger room can cost more.",
    },
    {
      q: "What is the typical minimum booking?",
      a: stats.booking.n
        ? `Where an operator publishes a minimum hour count, the median of rate times minimum hours is ${rateRound(stats.booking.median)} (n=${fmt(stats.booking.n)} operators). The middle half runs from ${rateRound(stats.booking.q1)} to ${rateRound(stats.booking.q3)}.`
        : "Too few operators publish a minimum hour count to report a typical minimum booking.",
    },
    {
      q: "Does every venue in the directory publish an hourly rate?",
      a: `No. This guide uses ${fmt(stats.rateCount)} published rates from ${fmt(stats.venueCount)} venues in ${fmt(stats.metroCount)} metros. Venues that do not publish an hourly rate are left out.`,
    },
  ];
  const bandRows = publishedBands
    .map(
      (row) =>
        `<tr><th scope="row">${esc(row.label)}</th><td>${fmt(row.n)}</td><td>${rateRound(row.q1)}</td><td>${rateRound(row.median)}</td><td>${rateRound(row.q3)}</td></tr>`,
    )
    .join("");
  const metroRows = stats.publishedMetros
    .slice()
    .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label))
    .map(
      (row) =>
        `<tr><th scope="row">${esc(row.label)}</th><td>${fmt(row.n)}</td><td>${rateRound(row.q1)}</td><td>${rateRound(row.median)}</td><td>${rateRound(row.q3)}</td></tr>`,
    )
    .join("");
  const exampleHtml = examples
    .map((venue) => {
      const rows = rates.filter((row) => row.venue_id === venue.id && isPublicHourlyExample(row));
      const cheapest = rows.slice().sort((a, b) => a.rate_usd_per_hour - b.rate_usd_per_hour)[0];
      const bit = cheapest
        ? ` ${esc(cheapest.space || "an unnamed space")} at ${
            cheapest.rate_note === "starting_at" ? "from " : ""
          }${rateRound(cheapest.rate_usd_per_hour)} per hour`
        : " published hourly rates";
      return `<li><a href="/venues/${esc(venue.id)}">${esc(venue.name)}</a> in ${esc(venue.city)} lists${bit}.</li>`;
    })
    .join("");
  const weekday = stats.weekdayWeekend;
  const nonprofit = stats.nonprofit;
  const resident = stats.resident;
  const body = `<p>An event space in this directory typically lists about ${rateRound(overall.median)} per hour, the median of ${fmt(overall.n)} operators' lowest public or nonresident rates; the middle half runs from ${rateRound(overall.q1)} to ${rateRound(overall.q3)}. Where those operators also publish a minimum hour count, the typical minimum booking is ${rateRound(stats.booking.median)} (n=${fmt(stats.booking.n)}), from ${rateRound(stats.booking.q1)} to ${rateRound(stats.booking.q3)} in the middle half.</p>
<p>Each operator counts once, using its lowest qualifying rate. That lowest rate is often a weekday price or a small room, so many bookings cost more. Confirm the price with the venue.</p>
<section class="card-sec"><h2>Rate by room size</h2>
<p>A room-size band uses rows that state a guest count. The guest count is the largest of seated, standing, and max guests on that row. Each operator contributes its lowest qualifying rate in the band. A band is listed only when at least 8 operators contribute.</p>
<p class="note table-hint">On a narrow screen, scroll the table sideways to see the median and 75th percentile.</p>
<div class="table-scroll"><table>
<thead><tr><th scope="col">Room size</th><th scope="col">Operators (n)</th><th scope="col">25th percentile</th><th scope="col">Median</th><th scope="col">75th percentile</th></tr></thead>
<tbody>${bandRows}</tbody></table></div>
${
  skippedBands.length
    ? `<p class="note">${skippedBands
        .map((row) => `${esc(row.label)}: ${fmt(row.n)} operators, below the 8-operator minimum`)
        .join(". ")}.</p>`
    : ""
}
</section>
<section class="card-sec"><h2>Weekday and weekend rates</h2>
<p>${
    weekday.n
      ? `Where the same venue publishes both a weekday rate and a weekend rate for the same space, audience, and use, the weekend rate is compared with the weekday rate. Each operator contributes the median of those ratios. The median weekend-to-weekday ratio is ${ratioText(weekday.median)} (n=${fmt(weekday.n)} operators). The middle half runs from ${ratioText(weekday.q1)} to ${ratioText(weekday.q3)}.`
      : "Too few venues publish both a weekday rate and a weekend rate for the same space to compare the two."
  }</p>
</section>
${
  resident.published || nonprofit.published
    ? `<section class="card-sec"><h2>Resident and nonprofit rates</h2>
${
  resident.published
    ? `<p>Where the same venue publishes both a public rate and a resident rate for the same space, days, and use, the median resident-to-public ratio is ${ratioText(resident.median)} (n=${fmt(resident.n)} operators).</p>`
    : ""
}
${
  nonprofit.published
    ? `<p>Where the same venue publishes both a public rate and a nonprofit rate for the same space, days, and use, the median nonprofit-to-public ratio is ${ratioText(nonprofit.median)} (n=${fmt(nonprofit.n)} operators). The middle half runs from ${ratioText(nonprofit.q1)} to ${ratioText(nonprofit.q3)}.</p>`
    : ""
}
</section>`
    : ""
}
<section class="card-sec"><h2>Meeting-only rooms</h2>
<p>${
    stats.meeting.n
      ? `Meeting-only rates are counted separately from event rates. Among operators that publish a public or nonresident meeting rate, the median of each operator's lowest meeting rate is ${rateRound(stats.meeting.median)} per hour (n=${fmt(stats.meeting.n)}). The middle half runs from ${rateRound(stats.meeting.q1)} to ${rateRound(stats.meeting.q3)}.`
      : "Too few operators publish a meeting-only hourly rate to report a median."
  }</p>
</section>
<section class="card-sec"><h2>Rate by metro</h2>
<p>A metro is listed only when at least 8 operators contribute a qualifying rate for a venue in that metro. Small samples move easily: one high or low rate can shift the median.</p>
<p class="note table-hint">On a narrow screen, scroll the table sideways to see the median and 75th percentile.</p>
<div class="table-scroll"><table>
<thead><tr><th scope="col">Metro</th><th scope="col">Operators (n)</th><th scope="col">25th percentile</th><th scope="col">Median</th><th scope="col">75th percentile</th></tr></thead>
<tbody>${metroRows}</tbody></table></div>
</section>
<section class="card-sec"><h2>Worked example for a 4-hour party for 30 guests</h2>
<p>Example only. This uses one listed room with a stated capacity that fits 30 guests. Tax, fees, and extras are left out.</p>
${
  exampleListing && exampleRate && exampleTotal != null
    ? `<p><a href="/venues/${esc(exampleListing.id)}">${esc(exampleListing.name)}</a> in ${esc(exampleListing.city)} lists ${esc(exampleRate.space)} at ${
        exampleRate.rate_note === "starting_at" ? "from " : ""
      }${rateRound(exampleRate.rate_usd_per_hour)} per hour${
        exampleRate.days === "weekday" ? " on weekdays" : exampleRate.days === "weekend" ? " on weekends" : ""
      }. The row states ${
        [
          exampleRate.seated != null ? `${fmt(exampleRate.seated)} seated` : "",
          exampleRate.standing != null ? `${fmt(exampleRate.standing)} standing` : "",
          exampleRate.max_guests != null ? `${fmt(exampleRate.max_guests)} guests` : "",
        ]
          .filter(Boolean)
          .join(" and ")
      }, so 30 guests fit the largest stated count of ${fmt(exampleGuests)}. ${
        exampleRate.min_hours != null
          ? `The published minimum is ${fmt(exampleRate.min_hours)} hours, so a 4-hour party uses ${fmt(exampleHours)} hours.`
          : "The page does not state a minimum hour count, so the example uses 4 hours."
      } ${fmt(exampleHours)} × ${rateRound(exampleRate.rate_usd_per_hour)} = ${rateRound(exampleTotal)}.</p>`
    : "<p>No listed room in this set has a stated capacity that fits 30 guests for this example.</p>"
}
</section>
<section class="card-sec"><h2>What an hourly rate may leave out</h2>
<p>A published hourly rate is the amount printed next to the hour. Ask the venue about charges that may sit outside that rate:</p>
<ul>
<li>Does the hourly rate include setup and cleanup time, or are those hours billed separately?</li>
<li>Is there a cleaning fee?</li>
<li>What deposit is due, and does it count toward the rental?</li>
<li>Is staff required, and is staff billed on top of the hourly rate?</li>
<li>Is there a food and drink minimum?</li>
</ul>
</section>
<section class="card-sec"><h2>Published examples</h2>
<p>These venue pages list first-party hourly rates. Open the page, then confirm the price with the venue.</p>
<ul>${exampleHtml}</ul>
</section>
<section class="card-sec"><h2>Method and limits</h2>
<p>Rates were read from venue or operator websites on 26 December 2026. The headline figures use public and nonresident rows with use event or any. Operators are grouped by the source URL domain, so a chain counts once. Each operator contributes its lowest qualifying rate. The minimum-hours figures use, per operator, the lowest-rate qualifying row that states a minimum. Only venues that publish an hourly rate are included. This is not a random sample of US venues. ${fmt(stats.startingAt)} rates are marked as starting prices and are shown as "from" on venue pages; the math uses the printed amount.</p>
</section>
<section class="faq"><h2>Questions</h2>${faqs
    .map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`)
    .join("")}</section>
<section><h2>Related pages</h2>${hubList([
    { href: "/guides/private-dining-cost-for-20-guests", label: "Private dining cost for 20 guests" },
    { href: "/guides/kids-birthday-party-venue-cost", label: "Kids' birthday party venue cost" },
    { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "Questions to ask before booking" },
    { href: "/guides/food-and-beverage-minimums-explained", label: "Food and beverage minimums" },
    { href: "/pricing", label: "Published prices" },
    { href: "/event-spaces/manhattan-beach", label: "Manhattan Beach event spaces" },
    { href: "/guides/party-venues-that-allow-outside-food", label: "Party venues that allow outside food" },
    { href: "/guides", label: "All planning guides" },
  ])}</section>`;
  return articleShell({ guide, description, body, faqs });
}

function isPublicHourlyExample(row) {
  return (row.audience === "public" || row.audience === "nonresident") && (row.use === "event" || row.use === "any");
}

function countText(counts, key) {
  return fmt(counts[key] || 0);
}

function feeQuartileText(stats) {
  if (!stats.n) return "";
  return `n=${fmt(stats.n)}, 25th percentile ${ruleMoney(stats.q1)}, median ${ruleMoney(stats.median)}, 75th percentile ${ruleMoney(stats.q3)}`;
}

function outsideFoodGuide(guide, listings, extras = {}) {
  const rules = extras.outsideFoodRules || [];
  const stats = outsideFoodStats(rules, listings);
  const food = stats.food;
  const alcohol = stats.alcohol;
  const cake = stats.cake;
  const description = food.n
    ? `Of ${fmt(food.n)} operators that publish an event food rule, ${fmt(food.counts.own_food || 0)} let guests bring their own food. Shares cover only venues that publish a rule.`
    : "Outside food, alcohol, and cake rules copied from venue websites, with the method and limits.";
  const faqs = [
    {
      q: "How many operators let guests bring their own food?",
      a: `Among operators with an event-scope food rule, ${fmt(food.counts.own_food || 0)} of ${fmt(food.n)} have own food as their most common rule. This covers only operators that publish a rule.`,
    },
    {
      q: "Does own caterer mean homemade food is allowed?",
      a: "No. Own caterer means the page says the host may hire an outside caterer. It does not say that home-made food is allowed.",
    },
    {
      q: "What does a missing fee mean?",
      a: "A blank fee was not recorded. It does not mean the venue allows the item for free.",
    },
    {
      q: "Do these shares describe every venue in the directory?",
      a: `No. This guide uses ${fmt(stats.ruleCount)} published rules from ${fmt(stats.venueCount)} venues. Venues that do not publish a rule are left out. Rules change, so confirm the current rule in writing.`,
    },
  ];
  const typeRows = stats.publishedTypes
    .map(
      (row) =>
        `<tr><th scope="row">${esc(row.label)}</th><td>${fmt(row.n)}</td><td>${countText(row.counts, "own_food")}</td><td>${countText(row.counts, "own_caterer")}</td><td>${countText(row.counts, "list_only")}</td><td>${countText(row.counts, "not_allowed")}</td></tr>`,
    )
    .join("");
  const skippedTypeNote = stats.skippedTypes.length
    ? `<p class="note">${stats.skippedTypes
        .map((row) => `${esc(row.label)}: ${fmt(row.n)} operators, below the 20-operator minimum`)
        .join(". ")}.</p>`
    : "";
  const ownFoodLists = stats.ownFoodByMetro
    .map((metro) => {
      const items = metro.venues.map((row) => venueGuideItem(row)).join("");
      return `<h3><a href="/metros/${esc(metro.slug)}">${esc(metro.label)}</a></h3>
<p>${fmt(metro.venues.length)} ${metro.venues.length === 1 ? "venue" : "venues"}.</p>
<ul>${items}</ul>`;
    })
    .join("");
  const catererLists = stats.readableCatererMetros
    .map((metro) => {
      const items = metro.venues.map((row) => venueGuideItem(row)).join("");
      return `<h3><a href="/metros/${esc(metro.slug)}">${esc(metro.label)}</a></h3>
<ul>${items}</ul>`;
    })
    .join("");
  const skippedCatererNote = stats.skippedCatererMetros.length
    ? `<p class="note">${stats.skippedCatererMetros
        .map((row) => `${esc(row.label)} has ${fmt(row.venues.length)} such venues`)
        .join(". ")}. Those metros are omitted here so the list stays readable. Open a venue page for that metro to see its rule.</p>`
    : "";
  const body = `<p>Among ${fmt(food.n)} operators that publish an event-scope food rule, ${fmt(food.counts.own_food || 0)} most often let guests bring their own food. Another ${fmt(food.counts.own_caterer || 0)} most often let the host hire an outside caterer, ${fmt(food.counts.list_only || 0)} require an approved caterer list, and ${fmt(food.counts.not_allowed || 0)} do not allow outside food.</p>
<p>These shares cover only venues that publish a rule, so they do not describe all venues. Rules change. Confirm the current rule in writing with the venue.</p>
<section class="card-sec"><h2>Food rules by venue type</h2>
<p>A type is listed only when at least 20 operators contribute an event-scope food rule for a venue of that type. Each operator counts once in a type. The operator’s rule is its most common event-scope food rule at venues of that type. Ties are broken alphabetically by the rule name.</p>
<p class="note table-hint">On a narrow screen, scroll the table sideways to see every rule count.</p>
<div class="table-scroll"><table>
<thead><tr><th scope="col">Venue type</th><th scope="col">Operators (n)</th><th scope="col">Own food</th><th scope="col">Own caterer</th><th scope="col">List only</th><th scope="col">Not allowed</th></tr></thead>
<tbody>${typeRows}</tbody></table></div>
${skippedTypeNote}
</section>
<section class="card-sec"><h2>Bringing your own alcohol</h2>
<p>Among ${fmt(alcohol.n)} operators with an event-scope alcohol rule, ${fmt(alcohol.counts.not_allowed || 0)} most often do not allow outside alcohol, ${fmt(alcohol.counts.allowed || 0)} most often let hosts supply their own alcohol, and ${fmt(alcohol.counts.wine_corkage || 0)} most often allow only the host’s own wine or champagne. A wine-or-champagne row may record a corkage fee. A missing fee was not recorded.</p>
</section>
<section class="card-sec"><h2>Bringing a cake and what it costs</h2>
<p>Among ${fmt(cake.n)} operators with an event-scope cake rule, ${fmt(cake.counts.allowed || 0)} most often allow an outside cake, ${fmt(cake.counts.allowed_fee || 0)} most often allow a cake with a fee, and ${fmt(cake.counts.not_allowed || 0)} most often do not allow an outside cake.</p>
<p>${
    stats.cakePerson.n
      ? `Where a cake fee is recorded per person, the lowest fee per operator is ${feeQuartileText(stats.cakePerson)}.`
      : "Too few operators record a per-person cake fee to report a range."
  } ${
    stats.cakeFlat.n
      ? `Where a cake fee is recorded as a flat amount, the median of the lowest fee per operator is ${ruleMoney(stats.cakeFlat.median)} (n=${fmt(stats.cakeFlat.n)}).`
      : "Too few operators record a flat cake fee to report a median."
  } Cake fees use every recorded fee, including rules whose page does not say whether private events differ.</p>
</section>
<section class="card-sec"><h2>Corkage and outside-caterer fees</h2>
<p>${
    stats.corkageBottle.n
      ? `Where a per-bottle fee is recorded for outside wine, champagne, or alcohol, the lowest fee per operator is ${feeQuartileText(stats.corkageBottle)}. This count uses every recorded per-bottle fee, including pages that do not say whether private events differ.`
      : "Too few operators record a per-bottle fee to report a range."
  }</p>
<p>${
    stats.catererFlatEvent.n
      ? `Where an event-scope outside-caterer rule records a flat fee, the median of the lowest fee per operator is ${ruleMoney(stats.catererFlatEvent.median)} (n=${fmt(stats.catererFlatEvent.n)}). The middle half runs from ${ruleMoney(stats.catererFlatEvent.q1)} to ${ruleMoney(stats.catererFlatEvent.q3)}.`
      : "Too few operators record an event-scope outside-caterer flat fee to report a median."
  } ${
    stats.foodFlatEvent.n
      ? `Event-scope flat fees for any outside-food rule, including bringing your own food, have a median of ${ruleMoney(stats.foodFlatEvent.median)} (n=${fmt(stats.foodFlatEvent.n)}).`
      : ""
  } A missing fee was not recorded and is not treated as free.</p>
</section>
<section class="card-sec"><h2>Venues by metro whose event rules allow your own food</h2>
<p>${fmt(stats.ownFoodVenues.length)} venues publish an event-scope rule that guests may bring their own food. Each venue links to its page. The city is the listing city. Maximum guests is shown only when the venue publishes a capacity. Each metro name links to its metro hub.</p>
${ownFoodLists}
</section>
<section class="card-sec"><h2>Venues that let you hire any caterer</h2>
<p>${fmt(stats.catererVenues.length)} venues publish an event-scope rule that the host may hire an outside caterer. That rule does not say home-made food is allowed. The list below includes only metros with ${fmt(8)} or fewer such venues, so it stays readable.</p>
${catererLists}
${skippedCatererNote}
</section>
<section class="card-sec"><h2>Questions to ask the venue</h2>
<p>Ask these questions and get the answers in writing. They are questions, not findings from the published rules.</p>
<ul>
<li>Does the venue require insurance for an outside caterer?</li>
<li>Does an outside caterer need to be licensed?</li>
<li>Can the host or caterer use the kitchen?</li>
<li>Who handles cleanup?</li>
<li>Who serves alcohol?</li>
</ul>
</section>
<section class="card-sec"><h2>Method and limits</h2>
<p>Rules were read from venue or operator websites on 26 December 2026 and checked by a second reader. Headline counts use event-scope rows only. Each operator counts once, using its most common rule for that topic. Ties are broken alphabetically by the rule name. Operators are grouped by the operator name in the source file, so a chain counts once. Fee figures use the lowest recorded fee per operator. Quartiles use linear interpolation. Only venues that publish a rule are included. This is not a random sample of US venues. A general-scope row is a rule for ordinary visits, or a page that does not say the rule applies to private events.</p>
</section>
<section class="faq"><h2>Questions</h2>${faqs
    .map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`)
    .join("")}</section>
<section><h2>Related pages</h2>${hubList([
    { href: "/guides/food-and-beverage-minimums-explained", label: "Food and beverage minimums" },
    { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "Questions to ask before booking" },
    { href: "/guides/kids-birthday-party-venue-cost", label: "Kids' birthday party venue cost" },
    { href: "/guides/event-space-hourly-rental-cost", label: "Event space hourly rental cost" },
    { href: "/guides/private-dining-cost-for-20-guests", label: "Private dining cost for 20 guests" },
    { href: "/birthday-party-venues/oakland", label: "Oakland birthday venues" },
    { href: "/event-spaces/manhattan-beach", label: "Manhattan Beach event spaces" },
    { href: "/guides", label: "All planning guides" },
  ])}</section>`;
  return articleShell({ guide, description, body, faqs });
}

function roundMoney(value) {
  return packageMoney(Math.round(value));
}

function findPackage(packages, venueId, name) {
  return packages.find((row) => row.venue_id === venueId && row.package_name === name);
}

function birthdayCostGuide(guide, listings, extras = {}) {
  const packages = extras.packages || [];
  const stats = birthdayCostStats(packages, listings);
  const overall = stats.overall;
  const publishedTypes = stats.types.filter((row) => row.published);
  const skippedTypes = stats.types.filter((row) => !row.published && row.n > 0);
  const flat = stats.byBasis.package;
  const perGuest = stats.byBasis.per_guest;
  const como = findPackage(packages, "msp-0121", "Birthday Party (up to 15 people)");
  const spare = findPackage(packages, "chi-0209", "Spare");
  const cake = findPackage(packages, "dfw-0283", "Cake and Skate package");
  const examples = [
    ["chi-0209", "10pin Bowling Lounge", "Chicago"],
    ["msp-0121", "Como Park Zoo And Conservatory", "Saint Paul"],
    ["pdx-0006", "Sky Zone Beaverton", "Beaverton"],
    ["atl-0172", "11th Frame", "Atlanta"],
    ["dfw-0283", "Arlington Skatium", "Arlington"],
    ["san-0006", "Agua Hedionda Lagoon Discovery Center", "Carlsbad"],
  ]
    .map(([id]) => listings.find((row) => row.id === id))
    .filter(Boolean);
  const description = overall.n
    ? `Median 10-guest kids' birthday venue cost is ${roundMoney(overall.median)} before tax and tip. The middle half runs from ${roundMoney(overall.q1)} to ${roundMoney(overall.q3)} across ${fmt(overall.n)} operators.`
    : "Kids' birthday venue package prices copied from venue websites, with the method and limits.";
  const faqs = [
    {
      q: "What does the median kids' birthday venue cost cover?",
      a: `It is the median cost of each operator's cheapest qualifying package for 10 guests, before tax and tip. In this set that median is ${roundMoney(overall.median)} (n=${fmt(overall.n)} operators). It is not a quote.`,
    },
    {
      q: "Why is a weekday package sometimes the cheapest option?",
      a: `Each operator contributes its cheapest qualifying package. ${fmt(stats.weekdayCheapest)} of those cheapest packages are weekday-only, so the median can sit below a weekend price.`,
    },
    {
      q: "Are tax, tip, and deposits included?",
      a: "No. The package prices used here are the amounts printed on the venue or operator page. Tax, tip, service charges, and deposits are extra unless that page says otherwise.",
    },
    {
      q: "Does every venue in the directory publish a birthday package price?",
      a: `No. This guide uses ${fmt(stats.packageCount)} packages from ${fmt(stats.venueCount)} venues in ${fmt(stats.metroCount)} metros. Venues that do not publish a package price are left out.`,
    },
  ];
  const typeRows = publishedTypes
    .map(
      (row) =>
        `<tr><th scope="row">${esc(row.label)}</th><td>${fmt(row.n)}</td><td>${roundMoney(row.q1)}</td><td>${roundMoney(row.median)}</td><td>${roundMoney(row.q3)}</td></tr>`,
    )
    .join("");
  const exampleHtml = examples
    .map((venue) => {
      const rows = packages.filter((row) => row.venue_id === venue.id);
      const cheapest = rows
        .map((row) => ({ row, cost: tenGuestOrNull(row) }))
        .filter((item) => item.cost != null)
        .sort((a, b) => a.cost - b.cost)[0];
      const bit = cheapest
        ? ` cheapest qualifying 10-guest package ${esc(cheapest.row.package_name)} at ${roundMoney(cheapest.cost)}`
        : " published birthday packages";
      return `<li><a href="/venues/${esc(venue.id)}">${esc(venue.name)}</a> in ${esc(venue.city)}:${bit}.</li>`;
    })
    .join("");
  const comoCost = como ? fifteenGuestCost(como) : null;
  const spareCost = spare ? fifteenGuestCost(spare) : null;
  const cakeCost = cake ? fifteenGuestCost(cake) : null;
  const body = `<p>A kids' birthday party venue in this directory typically costs about ${roundMoney(overall.median)} for 10 guests, before tax and tip. That figure is the median of ${fmt(overall.n)} operators that publish a package price; the middle half runs from ${roundMoney(overall.q1)} to ${roundMoney(overall.q3)}.</p>
<p>Each operator counts once, using its cheapest qualifying package. Some of those cheapest packages are weekday-only, so a Saturday party can cost more than the median. Confirm the price with the venue.</p>
<section class="card-sec"><h2>Cost by venue type</h2>
<p>A type is listed only when at least 8 operators contribute. Skating packages are in the data, but fewer than 8 skating operators qualified, so skating is not given its own row. Venue type is assigned in code from the venue name, category, and a short id list.</p>
<p class="note table-hint">On a narrow screen, scroll the table sideways to see the median and 75th percentile.</p>
<div class="table-scroll"><table>
<thead><tr><th scope="col">Venue type</th><th scope="col">Operators (n)</th><th scope="col">25th percentile</th><th scope="col">Median</th><th scope="col">75th percentile</th></tr></thead>
<tbody>${typeRows}</tbody></table></div>
${
  skippedTypes.length
    ? `<p class="note">${skippedTypes
        .map((row) => `${esc(row.label)}: ${fmt(row.n)} operators, below the 8-operator minimum`)
        .join(". ")}.</p>`
    : ""
}
</section>
<section class="card-sec"><h2>Flat packages and per-guest prices</h2>
<p>A flat package is one price for a stated guest count. A per-guest price is multiplied by the guest count, or by the published minimum if that minimum is higher. Among operators whose cheapest qualifying package is a flat price, the median 10-guest cost is ${
    flat.n ? `${roundMoney(flat.median)} (n=${fmt(flat.n)})` : "not reported"
  }. Among operators whose cheapest qualifying package is per guest, the median is ${
    perGuest.n ? `${roundMoney(perGuest.median)} (n=${fmt(perGuest.n)})` : "not reported"
  }.</p>
<p>These two groups are not the same venues. A per-guest price can look cheaper at 10 guests and still cost more once the group grows, or once a minimum guest count applies.</p>
</section>
<section class="card-sec"><h2>Worked example for 15 guests</h2>
<p>Example only. These three published packages show how the 15-guest bill is built. Tax and tip are left out.</p>
<ul>
${
  como && comoCost != null
    ? `<li><a href="/venues/msp-0121">Como Park Zoo And Conservatory</a> lists ${esc(como.package_name)} at ${packageMoney(como.price)} covering ${fmt(como.included_guests)} guests. For 15 guests the package price stays ${packageMoney(comoCost)}.</li>`
    : ""
}
${
  spare && spareCost != null
    ? `<li><a href="/venues/chi-0209">10pin Bowling Lounge</a> lists ${esc(spare.package_name)} at ${packageMoney(spare.price)} per guest${
        spare.min_guests != null ? ` with ${spare.min_guests === 8 ? "an" : "a"} ${fmt(spare.min_guests)}-guest minimum` : ""
      }. For 15 guests that is 15 × ${packageMoney(spare.price)} = ${packageMoney(spareCost)}.</li>`
    : ""
}
${
  cake && cakeCost != null
    ? `<li><a href="/venues/dfw-0283">Arlington Skatium</a> lists ${esc(cake.package_name)} at ${packageMoney(cake.price)} covering ${fmt(cake.included_guests)} guests, with extra guests at ${packageMoney(cake.extra_guest_price)}. For 15 guests that is ${packageMoney(cake.price)} + 5 × ${packageMoney(cake.extra_guest_price)} = ${packageMoney(cakeCost)}.</li>`
    : ""
}
</ul>
</section>
<section class="card-sec"><h2>What is usually included</h2>
<p>Food is marked included or not included on ${fmt(stats.foodKnown)} of ${fmt(stats.packageCount)} packages. Of those ${fmt(stats.foodKnown)} packages, ${fmt(stats.foodIncluded)} include food and ${fmt(stats.foodExcluded)} do not. The other ${fmt(stats.foodUnknown)} packages do not say.</p>
</section>
<section class="card-sec"><h2>Party length</h2>
<p>${
    stats.duration.known
      ? `${fmt(stats.duration.known)} packages publish a length. The median is ${fmt(stats.duration.median)} minutes, and the middle half runs from ${fmt(Math.round(stats.duration.q1))} to ${fmt(Math.round(stats.duration.q3))} minutes. The shortest published length is ${fmt(stats.duration.min)} minutes and the longest is ${fmt(stats.duration.max)} minutes.`
      : "Too few packages publish a length to report a median."
  } Ask whether setup and cleanup sit inside that time.</p>
</section>
<section class="card-sec"><h2>What raises the bill</h2>
<ul>
<li>Extra guests. ${fmt(stats.extraGuest.known)} packages publish an extra-guest price. The median extra-guest price is ${
    stats.extraGuest.known ? packageMoney(stats.extraGuest.median) : "not reported"
  }.</li>
<li>Weekends. ${fmt(packages.filter((row) => row.days === "weekend").length)} packages are weekend-only and ${fmt(packages.filter((row) => row.days === "weekday").length)} are weekday-only. A weekday starting price is not a Saturday price.</li>
<li>Minimums. A per-guest package with a minimum above your headcount is priced at that minimum in this guide.</li>
<li>Tax and tip. The figures above are before tax and tip. Ask each venue what is added.</li>
<li>Deposits. ${fmt(stats.deposit.known)} packages publish a deposit. The median published deposit is ${
    stats.deposit.known ? packageMoney(stats.deposit.median) : "not reported"
  }. A deposit holds the date and may or may not count toward the bill.</li>
</ul>
</section>
<section class="card-sec"><h2>Questions to ask</h2>
<ul>
<li>Does the published price cover 10 guests, or is it a starting price?</li>
<li>What is the charge for each extra guest, and is there a guest minimum?</li>
<li>Is the price the same on weekdays and weekends?</li>
<li>Is food included, and can you bring a cake?</li>
<li>How long is the party, and is setup included?</li>
<li>What deposit is due, and is it refundable?</li>
<li>What tax, service charge, or tip is added?</li>
</ul>
</section>
<section class="card-sec"><h2>Published examples</h2>
<p>These venue pages list first-party birthday packages. Open the page, then confirm the price with the venue.</p>
<ul>${exampleHtml}</ul>
</section>
<section class="card-sec"><h2>Method and limits</h2>
<p>Prices were read from venue or operator websites on 25 December 2026. For each package, the 10-guest cost is the flat price if it covers 10 or more guests; the flat price plus extra guests when it covers fewer and an extra-guest price is published; or the per-guest price times the larger of 10 and any published minimum. Packages that cannot be priced for 10 guests that way are left out. Teen packages are left out. ${fmt(stats.tenGuestExcluded)} packages whose price applies only to multiples of 12 guests are left out of the 10-guest comparison.</p>
<p>Operators are grouped by the source URL domain, so a chain counts once. The median, 25th percentile, and 75th percentile use each operator's cheapest qualifying package. Only venues that publish a price are included. The packages come from ${fmt(stats.metroCount)} metros, not a random sample of US venues. ${fmt(stats.startingAt)} packages are marked as starting prices and are shown as "from" on venue pages; the 10-guest math uses the printed amount.</p>
</section>
<section class="faq"><h2>Questions</h2>${faqs
    .map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`)
    .join("")}</section>
<section><h2>Related pages</h2>${hubList([
    { href: "/guides/private-dining-cost-for-20-guests", label: "Private dining cost for 20 guests" },
    { href: "/guides/event-space-hourly-rental-cost", label: "Event space hourly rental cost" },
    { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "Questions to ask before booking" },
    { href: "/guides/food-and-beverage-minimums-explained", label: "Food and beverage minimums" },
    { href: "/pricing", label: "Published prices" },
    { href: "/birthday-party-venues/chicago", label: "Chicago birthday venues" },
    { href: "/birthday-party-venues/portland", label: "Portland birthday venues" },
    { href: "/birthday-party-venues/seattle", label: "Seattle birthday venues" },
    { href: "/guides/party-venues-that-allow-outside-food", label: "Party venues that allow outside food" },
    { href: "/guides", label: "All planning guides" },
  ])}</section>`;
  return articleShell({ guide, description, body, faqs });
}

function tenGuestOrNull(row) {
  return tenGuestCost(row);
}

function costGuide(guide, listings, stats) {
  const perPerson = stats.perPerson;
  const assumedRate = 55;
  const food = assumedRate * 20;
  const assumedService = 0.2;
  const description =
    "A 20-guest private dinner is usually a per-person menu, a food minimum, or both. See a labelled example and the published medians with venue counts.";
  const faqs = [
    {
      q: "Is a per-person menu the full bill?",
      a: "No. Tax, service charge, and tip vary by venue. Ask what is included before you treat a published per-person figure as the total.",
    },
    {
      q: "What if the venue only publishes a minimum?",
      a: "A food and beverage minimum is a spending floor, not a per-person menu. Ask whether the minimum is before or after tax and service.",
    },
  ];
  const startLow = perPerson.range ? perPerson.q1 * 20 : null;
  const startMid = perPerson.range ? perPerson.median * 20 : null;
  const small = perPerson.range && perPerson.n < 20 ? ` That n is small.` : "";
  const body = `<p>${
    perPerson.range
      ? `Using the lowest published per-person starting prices, 20 guests comes to ${money(startLow)} at the 25th percentile and ${money(startMid)} at the median (n=${fmt(perPerson.n)} venue brands or independent venues).${small} That multiplication is not a quote. It leaves out drinks, tax, service charge, tip, room fees, and any food and beverage minimum.`
      : "There are not enough published per-person starting prices to multiply by 20. Ask each venue for a quote for that guest count."
  }</p>
<p>Private dining for 20 guests usually costs a per-person menu, a food and beverage minimum, or both. Among brands that publish a classified food and beverage minimum starting price, the median is ${
    stats.minimum.range ? `${money(stats.minimum.median)} (n=${fmt(stats.minimum.n)}${stats.minimum.n < 20 ? ", a small sample" : ""})` : "not reported because the sample is too small"
  }.</p>
<section class="card-sec"><h2>Worked example, with stated assumptions</h2>
<p>Example only. Assume a set menu of $55 per person, 20 guests, and a labelled 20% service charge. Those rates are assumptions for the arithmetic, not typical percentages.</p>
<ul>
<li>Food: 20 × $55 = ${money(food)}</li>
<li>Assumed service: 20% of ${money(food)} = ${money(food * assumedService)}</li>
<li>Subtotal before tax and tip: ${money(food + food * assumedService)}</li>
</ul>
<p>If the same venue also published a $1,500 food and beverage minimum, the food line would still be ${money(food)}, and the host would need to ask whether the minimum is already met. Tax, service charge, and tip vary by venue and must be asked about.</p>
</section>
<section class="card-sec"><h2>Published examples</h2>
<p>${venueLink(listings, "sfo-0926")}. ${venueLink(listings, "chi-0063")}. ${venueLink(listings, "bna-0203")}.</p>
</section>
<section class="faq"><h2>Questions</h2>${faqs
    .map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`)
    .join("")}</section>
<section><h2>Related pages</h2>${hubList([
    { href: "/pricing", label: "Published prices" },
    { href: "/guides/kids-birthday-party-venue-cost", label: "Kids' birthday party venue cost" },
    { href: "/guides/event-space-hourly-rental-cost", label: "Event space hourly rental cost" },
    { href: "/guides/food-and-beverage-minimums-explained", label: "Food and beverage minimums" },
    { href: "/guides/seated-vs-standing-capacity", label: "Seated vs standing capacity" },
    { href: "/guides/private-room-for-20-guests", label: "Private room for 20 guests" },
    { href: "/private-dining-venues/san-francisco", label: "Private dining in San Francisco" },
    { href: "/restaurant-private-rooms/los-altos", label: "Los Altos restaurant rooms" },
    { href: "/cities/chicago", label: "Chicago venues" },
    { href: "/occasions", label: "Occasion guides" },
    { href: "/guides/party-venues-that-allow-outside-food", label: "Party venues that allow outside food" },
  ])}</section>`;
  return articleShell({ guide, description, body, faqs });
}

function roomGuide(guide, listings, stats) {
  const description =
    "A private room keeps the restaurant open. A buyout reserves the venue. Compare published room fees, hourly rates, and minimums first.";
  const body = `<p>Book a private room when the group needs a separate space and the rest of the restaurant can stay open. Book a buyout when the group needs the whole venue, a later end time, or a setup the dining room cannot give.</p>
<p>The choice is about privacy and control, not a universal price rule. Compare the published room fee, hourly rate, or minimum for the same guest count.</p>
<section class="card-sec"><h2>Side-by-side comparison</h2>
<div class="table-scroll"><table>
<thead><tr><th scope="col">Question</th><th scope="col">Private room</th><th scope="col">Restaurant buyout</th></tr></thead>
<tbody>
<tr><th scope="row">What you reserve</th><td>One room or semi-private area</td><td>The whole venue, or a stated full buyout</td></tr>
<tr><th scope="row">Other guests</th><td>The main dining room may stay open</td><td>The public is usually excluded</td></tr>
<tr><th scope="row">Common published figures</th><td>Room fee, hourly rate, or food minimum</td><td>A flat buyout, sometimes plus a minimum</td></tr>
<tr><th scope="row">Best first check</th><td>Seated capacity and whether the room is exclusive</td><td>Hours, guest count, and what the buyout includes</td></tr>
</tbody></table></div>
</section>
<section class="card-sec"><h2>Worked example, with stated assumptions</h2>
<p>Example only. Assume a Saturday dinner for 24. Venue A publishes a $300 room fee. Venue B publishes a $4,000 buyout. Those two figures are not comparable until each venue says whether food, tax, service, and hours are included.</p>
<p>If Venue A also publishes a $1,500 food and beverage minimum, the room fee and the minimum are separate questions. Ask whether the room fee counts toward the minimum.</p>
</section>
<section class="card-sec"><h2>Published examples</h2>
<p>${venueLink(listings, "nyc-0277")}. ${venueLink(listings, "sfo-0914")}. ${venueLink(listings, "nyc-0111")}.</p>
<p>${
    stats.room.range
      ? `The median room-rental starting price is ${money(stats.room.median)} (n=${fmt(stats.room.n)} venue brands or independent venues${stats.room.n < 20 ? ", a small sample" : ""}).`
      : ""
  } ${
    stats.hourly.range
      ? `The median hourly starting price is ${money(stats.hourly.median)} (n=${fmt(stats.hourly.n)} venue brands or independent venues${stats.hourly.n < 20 ? ", a small sample" : ""}).`
      : ""
  }</p>
</section>
<section><h2>Related pages</h2>${hubList([
    { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "Questions to ask before booking" },
    { href: "/guides/event-space-hourly-rental-cost", label: "Event space hourly rental cost" },
    { href: "/guides/seated-vs-standing-capacity", label: "Seated vs standing capacity" },
    { href: "/restaurant-private-rooms/los-altos", label: "Los Altos restaurant rooms" },
    { href: "/event-spaces/manhattan-beach", label: "Manhattan Beach event spaces" },
    { href: "/private-dining-venues/san-francisco", label: "Private dining in San Francisco" },
    { href: "/cities/new-york", label: "New York venues" },
    { href: "/pricing", label: "Published prices" },
    { href: "/guides/party-venues-that-allow-outside-food", label: "Party venues that allow outside food" },
  ])}</section>`;
  return articleShell({ guide, description, body });
}

function questionsGuide(guide, listings, stats) {
  const description =
    "Ask about capacity, privacy, minimums, fees, tax, service, and cancellation before you book. A published figure is not a quote.";
  const faqs = [
    {
      q: "Should I ask about tax and service charge?",
      a: "Yes. Tax, service charge, and tip vary by venue. Ask what is added to the published food, minimum, or room fee.",
    },
    {
      q: "Is a published minimum the amount I will pay?",
      a: "Not always. A minimum is a spending floor. Ask what counts toward it and what happens if the group spends less.",
    },
  ];
  const items = [
    ["Guest count and layout", "Ask for the seated count for your group, not only a standing maximum."],
    ["Privacy", "Ask whether the room is exclusive, semi-private, or a reserved table in the main dining room."],
    ["Price type", "Ask whether the figure is per person, per hour, a room fee, a food and beverage minimum, or a mix."],
    ["What counts toward a minimum", "Ask whether tax, service, room fee, or outside cake counts toward the minimum."],
    ["Hours", "Ask the start time, end time, and the charge for extra time."],
    ["Deposit and cancellation", "Ask what is due to hold the date and when a cancellation still gets a refund."],
    ["Outside food and cake", "Ask about cake cutting, corkage, and vendor rules. Those fees vary by venue."],
    ["Tax, service, and tip", "Ask for each one separately. Do not assume a standard percentage."],
  ];
  const body = `<p>Ask the venue to confirm capacity, privacy, the price type, and the extra charges before you treat a listing as booked. A published amount is copied from the venue’s site and is not a quote.</p>
<p>The useful questions are the ones that change the bill or the room. Write the answers next to the guest count and date so two venues can be compared on the same terms.</p>
<section class="card-sec"><h2>Checklist</h2>
<ol class="steps">${items
    .map(([title, text]) => `<li><strong>${esc(title)}</strong><span>${esc(text)}</span></li>`)
    .join("")}</ol>
</section>
<section class="card-sec"><h2>Worked example, with stated assumptions</h2>
<p>Example only. A host asks two venues to price dinner for 20. Venue A answers “$50 per person.” Venue B answers “$1,500 food and beverage minimum.” Those answers are not comparable until both venues say whether drinks, tax, service, and the room are included.</p>
<p>${
    stats.perPerson.range
      ? `In this directory, ${fmt(stats.perPerson.n)} venue brands or independent venues publish a classified per-person starting price, with a median of ${money(stats.perPerson.median)}${stats.perPerson.n < 20 ? ". That n is small" : ""}.`
      : ""
  }</p>
</section>
<section class="card-sec"><h2>Published examples to open while you ask</h2>
<p>${venueLink(listings, "pdx-0301")}. ${venueLink(listings, "sea-0407")}. ${venueLink(listings, "mco-0143")}.</p>
</section>
<section class="faq"><h2>Questions</h2>${faqs
    .map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`)
    .join("")}</section>
<section><h2>Related pages</h2>${hubList([
    { href: "/guides/private-dining-cost-for-20-guests", label: "Private dining cost for 20 guests" },
    { href: "/guides/kids-birthday-party-venue-cost", label: "Kids' birthday party venue cost" },
    { href: "/guides/food-and-beverage-minimums-explained", label: "Food and beverage minimums" },
    { href: "/guides/seated-vs-standing-capacity", label: "Seated vs standing capacity" },
    { href: "/birthday-party-venues/oakland", label: "Oakland birthday venues" },
    { href: "/baby-bridal-shower-venues/san-jose", label: "San Jose shower venues" },
    { href: "/cities/portland", label: "Portland venues" },
    { href: "/pricing", label: "Published prices" },
    { href: "/guides/party-venues-that-allow-outside-food", label: "Party venues that allow outside food" },
  ])}</section>`;
  return articleShell({ guide, description, body, faqs });
}

function minimumGuide(guide, listings, stats) {
  const description =
    "A food and beverage minimum is a spending floor for the room, not a per-person menu. See how published minimums work and a labelled shortfall example.";
  const body = `<p>A food and beverage minimum is the amount the venue asks the group to spend on food and drink. If the group spends less, the venue may charge the shortfall. It is not the same as a room fee or a per-person menu.</p>
<p>${
    stats.minimum.range
      ? `Among venue brands or independent venues that publish a classified food and beverage minimum, the median starting price is ${money(stats.minimum.median)} (n=${fmt(stats.minimum.n)}${stats.minimum.n < 20 ? ", a small sample" : ""}). The middle half of those starting prices runs from ${money(stats.minimum.q1)} to ${money(stats.minimum.q3)}.`
      : "Too few venue brands publish a classified food and beverage minimum to report a starting-price median."
  }</p>
<section class="card-sec"><h2>How a minimum usually works</h2>
<ol>
<li>The venue states a minimum for a room, day, or guest count.</li>
<li>Eligible food and beverage spend counts toward that minimum.</li>
<li>If spend is below the minimum, the host may owe the difference.</li>
<li>Tax, service charge, and tip vary by venue. Ask whether they count toward the minimum.</li>
</ol>
</section>
<section class="card-sec"><h2>Worked example, with stated assumptions</h2>
<p>Example only. Assume a $1,000 food and beverage minimum and $820 of eligible spend. The shortfall is $180. Assume a labelled 20% service charge on the minimum, which is an assumption for the arithmetic, not a typical rate. Service on $1,000 would be $200. Tax and tip still need to be asked about.</p>
</section>
<section class="card-sec"><h2>What a minimum is not</h2>
<ul>
<li>A three-hour minimum is a time rule, not a spending minimum.</li>
<li>A guest minimum is a headcount rule.</li>
<li>A deposit holds the date and may or may not count toward the bill.</li>
<li>A delivery minimum is for catering orders, not a private-room booking.</li>
</ul>
</section>
<section class="card-sec"><h2>Published examples</h2>
<p>${venueLink(listings, "sea-0407")}. ${venueLink(listings, "pdx-0301")}. ${venueLink(listings, "sfo-0926")}.</p>
</section>
<section><h2>Related pages</h2>${hubList([
    { href: "/pricing", label: "Published prices" },
    { href: "/guides/private-dining-cost-for-20-guests", label: "Private dining cost for 20 guests" },
    { href: "/guides/kids-birthday-party-venue-cost", label: "Kids' birthday party venue cost" },
    { href: "/guides/event-space-hourly-rental-cost", label: "Event space hourly rental cost" },
    { href: "/guides/seated-vs-standing-capacity", label: "Seated vs standing capacity" },
    { href: "/private-dining-venues/san-francisco", label: "Private dining in San Francisco" },
    { href: "/cities/seattle", label: "Seattle venues" },
    { href: "/cities/portland", label: "Portland venues" },
    { href: "/occasions", label: "Occasion guides" },
    { href: "/guides/party-venues-that-allow-outside-food", label: "Party venues that allow outside food" },
  ])}</section>`;
  return articleShell({ guide, description, body });
}

function percentile(nums, p) {
  const sorted = [...nums].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] * (hi - idx) + sorted[hi] * (idx - lo);
}

function formatStat(value) {
  if (value == null || !Number.isFinite(value)) return "";
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? fmt(rounded) : String(rounded);
}

function publishedRoomName(space) {
  return (
    space.name_published &&
    space.name &&
    space.name !== "(name not published)" &&
    space.name !== "Room name not published"
  );
}

function groupSpaces(spaces = []) {
  const grouped = new Map();
  for (const space of spaces) {
    const id = space.listing_id;
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id).push(space);
  }
  return grouped;
}

export function seatedStandingRooms(listings, spaces = [], extras = {}) {
  const listingById = new Map(listings.map((row) => [row.id, row]));
  const spacesByListing = groupSpaces(spaces);
  const imageCounts = extras.imageCounts || new Map();
  const thin = extras.thin;
  const rooms = [];
  for (const space of publicSpaces(spaces)) {
    if (!publishedRoomName(space) || space.source_type !== "venue_site") continue;
    const seated = space.seated_capacity;
    const standing = space.standing_capacity;
    if (seated == null || standing == null) continue;
    if (seated < 8 || seated > 500) continue;
    if (standing < seated || standing > 1500) continue;
    const listing = listingById.get(space.listing_id);
    if (!listing) continue;
    const listingSpaces = spacesByListing.get(listing.id) || [];
    const isThin =
      thin instanceof Set
        ? thin.has(listing.id)
        : isThinListing(listing, {
            spaces: publicSpaces(listingSpaces).length,
            images: imageCounts.get(listing.id) || 0,
          });
    rooms.push({
      space,
      listing,
      seated,
      standing,
      ratio: standing / seated,
      thin: isThin,
    });
  }
  rooms.sort(
    (a, b) =>
      a.listing.metro.localeCompare(b.listing.metro) ||
      a.listing.id.localeCompare(b.listing.id) ||
      a.space.id.localeCompare(b.space.id),
  );
  return rooms;
}

export function seatedStandingStats(listings, spaces = [], extras = {}) {
  const rooms = seatedStandingRooms(listings, spaces, extras);
  const ratios = rooms.map((row) => row.ratio);
  const bands = [
    { id: "8-20", label: "8–20 seated", min: 8, max: 20 },
    { id: "21-40", label: "21–40 seated", min: 21, max: 40 },
    { id: "41-60", label: "41–60 seated", min: 41, max: 60 },
    { id: "61-100", label: "61–100 seated", min: 61, max: 100 },
    { id: "101+", label: "101+ seated", min: 101, max: 500 },
  ]
    .map((band) => {
      const rows = rooms.filter((row) => row.seated >= band.min && row.seated <= band.max);
      return {
        ...band,
        n: rows.length,
        medianSeated: percentile(
          rows.map((row) => row.seated),
          0.5,
        ),
        medianStanding: percentile(
          rows.map((row) => row.standing),
          0.5,
        ),
        medianRatio: percentile(
          rows.map((row) => row.ratio),
          0.5,
        ),
      };
    })
    .filter((band) => band.n >= 20);
  const blocked = exampleBlockedSpaceIds(listings, spaces);
  const examples = [];
  const usedMetro = new Set();
  for (const row of rooms) {
    if (row.thin) continue;
    if (row.ratio < 1 || row.ratio > 3) continue;
    if (blocked.has(row.space.id)) continue;
    if (usedMetro.has(row.listing.metro)) continue;
    examples.push(row);
    usedMetro.add(row.listing.metro);
    if (examples.length === 8) break;
  }
  return {
    rooms: rooms.length,
    venues: new Set(rooms.map((row) => row.listing.id)).size,
    p25: percentile(ratios, 0.25),
    median: percentile(ratios, 0.5),
    p75: percentile(ratios, 0.75),
    bands,
    examples,
    dataDate: "23 December 2026",
  };
}

function metroName(id) {
  return METROS.find((row) => row[0] === id)?.[1] || id;
}

function capacityGuide(guide, listings, extras = {}) {
  const stats = seatedStandingStats(listings, extras.spaces || [], extras);
  const medianRatio = stats.median;
  const description =
    "Rooms that publish both numbers usually hold about 1.5 times as many guests standing as seated. See the ratios by room size.";
  const faqs = [
    {
      q: "Why is standing capacity higher than seated capacity?",
      a: "A seated layout needs tables, chairs, and aisle space. A standing reception can use more of the same floor, so the published standing number is usually higher.",
    },
    {
      q: "Which number should I use for a dinner?",
      a: "Use the seated number when guests will sit down to eat. Ask the venue to confirm that count for your table plan.",
    },
    {
      q: "Does the median ratio apply to every room?",
      a: "No. The median describes rooms that publish both numbers. A large dance floor or heavy AV can fit fewer standing guests than the median suggests.",
    },
    {
      q: "What about theater or classroom seating?",
      a: "Theater and classroom layouts are neither a dinner nor a standing reception. Ask for the count that matches your program.",
    },
    {
      q: "What should I ask the venue?",
      a: "Ask for the seated count for your meal, the standing count for a reception, and whether a buffet, bar, dance floor, or AV setup reduces either number.",
    },
  ];
  const bandRows = stats.bands
    .map(
      (band) =>
        `<tr><th scope="row">${esc(band.label)}</th><td>${fmt(band.n)}</td><td>${formatStat(band.medianSeated)}</td><td>${formatStat(band.medianStanding)}</td><td>${formatStat(band.medianRatio)}</td></tr>`,
    )
    .join("");
  const partyRows = [12, 20, 30, 40]
    .map((party) => {
      const standing = Math.round(party * medianRatio);
      return `<tr><th scope="row">${fmt(party)} guests</th><td>A room that seats ${fmt(party)}</td><td>About ${fmt(standing)} standing (estimate, not a venue promise)</td></tr>`;
    })
    .join("");
  const exampleItems = stats.examples
    .map((row) => {
      const metro = metroName(row.listing.metro);
      return `<li><a href="/venues/${esc(row.listing.id)}">${esc(row.listing.name)}</a> in ${esc(row.listing.city)} (${esc(metro)}) lists ${esc(row.space.name)} at ${fmt(row.seated)} seated and ${fmt(row.standing)} standing.</li>`;
    })
    .join("");
  const body = `<p>Among rooms that publish both a seated and a standing capacity, the median standing-to-seated ratio is ${formatStat(medianRatio)} (n=${fmt(stats.rooms)} rooms at ${fmt(stats.venues)} venues, figures as of ${esc(stats.dataDate)}). A room that seats 20 therefore often holds about ${fmt(Math.round(20 * medianRatio))} guests standing. That ratio is a planning estimate from venue-published pairs, not a promise from any one venue.</p>
<p>Use the seated number when people will sit down to eat. Use the standing number only for a reception, and still ask the venue to confirm the layout. Tables, a buffet, a bar, a dance floor, and AV gear all take floor space that standing guests could otherwise use.</p>
<section class="card-sec"><h2>Ratios by seated room size</h2>
<p>Each row counts named rooms with seated capacity 8–500 and standing capacity from the seated figure up to 1,500. A band appears only with at least 20 rooms. Across all counted rooms, the 25th percentile ratio is ${formatStat(stats.p25)}, the median is ${formatStat(stats.median)}, and the 75th is ${formatStat(stats.p75)}.</p>
<div class="table-scroll"><table>
<thead><tr><th scope="col">Seated size</th><th scope="col">Rooms</th><th scope="col">Median seated</th><th scope="col">Median standing</th><th scope="col">Median ratio</th></tr></thead>
<tbody>${bandRows}</tbody>
</table></div>
</section>
<section class="card-sec"><h2>A practical starting point for common party sizes</h2>
<p>If the event is a meal, look for a room that seats the guest count. The standing column multiplies that size by the median ratio of ${formatStat(medianRatio)}. Treat it as an estimate, not a venue promise.</p>
<div class="table-scroll"><table>
<thead><tr><th scope="col">Party size</th><th scope="col">Seated room size to look for</th><th scope="col">Typical standing count at the median ratio</th></tr></thead>
<tbody>${partyRows}</tbody>
</table></div>
</section>
<section class="card-sec"><h2>Why the two numbers differ</h2>
<p>A seated dinner needs a chair and table space for each guest, plus room for servers. A standing reception can put more people on the same floor, but a buffet, bar, dance floor, or AV riser still occupies space. If the event mixes a reception with a meal, plan from the seated count and ask whether the room can change layouts.</p>
<p>Trust the seated number for a lunch or dinner. Ask for a written layout if speeches or assigned seats matter. Theater seating, with rows of chairs and no tables, often fits more people than a dinner and fewer than a reception. Classroom seating usually fits fewer people than theater seating. Do not infer either layout from the standing number alone.</p>
</section>
<section class="card-sec"><h2>What to ask the venue</h2>
<ul>
<li>What is the seated count for our meal and table plan?</li>
<li>What is the standing or reception count for the same room?</li>
<li>Does a buffet, bar, dance floor, stage, or AV setup reduce either number?</li>
<li>Can the room change from standing to seated during the event, and how long does that take?</li>
<li>Are theater or classroom counts published separately from seated dinner counts?</li>
</ul>
</section>
<section class="card-sec"><h2>Published room examples</h2>
<p>These rooms publish both numbers on the venue’s own site. They are spread across metros by taking the first matching room in each metro after sorting by metro, venue, and room, skipping ratios above 3. Open the venue page for the rest of that listing.</p>
<ul>${exampleItems}</ul>
</section>
<section class="card-sec"><h2>Method and limits</h2>
<p>The figures use only named rooms that publish both a seated and a standing capacity on the venue’s own site. Rooms with only one of the two numbers are left out. Layouts vary, so a directory ratio does not replace asking the venue you plan to book. Counts were computed on ${esc(stats.dataDate)}.</p>
</section>
<section class="faq"><h2>Questions</h2>${faqs
    .map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`)
    .join("")}</section>
<section><h2>Related pages</h2>${hubList([
    { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "Questions to ask before booking" },
    { href: "/guides/private-room-vs-restaurant-buyout", label: "Private room vs restaurant buyout" },
    { href: "/private-rooms-10-20/portland", label: "Portland rooms for 10–20 guests" },
    { href: "/private-rooms-20-40/chicago", label: "Chicago rooms for 20–40 guests" },
    { href: "/pricing", label: "Published prices" },
    { href: "/guides/party-venues-that-allow-outside-food", label: "Party venues that allow outside food" },
    { href: "/guides", label: "All planning guides" },
  ])}</section>`;
  return articleShell({ guide, description, body, faqs });
}

function roomPublishedCapacity(space) {
  if (space.seated_capacity != null) return space.seated_capacity;
  if (space.max_capacity != null) return space.max_capacity;
  return null;
}

export function twentyGuestRooms(listings, spaces = []) {
  const listingById = new Map(listings.map((row) => [row.id, row]));
  const rooms = [];
  for (const space of publicSpaces(spaces)) {
    if (!publishedRoomName(space) || space.source_type !== "venue_site") continue;
    const capacity = roomPublishedCapacity(space);
    if (capacity == null || capacity < 20 || capacity > 40) continue;
    const listing = listingById.get(space.listing_id);
    if (!listing) continue;
    rooms.push({ space, listing, capacity, seated: space.seated_capacity });
  }
  rooms.sort(
    (a, b) =>
      a.listing.metro.localeCompare(b.listing.metro) ||
      a.listing.id.localeCompare(b.listing.id) ||
      a.space.id.localeCompare(b.space.id),
  );
  return rooms;
}

export function twentyGuestRoomStats(listings, spaces = []) {
  const rooms = twentyGuestRooms(listings, spaces);
  const byMetro = new Map();
  for (const row of rooms) {
    if (!byMetro.has(row.listing.metro)) {
      byMetro.set(row.listing.metro, { rooms: [], venues: new Set() });
    }
    const bucket = byMetro.get(row.listing.metro);
    bucket.rooms.push(row.capacity);
    bucket.venues.add(row.listing.id);
  }
  const metros = [...byMetro.entries()]
    .map(([metro, bucket]) => ({
      metro,
      label: metroName(metro),
      rooms: bucket.rooms.length,
      venues: bucket.venues.size,
      median: percentile(bucket.rooms, 0.5),
    }))
    .filter((row) => row.rooms >= 10)
    .sort((a, b) => b.rooms - a.rooms || a.label.localeCompare(b.label));
  const seatedExact = rooms.filter((row) => row.seated === 20).length;
  const withHeadroom = rooms.filter((row) => row.capacity >= 24 && row.capacity <= 32).length;
  const blocked = exampleBlockedSpaceIds(listings, spaces);
  const examples = [];
  const usedMetro = new Set();
  for (const row of rooms) {
    if (blocked.has(row.space.id)) continue;
    if (usedMetro.has(row.listing.metro)) continue;
    examples.push(row);
    usedMetro.add(row.listing.metro);
    if (examples.length === 8) break;
  }
  return {
    rooms: rooms.length,
    venues: new Set(rooms.map((row) => row.listing.id)).size,
    metros,
    seatedExact,
    withHeadroom,
    examples,
    dataDate: "24 December 2026",
  };
}

function twentyGuestRoomGuide(guide, listings, extras = {}) {
  const stats = twentyGuestRoomStats(listings, extras.spaces || []);
  const standing = seatedStandingStats(listings, extras.spaces || [], extras);
  const priceStats = statsBlock(listings);
  const description =
    "Named rooms that publish a capacity of 20 to 40 are the first place to look for a party of about 20. See the metro counts and what to ask.";
  const faqs = [
    {
      q: "Is a room that seats 20 enough for 20 guests?",
      a: "It can be, if every guest will sit and the published count is for your layout. Ask whether a buffet, AV cart, or cake table reduces that number.",
    },
    {
      q: "Should I use standing capacity for a dinner for 20?",
      a: "No. Use the seated or dinner count. Standing numbers are for a reception, and they are often higher than the seated count.",
    },
    {
      q: "What if the venue only publishes a food and beverage minimum?",
      a: "A minimum is a spending floor, not a room size. Confirm the room capacity separately, then ask what counts toward the minimum.",
    },
    {
      q: "Where can I read what 20 guests may cost?",
      a: "This page is about room size. For published per-person prices and minimums, use the private dining cost guide.",
    },
  ];
  const metroRows = stats.metros
    .map(
      (row) =>
        `<tr><th scope="row">${esc(row.label)}</th><td>${fmt(row.rooms)}</td><td>${fmt(row.venues)}</td><td>${formatStat(row.median)}</td></tr>`,
    )
    .join("");
  const exampleItems = stats.examples
    .map(
      (row) =>
        `<li><a href="/venues/${esc(row.listing.id)}">${esc(row.listing.name)}</a> in ${esc(row.listing.city)} lists ${esc(row.space.name)} at ${fmt(row.capacity)}.</li>`,
    )
    .join("");
  const capacityHubs = selectCapacityHubs(listings).filter((hub) => hub.spec.slug === "private-rooms-20-40");
  const hubLinks = capacityHubs
    .slice()
    .sort((a, b) => b.venues.length - a.venues.length || a.city.name.localeCompare(b.city.name))
    .slice(0, 8)
    .map((hub) => ({ href: hub.path, label: `${hub.city.name} rooms for 20–40 guests` }));
  const cityLinks = [];
  const seenCity = new Set();
  for (const row of stats.examples) {
    const slug = citySlug(row.listing.city);
    if (!slug || seenCity.has(slug)) continue;
    seenCity.add(slug);
    cityLinks.push({ href: `/cities/${slug}`, label: `${row.listing.city} venues` });
  }
  const standingFor20 =
    standing.median != null ? Math.round(20 * standing.median) : null;
  const minimumCopy = priceStats.minimum.range
    ? `Among venue brands or independent venues that publish a classified food and beverage minimum, the median starting price is ${money(priceStats.minimum.median)} (n=${fmt(priceStats.minimum.n)}${priceStats.minimum.n < 20 ? ", a small sample" : ""}). A row is reported only when at least ${MIN_VENUES_FOR_RANGE} brands contribute.`
    : `Too few venue brands publish a classified food and beverage minimum to report a starting-price median. A row needs at least ${MIN_VENUES_FOR_RANGE} brands.`;
  const body = `<p>This directory has ${fmt(stats.rooms)} named rooms at ${fmt(stats.venues)} venues whose own website publishes a capacity of 20 to 40 (figures as of ${esc(stats.dataDate)}). Those rooms are the first place to look for a party of about 20. A venue-level maximum is not enough: the private room can be smaller than the building.</p>
<p>Use a published room name and the capacity printed next to it. Unnamed rooms, listing-site numbers, and capacities inferred from speed, time, or floor area are left out. For cost, see <a href="/guides/private-dining-cost-for-20-guests">private dining cost for 20 guests</a>, <a href="/guides/kids-birthday-party-venue-cost">kids' birthday party venue cost</a>, and <a href="/guides/event-space-hourly-rental-cost">event space hourly rental cost</a>.</p>
<section class="card-sec"><h2>Rooms that publish 20 to 40 by metro</h2>
<p>A metro appears only when it has at least 10 qualifying rooms. The median is the middle published capacity of those rooms, using seated capacity when the venue printed one and otherwise the room maximum.</p>
<div class="table-scroll"><table>
<thead><tr><th scope="col">Metro</th><th scope="col">Rooms</th><th scope="col">Venues</th><th scope="col">Median capacity</th></tr></thead>
<tbody>${metroRows}</tbody>
</table></div>
</section>
<section class="card-sec"><h2>How much headroom to ask for</h2>
<p>${fmt(stats.seatedExact)} of these rooms publish a seated count of exactly 20. ${fmt(stats.withHeadroom)} publish a capacity of 24 to 32, which leaves a few spare seats if the count is late or a guest brings a child who still needs a chair. Ask the venue to confirm the seated count for your table plan, not only the largest number on the page.</p>
<p>If speeches, a projector, or a buffet are part of the event, ask whether those items reduce the seated count. A room that seats 24 on paper can feel tight at 20 once the extra furniture is in.</p>
</section>
<section class="card-sec"><h2>Standing vs seated for 20</h2>
<p>${
    standing.median != null
      ? `Among named rooms that publish both numbers, the median standing-to-seated ratio is ${formatStat(standing.median)} (n=${fmt(standing.rooms)} rooms at ${fmt(standing.venues)} venues). A dinner for 20 therefore needs a room that seats 20. The same room might hold about ${fmt(standingFor20)} guests standing, which is a reception estimate, not a dinner count.`
      : "Use the seated number for a meal. Standing counts are for a reception."
  } See <a href="/guides/seated-vs-standing-capacity">seated vs standing capacity</a> for the ratios by room size.</p>
</section>
<section class="card-sec"><h2>How published minimums apply</h2>
<p>${minimumCopy} A minimum does not tell you whether the room fits 20 people. Ask whether the minimum is for the room, the day, or the guest count, and whether tax and service count toward it. Details are in <a href="/guides/food-and-beverage-minimums-explained">food and beverage minimums explained</a>.</p>
</section>
<section class="card-sec"><h2>Questions to ask</h2>
<ul>
<li>What is the seated count for our table plan in this named room?</li>
<li>Is the room exclusive, semi-private, or a reserved table in the main dining room?</li>
<li>Does a buffet, bar, dance floor, or AV setup reduce the seated count?</li>
<li>Is there a food and beverage minimum, a room fee, or a per-person menu for 20 guests?</li>
<li>What is due to hold the date, and when does a cancellation still get a refund?</li>
</ul>
</section>
<section class="card-sec"><h2>Published room examples</h2>
<p>These named rooms publish a capacity of 20 to 40 on the venue’s own site. They are spread across metros by taking the first matching room in each metro after sorting by metro, venue, and room.</p>
<ul>${exampleItems}</ul>
</section>
<section class="card-sec"><h2>Method and limits</h2>
<p>The counts use only named rooms from the venue’s own site with a published seated capacity, or a published maximum when seated capacity is blank. The capacity must be 20 to 40. Rooms without a published name are left out. A directory count does not replace asking the venue you plan to book. Counts were computed on ${esc(stats.dataDate)}.</p>
</section>
<section class="faq"><h2>Questions</h2>${faqs
    .map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`)
    .join("")}</section>
<section><h2>Related pages</h2>${hubList([
    { href: "/guides/private-dining-cost-for-20-guests", label: "Private dining cost for 20 guests" },
    { href: "/guides/kids-birthday-party-venue-cost", label: "Kids' birthday party venue cost" },
    { href: "/guides/seated-vs-standing-capacity", label: "Seated vs standing capacity" },
    { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "Questions to ask before booking" },
    ...hubLinks,
    ...cityLinks.slice(0, 4),
    { href: "/guides/party-venues-that-allow-outside-food", label: "Party venues that allow outside food" },
    { href: "/guides", label: "All planning guides" },
  ])}</section>`;
  return articleShell({ guide, description, body, faqs });
}

export function editorialGuideLinks() {
  return EDITORIAL_GUIDES.map((guide) => ({ href: guide.path, label: guide.title }));
}
