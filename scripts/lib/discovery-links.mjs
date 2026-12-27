import { METROS, esc, fmt, metroSlug } from "./format.mjs";
import { EDITORIAL_GUIDES } from "./guide-index.mjs";
import { chipLinks } from "./ui.mjs";

export function metroVenueCounts(listings = []) {
  const counts = new Map(METROS.map(([id]) => [id, 0]));
  for (const listing of listings) {
    if (counts.has(listing.metro)) counts.set(listing.metro, (counts.get(listing.metro) || 0) + 1);
  }
  return counts;
}

export function metroHubLinks(listings = [], { excludeId = "" } = {}) {
  const counts = metroVenueCounts(listings);
  return METROS.filter(([id]) => id !== excludeId).map(([id, label, slug]) => ({
    href: `/metros/${slug}`,
    label,
    count: counts.get(id) || 0,
  }));
}

export function planningGuides({ excludeSlug = "" } = {}) {
  return EDITORIAL_GUIDES.filter((guide) => guide.slug !== excludeSlug);
}

export function renderPlanningGuidesBlock({ excludeSlug = "", heading = "Planning guides" } = {}) {
  const guides = planningGuides({ excludeSlug });
  if (!guides.length) return "";
  return `<section class="plan-guides" aria-labelledby="plan-guides-h"><h2 id="plan-guides-h">${esc(heading)}</h2><ul class="plan-guide-list">${guides
    .map(
      (guide) =>
        `<li><a href="${esc(guide.path)}"><strong>${esc(guide.title)}</strong><span>${esc(guide.h1)}</span></a></li>`,
    )
    .join("")}</ul></section>`;
}

export function renderMetroHubChips(listings = [], { excludeId = "", heading = "Other metro areas" } = {}) {
  const links = metroHubLinks(listings, { excludeId });
  if (!links.length) return "";
  const headingId = excludeId ? "other-metros-h" : "metro-hubs-h";
  return `<section aria-labelledby="${headingId}"><h2 id="${headingId}">${esc(heading)}</h2>${chipLinks(links)}</section>`;
}

export function renderHomeMetroSection(listings = []) {
  const links = metroHubLinks(listings);
  return `<section class="home-sec wrap" id="metros" aria-labelledby="metro-title">
        <div class="sec-head">
          <div><p class="eyebrow">Metros</p><h2 id="metro-title">Browse by metro</h2></div>
          <a class="btn btn-line btn-sm" href="/venues">All venues</a>
        </div>
        <p class="sec-lede">Open a metro hub for city, occasion, and venue listings. Counts are the venues currently in the directory.</p>
        <ul class="city-grid">${links
          .map(
            (metro) =>
              `<li><a href="${esc(metro.href)}"><strong>${esc(metro.label)}</strong><span>${fmt(metro.count)} venues</span></a></li>`,
          )
          .join("")}</ul>
      </section>`;
}

export function renderHomeGuideLinks() {
  const items = [
    ...EDITORIAL_GUIDES.map((guide) => ({ href: guide.path, label: guide.title })),
    { href: "/pricing", label: "What venues publish as prices" },
  ];
  return `<ul class="chips guide-links">${items
    .map((item) => `<li><a href="${esc(item.href)}">${esc(item.label)}</a></li>`)
    .join("")}</ul>`;
}

export function metroPath(metroId) {
  return `/metros/${metroSlug(metroId)}`;
}

export function stripDuplicateGuideLinks(html) {
  return String(html || "").replace(/<li><a href="\/guides\/[^"]+">[\s\S]*?<\/a><\/li>/g, "");
}
