export const SITE = "https://partyvenuefinder.com";

export const METROS = [
  ["portland", "Portland", "portland"],
  ["bay_area", "Bay Area", "bay-area"],
  ["seattle", "Seattle", "seattle"],
  ["los_angeles", "Los Angeles", "los-angeles"],
  ["san_diego", "San Diego", "san-diego"],
  ["sacramento", "Sacramento", "sacramento"],
];

const METRO_LABEL = new Map(METROS.map(([id, label]) => [id, label]));
const METRO_SLUG = new Map(METROS.map(([id, , slug]) => [id, slug]));

export const CATEGORIES = {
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

export function metroLabel(id) {
  return METRO_LABEL.get(id) || id;
}

export function metroSlug(id) {
  return METRO_SLUG.get(id) || id;
}

export function categoryLabel(id) {
  if (!id) return "";
  return CATEGORIES[id] || id.replaceAll("_", " ");
}

export function esc(value) {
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

export function fmt(n) {
  return Number(n).toLocaleString("en-US");
}

export function safeUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    if (url.username || url.password) return "";
    return url.href;
  } catch {
    return "";
  }
}

export function safeEmail(value) {
  if (!value) return "";
  return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value)
    ? value
    : "";
}

export function telHref(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10) return `tel:+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `tel:+${digits}`;
  return "";
}

export function cardCapacity(listing) {
  const published = [
    listing.max_capacity_any,
    listing.max_seated_capacity,
    listing.max_standing_capacity,
  ].filter((n) => n != null);
  if (published.length) {
    return `Up to ${fmt(Math.max(...published))} guests, as published by the venue.`;
  }
  if (listing.listing_max_capacity != null) {
    return `A listing shows ${fmt(listing.listing_max_capacity)} guests. Not verified by Party Venue Finder.`;
  }
  return "";
}

export function capacityParagraphs(listing) {
  const parts = [];
  if (listing.max_seated_capacity != null)
    parts.push(`Seated ${fmt(listing.max_seated_capacity)}`);
  if (listing.max_standing_capacity != null)
    parts.push(`Standing ${fmt(listing.max_standing_capacity)}`);
  if (listing.max_capacity_any != null)
    parts.push(`Largest figure published by the venue: ${fmt(listing.max_capacity_any)}`);
  const out = [];
  if (parts.length) {
    out.push(
      `${parts.join(". ")}. As published by the venue, checked ${listing.date_checked}.`,
    );
  }
  if (listing.listing_max_capacity != null) {
    out.push(
      `A third-party listing shows ${fmt(listing.listing_max_capacity)} guests. Party Venue Finder has not verified that number.`,
    );
  }
  return out;
}

export function pageTitle(listing) {
  return `${listing.name} in ${listing.city} | Party Venue Finder`;
}

export function metaDescription(listing) {
  const place = [listing.neighborhood, listing.city, listing.region_code]
    .filter(Boolean)
    .join(", ");
  const text = `${listing.name} in ${place}. Unclaimed event venue listing. Details are as published by the venue, checked ${listing.date_checked}. Party Venue Finder has not verified availability or prices.`;
  return text.length <= 200
    ? text
    : text.slice(0, 199).replace(/\s+\S*$/, "") + "…";
}

export function jsonLd(listing, images) {
  const canonical = `${SITE}/venues/${listing.id}`;
  const httpsImages = images
    .map((image) => safeUrl(image.image_url))
    .filter((url) => url.startsWith("https://"))
    .slice(0, 4);
  const data = {
    "@context": "https://schema.org",
    "@type": ["EventVenue", "LocalBusiness"],
    "@id": canonical,
    name: listing.name,
    url: canonical,
    description: listing.summary || metaDescription(listing),
  };
  const address = {
    "@type": "PostalAddress",
    addressLocality: listing.city,
    addressRegion: listing.region_code,
    addressCountry: "US",
  };
  if (listing.address_line1) address.streetAddress = listing.address_line1;
  if (listing.postal_code) address.postalCode = listing.postal_code;
  data.address = address;
  if (listing.lat && listing.lng) {
    data.geo = {
      "@type": "GeoCoordinates",
      latitude: listing.lat,
      longitude: listing.lng,
    };
  }
  if (listing.phone) data.telephone = listing.phone;
  if (httpsImages.length) data.image = httpsImages;
  const website = safeUrl(listing.website_url);
  if (website) data.sameAs = [website];
  return JSON.stringify(data)
    .replaceAll("<", "\\u003c")
    .replaceAll("latitude", "latitude")
    .replace(
      /"latitude":"(-?\d+(?:\.\d+)?)"/,
      '"latitude":$1',
    )
    .replace(
      /"longitude":"(-?\d+(?:\.\d+)?)"/,
      '"longitude":$1',
    );
}
