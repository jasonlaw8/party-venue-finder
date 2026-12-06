const METROS = {
  portland: "Portland",
  bay_area: "Bay Area",
  seattle: "Seattle",
  los_angeles: "Los Angeles",
  san_diego: "San Diego",
  sacramento: "Sacramento",
};
const CATEGORIES = {
  restaurant: "Restaurant",
  bar_pub: "Bar",
  brewery_taproom: "Brewery",
  winery_wine_bar: "Winery",
  distillery_cidery: "Distillery",
  cafe: "Cafe",
  event_space: "Event space",
  hotel_event_space: "Hotel event space",
  activity_bowling_arcade: "Bowling and arcade",
  activity_golf: "Golf",
  activity_axe_throwing: "Axe throwing",
  activity_escape_room: "Escape room",
  activity_other: "Activity",
};
const PAGE = 24;

function esc(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
}

function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function categoryLabel(id) {
  if (!id) return "";
  return CATEGORIES[id] || String(id).replaceAll("_", " ");
}

function catalogCapacity(row) {
  const published = [
    row.max_capacity_any,
    row.max_seated_capacity,
    row.max_standing_capacity,
  ].filter((n) => n != null);
  if (published.length) {
    return `Up to ${Math.max(...published).toLocaleString("en-US")} guests, as published by the venue.`;
  }
  if (row.listing_max_capacity != null) {
    return `A listing shows ${Number(row.listing_max_capacity).toLocaleString("en-US")} guests. Not verified by Party Venue Finder.`;
  }
  return "";
}

function apiCapacity(row) {
  if (row.capacity == null || row.capacity === "") return "";
  const n = Number(row.capacity).toLocaleString("en-US");
  if (row.capacity_source === "published")
    return `Up to ${n} guests, as published by the venue.`;
  if (row.capacity_source === "listing")
    return `A listing shows ${n} guests. Not verified by Party Venue Finder.`;
  if (row.capacity_source === "operator") return `Up to ${n} guests.`;
  return "";
}

function filtersFromUrl() {
  const params = new URLSearchParams(location.search);
  const offset = Number(params.get("offset") || 0);
  return {
    metro: params.get("metro") || "",
    city: params.get("city") || "",
    q: (params.get("q") || "").slice(0, 80),
    offset: Number.isInteger(offset) && offset > 0 ? offset : 0,
  };
}

function pageHref(filters, offset) {
  const params = new URLSearchParams();
  if (filters.metro) params.set("metro", filters.metro);
  if (filters.city) params.set("city", filters.city);
  if (filters.q) params.set("q", filters.q);
  if (offset) params.set("offset", String(offset));
  const query = params.toString();
  return query ? `/venues?${query}` : "/venues";
}

function card(row) {
  const kind = row.kind || "listing";
  const href =
    kind === "operator"
      ? `/workspace/directory/${encodeURIComponent(row.id)}`
      : `/venues/${encodeURIComponent(row.id)}`;
  const image = httpsUrl(row.image || row.image_url || "");
  const place = [row.city, row.neighborhood].filter(Boolean).join(" · ");
  const metro = METROS[row.metro] || "";
  const capacity = row.capacity_line || (row.kind ? apiCapacity(row) : catalogCapacity(row));
  const badge =
    row.claim_status === "approved" || kind === "operator"
      ? '<p class="badge verified">Verified</p>'
      : row.claim_status === "claimed"
        ? '<p class="badge">Claimed</p>'
        : '<p class="badge">Unclaimed</p>';
  return `<article class="venue-card">${
    image
      ? `<a href="${esc(href)}"><img src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"></a>`
      : ""
  }<h2><a href="${esc(href)}">${esc(row.name)}</a></h2><p>${esc(
    [place, metro].filter(Boolean).join(" · "),
  )}</p>${
    row.category ? `<p>${esc(categoryLabel(row.category))}</p>` : ""
  }${badge}${
    row.summary ? `<p>${esc(row.summary)}</p>` : ""
  }${capacity ? `<p>${esc(capacity)}</p>` : ""}</article>`;
}

function render(rows, total, filters) {
  const count = document.querySelector("#count");
  const results = document.querySelector("#results");
  const start = total ? filters.offset + 1 : 0;
  const end = Math.min(filters.offset + rows.length, total);
  count.textContent = total
    ? `Showing ${start.toLocaleString("en-US")}–${end.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} listings.`
    : "No listings match that metro, city, and search.";
  const pager = [];
  if (filters.offset > 0) {
    pager.push(
      `<a href="${esc(pageHref(filters, Math.max(0, filters.offset - PAGE)))}">Previous</a>`,
    );
  }
  if (filters.offset + PAGE < total) {
    pager.push(
      `<a href="${esc(pageHref(filters, filters.offset + PAGE))}">Next</a>`,
    );
  }
  results.innerHTML =
    `<div class="venue-grid">${rows.map(card).join("")}</div>` +
    (pager.length ? `<p class="pager">${pager.join(" ")}</p>` : "");
}

async function livePage(filters) {
  const params = new URLSearchParams();
  if (filters.metro) params.set("metro", filters.metro);
  if (filters.city) params.set("city", filters.city);
  if (filters.q) params.set("q", filters.q);
  params.set("offset", String(filters.offset));
  params.set("limit", String(PAGE));
  const response = await fetch(`/api/v1/listings?${params}`);
  if (!response.ok) return null;
  const data = await response.json();
  if (!data || typeof data.total !== "number" || !Array.isArray(data.listings))
    return null;
  const unfiltered = !filters.metro && !filters.city && !filters.q && !filters.offset;
  if (data.total === 0 && unfiltered) return null;
  return data;
}

function fillCities(catalog, metro, selected) {
  const city = document.querySelector("#city");
  const names = [
    ...new Set(
      catalog
        .filter((row) => !metro || row.metro === metro)
        .map((row) => row.city),
    ),
  ].sort((a, b) => a.localeCompare(b));
  city.innerHTML =
    '<option value="">All cities</option>' +
    names
      .map(
        (name) =>
          `<option value="${esc(name)}"${name === selected ? " selected" : ""}>${esc(name)}</option>`,
      )
      .join("");
}

async function main() {
  const filters = filtersFromUrl();
  const form = document.querySelector("#filters");
  form.metro.value = Object.hasOwn(METROS, filters.metro) ? filters.metro : "";
  form.q.value = filters.q;
  let catalog = [];
  try {
    catalog = await fetch("/venues/catalog.json").then((response) => {
      if (!response.ok) throw new Error("missing catalog");
      return response.json();
    });
  } catch {
    document.querySelector("#results").textContent =
      "The venue list could not be loaded.";
    return;
  }
  fillCities(catalog, form.metro.value, filters.city);
  form.metro.addEventListener("change", () => fillCities(catalog, form.metro.value, ""));
  try {
    const live = await livePage(filters);
    if (live) {
      render(live.listings, live.total, filters);
      return;
    }
  } catch {
    /* The database listing API is optional until the migration is applied. */
  }
  const query = filters.q.toLowerCase();
  const matched = catalog.filter((row) => {
    if (filters.metro && row.metro !== filters.metro) return false;
    if (filters.city && row.city.toLowerCase() !== filters.city.toLowerCase())
      return false;
    if (!query) return true;
    const tags = (row.occasion_tags || []).join(" ").replaceAll("_", " ");
    const category = `${row.category || ""} ${categoryLabel(row.category)}`.replaceAll("_", " ");
    return `${row.name} ${row.city} ${row.neighborhood} ${category} ${tags}`
      .toLowerCase()
      .includes(query);
  });
  render(matched.slice(filters.offset, filters.offset + PAGE), matched.length, filters);
}

main();
