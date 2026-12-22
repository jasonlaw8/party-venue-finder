// Shared markup for the public pages: icons, venue cards, hero blocks, stat tiles and chips.
import { categoryLabel, esc, fmt } from "./format.mjs";
import { dollarAmounts, money } from "./prices.mjs";

// One stroke-icon set, emitted once per page as an SVG sprite and referenced with <use>.
const ICON_PATHS = {
  dine: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 21V3c-2.2 1.2-3.5 4-3.5 7.5V13H16"/>',
  space: '<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6M2.5 20h19"/>',
  bar: '<path d="M5 4h14l-7 8z"/><path d="M12 12v8M8 20h8"/>',
  brew: '<path d="M6 7h9v12.5a1.5 1.5 0 0 1-1.5 1.5h-6A1.5 1.5 0 0 1 6 19.5z"/><path d="M15 10h2.5a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H15M6 7a2.5 2.5 0 0 1 2.5-3.5 3 3 0 0 1 5 0A2.5 2.5 0 0 1 15 7"/>',
  wine: '<path d="M8 3h8l-.5 6a3.5 3.5 0 0 1-7 0z"/><path d="M12 12.5V20M8.5 20.5h7"/>',
  play: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  hotel: '<path d="M4 21V4h11v17M15 9h5v12M2.5 21h19"/><path d="M7.5 8h1M11 8h1M7.5 12h1M11 12h1M7.5 16h1M11 16h1"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.7c1.8.8 3 2.6 3.5 5.3"/>',
  dollar: '<path d="M12 3v18M16.5 7.5C16 6 14.3 5 12 5c-2.6 0-4.5 1.3-4.5 3.3 0 4.6 9 2.4 9 7 0 2-1.9 3.7-4.5 3.7-2.5 0-4.3-1.1-4.8-2.8"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  shield: '<path d="M12 3l7.5 3v5.6c0 4.6-3.2 8.3-7.5 9.4-4.3-1.1-7.5-4.8-7.5-9.4V6z"/><path d="M8.8 12l2.2 2.2 4.3-4.4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  link: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  send: '<path d="M21 3L10 14M21 3l-6.5 18-4.5-7-7-4.5z"/>',
  compare: '<rect x="3" y="4" width="7.5" height="16" rx="2"/><rect x="13.5" y="4" width="7.5" height="16" rx="2"/><path d="M5.5 9h2.5M5.5 13h2.5M16 9h2.5M16 13h2.5"/>',
  camera: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  access: '<circle cx="12" cy="4.5" r="1.8"/><path d="M5 8.5l7 1.5 7-1.5M12 10v4.5l-3.5 6.5M12 14.5l3.5 6.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
};

export function iconSprite() {
  return `<svg class="sprite" aria-hidden="true" focusable="false"><defs>${Object.entries(ICON_PATHS)
    .map(([id, d]) => `<symbol id="i-${id}" viewBox="0 0 24 24">${d}</symbol>`)
    .join("")}</defs></svg>`;
}

export function icon(name, cls = "") {
  return `<svg class="ico${cls ? ` ${cls}` : ""}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;
}

export function kindOf(category = "") {
  if (category === "restaurant" || category === "cafe") return "dine";
  if (category === "event_space") return "space";
  if (category === "hotel_event_space") return "hotel";
  if (category === "bar_pub") return "bar";
  if (category === "brewery_taproom" || category === "distillery_cidery") return "brew";
  if (category === "winery_wine_bar") return "wine";
  if (category.startsWith("activity")) return "play";
  return "space";
}

// Groups used by the type filter on guide pages.
export const TYPE_GROUPS = {
  dine: "Restaurants",
  space: "Event spaces",
  hotel: "Hotels",
  bar: "Bars",
  brew: "Breweries",
  wine: "Wineries",
  play: "Activities",
};

export function publishedMax(venue) {
  const values = [venue.max_capacity_any, venue.max_seated_capacity, venue.max_standing_capacity].filter(
    (n) => n != null,
  );
  return values.length ? Math.max(...values) : null;
}

export function capacityLabel(venue) {
  const max = publishedMax(venue);
  if (max != null) return `Up to ${fmt(max)} guests published`;
  if (venue.listing_max_capacity != null) return "Guest count not verified";
  return "Capacity not published";
}

export function priceLabel(venue) {
  const amounts = dollarAmounts(venue.published_pricing_text).sort((a, b) => a - b);
  if (!amounts.length) return "";
  const lo = amounts[0];
  const hi = amounts[amounts.length - 1];
  return lo === hi ? `Published amount ${money(lo)}` : `Published amounts ${money(lo)}–${money(hi)}`;
}

export function venueCard(venue) {
  const kind = kindOf(venue.category);
  const max = publishedMax(venue);
  const price = priceLabel(venue);
  const place = [venue.neighborhood, venue.city].filter(Boolean).join(" · ");
  const type = venue.category ? categoryLabel(venue.category) : "Venue";
  return `<li class="vc" data-kind="${kind}" data-cap="${max ?? ""}" data-price="${price ? 1 : 0}"><a href="/venues/${esc(venue.id)}">
<span class="vc-tile t-${kind}">${icon(kind)}<span class="vc-type">${esc(type)}</span></span>
<span class="vc-body"><strong class="vc-name">${esc(venue.name)}</strong><span class="vc-place">${esc(place)}</span><span class="vc-cap">${icon("users")}${esc(capacityLabel(venue))}</span>${
    price ? `<span class="vc-price">${icon("dollar")}${esc(price)}</span>` : ""
  }</span></a></li>`;
}

export function crumbs(items) {
  return `<nav class="crumbs" aria-label="Breadcrumb">${items
    .map((item, index) =>
      index === items.length - 1 || !item.href
        ? `<span>${esc(item.label)}</span>`
        : `<a href="${esc(item.href)}">${esc(item.label)}</a> <span aria-hidden="true">/</span>`,
    )
    .join(" ")}</nav>`;
}

export function statTiles(tiles) {
  const list = tiles.filter((tile) => tile && tile.value);
  if (!list.length) return "";
  return `<ul class="stats">${list
    .map((tile) => `<li><strong>${esc(tile.value)}</strong><span>${esc(tile.label)}</span></li>`)
    .join("")}</ul>`;
}

export function chipLinks(links, cls = "") {
  if (!links.length) return "";
  return `<ul class="chips${cls ? ` ${cls}` : ""}">${links
    .map(
      (link) =>
        `<li><a href="${esc(link.href)}">${esc(link.label)}${
          link.count != null ? ` <span class="n">${fmt(link.count)}</span>` : ""
        }</a></li>`,
    )
    .join("")}</ul>`;
}

export function bars(rows) {
  if (!rows.length) return "";
  const top = Math.max(...rows.map((row) => row.count), 1);
  return `<ul class="bars">${rows
    .map(
      (row) =>
        `<li><span class="bar-label">${esc(row.label)}</span><span class="bar-n">${fmt(row.count)}</span><span class="bar-track" aria-hidden="true"><span style="width:${Math.max(4, Math.round((row.count / top) * 100))}%"></span></span></li>`,
    )
    .join("")}</ul>`;
}

export const OCCASION_IMAGES = {
  birthday: "/celebrations.webp",
  "team-offsite": "/outings.webp",
  holiday: "/venue-room.webp",
  rehearsal: "/weddings.webp",
  shower: "/celebrations.webp",
  graduation: "/outings.webp",
  anniversary: "/dinner.webp",
  "private-dining": "/dinner.webp",
};

export function firstSentence(text = "") {
  const match = String(text).match(/^.*?[.!?](\s|$)/);
  return (match ? match[0] : text).trim();
}

// Mobile-only bar that keeps the party form one tap away; party.js hides it once the form is on screen.
export function stickyCta(title, sub = "Free · verified venues reply") {
  return `<div class="sticky-cta" id="sticky-cta"><div><strong>${esc(title)}</strong><span>${esc(sub)}</span></div><a class="btn" href="#post-party">Post your party — free</a></div>`;
}
