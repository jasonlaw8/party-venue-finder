import { esc, fmt, SITE } from "./format.mjs";
import { renderDocument } from "./html.mjs";
import { brandTitle, clampDescription } from "./seo.mjs";
import { crumbs, stickyCta } from "./ui.mjs";
import { money, summarizeTyped, venuePriceLines } from "./prices.mjs";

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
      dateModified: "2026-12-22",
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
<p class="note">By Party Venue Finder. Figures below are computed from venue-published prices in this directory.</p>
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
    "Plain guides to private dining cost, room vs buyout, booking questions, and food and beverage minimums, using typed prices from venue sites.";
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

export function renderEditorialGuide(slug, listings) {
  const guide = EDITORIAL_GUIDES.find((item) => item.slug === slug);
  if (!guide) throw new Error(`Unknown guide ${slug}`);
  const stats = statsBlock(listings);
  if (slug === "private-dining-cost-for-20-guests") return costGuide(guide, listings, stats);
  if (slug === "private-room-vs-restaurant-buyout") return roomGuide(guide, listings, stats);
  if (slug === "questions-to-ask-before-booking-a-party-venue") return questionsGuide(guide, listings, stats);
  return minimumGuide(guide, listings, stats);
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
    { href: "/guides/food-and-beverage-minimums-explained", label: "Food and beverage minimums" },
    { href: "/private-dining-venues/san-francisco", label: "Private dining in San Francisco" },
    { href: "/restaurant-private-rooms/los-altos", label: "Los Altos restaurant rooms" },
    { href: "/cities/chicago", label: "Chicago venues" },
    { href: "/occasions", label: "Occasion guides" },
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
    { href: "/restaurant-private-rooms/los-altos", label: "Los Altos restaurant rooms" },
    { href: "/event-spaces/manhattan-beach", label: "Manhattan Beach event spaces" },
    { href: "/private-dining-venues/san-francisco", label: "Private dining in San Francisco" },
    { href: "/cities/new-york", label: "New York venues" },
    { href: "/pricing", label: "Published prices" },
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
    { href: "/guides/food-and-beverage-minimums-explained", label: "Food and beverage minimums" },
    { href: "/birthday-party-venues/oakland", label: "Oakland birthday venues" },
    { href: "/baby-bridal-shower-venues/san-jose", label: "San Jose shower venues" },
    { href: "/cities/portland", label: "Portland venues" },
    { href: "/pricing", label: "Published prices" },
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
    { href: "/private-dining-venues/san-francisco", label: "Private dining in San Francisco" },
    { href: "/cities/seattle", label: "Seattle venues" },
    { href: "/cities/portland", label: "Portland venues" },
    { href: "/occasions", label: "Occasion guides" },
  ])}</section>`;
  return articleShell({ guide, description, body });
}

export function editorialGuideLinks() {
  return EDITORIAL_GUIDES.map((guide) => ({ href: guide.path, label: guide.title }));
}
