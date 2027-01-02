import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { analyticsHostAllowed, posthogConfig, renderAnalyticsJs } from "./lib/analytics.mjs";
import {
  cleanAccessibilityNotes,
  cleanPricingText,
  isCompetitorUrl,
  isNonEventContactUrl,
  isFilteredRoomName,
  isLogoImage,
  isCateringCapacityEvidence,
  isFalseCapacityEvidence,
  capacityFollowedByNonGuestUnit,
  isMachineMadeCapacityEvidence,
  isNonVenueCapacityEvidence,
  isUnprovenYearCapacity,
  hasRealCapacityWording,
  isPriceOrParkingLine,
  publicSpaces,
  stripCompetitorBooking,
  phoneAreaCode,
  isMachineMadeAreaCodeEvidence,
  shouldClearAreaCodeCapacity,
  shouldClearListingAreaCodeCapacity,
  venueWordingSupportsCapacity,
  CAPACITY_ORDER_VENUE_ALLOWLIST,
  CAPACITY_ORDER_SPACE_ALLOWLIST,
} from "./lib/clean.mjs";
import { PRODUCTION_SYNC_LISTING_FIELDS, PRODUCTION_SYNC_LISTING_IDS } from "./lib/production-sync.mjs";
import {
  findDuplicateListingWarnings,
  findSharedImageProblems,
  HIDDEN_LISTING_IDS,
} from "./lib/seed-guards.mjs";
import {
  applyStoredLastmods,
  collectExistingPageHashes,
  loadLastmodState,
  LASTMOD_REVISION,
  LASTMOD_TIME_ZONE,
  pathFromLoc,
  refreshLastmodState,
} from "./lib/lastmod.mjs";
import {
  buildCityIndex,
  exampleBlockedSpaceIds,
  roomNameMatchesSiblingListing,
  roomNameNamesDifferentPlace,
  wrongCityWarnings,
} from "./lib/wrong-city.mjs";
import { emailDomainMatchesSite } from "./lib/domain-match.mjs";
import { cardCapacity, jsonLd, METROS } from "./lib/format.mjs";
import {
  metroCityLinks,
  renderCityHub,
  renderFactHub,
  renderForVenuesPage,
  renderLandingPage,
  renderLlms,
  renderPricingPage,
  renderEditorialGuide,
  renderGuidesIndex,
  EDITORIAL_GUIDES,
} from "./lib/growth-html.mjs";
import { catalogRecord, renderMetroPage, renderVenuePage } from "./lib/html.mjs";
import {
  cityHubs,
  indexLandings,
  mergeCityHubs,
  MIN_VENUES,
  PARTY_OPTIONS,
  selectLandings,
} from "./lib/landings.mjs";
import { seatedStandingStats, twentyGuestRoomStats } from "./lib/editorial.mjs";
import { roomsForTwentyStats } from "./lib/rooms-for-twenty.mjs";
import {
  classifiedPrices,
  extractTypedPrices,
  hasTypedPrice,
  summarizeTyped,
  venuePriceLines,
} from "./lib/prices.mjs";
import { mentionsUnclaimed, publicCopyViolation } from "./lib/public-guard.mjs";
import {
  buildSitemaps,
  classifyHubs,
  collectSitemapEntries,
  TEMPLATE_LASTMOD,
  prepareVenueContext,
  selectCapacityHubs,
  selectCategoryHubs,
  TITLE_SUFFIX,
  brandTitle,
  endsWithAbbreviation,
  fitCompleteDescription,
  shortenListFromItems,
  splitSentences,
} from "./lib/seo.mjs";
import { groupBy, loadSeed } from "./lib/model.mjs";
import {
  birthdayCostStats,
  defaultPackagesPath,
  loadBirthdayPackages,
  packagesByVenue,
} from "./lib/birthday-packages.mjs";
import {
  defaultHourlyRatesPath,
  hourlyCostStats,
  loadHourlyRates,
  ratesByVenue,
} from "./lib/hourly-rates.mjs";
import {
  defaultOutsideFoodRulesPath,
  loadOutsideFoodRules,
  outsideFoodStats,
  rulesByVenue,
} from "./lib/outside-food-rules.mjs";
import {
  defaultAllowlistPath,
  isRichVenue,
  loadImpressionAllowlist,
  orderIndexableFirst,
  richVenueIdSet,
} from "./lib/rich-venue.mjs";
import { parseCsv } from "./lib/csv.mjs";
import { renderApplyDoc, renderSeedFiles } from "./lib/sql.mjs";

const root = path.resolve(import.meta.dirname, "..");
const failed = [];
function check(name, ok) {
  if (!ok) failed.push(name);
  else console.log("ok", name);
}

const seed = loadSeed(path.join(root, "data/seed"));
const packageLoad = loadBirthdayPackages(defaultPackagesPath(root), {
  listingIds: seed.listings.map((row) => row.id),
});
const packagesById = packagesByVenue(packageLoad.packages);
const rateLoad = loadHourlyRates(defaultHourlyRatesPath(root), {
  listingIds: seed.listings.map((row) => row.id),
});
const ratesById = ratesByVenue(rateLoad.rates);
const ruleLoad = loadOutsideFoodRules(defaultOutsideFoodRulesPath(root), {
  listingIds: seed.listings.map((row) => row.id),
});
const rulesById = rulesByVenue(ruleLoad.rules);
check("10821 venues", seed.listings.length === 10821);
check(
  "birthday packages load for known venues",
  packageLoad.packages.length === 457 &&
    packageLoad.dropped.length === 0 &&
    packageLoad.packages.every((row) => seed.listings.some((listing) => listing.id === row.venue_id)),
);
check(
  "hourly rates load for known venues",
  rateLoad.rates.length === 788 &&
    rateLoad.dropped.length === 0 &&
    rateLoad.rates.every((row) => seed.listings.some((listing) => listing.id === row.venue_id)),
);
check(
  "outside food rules load for known venues",
  ruleLoad.rules.length === 2192 &&
    ruleLoad.dropped.length === 0 &&
    ruleLoad.rules.every((row) => seed.listings.some((listing) => listing.id === row.venue_id)),
);
check("16384 spaces", seed.spaces.length === 16384);
check(
  "logo images removed",
  seed.images.length === 19015 && seed.images.every((row) => !isLogoImage(row.image_url)),
);
check("images are https", seed.images.every((row) => row.image_url.startsWith("https://")));
check(
  "no Google API keys or Google Maps images in seed",
  seed.images.every(
    (row) =>
      !/AIza[0-9A-Za-z_-]{35}/.test(`${row.image_url} ${row.source_page_url}`) &&
      !/^https?:\/\/maps\.googleapis\.com\//i.test(row.image_url),
  ),
);
check(
  "no Mapbox tokens or map tile images in seed",
  seed.images.every(
    (row) =>
      !/\b(?:pk|sk)\.eyJ/.test(`${row.image_url} ${row.source_page_url}`) &&
      !/^https?:\/\/(?:maps\.octane\.site|api\.mapbox\.com)\//i.test(row.image_url),
  ),
);
check(
  "no AWS credentials in seed images",
  seed.images.every(
    (row) =>
      !/(?:AKIA|ASIA)[0-9A-Z]{16}/.test(`${row.image_url} ${row.source_page_url}`) &&
      !/X-Amz-Credential=/i.test(`${row.image_url} ${row.source_page_url}`),
  ),
);
check("9572 organizations", seed.organizations.length === 9572);
check("30717 sources", seed.sources.length === 30717);
check(
  "missing websites included",
  seed.listings.filter((row) => row.website_url == null).length >= 25,
);
check(
  "http websites included",
    seed.listings.filter((row) => row.website_url?.startsWith("http://")).length === 148,
);
check(
  "missing capacity included",
  seed.listings.filter(
    (row) =>
      row.max_seated_capacity == null &&
      row.max_standing_capacity == null &&
      row.max_capacity_any == null &&
      row.listing_max_capacity == null,
  ).length === 2131,
);
const bigAls = seed.listings.find((row) => row.id === "pdx-0001");
const hilo = seed.listings.find((row) => row.id === "pdx-0433");
check("quoted venue name", hilo?.name === "Hi-Lo Hotel, Autograph Collection");
check("Big Al's name", bigAls?.name === "Big Al's");
const moon = seed.listings.find((row) => row.id === "pdx-0266");
check("brewery typo", moon?.name === "13th Moon Brouwerij");
check("double-space name", seed.listings.find((row) => row.id === "sfo-0732")?.name === "House of Web3");
check("sammy ampersand", seed.listings.find((row) => row.id === "san-0047")?.name === "Sammy's Restaurant & Bar - Chula Vista");
check(
  "no competitor events pages",
  seed.listings.every((row) => !/eventective\.com|honeybook\.com/i.test(row.events_page_url || "")),
);
check(
  "no competitor inquiry pages",
  seed.listings.every((row) => !/eventective\.com|honeybook\.com/i.test(row.inquiry_url || "")),
);
check(
  "non-event inquiry and events urls are dropped",
  [
    "https://www.thegarland.com/donation-request",
    "https://orlandoshakes.org/visit-us/ticket-donation-requests/",
    "https://www.cognitoforms.com/LandrysInc1/PRIVACYRIGHTSREQUEST",
    "https://www.sofitel-los-angeles.com/data-subject-request-form/",
    "https://example.com/prayer-request/",
    "https://www.invitedclubs.com/clubs/the-hills-country-club/membership-inquiry/",
    "https://thepershing.com/membership/",
    "https://www.hammondshousemuseum.org/press-inquiry-2",
    "https://example.com/media-inquiries",
    "https://www.austintexas.gov/services/submit-public-information-request",
    "https://www.maplevalleywa.gov/government/public_records_request/index.php",
    "https://baysiderestaurant.com/receipt-request/",
    "https://goldenvalleybrewery.com/keg-requests/",
    "https://example.com/careers",
    "https://example.com/contactemployment",
    "https://example.com/jobs/contact-us/",
    "https://example.com/newsletter",
    "https://example.com/subscribe-3/",
    "https://example.com/e-club",
    "https://example.com/franchise-contact-form",
    "https://example.com/cdn-cgi/l/email-protection",
    "https://www.eventbrite.com/e/parent-cafe-all-caregivers-welcome-tickets-2001894043975",
    "https://linktr.ee/blog/classy-strong-confident-woman-quotes",
    "https://www.goldengateparkgolf.com/tee-times/",
    "https://tildenparkgc.com/book-a-tee-time/",
    "https://www.jcgolf.com/san-diego-tee-times/san-marcos-ca-golf-courses",
    "https://www.sameday.tv/cart",
    "https://www.playcrystalsprings.com/404",
    "https://www.troonnorthgolf.com/category/uncategorized/",
  ].every((url) => isNonEventContactUrl(url)) &&
    [
      "https://fiveirongolf.com/events-inquiry/?location_id=32435&franchise=3666",
      "https://joinworkhorse.com/membership/conference-room-rental/",
      "https://donatellotampa.com/banquet-room-and-menu/",
      "https://studio250.net/press-event-space-nyc",
      "https://www.spassoitaliangrill.com/media-banquet-menus",
      "https://www.mccormickandschmicks.com/private-events/",
      "https://keg.social/contact",
      "https://www.mos.org/events/private-events?form=donate",
      "https://example.com/calendar",
      "https://example.com/events",
      "https://example.com/menu",
      "https://example.com/blog",
      "https://example.com/blog/private-dining",
      "https://www.eventbrite.com/o/venue-org-123",
      "https://linktr.ee/venuehandle",
      "https://example.com/shopping-cart-policy",
      "https://example.com/category/events",
    ].every((url) => !isNonEventContactUrl(url)) &&
    seed.listings.every(
      (row) => !isNonEventContactUrl(row.inquiry_url) && !isNonEventContactUrl(row.events_page_url),
    ),
);
check(
  "no eventective in venue urls",
  seed.listings.every(
    (row) =>
      !/eventective/i.test(
        [row.website_url, row.inquiry_url, row.events_page_url].filter(Boolean).join(" "),
      ),
  ),
);
check(
  "eventective tracking stripped",
  seed.listings.find((row) => row.id === "lax-0160")?.website_url ===
    "https://events.social.restaurant/socialite" &&
    seed.listings.find((row) => row.id === "lax-1280")?.website_url ===
      "https://wearedarkroom.com/private-events" &&
    seed.listings.find((row) => row.id === "sfo-0386")?.website_url === "https://stakspace.com/",
);

const files = renderSeedFiles(seed);
const doc = renderApplyDoc(files, {
  venues: seed.listings.length,
  spaces: seed.spaces.length,
  images: seed.images.length,
  nullWebsites: seed.listings.filter((row) => !row.website_url).length,
  httpWebsites: seed.listings.filter((row) => row.website_url?.startsWith("http://")).length,
  organizations: seed.organizations.length,
  sources: seed.sources.length,
  missingCapacity: seed.listings.filter(
    (row) =>
      row.max_seated_capacity == null &&
      row.max_standing_capacity == null &&
      row.max_capacity_any == null &&
      row.listing_max_capacity == null,
  ).length,
});
check(
  "chunk size",
  files.every((file) => Buffer.byteLength(file.body) < 500 * 1024),
);
check(
  "on conflict",
  files.every((file) => file.name.startsWith("99_") || /on conflict \(/i.test(file.body)),
);
for (const file of files) {
  if (!file.name.startsWith("01_")) continue;
  const update = file.body.split(/on conflict \(id\) do update set/i)[1] || "";
  if (/claim_status/.test(update) || /suppressed_at/.test(update) || /claimed_venue_id/.test(update))
    failed.push(`listing update preserves claim state: ${file.name}`);
}
check(
  "listing updates skip claim state",
  !failed.some((item) => item.startsWith("listing update")),
);
const seedDir = path.join(root, "supabase/seed");
for (const file of files) {
  const disk = path.join(seedDir, file.name);
  if (!fs.existsSync(disk) || fs.readFileSync(disk, "utf8") !== file.body)
    failed.push(`stale ${file.name}`);
}
check("committed SQL matches generator", !failed.some((item) => item.startsWith("stale")));
check(
  "order.txt",
  fs.readFileSync(path.join(seedDir, "order.txt"), "utf8") === doc.order + "\n",
);
check(
  "apply doc counts",
  fs.readFileSync(path.join(seedDir, "APPLY.md"), "utf8").includes(
    `${seed.listings.length.toLocaleString("en-US")} venues, ${seed.spaces.length.toLocaleString("en-US")} spaces, ${seed.images.length.toLocaleString("en-US")} images`,
  ),
);

const migration = fs.readFileSync(
  path.join(root, "supabase/migrations/20261206153000_public_listings.sql"),
  "utf8",
);
const matches = fs.readFileSync(
  path.join(root, "supabase/migrations/202612060003_test_isolation.sql"),
  "utf8",
);
check("matching still requires approved", matches.includes("v.state='approved'"));
check("new migration does not replace matches", !/function pvf\.matches/.test(migration));
check("directory includes unclaimed listings", migration.includes("from pvf.listings l"));
check("directory still includes approved venues", migration.includes("v.state = 'approved'"));

const home = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const app = fs.readFileSync(path.join(root, "public/workspace/app.js"), "utf8");
check(
  "homepage names the metros",
  home.includes("Sacramento") &&
    home.includes("New York City") &&
    home.includes("Chicago") &&
    home.includes("Austin") &&
    home.includes("Miami") &&
    home.includes("Dallas–Fort Worth") &&
    home.includes("Denver") &&
    home.includes("Nashville") &&
    home.includes("Boston") &&
    home.includes("Atlanta") &&
    home.includes("Phoenix") &&
    home.includes("Washington, DC") &&
    home.includes("Philadelphia") &&
    home.includes("Houston") &&
    home.includes("Las Vegas") &&
    home.includes("New Orleans") &&
    home.includes("Minneapolis–St. Paul") &&
    home.includes("Charlotte") &&
    home.includes("Tampa") &&
    home.includes("Orlando") &&
    home.includes("San Antonio") &&
    !home.includes("Portland, Oregon pilot"),
);
check(
  "homepage links city and occasion hubs",
  home.includes('href="/guides/seated-vs-standing-capacity"') &&
    home.includes('href="/guides/private-room-for-20-guests"') &&
    home.includes('href="/guides/private-dining-room-for-20-guests"') &&
    home.includes('href="/cities/san-francisco"') &&
    home.includes('href="/cities/new-york"') &&
    home.includes('href="/cities/chicago"') &&
    home.includes('href="/cities/austin"') &&
    home.includes('href="/cities/miami"') &&
    home.includes('href="/cities/dallas"') &&
    home.includes('href="/cities/denver"') &&
    home.includes('href="/cities/nashville"') &&
    home.includes('href="/cities/boston"') &&
    home.includes('href="/cities/atlanta"') &&
    home.includes('href="/cities/phoenix"') &&
    home.includes('href="/cities/scottsdale"') &&
    home.includes('href="/cities/washington"') &&
    home.includes('href="/cities/philadelphia"') &&
    home.includes('href="/cities/houston"') &&
    home.includes('href="/cities/las-vegas"') &&
    home.includes('href="/cities/new-orleans"') &&
    home.includes('href="/cities/minneapolis"') &&
    home.includes('href="/cities/saint-paul"') &&
    home.includes('href="/cities/charlotte"') &&
    home.includes('href="/cities/tampa"') &&
    home.includes('href="/cities/orlando"') &&
    home.includes('href="/cities/san-antonio"') &&
    home.includes('href="/cities/manhattan-beach"') &&
    home.includes('href="/event-spaces/manhattan-beach"') &&
    home.includes('href="/baby-bridal-shower-venues/san-jose"') &&
    home.includes('href="/restaurant-private-rooms/los-altos"') &&
    home.includes('href="/birthday-party-venues/oakland"') &&
    home.includes('href="/cities"') &&
    home.includes('href="/occasions"') &&
    home.includes('href="/guides"'),
);
check("old empty state is gone", !app.includes("No verified venues are listed yet"));
check("briefs stay with verified venues", app.includes("Only verified venues are contacted"));

const images = groupBy(seed.images, "listing_id");
const amfRocklin = images.get("sac-0091") || [];
check(
  "bowlero credit",
  amfRocklin.length > 0 && amfRocklin.every((row) => row.source_page_url.includes("amf.com")),
);
const spaces = groupBy(seed.spaces, "listing_id");
const sources = groupBy(seed.sources, "listing_id");
const page = renderVenuePage(
  bigAls,
  spaces.get("pdx-0001") || [],
  images.get("pdx-0001") || [],
  sources.get("pdx-0001") || [],
);
check(
  "claim link",
  page.includes("Claim this listing — free") &&
    page.includes("Post your party — free") &&
    page.includes('id="claim-form"') &&
    !page.includes("Booking tools") &&
    !/unclaimed/i.test(page) &&
    !page.includes("Claimed listing"),
);
check("removal option", page.includes("Request removal") && page.includes("report a problem"));
check(
  "pricing attribution",
  !page.includes("<h2>Pricing</h2>") && !page.includes("Published amount") && !page.includes("Published amounts"),
);
const photoListing = seed.listings.find((row) => row.id === "pdx-0002");
const photoPage = renderVenuePage(
  photoListing,
  spaces.get("pdx-0002") || [],
  images.get("pdx-0002") || [],
  sources.get("pdx-0002") || [],
);
check("photo credit", photoPage.includes("Credit: view on the venue’s page"));
check("canonical", page.includes('rel="canonical" href="https://partyvenuefinder.com/venues/pdx-0001"'));
check("no aggregate rating", !page.includes("aggregateRating") && !page.includes("reviewCount"));
const ld = JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
const venueLd = (ld["@graph"] || [ld]).find((node) =>
  [].concat(node["@type"] || []).includes("EventVenue"),
);
check(
  "json-ld types",
  venueLd &&
    venueLd["@type"].includes("EventVenue") &&
    venueLd["@type"].includes("LocalBusiness") &&
    venueLd["@type"].includes("Place"),
);
check("json-ld has no rating", venueLd?.aggregateRating == null && venueLd?.review == null);
check(
  "venue breadcrumbs",
  (ld["@graph"] || []).some((node) => node["@type"] === "BreadcrumbList"),
);
check("osm credit", page.includes("OpenStreetMap"));
const noSite = seed.listings.find((row) => row.website_url == null);
const noSitePage = renderVenuePage(noSite, [], [], []);
check("no invented website", !noSitePage.includes("Official website"));
const sameLinkListing = seed.listings.find(
  (row) =>
    row.inquiry_url &&
    row.events_page_url &&
    row.inquiry_url.replace(/\/+$/, "") === row.events_page_url.replace(/\/+$/, ""),
);
const sameLinkPage = sameLinkListing
  ? renderVenuePage(sameLinkListing, [], [], [])
  : "";
check(
  "matching inquiry and events urls render once",
  Boolean(sameLinkListing) &&
    sameLinkPage.includes("Inquiry form") &&
    !sameLinkPage.includes("Events page") &&
    sameLinkPage.split(sameLinkListing.inquiry_url).length === 2,
);
const noFormListing = seed.listings.find(
  (row) => !row.inquiry_url && !row.events_page_url && row.website_url && row.phone,
);
const noFormPage = noFormListing ? renderVenuePage(noFormListing, [], [], []) : "";
check(
  "pages without inquiry or events still show website and phone",
  Boolean(noFormListing) &&
    noFormPage.includes("Official website") &&
    noFormPage.includes(noFormListing.phone) &&
    !noFormPage.includes("Inquiry form") &&
    !noFormPage.includes("Events page"),
);
check(
  "favicon files are present",
  fs.existsSync(path.join(root, "public/favicon.ico")) &&
    fs.existsSync(path.join(root, "public/apple-touch-icon.png")) &&
    fs.readFileSync(path.join(root, "public/index.html"), "utf8").includes('href="/favicon.ico"') &&
    fs.readFileSync(path.join(root, "public/index.html"), "utf8").includes('href="/apple-touch-icon.png"'),
);
const noFacts = seed.listings.find(
  (row) =>
    row.max_capacity_any == null &&
    row.max_seated_capacity == null &&
    row.max_standing_capacity == null &&
    row.listing_max_capacity == null &&
    row.published_pricing_text == null,
);
const barePage = renderVenuePage(noFacts, [], [], []);
check("no invented capacity", !barePage.includes("<h2>Capacity</h2>"));
check("no invented price", !barePage.includes("<h2>Pricing</h2>"));
const httpVenue = seed.listings.find((row) => row.website_url?.startsWith("http://"));
const httpPage = renderVenuePage(httpVenue, [], [], []);
check("http website kept", httpPage.includes(httpVenue.website_url));
check("card capacity helper", !cardCapacity(bigAls).includes("listing") && !cardCapacity(bigAls).includes("Not verified"));
check("json ld helper", !jsonLd(bigAls, []).includes("aggregateRating"));

const robots = fs.readFileSync(path.join(root, "public/robots.txt"), "utf8");
check("robots allow AI crawlers", robots.includes("User-agent: GPTBot") && robots.includes("Allow: /"));
check(
  "robots disallow private paths for Googlebot",
  robots.includes("User-agent: Googlebot") &&
    /User-agent: Googlebot[\s\S]*?Disallow: \/workspace[\s\S]*?Disallow: \/api\//.test(robots),
);
const vercel = fs.readFileSync(path.join(root, "vercel.json"), "utf8");
check("vercel builds pages", vercel.includes("node scripts/build-public-pages.mjs"));
const directoryPage = fs.readFileSync(path.join(root, "public/venues/index.html"), "utf8");
const llms = fs.readFileSync(path.join(root, "public/llms.txt"), "utf8");
check("home json-ld", home.includes('"@type": "Organization"') && home.includes('"@type": "WebSite"') && !home.includes("aggregateRating"));
check("directory json-ld", directoryPage.includes("BreadcrumbList") && directoryPage.includes("ItemList") && !directoryPage.includes("aggregateRating"));
check(
  "llms.txt",
  llms.includes("rehearsal dinner") &&
    llms.includes("do not receive organizer briefs") &&
    llms.includes("hello@partyvenuefinder.com") &&
    llms.includes("10,821") &&
    llms.includes("/guides/kids-birthday-party-venue-cost") &&
    llms.includes("/guides/event-space-hourly-rental-cost") &&
    llms.includes("/guides/party-venues-that-allow-outside-food") &&
    llms.includes("/metros/washington-dc") &&
    llms.includes("/metros/new-orleans") &&
    llms.includes("/metros/minneapolis") &&
    llms.includes("/metros/charlotte") &&
    llms.includes("/metros/tampa") &&
    llms.includes("/metros/orlando") &&
    llms.includes("/metros/san-antonio") &&
    llms.includes("/guides/seated-vs-standing-capacity") &&
    llms.includes("/guides/private-room-for-20-guests") &&
    llms.includes("/guides/private-dining-room-for-20-guests") &&
    llms.includes("How posting works"),
);
const pages = selectLandings(seed.listings);
const landingIndex = indexLandings(pages);
const capacityHubs = selectCapacityHubs(seed.listings);
const categoryHubs = selectCategoryHubs(seed.listings);
const allowlist = loadImpressionAllowlist(defaultAllowlistPath(root));
const richIds = richVenueIdSet(seed.listings, (id) => ({
  spaces: spaces.get(id) || [],
  images: images.get(id) || [],
  packages: packagesById.get(id) || [],
  hourlyRates: ratesById.get(id) || [],
  outsideFoodRules: rulesById.get(id) || [],
}));
const venueIndex = prepareVenueContext(
  seed.listings,
  new Map([...spaces].map(([id, rows]) => [id, publicSpaces(rows).length])),
  new Map([...images].map(([id, rows]) => [id, rows.length])),
  [],
  new Set(),
  spaces,
  { richIds, allowlistVenueIds: allowlist.venueIds },
);
for (const listing of seed.listings) {
  listing.indexable = venueIndex.indexableIds.has(listing.id);
}
const hubs = mergeCityHubs(cityHubs(pages), [...capacityHubs, ...categoryHubs]);
const redirectDestinations = (JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8")).redirects || [])
  .map((row) => row.destination)
  .filter((dest) => dest && !/^\/venues\/[a-z]{3}-\d{4}$/.test(dest));
const noindexHubs = classifyHubs(pages, capacityHubs, categoryHubs, {
  indexableVenueIds: venueIndex.indexableIds,
  allowlistPaths: allowlist.pathSet,
  keepIndexablePaths: redirectDestinations,
  cityHubs: hubs,
  listings: seed.listings,
});
for (const page of [...pages, ...capacityHubs, ...categoryHubs]) {
  page.indexable = !noindexHubs.has(page.path);
  page.venues = orderIndexableFirst(page.venues, (venue) => venueIndex.indexableIds.has(venue.id));
}
for (const hub of hubs) {
  hub.indexable = !noindexHubs.has(`/cities/${hub.slug}`);
}
check(
  "minimum venue threshold",
  pages.length > 0 && pages.every((item) => item.venues.length >= MIN_VENUES),
);
check(
  "thin holiday page omitted",
  !pages.some(
    (item) => item.city.name === "Walnut Creek" && item.occasion.id === "holiday",
  ),
);
check(
  "oakland birthday guide",
  pages.some(
    (item) => item.path === "/birthday-party-venues/oakland" && item.venues.length >= 6,
  ),
);
const thin = Array.from({ length: 5 }, (_, index) => ({
  id: `pdx-${String(index + 1).padStart(4, "0")}`,
  metro: "portland",
  city: "Testville",
  neighborhood: "Core",
  category: "event_space",
  occasion_tags: ["birthday"],
  name: `Test Place ${index}`,
  max_capacity_any: 20,
  max_seated_capacity: null,
  max_standing_capacity: null,
  listing_max_capacity: null,
  published_pricing_text: "",
  events_page_url: "",
}));
check("five venues stay unpublished", selectLandings(thin).length === 0);
check("six venues publish", selectLandings([...thin, { ...thin[0], id: "pdx-0006", name: "Test Place 6" }]).length === 1);
let landingLdFailures = 0;
for (const item of pages) {
  const html = renderLandingPage(item, landingIndex, { pages, capacityHubs, categoryHubs });
  const raw = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!raw) {
    landingLdFailures++;
    continue;
  }
  let data;
  try {
    data = JSON.parse(raw[1]);
  } catch {
    landingLdFailures++;
    continue;
  }
  const graph = data["@graph"] || [];
  const types = new Set(graph.map((node) => node["@type"]));
  const faq = graph.find((node) => node["@type"] === "FAQPage");
  const list = graph.find((node) => node["@type"] === "ItemList");
  const crumbs = graph.find((node) => node["@type"] === "BreadcrumbList");
  const faqCount = faq?.mainEntity?.length || 0;
  if (
    !types.has("ItemList") ||
    !types.has("FAQPage") ||
    !types.has("BreadcrumbList") ||
    faqCount < 4 ||
    faqCount > 12 ||
    faq.mainEntity.some((question) => !question.name || !question.acceptedAnswer?.text) ||
    list?.numberOfItems !== item.venues.length ||
    list.numberOfItems < MIN_VENUES ||
    list.itemListElement.length !== item.venues.length ||
    list.itemListElement.some((entry) => !String(entry.url || "").startsWith("https://partyvenuefinder.com/venues/")) ||
    !crumbs?.itemListElement?.length ||
    !html.includes(`rel="canonical" href="https://partyvenuefinder.com${item.path}"`) ||
    !html.includes(`<h1>`) ||
    !html.includes("Free for venues and organizers during launch") ||
    !html.includes('id="party-post"') ||
    !html.includes("Post your party — free") ||
    !html.includes(`data-page="occasion_city"`) ||
    html.includes("aggregateRating")
  )
    landingLdFailures++;
}
check("landing json-ld", landingLdFailures === 0);
if (landingLdFailures) console.error("landing json-ld failures", landingLdFailures);
check(
  "competitor-labelled pricing segments are dropped",
  cleanPricingText("Eventective listing: Room Rental $500 || Food and beverage minimum $1,000") ===
    "Food and beverage minimum $1,000" &&
    cleanPricingText("Eventective listing shows Room fee $400") === "" &&
    seed.listings.every((row) => !/eventective listing/i.test(row.published_pricing_text || "")),
);
check(
  "eventective spaces stay out of public room lists",
  publicSpaces(seed.spaces).every((space) => space.source_type !== "eventective_listing"),
);
check(
  "typed prices keep explicit units and drop unlabeled amounts",
  classifiedPrices("$35 to $42.99 per person").some((row) => row.type === "per_person" && row.low === 35 && row.high === 42.99) &&
    classifiedPrices("Weekday Evening $500/hr").some((row) => row.type === "per_hour" && row.low === 500) &&
    classifiedPrices("food & beverage minimum = $1,000").some((row) => row.type === "food_beverage_minimum" && row.low === 1000) &&
    classifiedPrices("room fee = $400").some((row) => row.type === "room_rental_flat" && row.low === 400) &&
    classifiedPrices("Win $500!").every((row) => row.type !== "per_person") &&
    classifiedPrices("$ 76 Bone-In Filet Mignon").length === 0 &&
    classifiedPrices("refundable $500.00 security deposit").length === 0 &&
    classifiedPrices("Plated Dinner Reception Packages $109-$259").length === 0 &&
    classifiedPrices("Join today for $25").length === 0 &&
    classifiedPrices("$75 GIFT CERTIFICATE").length === 0 &&
    extractTypedPrices("$800-$10000").every((row) => row.type === "unclassified"),
);
const typedVenues = [
  { id: "a", website_url: "https://a.example", published_pricing_text: "$40 per person" },
  { id: "b", website_url: "https://b.example", published_pricing_text: "$50 per person" },
  { id: "c", website_url: "https://c.example", published_pricing_text: "$60 per person" },
  { id: "d", website_url: "https://d.example", published_pricing_text: "$70 per person" },
  { id: "e", website_url: "https://e.example", published_pricing_text: "$80 per person" },
  { id: "e2", website_url: "https://www.e.example", published_pricing_text: "$100 per person" },
];
const typedSummary = summarizeTyped(typedVenues, "per_person");
check(
  "typed summary counts one starting price per website domain",
  typedSummary.range && typedSummary.n === 5 && typedSummary.median === 60 && !summarizeTyped(typedVenues.slice(0, 4), "per_person").range,
);
check(
  "example venues classify as expected",
  venuePriceLines(seed.listings.find((row) => row.id === "iah-0084")).length === 0 &&
    venuePriceLines(seed.listings.find((row) => row.id === "las-0092")).length === 0 &&
    venuePriceLines(seed.listings.find((row) => row.id === "sea-0531")).length === 0 &&
    venuePriceLines(seed.listings.find((row) => row.id === "dca-0204")).length === 0 &&
    venuePriceLines(seed.listings.find((row) => row.id === "sea-0407")).some((line) => /Food and beverage minimum from \$600/.test(line)) &&
    venuePriceLines(seed.listings.find((row) => row.id === "nyc-0111")).some((line) => /per hour/.test(line)) &&
    venuePriceLines(seed.listings.find((row) => row.id === "mco-0143")).some((line) => /per person/.test(line)) &&
    venuePriceLines(seed.listings.find((row) => row.id === "lax-1190")).length === 0,
);
const sampleHub = hubs.find((hub) => hub.slug === "oakland");
check(
  "capacity and category hubs meet the minimum",
  capacityHubs.every((hub) => hub.venues.length >= MIN_VENUES) &&
    categoryHubs.every((hub) => hub.venues.length >= MIN_VENUES) &&
    capacityHubs.length > 0 &&
    categoryHubs.length > 0,
);
const expectedLlms = renderLlms(
  pages.filter((page) => page.indexable !== false),
  capacityHubs.filter((hub) => hub.indexable !== false),
  categoryHubs.filter((hub) => hub.indexable !== false),
  seed.listings,
);
check(
  "llms matches guides",
  llms === expectedLlms &&
    llms.includes("/birthday-party-venues/oakland") &&
    !llms.includes("/holiday-party-venues/walnut-creek"),
);
const venueContext = prepareVenueContext(
  seed.listings,
  new Map([...spaces].map(([id, rows]) => [id, publicSpaces(rows).length])),
  new Map([...images].map(([id, rows]) => [id, rows.length])),
  [...pages, ...capacityHubs, ...categoryHubs].filter((page) => page.indexable !== false),
  new Set(hubs.filter((hub) => hub.indexable !== false).map((hub) => hub.slug)),
  spaces,
  { richIds, allowlistVenueIds: allowlist.venueIds },
);
const collectedSitemaps = collectSitemapEntries({
  listings: seed.listings,
  pages,
  hubs,
  capacityHubs,
  categoryHubs,
  thin: venueContext.noindex,
  noindexHubs,
});
const lastmodState = loadLastmodState(path.join(root, "data/lastmod.json"));
const { staticEntries, metroEntries } = applyStoredLastmods({
  publicDir: path.join(root, "public"),
  staticEntries: collectedSitemaps.staticEntries,
  metroEntries: collectedSitemaps.metroEntries,
  state: lastmodState,
});
const sitemaps = buildSitemaps({ staticEntries, metroEntries });
const sitemapText = sitemaps.index + sitemaps.files.map((file) => file.body).join("\n");
const sitemapLocs = [...sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const thinSample = [...venueContext.thin][0];
const seoSource = fs.readFileSync(path.join(root, "scripts/lib/seo.mjs"), "utf8");
const sitemapLastmods = [...sitemapText.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((match) => match[1]);
const allowedLastmods = new Set([
  ...Object.values(TEMPLATE_LASTMOD),
  LASTMOD_REVISION,
  lastmodState.revision,
  ...Object.values(lastmodState.pages).map((row) => row.date).filter(Boolean),
  ...seed.listings.map((listing) => listing.date_checked).filter(Boolean),
]);
const sitemapEntries = [...staticEntries, ...[...metroEntries.values()].flat()];
const sitemapPaths = sitemapEntries.map((entry) => pathFromLoc(entry.loc));
const sitemapHashes = collectExistingPageHashes(path.join(root, "public"), sitemapPaths);
const laterLastmodState = refreshLastmodState(lastmodState, sitemapHashes, "2099-01-01");
const venueLastmodOk = seed.listings.every((listing) => {
  if (venueContext.noindex.has(listing.id)) return true;
  const entry = [...metroEntries.values()].flat().find((row) => row.loc.endsWith(`/venues/${listing.id}`));
  const stored = lastmodState.pages[`/venues/${listing.id}`];
  return Boolean(entry?.lastmod) && Boolean(stored?.date) && entry.lastmod === stored.date;
});
const lastmodStableWhenHashUnchanged = sitemapEntries.every((entry) => {
  const urlPath = pathFromLoc(entry.loc);
  const stored = lastmodState.pages[urlPath];
  const hash = sitemapHashes.get(urlPath);
  return (
    Boolean(stored?.hash) &&
    stored.hash === hash &&
    entry.lastmod === stored.date &&
    laterLastmodState.pages[urlPath]?.date === stored.date
  );
});
check(
  "sitemap guides",
  sitemapText.includes("https://partyvenuefinder.com/birthday-party-venues/oakland") &&
    sitemapText.includes("https://partyvenuefinder.com/pricing") &&
    sitemapText.includes("https://partyvenuefinder.com/guides") &&
    sitemapText.includes("https://partyvenuefinder.com/guides/seated-vs-standing-capacity") &&
    sitemapText.includes("https://partyvenuefinder.com/guides/private-room-for-20-guests") &&
    sitemapText.includes("https://partyvenuefinder.com/guides/private-dining-room-for-20-guests") &&
    sitemapText.includes("https://partyvenuefinder.com/guides/kids-birthday-party-venue-cost") &&
    sitemapText.includes("https://partyvenuefinder.com/guides/event-space-hourly-rental-cost") &&
    sitemapText.includes("https://partyvenuefinder.com/guides/party-venues-that-allow-outside-food") &&
    sitemapText.includes("https://partyvenuefinder.com/occasions") &&
    sitemapText.includes("https://partyvenuefinder.com/cities") &&
    sitemapText.includes("<lastmod>") &&
    sitemaps.index.includes("<sitemapindex") &&
    !sitemapText.includes("https://partyvenuefinder.com/holiday-party-venues/walnut-creek"),
);
check(
  "honest sitemap lastmod",
  !/new Date\(/.test(seoSource) &&
    !/new Date\(/.test(fs.readFileSync(path.join(root, "scripts/lib/lastmod.mjs"), "utf8")) &&
    fs.readFileSync(path.join(root, "scripts/lib/lastmod.mjs"), "utf8").includes(LASTMOD_TIME_ZONE) &&
    sitemapLastmods.length > 0 &&
    sitemapLastmods.every((date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && allowedLastmods.has(date)) &&
    venueLastmodOk &&
    lastmodStableWhenHashUnchanged &&
    laterLastmodState.changed === false &&
    sitemaps.files.every((file) => {
      const dates = [...file.body.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((match) => match[1]);
      const max = dates.slice().sort().at(-1);
      return file.lastmod === max;
    }) &&
    [...sitemaps.index.matchAll(/<sitemap><loc>[^<]+<\/loc><lastmod>([^<]+)<\/lastmod>/g)].every(
      (match, index) => match[1] === sitemaps.files[index].lastmod,
    ),
);
check(
  "thin pages stay out of the sitemap",
  thinSample &&
    !sitemapLocs.includes(`https://partyvenuefinder.com/venues/${thinSample}`) &&
    [...venueContext.noindex].every(
      (id) => !sitemapLocs.includes(`https://partyvenuefinder.com/venues/${id}`),
    ),
);
check(
  "sitemap skips noindex and disallowed urls",
  !sitemapLocs.some((loc) => /\/workspace|\/api\/|\/for-venues/.test(loc)),
);
const lax = seed.listings.find((row) => row.id === "lax-1187");
const laxPage = renderVenuePage(lax, spaces.get("lax-1187") || [], images.get("lax-1187") || [], sources.get("lax-1187") || []);
const laxCatalog = catalogRecord(lax, images.get("lax-1187") || []);
check(
  "lax-1187 summary",
  lax.summary ===
    "Event space in a historic building in Pasadena, CA, on the second floor." &&
    laxCatalog.summary === lax.summary &&
    laxPage.includes(lax.summary) &&
    !laxPage.includes("HoneyBook") &&
    !laxPage.includes("Questions") &&
    !laxPage.includes("<h2>Pricing</h2>") &&
    !laxPage.includes("Backyard") &&
    !laxPage.includes("up to 45 guests") &&
    lax.max_capacity_any == null &&
    lax.max_seated_capacity == null,
);
const pdxSpaces = spaces.get("pdx-0214") || [];
const pdxPage = renderVenuePage(
  seed.listings.find((row) => row.id === "pdx-0214"),
  pdxSpaces,
  images.get("pdx-0214") || [],
  sources.get("pdx-0214") || [],
);
check(
  "pdx-0214 booking phrase",
  pdxSpaces.some((row) =>
    (row.capacity_evidence || "").includes(
      "please contact the venue directly to begin planning your event.",
    ),
  ) &&
    !pdxPage.toLowerCase().includes("giggster") &&
    !/book through/i.test(pdxPage),
);
const sfoSpaces = spaces.get("sfo-1161") || [];
const sfoPage = renderVenuePage(
  seed.listings.find((row) => row.id === "sfo-1161"),
  sfoSpaces,
  images.get("sfo-1161") || [],
  sources.get("sfo-1161") || [],
);
check(
  "sfo-1161 peerspace room removed",
  sfoSpaces.some((row) => row.name === "Room 209") &&
    !sfoSpaces.some((row) => row.id === "sp-sfo-01959") &&
    !/peerspace/i.test(sfoPage),
);
check(
  "eventective operator names cleared",
  seed.organizations.every((row) => row.name !== "Eventective") &&
    seed.organizations.every((row) => !/eventective\.com/i.test(row.website_url || "")) &&
    seed.listings.every((row) => row.organization_name !== "Eventective"),
);
check(
  "competitor booking phrase",
  stripCompetitorBooking(
    "please contact us directly or book through Peerspace to begin planning your event.",
  ) === "please contact the venue directly to begin planning your event." &&
    stripCompetitorBooking("See our listings and reviews on Peerspace") ===
      "See our listings and reviews on Peerspace",
);
check(
  "domain match",
  emailDomainMatchesSite("events@ilovebigals.com", "https://www.ilovebigals.com/") &&
    !emailDomainMatchesSite("owner@gmail.com", "https://www.ilovebigals.com/") &&
    !emailDomainMatchesSite("events@other.com", "https://www.ilovebigals.com/"),
);
check(
  "posthog hosts",
  analyticsHostAllowed("partyvenuefinder.com") &&
    analyticsHostAllowed("www.partyvenuefinder.com") &&
    !analyticsHostAllowed("localhost") &&
    !analyticsHostAllowed("party-venue-finder.vercel.app"),
);
const analytics = renderAnalyticsJs(posthogConfig());
check(
  "posthog snippet",
  analytics.includes('capture_pageview: true') &&
    analytics.includes('person_profiles: "identified_only"') &&
    analytics.includes("post_party_submitted") === false &&
    analytics.includes("landing_page_view") &&
    analytics.includes("venue_page_view") &&
    analytics.includes("autocapture: false"),
);
const partyJs = fs.readFileSync(path.join(root, "public/party.js"), "utf8");
const venueJs = fs.readFileSync(path.join(root, "public/venues/venue.js"), "utf8");
check(
  "custom events",
    partyJs.includes("post_party_started") &&
    partyJs.includes("post_party_submitted") &&
    partyJs.includes("party_match_clicked") &&
    partyJs.includes("party_brief_copied") &&
    partyJs.includes("guest_count") &&
    !partyJs.includes("innerHTML") &&
    venueJs.includes("claim_started") &&
    venueJs.includes("claim_submitted") &&
    venueJs.includes("venue_id"),
);
const marketplace = fs.readFileSync(
  path.join(root, "supabase/functions/marketplace/index.ts"),
  "utf8",
);
check(
  "party occasion map",
  PARTY_OPTIONS.every(([label, event]) => marketplace.includes(`"${label}": "${event}"`)),
);
check(
  "launch copy has no paid tier",
  !/(\$49\/month|3-proposal|three proposals per|three submitted proposals)/i.test(
    [home, app, directoryPage, llms, renderPricingPage(seed.listings), page].join("\n"),
  ) &&
    home.includes("Free for venues and organizers during launch") &&
    app.includes("Free for venues and organizers during launch"),
);
check(
  "support email on homepage and claim copy",
  home.includes("mailto:hello@partyvenuefinder.com") &&
    home.includes("hello@partyvenuefinder.com") &&
    page.includes("mailto:hello@partyvenuefinder.com") &&
    renderForVenuesPage().includes("mailto:hello@partyvenuefinder.com") &&
    llms.includes("hello@partyvenuefinder.com"),
);
const catalogFile = path.join(root, "public/venues/catalog.json");
if (fs.existsSync(catalogFile)) {
  const built = JSON.parse(fs.readFileSync(catalogFile, "utf8"));
  const builtLax = built.find((row) => row.id === "lax-1187");
  check("built catalog lax-1187", builtLax?.summary === lax.summary);
}
const analyticsFile = path.join(root, "public/analytics.js");
if (fs.existsSync(analyticsFile)) {
  check("analytics.js matches build", fs.readFileSync(analyticsFile, "utf8") === analytics);
}
const publicHits = [];
const note = (label, text) => {
  const hit = publicCopyViolation(text || "");
  if (hit && publicHits.length < 8) publicHits.push(`${label}: ${hit}`);
};
for (const listing of seed.listings) {
  note(
    listing.id,
    [
      listing.name,
      listing.summary,
      listing.published_pricing_text,
      listing.accessibility_notes,
      listing.age_text,
      listing.website_url,
      listing.inquiry_url,
      listing.events_page_url,
      listing.gallery_url,
      listing.contact_email,
    ].join("\n"),
  );
}
for (const space of seed.spaces) {
  note(space.id, [space.name, space.capacity_evidence, space.source_url].join("\n"));
}
for (const image of seed.images) {
  note(image.listing_id + " image", image.image_url + "\n" + image.source_page_url);
}
note("lax-0001 age", seed.listings.find((row) => row.id === "lax-0001")?.age_text);
check("lax-0001 marketing removed", !seed.listings.find((row) => row.id === "lax-0001")?.age_text);
check(
  "honeybook pixels dropped",
  !seed.images.some((row) => row.listing_id === "sac-0069" || row.listing_id === "sac-0162") ||
    seed.images
      .filter((row) => row.listing_id === "sac-0069" || row.listing_id === "sac-0162")
      .every((row) => !/honeybook\.com/i.test(row.image_url)),
);
check(
  "sfo-0386 credit has no tracking",
  seed.images
    .filter((row) => row.listing_id === "sfo-0386")
    .every((row) => !/utm_source=eventective/i.test(row.source_page_url)),
);
const labelHits = [];
const titles = new Map();
const descriptionProblems = [];
function decode(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}
function recordHead(html, id) {
  const title = decode(html.match(/<title>([^<]*)<\/title>/)[1]);
  const description = decode(
    (html.match(/<meta[^>]*name="description"[^>]*content="([^"]*)"/) ||
      html.match(/<meta[^>]*content="([^"]*)"[^>]*name="description"/))[1],
  );
  if (titles.has(title)) descriptionProblems.push(`duplicate title ${title}`);
  else titles.set(title, id);
  const bareTitle = title.endsWith(TITLE_SUFFIX) ? title.slice(0, -TITLE_SUFFIX.length) : title;
  const branded = `${bareTitle}${TITLE_SUFFIX}`;
  if (id === "home") {
    if (!title.endsWith(TITLE_SUFFIX)) descriptionProblems.push(`title suffix ${id}`);
  } else if (branded.length > 60) {
    if (title.endsWith(TITLE_SUFFIX)) descriptionProblems.push(`title suffix kept ${id}`);
  } else if (!title.endsWith(TITLE_SUFFIX)) {
    descriptionProblems.push(`title suffix ${id}`);
  }
  if (description.length < 120 || description.length > 155)
    descriptionProblems.push(`description ${id} ${description.length}`);
  if (/\b[a-z]{3}-\d{4}\b/.test(`${title} ${description}`))
    descriptionProblems.push(`internal id ${id}`);
  const robots = html.match(/<meta name="robots" content="([^"]*)"/)?.[1] || "";
  const indexable = !robots.includes("noindex");
  if (indexable && /href="\/workspace/.test(html))
    descriptionProblems.push(`workspace link ${id}`);
  return robots;
}
for (const listing of seed.listings) {
  const html = renderVenuePage(
    listing,
    spaces.get(listing.id) || [],
    images.get(listing.id) || [],
    sources.get(listing.id) || [],
    venueContext.contextFor(listing),
  );
  const robots = recordHead(html, listing.id);
  const venueDescription = decode(
    (html.match(/<meta[^>]*name="description"[^>]*content="([^"]*)"/) ||
      html.match(/<meta[^>]*content="([^"]*)"[^>]*name="description"/))[1],
  );
  if (!venueContext.descriptions) venueContext.descriptions = new Map();
  if ([...venueContext.descriptions.values()].includes(venueDescription) && venueContext.descriptions.get(listing.id) !== venueDescription)
    descriptionProblems.push(`duplicate venue description ${listing.id}`);
  venueContext.descriptions.set(listing.id, venueDescription);
  if (html.includes("Reference listing for a party of 8–40"))
    labelHits.push(`filler ${listing.id}`);
  if (/A published listing shows \d/.test(html) || /nominatim\.openstreetmap\.org\/ui\/search/i.test(html))
    labelHits.push(`unconfirmed listing copy ${listing.id}`);
  const thinPage = venueContext.thin.has(listing.id);
  const noindexPage = venueContext.noindex.has(listing.id);
  if (thinPage && !robots.includes("noindex")) labelHits.push(`indexable thin ${listing.id}`);
  if (noindexPage && !robots.includes("noindex")) labelHits.push(`indexable sparse ${listing.id}`);
  if (!noindexPage && robots.includes("noindex")) labelHits.push(`noindex rich ${listing.id}`);
  const related = html.match(/<h2>Related venues<\/h2>/);
  const relatedCount = related ? (html.split('href="/venues/').length - 1) : 0;
  if (!related || relatedCount < 4 || relatedCount > 6) labelHits.push(`related ${listing.id} ${relatedCount}`);
  if (mentionsUnclaimed(html) || html.includes("Booking tools") || html.includes("Claimed listing"))
    labelHits.push(listing.id);
  note(listing.id + " html", html);
  const catalog = catalogRecord(listing, images.get(listing.id) || []);
  note(listing.id + " catalog", JSON.stringify(catalog));
  if ("claim_status" in catalog || "booking_software" in catalog) labelHits.push(listing.id + " catalog");
}
let metroLdFailures = 0;
for (const [id, label] of METROS) {
  const html = renderMetroPage(
    id,
    seed.listings.filter((row) => row.metro === id),
    metroCityLinks(pages, id, [...capacityHubs, ...categoryHubs]),
    { pages, capacityHubs, categoryHubs, thin: venueContext.noindex, listings: seed.listings },
  );
  recordHead(html, `metro ${label}`);
  note(label, html);
  const raw = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  let data;
  try {
    data = raw ? JSON.parse(raw[1]) : null;
  } catch {
    data = null;
  }
  const graph = data?.["@graph"] || [];
  const types = new Set(graph.map((node) => node["@type"]));
  const faq = graph.find((node) => node["@type"] === "FAQPage");
  if (
    !types.has("ItemList") ||
    !types.has("FAQPage") ||
    !types.has("BreadcrumbList") ||
    (faq?.mainEntity?.length || 0) < 4 ||
    !html.includes("Planning a party in") ||
    !html.includes("Post your party — free") ||
    !html.includes('id="sticky-cta"') ||
    html.includes("aggregateRating")
  )
    metroLdFailures++;
}
check("metro json-ld and local copy", metroLdFailures === 0);
if (metroLdFailures) console.error("metro json-ld failures", metroLdFailures);
for (const item of pages) {
  const html = renderLandingPage(item, landingIndex, { pages, capacityHubs, categoryHubs });
  recordHead(html, item.path);
  if (mentionsUnclaimed(html)) labelHits.push(item.path);
  note(item.path, html);
}
for (const hub of [...capacityHubs, ...categoryHubs])
  recordHead(renderFactHub(hub, { pages, capacityHubs, categoryHubs, factHubs: [...capacityHubs, ...categoryHubs] }), hub.path);
if (sampleHub) {
  const html = renderCityHub(sampleHub, seed.listings, {
    pages,
    capacityHubs,
    categoryHubs,
  });
  recordHead(html, "oakland hub");
  note("oakland hub", html);
  check(
    "oakland hub links related guides",
    html.includes("/birthday-party-venues/oakland") && html.includes("Post your party — free"),
  );
}
recordHead(renderPricingPage(seed.listings), "pricing");
recordHead(renderGuidesIndex(seed.listings), "guides");
for (const guide of EDITORIAL_GUIDES)
  recordHead(
    renderEditorialGuide(guide.slug, seed.listings, {
      spaces: seed.spaces,
      thin: venueContext.thin,
      packages: packageLoad.packages,
      hourlyRates: rateLoad.rates,
      outsideFoodRules: ruleLoad.rules,
    }),
    guide.path,
  );
recordHead(renderForVenuesPage(), "for venues");
recordHead(home, "home");
recordHead(directoryPage, "directory");
note("pricing", renderPricingPage(seed.listings));
note("home", home);
note("directory", directoryPage);
note("llms", llms);
check("public copy has no competitors", publicHits.length === 0);
if (publicHits.length) console.error(publicHits.join("\n"));
check("no unclaimed label or booking tools row", labelHits.length === 0);
if (labelHits.length) console.error(labelHits.slice(0, 8).join("\n"));
check("unique titles, unique venue descriptions, and description length", descriptionProblems.length === 0);
if (descriptionProblems.length) console.error([...new Set(descriptionProblems)].slice(0, 12).join("\n"));

const unlabelledPriceHits = [];
for (const listing of seed.listings) {
  const html = renderVenuePage(
    listing,
    spaces.get(listing.id) || [],
    images.get(listing.id) || [],
    sources.get(listing.id) || [],
    venueContext.contextFor(listing),
  );
  if (/Published amounts? \$/.test(html) || html.includes("middle half of published amounts"))
    unlabelledPriceHits.push(listing.id);
  if (!hasTypedPrice(listing) && html.includes("<h2>Pricing</h2>")) unlabelledPriceHits.push(`${listing.id} unclassified pricing`);
  if (unlabelledPriceHits.length >= 8) break;
}
check("no unlabelled price text ships", unlabelledPriceHits.length === 0);
if (unlabelledPriceHits.length) console.error(unlabelledPriceHits.join("\n"));

const builtPages = [
  "public/occasions/index.html",
  "public/cities/index.html",
  "public/pricing/index.html",
  "public/guides/index.html",
  ...EDITORIAL_GUIDES.map((guide) => `public${guide.path}/index.html`),
];
const missingBuilt = builtPages.filter((file) => !fs.existsSync(path.join(root, file)));
check("new and hub pages return in the build", missingBuilt.length === 0);
if (missingBuilt.length) console.error(missingBuilt.join("\n"));

function pageMeta(file) {
  const html = fs.readFileSync(path.join(root, file), "utf8");
  return {
    html,
    canonical: html.match(/rel="canonical" href="([^"]+)"/)?.[1] || "",
    robots: html.match(/name="robots" content="([^"]+)"/)?.[1] || "",
    title: html.match(/<title>([^<]*)<\/title>/)?.[1] || "",
  };
}
if (!missingBuilt.length) {
  const occasions = pageMeta("public/occasions/index.html");
  const cities = pageMeta("public/cities/index.html");
  check(
    "occasions and cities are indexable with correct canonicals",
    occasions.canonical === "https://partyvenuefinder.com/occasions" &&
      cities.canonical === "https://partyvenuefinder.com/cities" &&
      occasions.robots === "index,follow" &&
      cities.robots === "index,follow" &&
      sitemapText.includes("https://partyvenuefinder.com/occasions") &&
      sitemapText.includes("https://partyvenuefinder.com/cities") &&
      sitemapText.includes("https://partyvenuefinder.com/guides"),
  );
  const pricingHtml = fs.readFileSync(path.join(root, "public/pricing/index.html"), "utf8");
  check(
    "pricing page is national and typed",
    pricingHtml.includes("What party venues publish as prices") &&
      pricingHtml.includes("Venues (n)") &&
      !pricingHtml.includes("Bay Area party venue") &&
      !pricingHtml.includes("middle half of the amounts"),
  );
  for (const file of builtPages) {
    const raw = fs.readFileSync(path.join(root, file), "utf8").match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    let parsed = false;
    try {
      parsed = Boolean(raw && JSON.parse(raw[1]));
    } catch {
      parsed = false;
    }
    check(`json-ld parses for ${file}`, parsed);
  }
}

function resolvePublicHref(href) {
  if (!href.startsWith("/") || href.startsWith("//") || href.startsWith("/api/") || href.startsWith("/workspace")) return true;
  const clean = href.split("#")[0].split("?")[0];
  if (!clean || clean === "/") return fs.existsSync(path.join(root, "public/index.html"));
  const direct = path.join(root, "public", clean);
  if (fs.existsSync(direct)) return true;
  if (fs.existsSync(path.join(direct, "index.html"))) return true;
  if (fs.existsSync(`${direct}.html`)) return true;
  return false;
}
const brokenLinks = [];
if (fs.existsSync(path.join(root, "public/guides/index.html"))) {
  const crawl = [
    "public/index.html",
    "public/occasions/index.html",
    "public/cities/index.html",
    "public/pricing/index.html",
    "public/guides/index.html",
    ...EDITORIAL_GUIDES.map((guide) => `public${guide.path}/index.html`),
  ];
  for (const file of crawl) {
    const html = fs.readFileSync(path.join(root, file), "utf8");
    for (const match of html.matchAll(/href="(\/[^"]*)"/g)) {
      if (!resolvePublicHref(match[1]) && brokenLinks.length < 12) brokenLinks.push(`${file} -> ${match[1]}`);
    }
  }
}
check("internal links resolve", brokenLinks.length === 0);
if (brokenLinks.length) console.error(brokenLinks.join("\n"));
const gibson = seed.listings.find((row) => row.id === "sea-0142");
const departureRooms = spaces.get("pdx-0505") || [];
const cheneyRooms = spaces.get("sea-1037") || [];
const gibsonPage = renderVenuePage(
  gibson,
  spaces.get("sea-0142") || [],
  images.get("sea-0142") || [],
  sources.get("sea-0142") || [],
);
const departurePage = renderVenuePage(
  seed.listings.find((row) => row.id === "pdx-0505"),
  departureRooms,
  images.get("pdx-0505") || [],
  sources.get("pdx-0505") || [],
);
check(
  "scraped venue junk is removed",
  !gibson?.published_pricing_text &&
    !/paraglid|hiking trail/i.test(
      `${gibson?.published_pricing_text || ""} ${gibson?.age_text || ""} ${gibsonPage}`,
    ) &&
    departureRooms.every((row) => !/playing hero gallery/i.test(row.name)) &&
    !/playing hero gallery/i.test(departurePage) &&
    cheneyRooms.filter((row) => row.name === "Party Decks").length === 1 &&
    cheneyRooms.filter((row) => row.name === "Summit Club").length === 1,
);
check(
  "high-intent hubs stay indexable",
  !noindexHubs.has("/event-spaces/manhattan-beach") &&
    !noindexHubs.has("/baby-bridal-shower-venues/san-jose") &&
    !noindexHubs.has("/restaurant-private-rooms/los-altos") &&
    !noindexHubs.has("/birthday-party-venues/oakland"),
);
check(
  "noindexed hubs stay out of the sitemap",
  [...noindexHubs].every(
    (pathName) => !sitemapLocs.includes(`https://partyvenuefinder.com${pathName}`),
  ),
);
check(
  "allowlisted impression urls that were indexable stay indexable",
  [...allowlist.pathSet].every((urlPath) => {
    const file =
      urlPath === "/"
        ? path.join(root, "public/index.html")
        : path.join(root, "public", urlPath.slice(1), "index.html");
    if (!fs.existsSync(file)) return true;
    const robots = fs.readFileSync(file, "utf8").match(/<meta name="robots" content="([^"]*)"/)?.[1] || "";
    const baselineThinVenue =
      urlPath.startsWith("/venues/") && venueContext.thin.has(urlPath.slice("/venues/".length));
    if (baselineThinVenue) return true;
    if (urlPath.startsWith("/venues/") && !venueContext.thin.has(urlPath.slice("/venues/".length))) {
      return !robots.includes("noindex") && sitemapLocs.includes(`https://partyvenuefinder.com${urlPath}`);
    }
    return true;
  }),
);
check(
  "non-rich venues that are not allowlisted stay noindex",
  seed.listings.every((listing) => {
    if (venueContext.thin.has(listing.id)) return true;
    if (allowlist.venueIds.has(listing.id)) return true;
    if (
      isRichVenue(listing, {
        spaces: spaces.get(listing.id) || [],
        images: images.get(listing.id) || [],
        packages: packagesById.get(listing.id) || [],
        hourlyRates: ratesById.get(listing.id) || [],
        outsideFoodRules: rulesById.get(listing.id) || [],
      })
    )
      return true;
    return venueContext.noindex.has(listing.id);
  }),
);
check(
  "generated landings and hubs meet the venue threshold",
  pages.every((item) => item.venues.length >= MIN_VENUES) &&
    capacityHubs.every((item) => item.venues.length >= MIN_VENUES) &&
    categoryHubs.every((item) => item.venues.length >= MIN_VENUES),
);
const generatedGuidePaths = new Set([
  ...pages.map((page) => page.path),
  ...capacityHubs.map((hub) => hub.path),
  ...categoryHubs.map((hub) => hub.path),
]);
const thinGenerated = [];
for (const pathName of generatedGuidePaths) {
  const file = path.join(root, "public", pathName.slice(1), "index.html");
  if (!fs.existsSync(file)) thinGenerated.push(`missing ${pathName}`);
}
const guideSlugs = new Set([
  ...pages.map((page) => page.occasion.slug),
  ...capacityHubs.map((hub) => hub.spec.slug),
  ...categoryHubs.map((hub) => hub.spec.slug),
]);
for (const slug of guideSlugs) {
  const dir = path.join(root, "public", slug);
  if (!fs.existsSync(dir)) continue;
  for (const city of fs.readdirSync(dir)) {
    const pathName = `/${slug}/${city}`;
    if (!generatedGuidePaths.has(pathName) && fs.existsSync(path.join(dir, city, "index.html")))
      thinGenerated.push(`below-threshold page ${pathName}`);
  }
}
check("no generated landing or hub is below the venue threshold", thinGenerated.length === 0);
if (thinGenerated.length) console.error(thinGenerated.slice(0, 12).join("\n"));

const vercelConfig = JSON.parse(vercel);
const redirects = vercelConfig.redirects || [];
const redirectSources = new Set(redirects.map((row) => row.source));
const redirectProblems = [];
for (const row of redirects) {
  const sourceFile = path.join(root, "public", row.source.slice(1), "index.html");
  if (fs.existsSync(sourceFile) || generatedGuidePaths.has(row.source) || hubs.some((hub) => `/cities/${hub.slug}` === row.source))
    redirectProblems.push(`delete the redirect for ${row.source}`);
  if (redirectSources.has(row.destination))
    redirectProblems.push(`redirect chain ${row.source} -> ${row.destination}`);
  const targetFile = path.join(root, "public", row.destination.slice(1), "index.html");
  if (!fs.existsSync(targetFile)) {
    redirectProblems.push(`missing redirect target ${row.destination}`);
    continue;
  }
  const robots =
    fs.readFileSync(targetFile, "utf8").match(/<meta name="robots" content="([^"]*)"/)?.[1] || "";
  const venueTarget = /^\/venues\/[a-z]{3}-\d{4}$/.test(row.destination);
  if (!venueTarget && robots !== "index,follow")
    redirectProblems.push(`redirect target is not indexable ${row.destination}`);
  if (venueTarget && !robots)
    redirectProblems.push(`redirect target is missing robots ${row.destination}`);
}
check("dropped guide redirects stay unused and point at indexable pages", redirectProblems.length === 0);
if (redirectProblems.length) console.error(redirectProblems.join("\n"));

const redirectedLinks = [];
function walkPublicLinks(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkPublicLinks(full);
    else if (/\.(html|json|txt|xml)$/.test(entry.name)) {
      const text = fs.readFileSync(full, "utf8");
      for (const source of redirectSources) {
        if (
          text.includes(`href="${source}"`) ||
          text.includes(`href="${source}/"`) ||
          text.includes(`https://partyvenuefinder.com${source}`)
        )
          redirectedLinks.push(`${path.relative(root, full)} -> ${source}`);
      }
    }
  }
}
walkPublicLinks(path.join(root, "public"));
check("internal links do not point at redirected guide URLs", redirectedLinks.length === 0);
if (redirectedLinks.length) console.error(redirectedLinks.slice(0, 12).join("\n"));
const almanac = seed.listings.find((row) => row.id === "sfo-0010");
check(
  "sfo-0010 capacity comes from the venue site",
  almanac?.max_capacity_any === 500 &&
    (spaces.get("sfo-0010") || []).some((row) => row.max_capacity === 500) &&
    almanac.summary.includes("500"),
);
const policyImages = [
  ["aus-0072", "https://media.bowlrz.com/cdn-cgi/image/width=1440,quality=72,fit=scale-down,format=auto,onerror=redirect/centers/019dd005-44b2-7064-9a5a-865b28e6fbad/google_places/019dd005-4507-72b1-9f30-66778c1e00dd.jpg"],
  ["aus-0072", "https://media.bowlrz.com/cdn-cgi/image/width=768,quality=72,fit=scale-down,format=auto,onerror=redirect/centers/019dd005-44b2-7064-9a5a-865b28e6fbad/google_places/019dd005-4527-736c-9dab-b486622470cb.jpg"],
  ["bna-0011", "https://www.category10.com/lasvegas/wp-content/uploads/sites/26/2026/11/C10LV_privateevents_825x450.jpg"],
  ["bna-0011", "https://firebasestorage.googleapis.com/v0/b/siteproentertainment.firebasestorage.app/o/images%2Fspacethumb%2FXzN6bwdUzbalu9w9hfmf_thumb.jpg?alt=media&token=39891185-f02e-4c0d-9faf-52cf3337a401"],
  ["bna-0011", "https://www.category10.com/lasvegas/wp-content/plugins/instagram-feed/img/placeholder.png"],
  ["sea-0155", "https://fonts.gstatic.com/s/e/notoemoji/17.0/1f355/72.png"],
  ["sea-0155", "https://fonts.gstatic.com/s/e/notoemoji/17.0/1f3b3/72.png"],
  ["sea-0177", "https://ssl.gstatic.com/atari/images/sociallinks/email_white_28dp.png"],
  ["sea-0177", "https://ssl.gstatic.com/atari/images/sociallinks/instagram_white_28dp.png"],
  ["sea-0343", "https://static.wixstatic.com/media/22db839dd0a94a1c9dd91dafe2617dc1.png/v1/fill/w_20,h_20,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/Google%20Places.png"],
  ["sea-0410", "https://static.wixstatic.com/media/22db839dd0a94a1c9dd91dafe2617dc1.png/v1/fill/w_20,h_20,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/Google%20Places.png"],
  ["sea-1027", "https://static.wixstatic.com/media/390db90c2cec42d58bd3203fc21fe12e.png/v1/fill/w_20,h_20,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/Google%20Places.png"],
  ["sfo-0133", "https://googleads.g.doubleclick.net/pagead/viewthroughconversion/951281887/?value=0&guid=ON&script=0"],
  ["sfo-0500", "https://static.wixstatic.com/media/390db90c2cec42d58bd3203fc21fe12e.png/v1/fill/w_20,h_20,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/Google%20Places.png"],
  ["sfo-0795", "https://sites.google.com/sitesv-images-rt/APXyLQccPjOcXBjv4dyGQcm0NrKHwENKG5PnISTVOLOUDfk-INFWTKcEGzWejhbNucx4zwODzFPRShuMq0HWLUeMrROmZ37sgpoSyhXi_K72qLb0ZpPTslWRs0bL2FmF1lygedS2wS9GqojHIq9kADNH-NtcqGbG339OD4Bli7IH1yQ3K2C1T2v0Jd0v8181KXE=w16383"],
  ["sfo-0795", "https://sites.google.com/sitesv-images-rt/APXyLQd0gXR5gFuw3DJ8oLZgWJuDI5lNLoitDOOBe_rxgfIroTS2iD3hIaKRIt-JTvYaURMEghE5HVFIRNB1MGijijsPMOdCDU_PyWy9Dja2tzffRZZHy5SXKLG7NN0f5NLszZcGbh94XtdG59n9w7_VRdyLqb2CGGoNmXO6ResAHIDC9iT0LpXi324H4wctMfuSQDjS0iz42TBCqFvVqLko6Bvz2ipdY8O6b7esN0Xz3oo=w1280"],
];
const imageKeys = new Set(seed.images.map((row) => `${row.listing_id}\0${row.image_url}`));
check(
  "policy images removed from seed",
  policyImages.length === 16 && policyImages.every(([id, url]) => !imageKeys.has(`${id}\0${url}`)),
);
const lax0258 = seed.listings.find((row) => row.id === "lax-0258");
const san0409 = seed.listings.find((row) => row.id === "san-0409");
const sea1042 = seed.listings.find((row) => row.id === "sea-1042");
const lax0258Page = renderVenuePage(
  lax0258,
  spaces.get("lax-0258") || [],
  images.get("lax-0258") || [],
  sources.get("lax-0258") || [],
  venueContext.contextFor(lax0258),
);
const san0409Page = renderVenuePage(
  san0409,
  spaces.get("san-0409") || [],
  images.get("san-0409") || [],
  sources.get("san-0409") || [],
  venueContext.contextFor(san0409),
);
const sea1042Page = renderVenuePage(
  sea1042,
  spaces.get("sea-1042") || [],
  images.get("sea-1042") || [],
  sources.get("sea-1042") || [],
  venueContext.contextFor(sea1042),
);
check(
  "navigation labels are not treated as rooms",
  !lax0258Page.includes("Virtual Tour") &&
    lax0258Page.includes("up to 240 guests") &&
    !san0409Page.includes("Additional Event Spaces") &&
    !san0409Page.includes("Fleetwood Mac") &&
    isFilteredRoomName("Virtual Tour") &&
    isFilteredRoomName("Additional Event Spaces") &&
    isFilteredRoomName("Good to know") &&
    isFilteredRoomName("Guests") &&
    !isFilteredRoomName("Gallery Room") &&
    !isFilteredRoomName("Total Buyout") &&
    !isFilteredRoomName("Meeting Room 1") &&
    !isFilteredRoomName("Private Event Space") &&
    publicSpaces(spaces.get("lax-0258") || []).every((row) => row.name !== "Virtual Tour"),
);
check(
  "venue titles include the city",
  sea1042Page.includes(
    "<title>Fort Nisqually Living History Museum in Tacoma</title>",
  ) &&
    !sea1042Page.includes("in Fort Nisqually, up to 63 guests") &&
    seed.listings.every((listing) => {
      const title = venueContext.titles.get(listing.id) || "";
      return title.includes(listing.city) && !/\b[a-z]{3}-\d{4}\b/.test(title);
    }),
);

function walkPublic(dir, acc) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkPublic(full, acc);
    else if (/\.(html|json)$/.test(entry.name)) acc.push(full);
  }
}
const publicFiles = [];
walkPublic(path.join(root, "public"), publicFiles);
const unclaimedFiles = [];
const namedFiles = [];
for (const file of publicFiles) {
  const text = fs.readFileSync(file, "utf8");
  const rel = path.relative(root, file);
  if (file.endsWith(".html") && mentionsUnclaimed(text) && unclaimedFiles.length < 8)
    unclaimedFiles.push(rel);
  const named = publicCopyViolation(text);
  if (named && namedFiles.length < 8) namedFiles.push(`${rel}: ${named}`);
}
check("public html does not say unclaimed", unclaimedFiles.length === 0);
if (unclaimedFiles.length) console.error(unclaimedFiles.join("\n"));
check("public html and json omit competitor names", namedFiles.length === 0);
if (namedFiles.length) console.error(namedFiles.join("\n"));

if (process.argv.includes("--sql")) {
  const which = spawnSync("psql", ["--version"], { encoding: "utf8" });
  if (which.status !== 0) failed.push("psql is not installed");
  else {
    const db = `pvf_seed_${process.pid}`;
    const run = (args, input) => {
      const result = spawnSync("psql", ["-d", db, "-v", "ON_ERROR_STOP=1", ...args], {
        input,
        encoding: "utf8",
      });
      if (result.status !== 0) {
        console.error(result.stdout);
        console.error(result.stderr);
        throw new Error(args.join(" ") || "psql failed");
      }
      return result.stdout;
    };
    spawnSync("dropdb", ["--if-exists", db]);
    const created = spawnSync("createdb", [db]);
    if (created.status !== 0) {
      failed.push("createdb failed");
    } else {
      run(
        [],
        `do $$ begin create role anon; exception when duplicate_object then null; end $$;
         do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
         do $$ begin create role service_role; exception when duplicate_object then null; end $$;
         create schema auth;
         create table auth.users (id uuid primary key);
         create schema storage;
         create table storage.buckets (
           id text primary key,
           name text,
           public boolean,
           file_size_limit bigint,
           allowed_mime_types text[]
         );`,
      );
      for (const file of [
        "supabase/migrations/202612060001_workspaces.sql",
        "supabase/migrations/202612060002_directory.sql",
        "supabase/migrations/202612060003_test_isolation.sql",
        "supabase/migrations/202612060004_scope_reviewer.sql",
        "supabase/migrations/20261206153000_public_listings.sql",
        "supabase/migrations/20261206180000_listing_search.sql",
        "supabase/migrations/20261206223000_launch_leads.sql",
        "supabase/migrations/20261206224500_launch_leads_domain_match_grant.sql",
        "supabase/migrations/20261220120000_wave2_metros.sql",
        "supabase/migrations/20261221180000_wave2c_metros.sql",
        "supabase/migrations/20261221210000_wave2d_metros.sql",
        "supabase/migrations/20261223120000_public_listing_all_metros.sql",
      ]) {
        console.log("sql", file);
        run(["-f", path.join(root, file)]);
      }
      const order = fs.readFileSync(path.join(seedDir, "order.txt"), "utf8").trim().split("\n");
      for (const file of order) run(["-f", path.join(root, file)]);
      const counts = run(
        ["-t", "-A"],
        `select (select count(*) from pvf.listings)
          || ',' || (select count(*) from pvf.listing_spaces)
          || ',' || (select count(*) from pvf.listing_images);`,
      ).trim();
      check("sql counts", counts === `10821,${seed.spaces.length},${seed.images.length}`);
      const topicSearch = run(
        ["-t", "-A"],
        `select (public.pvf_public_listings(null, null, 'bowling', 0, 5)->>'total')
          || ',' || (public.pvf_public_listings(null, null, 'rehearsal dinner', 0, 5)->>'total')
          || ',' || (select count(*) from pvf.listing_images where image_url like 'http://%');`,
      ).trim();
      const [bowling, rehearsal, httpImages] = topicSearch.split(",");
      check("search matches category and occasion", Number(bowling) > 0 && Number(rehearsal) > 0);
      check("http images removed", httpImages === "0");
      const extras = run(
        ["-t", "-A"],
        `select (select count(*) from pvf.listings where website_url is null)
          || ',' || (select count(*) from pvf.listings where website_url like 'http://%')
          || ',' || (select count(*) from pvf.listings where claim_status = 'unclaimed')
          || ',' || (select count(*) from pvf.listing_images where listing_id = 'pdx-0002');`,
      ).trim();
      const nullWebsites = seed.listings.filter((row) => !row.website_url).length;
      check(
        "sql null website, http, unclaimed, duplicate image",
        extras === `${nullWebsites},148,10821,${(images.get("pdx-0002") || []).length}`,
      );
      run(
        [],
        `insert into auth.users (id) values
           ('11111111-1111-1111-1111-111111111111'),
           ('22222222-2222-2222-2222-222222222222');
         insert into pvf.accounts (id, handle, recovery_hash) values
           ('11111111-1111-1111-1111-111111111111', 'ownerone', 'x'),
           ('22222222-2222-2222-2222-222222222222', 'ownertwo', 'y');
         insert into pvf.venues (id, owner_id, external_id, profile, state) values
           ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'draft-1',
            '{"name":"Draft Place","city":"Portland","capacity":40,"events":[]}'::jsonb, 'draft');
         insert into pvf.briefs (id, owner_id, details, state, deadline) values
           ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222',
            '{"city":"Portland","guests":10,"event":"Group dinner"}'::jsonb, 'open', now() + interval '1 day');`,
      );
      const draft = run(
        ["-t", "-A"],
        `select pvf.matches(v, b)
         from pvf.venues v, pvf.briefs b
         where v.id = '33333333-3333-3333-3333-333333333333';`,
      ).trim();
      check("draft venue does not match", draft === "f");
      const before = run(
        ["-t", "-A"],
        `select (public.pvf_public_listings(null, null, null, 0, 1)->>'total');`,
      ).trim();
      check("unapproved operator is hidden", before === "10821");
      run([], `update pvf.venues set state = 'approved' where id = '33333333-3333-3333-3333-333333333333';`);
      const after = run(
        ["-t", "-A"],
        `select pvf.matches(v, b),
                (public.pvf_public_listings(null, null, null, 0, 1)->>'total'),
                (public.pvf_public_listings('portland', null, null, 0, 1)->>'total')
         from pvf.venues v, pvf.briefs b
         where v.id = '33333333-3333-3333-3333-333333333333';`,
      ).trim();
      const portland = run(
        ["-t", "-A"],
        `select count(*) from pvf.listings where metro = 'portland';`,
      ).trim();
      check("approved venue matches and is listed", after === `t|10822|${Number(portland) + 1}`);
      run([], `update pvf.listings set claim_status = 'claimed', suppressed_at = now() where id = 'pdx-0001';`);
      const file = fs
        .readdirSync(seedDir)
        .filter((name) => name.startsWith("01_listings_"))
        .find((name) => fs.readFileSync(path.join(seedDir, name), "utf8").includes("'pdx-0001'"));
      run(["-f", path.join(seedDir, file)]);
      const preserved = run(
        ["-t", "-A"],
        `select claim_status || ',' || (suppressed_at is not null)
         from pvf.listings where id = 'pdx-0001';`,
      ).trim();
      check("reseed keeps claim and suppression", preserved === "claimed,true");
      const hidden = run(
        ["-t", "-A"],
        `select public.pvf_public_listing('pdx-0001') is null;`,
      ).trim();
      check("suppressed listing is not public", hidden === "t");
      run([], `update pvf.listings set suppressed_at = null where id = 'pdx-0001';`);
      const request = run(
        ["-t", "-A"],
        `select public.pvf_listing_request('pdx-0001', 'claim', 'events@example.com', 'I operate this venue')->>'received';`,
      ).trim();
      check("claim request stored", request === "true");
      const domain = run(
        ["-t", "-A"],
        `select (public.pvf_claim_listing('pdx-0001', 'Ada Owner', 'Owner', 'events@ilovebigals.com', '5035550100')->>'review_status')
          || ',' ||
          (public.pvf_claim_listing('pdx-0001', 'Ada Owner', 'Owner', 'owner@gmail.com', '5035550101')->>'review_status');`,
      ).trim();
      check("claim domain match", domain === "domain_matched,manual_review");
      const party = run(
        ["-t", "-A"],
        `select public.pvf_party_post(
           'Birthday party', 'Birthday or celebration', 'Oakland', 'June 12', 24, '$1500',
           'ada@example.com', '/birthday-party-venues/oakland', null)->>'received';`,
      ).trim();
      check("party post stored", party === "true");
      const search = run(
        ["-t", "-A"],
        `select (public.pvf_public_listings(null, 'Beaverton', 'Big Al''s', 0, 5)->>'total');`,
      ).trim();
      check("city and name search", Number(search) >= 1);
      spawnSync("dropdb", ["--if-exists", db]);
    }
  }
}

check(
  "venue_site spaces without a source url are dropped",
  seed.spaces.every((space) => space.source_type !== "venue_site" || Boolean(space.source_url)),
);
check(
  "venue_site competitor sources are dropped",
  seed.sources.every(
    (source) => source.source_type !== "venue_site" || !isCompetitorUrl(source.url),
  ),
);
check(
  "accessibility notes drop ADA/ACA and non-access segments",
  seed.listings.every((listing) => {
    const notes = listing.accessibility_notes || "";
    if (/ADA\/ACA/i.test(notes)) return false;
    if (!notes) return true;
    return notes.split(/\s*\|\s*/).every((part) => cleanAccessibilityNotes(part) === part.trim());
  }) &&
    cleanAccessibilityNotes("ADA/ACA accessible | OSM wheelchair tag: yes | Upstairs yoga studio") ===
      "OSM wheelchair tag: yes",
);
check(
  "filtered price and parking lines do not solely support listing capacity",
  seed.listings.every((listing) => {
    const cap = [listing.max_capacity_any, listing.max_seated_capacity, listing.max_standing_capacity]
      .filter((n) => n != null)
      .map(Number);
    if (!cap.length) return true;
    const rows = spaces.get(listing.id) || [];
    const parkingCaps = new Set(
      rows
        .filter((space) => isPriceOrParkingLine(space.name))
        .flatMap((space) => [space.max_capacity, space.seated_capacity, space.standing_capacity])
        .filter((n) => n != null),
    );
    if (![...cap].some((n) => parkingCaps.has(n))) return true;
    const kept = new Set(
      publicSpaces(rows)
        .filter((space) => !isPriceOrParkingLine(space.name))
        .flatMap((space) => [space.max_capacity, space.seated_capacity, space.standing_capacity])
        .filter((n) => n != null),
    );
    return cap.every((n) => !parkingCaps.has(n) || kept.has(n));
  }),
);
check(
  "summaries do not list filtered room headings",
  seed.listings.every((listing) => {
    const summary = listing.summary || "";
    return !/\b(?:Good to know|Group size|Shared cocktails|Additional Event Spaces)\b/i.test(summary);
  }) &&
    !(seed.listings.find((row) => row.id === "bos-0039")?.summary || "").includes("Good to know"),
);
check(
  "known non-party prices stay unclassified",
  venuePriceLines(seed.listings.find((row) => row.id === "bos-0039")).length === 0 &&
    venuePriceLines(seed.listings.find((row) => row.id === "phx-0244")).length === 0 &&
    venuePriceLines(seed.listings.find((row) => row.id === "atl-0096")).length === 0,
);
check(
  "brand title omits the suffix only past 60 characters",
  brandTitle("Short venue title") === `Short venue title${TITLE_SUFFIX}` &&
    brandTitle("A venue title that is already long enough to pass sixty") ===
      "A venue title that is already long enough to pass sixty",
);
check(
  "every metro id prefix is accepted by the marketplace regex",
  [...new Set(seed.listings.map((row) => row.id.slice(0, 3)))].every((prefix) =>
    new RegExp("^[a-z]{3}-\\d{4}$").test(`${prefix}-0001`),
  ) &&
    (marketplace.match(/\^\[a-z\]\{3\}-\\d\{4\}\$/g) || []).length === 4 &&
    !marketplace.includes("pdx|sfo|sea|lax|san|sac") &&
    fs
      .readFileSync(path.join(root, "supabase/migrations/20261223120000_public_listing_all_metros.sql"), "utf8")
      .includes("^[a-z]{3}-[0-9]{4}$"),
);
check(
  "requested non-room headings are filtered",
  [
    "good to know",
    "group size",
    "guests",
    "square footage",
    "know first",
    "weddings",
    "accommodations",
    "group dining",
    "venues in other cities",
    "beverage & bar service",
    "hourly rates",
    "private suites for vips",
    "shared cocktails",
    "signature specs",
  ].every((name) => isFilteredRoomName(name)),
);
check(
  "homepage and rendered documents keep the brand in og:site_name",
  home.includes('property="og:site_name" content="PartyVenueFinder.com"') &&
    renderForVenuesPage().includes('property="og:site_name" content="PartyVenueFinder.com"'),
);

const citiesHub = fs.readFileSync(path.join(root, "public/cities/index.html"), "utf8");
check("cities hub does not print a zero guide count", !citiesHub.includes(">0 guides<") && !citiesHub.includes(">0 guide<"));
check(
  "year-like and limit numbers are not treated as venue capacity",
  isUnprovenYearCapacity(2026, "Seated up to 2026") &&
    isUnprovenYearCapacity(1986, "since 1986") &&
    isMachineMadeCapacityEvidence("Seated up to 2026") &&
    !hasRealCapacityWording("Seated up to 2026", 2026) &&
    hasRealCapacityWording("Maximum capacity - 2000 reception", 2000) &&
    !isUnprovenYearCapacity(2000, "Standing/reception up to 2000", "dfw-0180") &&
    seed.listings.find((row) => row.id === "dfw-0180")?.max_capacity_any === 2000 &&
    isFalseCapacityEvidence("up to 6 people per golf bay") &&
    isFalseCapacityEvidence("4 guests per bowling lane") &&
    isFalseCapacityEvidence("parties of 6 or more") &&
    isFalseCapacityEvidence("groups larger than 25 people") &&
    isFalseCapacityEvidence("reservation limit 8") &&
    !isFalseCapacityEvidence("Our Private Dining Room accommodates up to 10 guests") &&
    !isFalseCapacityEvidence(
      ") for groups of up to 40 with both rooms combined. A full catering menu is available for groups of 15 or more upon request.",
      "",
      [40],
    ) &&
    !isFalseCapacityEvidence(
      "buy outs for parties of 35 or more up to full lounge buy outs for parties over 50 and up to 250.",
      "Full Buy Outs",
      [250],
    ) &&
    !isFalseCapacityEvidence(
      "set menus for parties of 20 or more and buyouts are available up to 200 guests",
      "",
      [200],
    ) &&
    isFalseCapacityEvidence(
      "For parties larger than 6 guests, you can book a private party in The Greenhouse.",
      "",
      [6],
    ) &&
    isFalseCapacityEvidence("Party packages accommodate 6 bowlers per lane.", "", [6]) &&
    isFalseCapacityEvidence(
      "Outside food is welcome for groups of up to 8. Groups of 9 or more bringing outside food need to book a private space in advance.",
      "",
      [8],
    ) &&
    ["sp-pdx-00130", "sp-sea-00589", "sp-sfo-01322"].every((id) => {
      const space = seed.spaces.find((row) => row.id === id);
      return space && [space.max_capacity, space.seated_capacity, space.standing_capacity].some((n) => n != null);
    }) &&
    ["sp-lax-00805", "sp-sfo-02106", "sp-sea-00702"].every((id) => {
      const space = seed.spaces.find((row) => row.id === id);
      return !space || [space.max_capacity, space.seated_capacity, space.standing_capacity].every((n) => n == null);
    }) &&
    seed.listings.find((row) => row.id === "chi-0058")?.max_capacity_any === 225 &&
    seed.listings.find((row) => row.id === "atl-0083")?.max_capacity_any == null,
);
check(
  "catering and wifi figures are not treated as venue capacity",
  isCateringCapacityEvidence("serves 10-12 people") &&
    isCateringCapacityEvidence("small tray (10 people)", "Samosa") &&
    isCateringCapacityEvidence("feeds 6-8") &&
    isNonVenueCapacityEvidence("Wi-Fi up to 750Mbps") &&
    !isNonVenueCapacityEvidence(
      "reserved independently or in combination with the Whey Bar to serve up to 85 guests",
    ) &&
    !isNonVenueCapacityEvidence(
      "Serve up to 50 people for any Private Event at the Mediterranean Bistro",
    ),
);
check(
  "public copy no longer promises verified venues are already replying",
  !home.includes("Only verified venues reply") &&
    !partyJs.includes("Verified venues that match can respond") &&
    partyJs.includes("Your request was saved"),
);
const tests = spawnSync(process.execPath, [path.join(root, "scripts/test-party-form.mjs")], {
  encoding: "utf8",
});
check("party form tests", tests.status === 0);
if (tests.status !== 0) console.error(tests.stdout + tests.stderr);

function walkHtml(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHtml(full, files);
    else if (entry.name === "index.html") files.push(full);
  }
  return files;
}
const builtHtml = walkHtml(path.join(root, "public"));
const cutoff = [];
const repeated = [];
const linkedVenues = new Set();
const noindexVenues = [];
for (const file of builtHtml) {
  const html = fs.readFileSync(file, "utf8");
  const robots = html.match(/name="robots" content="([^"]*)"/)?.[1] || "";
  const description = decode(
    html.match(/name="description" content="([^"]*)"/)?.[1] || "",
  );
  if (!robots.includes("noindex") && description && !/[.!?]$/.test(description))
    cutoff.push(path.relative(root, file));
  const venueMatch = file.match(/public\/venues\/([^/]+)\/index\.html$/);
  if (venueMatch) {
    const listing = seed.listings.find((row) => row.id === venueMatch[1]);
    const hood = String(listing?.neighborhood || "").trim();
    const city = String(listing?.city || "").trim();
    if (hood && city && hood.toLowerCase() === city.toLowerCase()) {
      if (html.includes(`in ${city}, ${city}`) || html.includes(`>${city}, ${city}<`))
        repeated.push(listing.id);
    }
    const address = html.match(/<dt>Address<\/dt><dd>([^<]*)<\/dd>/)?.[1] || "";
    if (city && address.includes(`${city}, ${city}`)) repeated.push(`${listing.id} address`);
    if (robots.includes("noindex")) noindexVenues.push(venueMatch[1]);
  }
  if (!robots.includes("noindex")) {
    for (const match of html.matchAll(/href="\/venues\/([^"]+)"/g)) linkedVenues.add(match[1]);
  }
}
const orphans = noindexVenues.filter((id) => !linkedVenues.has(id));
check("built descriptions end on a complete sentence", cutoff.length === 0);
if (cutoff.length) console.error(cutoff.slice(0, 8).join("\n"));
check("repeated city strings stay off venue pages", repeated.length === 0);
if (repeated.length) console.error(repeated.slice(0, 8).join("\n"));
check("noindex venue pages stay linked from a crawlable page", orphans.length === 0);
if (orphans.length) console.error(orphans.slice(0, 8).join("\n"));
check(
  "metro pages list venues with event details and keep New York, NY",
  fs.readFileSync(path.join(root, "public/metros/los-angeles/index.html"), "utf8").includes("venues with event details in Los Angeles") &&
    fs.readFileSync(path.join(root, "public/metros/los-angeles/index.html"), "utf8").includes("These venues have fewer published details. Browse them by city.") &&
    fs.readFileSync(path.join(root, "public/venues/nyc-0017/index.html"), "utf8").includes("New York, NY"),
);
const seoWording = [];
for (const file of builtHtml) {
  const html = fs.readFileSync(file, "utf8");
  const visible = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  if (/\b(?:indexable|noindex)\b/i.test(visible)) seoWording.push(path.relative(root, file));
}
check("visible public text never says indexable or noindex", seoWording.length === 0);
if (seoWording.length) console.error(seoWording.slice(0, 8).join("\n"));
check(
  "list shortening keeps room names that contain and",
  shortenListFromItems(
    "Named rooms include ",
    ["Food and Wine Room", "Patio", "Garden"],
    "",
    48,
  ) === "Named rooms include Food and Wine Room." &&
    !shortenListFromItems("Named rooms include ", ["Food and Wine Room", "Patio"], "", 80).includes("Named rooms include Food, Wine"),
);
check(
  "sentence splitting keeps abbreviations and venue names intact",
  splitSentences("Mr. Purple is a bar in St. Louis. Named rooms include the Main St. patio.").join(" | ") ===
    "Mr. Purple is a bar in St. Louis. | Named rooms include the Main St. patio." &&
    !endsWithAbbreviation("Mr. Purple is a bar in St. Louis.") &&
    endsWithAbbreviation("Meet us on Main St.") &&
    fitCompleteDescription("Mr. Purple is a bar in St. Louis. Named rooms include Food and Wine Room.").startsWith(
      "Mr. Purple",
    ) &&
    !endsWithAbbreviation(
      fitCompleteDescription("The venue is on Main St. in Portland. Availability is not confirmed."),
    ),
);

const dfw0213 = seed.listings.find((row) => row.id === "dfw-0213");
const msp0156 = seed.listings.find((row) => row.id === "msp-0156");
const dfw0213Page = renderVenuePage(
  dfw0213,
  spaces.get("dfw-0213") || [],
  images.get("dfw-0213") || [],
  sources.get("dfw-0213") || [],
  venueContext.contextFor(dfw0213),
);
const msp0156Page = renderVenuePage(
  msp0156,
  spaces.get("msp-0156") || [],
  images.get("msp-0156") || [],
  sources.get("msp-0156") || [],
  venueContext.contextFor(msp0156),
);
check(
  "dfw-0213 no longer uses the 817 area code as capacity",
  dfw0213?.max_capacity_any == null &&
    dfw0213?.max_seated_capacity == null &&
    dfw0213?.max_standing_capacity == null &&
    !/Up to 817|Seated 817|capacity up to 817|up to 817 guests/i.test(dfw0213Page) &&
    !dfw0213Page.includes("Up to 250 guests"),
);
check(
  "msp-0156 capacity is 28, not the 612 area code",
  msp0156?.max_capacity_any === 28 &&
    msp0156?.max_seated_capacity === 28 &&
    /(?:Up to 28|Seated 28|up to 28 guests)/i.test(msp0156Page) &&
    !/(?:Up to 612|Seated 612|capacity up to 612|up to 612 guests)/i.test(msp0156Page),
);
check(
  "blank listing capacity is not refilled from listing_max_capacity",
  seed.listings
    .filter((row) => row.max_capacity_any == null && row.max_seated_capacity == null && row.max_standing_capacity == null)
    .every((row) => cardCapacity(row) === ""),
);
check(
  "phone area code capacity is cleared only for machine-made evidence",
  phoneAreaCode("(817) 502-8850") === "817" &&
    phoneAreaCode("6129273299") === "612" &&
    isMachineMadeAreaCodeEvidence("Seated up to 817") &&
    isMachineMadeAreaCodeEvidence("Standing/reception up to 612") &&
    isMachineMadeAreaCodeEvidence("Up to 817 guests") &&
    isMachineMadeAreaCodeEvidence("Seated up to 125; Standing/reception up to 250") &&
    shouldClearAreaCodeCapacity(817, "Seated up to 817", "(817) 502-8850") &&
    shouldClearAreaCodeCapacity(817, "Up to 817 guests", "(817) 502-8850") &&
    !shouldClearAreaCodeCapacity(817, "The ballroom holds 817 guests", "(817) 502-8850") &&
    venueWordingSupportsCapacity("The ballroom holds 817 guests", 817) &&
    !shouldClearAreaCodeCapacity(100, "Seated up to 100", "(817) 502-8850") &&
    shouldClearListingAreaCodeCapacity(
      817,
      [{ capacity_evidence: "Seated up to 817" }],
      "Restaurant in Fort Worth, TX.",
      "(817) 502-8850",
    ) &&
    !shouldClearListingAreaCodeCapacity(
      817,
      [{ capacity_evidence: "The ballroom holds 817 guests" }],
      "",
      "(817) 502-8850",
    ),
);
const areaCodeHits = [];
for (const listing of seed.listings) {
  const rows = spaces.get(listing.id) || [];
  for (const field of ["max_capacity_any", "max_seated_capacity", "max_standing_capacity"]) {
    if (shouldClearListingAreaCodeCapacity(listing[field], rows, listing.summary, listing.phone))
      areaCodeHits.push(`${listing.id} ${field}`);
  }
  for (const space of publicSpaces(rows)) {
    for (const field of ["seated_capacity", "standing_capacity", "max_capacity"]) {
      if (shouldClearAreaCodeCapacity(space[field], space.capacity_evidence, listing.phone))
        areaCodeHits.push(`${space.id} ${field}`);
    }
  }
}
check("no remaining machine-made area-code capacities", areaCodeHits.length === 0);
if (areaCodeHits.length) console.error(areaCodeHits.slice(0, 12).join("\n"));

const venueOrderBreaks = [];
const spaceOrderBreaks = [];
for (const listing of seed.listings) {
  const any = listing.max_capacity_any;
  if (any == null) continue;
  if (
    (listing.max_seated_capacity != null && listing.max_seated_capacity > any) ||
    (listing.max_standing_capacity != null && listing.max_standing_capacity > any)
  )
    venueOrderBreaks.push(listing.id);
}
for (const space of publicSpaces(seed.spaces)) {
  if (space.max_capacity == null) continue;
  if (
    (space.seated_capacity != null && space.seated_capacity > space.max_capacity) ||
    (space.standing_capacity != null && space.standing_capacity > space.max_capacity)
  )
    spaceOrderBreaks.push(space.id);
}
check(
  "seated or standing above max is limited to the documented allowlist",
  venueOrderBreaks.every((id) => CAPACITY_ORDER_VENUE_ALLOWLIST.has(id)) &&
    spaceOrderBreaks.every((id) => CAPACITY_ORDER_SPACE_ALLOWLIST.has(id)) &&
    [...CAPACITY_ORDER_VENUE_ALLOWLIST].every((id) => venueOrderBreaks.includes(id)) &&
    [...CAPACITY_ORDER_SPACE_ALLOWLIST].every((id) => spaceOrderBreaks.includes(id)),
);
if (
  venueOrderBreaks.some((id) => !CAPACITY_ORDER_VENUE_ALLOWLIST.has(id)) ||
  spaceOrderBreaks.some((id) => !CAPACITY_ORDER_SPACE_ALLOWLIST.has(id))
)
  console.error(
    "capacity order breaks",
    venueOrderBreaks.filter((id) => !CAPACITY_ORDER_VENUE_ALLOWLIST.has(id)),
    spaceOrderBreaks.filter((id) => !CAPACITY_ORDER_SPACE_ALLOWLIST.has(id)),
  );

const capacityGuide = renderEditorialGuide("seated-vs-standing-capacity", seed.listings, {
  spaces: seed.spaces,
  thin: venueContext.thin,
});
const capacityStats = seatedStandingStats(seed.listings, seed.spaces, { thin: venueContext.thin });
const capacityLd = JSON.parse(capacityGuide.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const capacityGraph = capacityLd["@graph"] || [];
const capacityFaq = capacityGraph.find((node) => node["@type"] === "FAQPage");
const articleHtml = capacityGuide.match(/<article class="guide-article">([\s\S]*?)<\/article>/)?.[1] || "";
const visibleGuide = articleHtml
  .replace(/<section class="plan-guides"[\s\S]*?<\/section>/gi, " ")
  .replace(/<section aria-labelledby="metro-hubs-h"[\s\S]*?<\/section>/gi, " ")
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/\s+/g, " ")
  .trim();
const guideWords = visibleGuide.split(" ").filter(Boolean).length;
check(
  "seated vs standing guide uses computed first-party figures",
  capacityStats.rooms >= 600 &&
    capacityStats.venues >= 300 &&
    capacityGuide.includes(`median standing-to-seated ratio is ${String(Math.round(capacityStats.median * 100) / 100)}`) &&
    capacityGuide.includes(`n=${capacityStats.rooms.toLocaleString("en-US")} rooms`) &&
    capacityGuide.includes("venue-published seated and standing capacities") &&
    !capacityGuide.includes("venue-published prices") &&
    capacityGuide.includes('"dateModified":"2027-01-01"') &&
    capacityGuide.includes("1 January 2027") &&
    capacityGuide.includes("Planning a gathering of 8–40 guests") &&
    capacityGuide.includes("Published rooms sized for 8–16 and 17–40") &&
    capacityGuide.includes("/#brief") &&
    capacityGraph.some((node) => node["@type"] === "Article") &&
    capacityGraph.some((node) => node["@type"] === "BreadcrumbList") &&
    (capacityFaq?.mainEntity?.length || 0) >= 4 &&
    (capacityFaq?.mainEntity?.length || 0) <= 8 &&
    faqMatchProblems(capacityGuide).length === 0 &&
    capacityGuide.includes("<h1>How many guests fit seated vs standing?</h1>") &&
    capacityStats.examples.length >= 6 &&
    capacityStats.examples.length <= 8 &&
    capacityStats.examples.every((row) => capacityGuide.includes(`/venues/${row.listing.id}`)) &&
    capacityStats.examples.every((row) => !exampleBlockedSpaceIds(seed.listings, seed.spaces).has(row.space.id)) &&
    guideWords >= 1300 &&
    guideWords <= 1600 &&
    !/\b(?:indexable|noindex|seed|listing data tier)\b/i.test(visibleGuide),
);
if (guideWords < 1300 || guideWords > 1600) console.error("guide word count", guideWords);

check(
  "speed, time, and area units are not treated as guest capacity",
  capacityFollowedByNonGuestUnit("karts reach speeds of up to 45 mph", [45]) &&
    capacityFollowedByNonGuestUnit("cancel up to 48 hours", [48]) &&
    capacityFollowedByNonGuestUnit("514 sq. ft.", [514]) &&
    capacityFollowedByNonGuestUnit("setup takes 30 minutes", [30]) &&
    isFalseCapacityEvidence("karts reach speeds of up to 45 mph", "", [45]) &&
    isFalseCapacityEvidence("cancel up to 48 hours", "", [48]) &&
    isFalseCapacityEvidence("The mezzanine is 514 sq. ft.", "", [514]) &&
    !capacityFollowedByNonGuestUnit("Private dining room seats 45 guests", [45]) &&
    !isFalseCapacityEvidence("Our Private Dining Room accommodates up to 10 guests", "", [10]) &&
    !capacityFollowedByNonGuestUnit("holds 48 guests; cancel up to 48 hours", [48]),
);
check(
  "wrong-city detector flags another city and keeps local names",
  (() => {
    const listings = [
      { id: "chi-0092", name: "Hawksmoor Chicago", city: "Chicago", metro: "chicago", neighborhood: "River North", region_code: "IL" },
      { id: "dca-0099", name: "Columbus Club", city: "Arlington", metro: "washington_dc", neighborhood: "", region_code: "VA" },
      { id: "sea-0001", name: "Harbor Room", city: "Bellevue", metro: "seattle", neighborhood: "", region_code: "WA" },
    ];
    const indexListings = listings;
    const chicago = wrongCityWarnings({
      listings: indexListings,
      spaces: [
        {
          listing_id: "chi-0092",
          source_url: "https://thehawksmoor.com/us/locations/boston/private-dining/",
        },
      ],
      images: [],
    });
    const club = wrongCityWarnings({
      listings: indexListings,
      spaces: [],
      images: [
        {
          listing_id: "dca-0099",
          source_page_url: "https://columbusclub.example/arlington/events",
          image_url: "https://columbusclub.example/photos/columbus-club-room.jpg",
        },
      ],
    });
    const suburb = wrongCityWarnings({
      listings: indexListings,
      spaces: [
        {
          listing_id: "sea-0001",
          source_url: "https://harbor.example/seattle/bellevue/private-dining",
        },
      ],
      images: [],
    });
    return chicago.length === 1 && club.length === 0 && suburb.length === 0;
  })(),
);
check(
  "room-name warnings flag another city or sibling listing and keep local room names",
  (() => {
    const listings = [
      {
        id: "dfw-0049",
        name: "Del Frisco's Grille - McKinney Ave - Uptown",
        city: "Dallas",
        metro: "dallas_fort_worth",
        neighborhood: "Uptown",
        region_code: "TX",
        website_url: "https://www.delfriscosgrille.com/",
      },
      {
        id: "dfw-0100",
        name: "Del Frisco's Grille - Plano",
        city: "Plano",
        metro: "dallas_fort_worth",
        neighborhood: "",
        region_code: "TX",
        website_url: "https://www.delfriscosgrille.com/plano",
      },
      {
        id: "sea-0100",
        name: "Harbor Hotel",
        city: "Seattle",
        metro: "seattle",
        neighborhood: "",
        region_code: "WA",
        website_url: "https://harborhotel.example/",
      },
      {
        id: "chi-0100",
        name: "Loop Hotel",
        city: "Chicago",
        metro: "chicago",
        neighborhood: "",
        region_code: "IL",
        website_url: "https://loophotel.example/",
      },
    ];
    const index = buildCityIndex(listings);
    const plano = roomNameNamesDifferentPlace("Plano, TX - Mezzanine", listings[0], index);
    const localSeattle = roomNameNamesDifferentPlace("Seattle Room", listings[2], index);
    const otherSeattle = roomNameNamesDifferentPlace("Seattle Room", listings[3], index);
    const sibling = roomNameMatchesSiblingListing(
      { name: "Del Frisco's Grille - Plano", name_published: true },
      listings[0],
      new Map([
        [
          "delfriscosgrille.com",
          [
            { id: "dfw-0049", name: "del frisco s grille mckinney ave uptown" },
            { id: "dfw-0100", name: "del frisco s grille plano" },
          ],
        ],
      ]),
    );
    const warnings = wrongCityWarnings({
      listings,
      spaces: [
        {
          id: "sp-dfw-00081",
          listing_id: "dfw-0049",
          name: "Plano, TX - Private Dining Room",
          name_published: true,
          source_url: "https://www.delfriscosgrille.com/private-events/",
        },
        {
          id: "sp-sea-00001",
          listing_id: "sea-0100",
          name: "Seattle Room",
          name_published: true,
          source_url: "https://harborhotel.example/rooms",
        },
        {
          id: "sp-dfw-00999",
          listing_id: "dfw-0049",
          name: "Del Frisco's Grille - Plano",
          name_published: true,
          source_url: "https://www.delfriscosgrille.com/private-events/",
        },
      ],
      images: [],
    });
    return (
      plano === "plano" &&
      localSeattle === "" &&
      otherSeattle === "seattle" &&
      sibling === "del frisco s grille plano" &&
      warnings.some((row) => row.kind === "room_name" && row.space_id === "sp-dfw-00081") &&
      warnings.some((row) => row.kind === "sibling_name" && row.space_id === "sp-dfw-00999") &&
      warnings.every((row) => row.space_id !== "sp-sea-00001")
    );
  })(),
);
const cityWarnings = wrongCityWarnings({
  listings: seed.listings,
  spaces: seed.spaces,
  images: seed.images,
});
console.log(`wrong-city warnings: ${cityWarnings.length}`);
for (const warning of cityWarnings) {
  console.log(
    `warning ${warning.kind} ${warning.listing_id} ${warning.space_id || ""} ${warning.city} named ${warning.named_city} ${warning.url}`,
  );
}

check(
  "add-on, coaching, and tour prices stay unclassified",
  classifiedPrices("Shared cocktails +$15 per person One shared cocktail for every 4 guests.").every(
    (row) => row.type !== "per_person",
  ) &&
    classifiedPrices("Cost: $150 plus $25 per person Video Swing Analysis").every(
      (row) => row.type !== "per_person",
    ) &&
    classifiedPrices("Tour Price: Starting at $62 per person Package: Minimum of 30 Person").every(
      (row) => row.type !== "per_person",
    ) &&
    classifiedPrices("Private events from $70 per guest").some((row) => row.type === "per_person") &&
    venuePriceLines(seed.listings.find((row) => row.id === "bos-0039")).length === 0 &&
    venuePriceLines(seed.listings.find((row) => row.id === "phx-0244")).length === 0 &&
    venuePriceLines(seed.listings.find((row) => row.id === "atl-0096")).length === 0 &&
    !seed.listings.find((row) => row.id === "bos-0039")?.published_pricing_text &&
    !seed.listings.find((row) => row.id === "phx-0244")?.published_pricing_text &&
    !seed.listings.find((row) => row.id === "atl-0096")?.published_pricing_text,
);

const csvVenues = new Map(
  parseCsv(fs.readFileSync(path.join(root, "data/seed/venues.csv"), "utf8")).map((row) => [row.venue_id, row]),
);
const syncMismatches = [];
for (const id of PRODUCTION_SYNC_LISTING_IDS) {
  const listing = seed.listings.find((row) => row.id === id);
  const csv = csvVenues.get(id);
  if (!listing || !csv) {
    syncMismatches.push(id);
    continue;
  }
  const loaded = {
    max_capacity_any: listing.max_capacity_any == null ? "" : String(listing.max_capacity_any),
    max_seated_capacity: listing.max_seated_capacity == null ? "" : String(listing.max_seated_capacity),
    max_standing_capacity: listing.max_standing_capacity == null ? "" : String(listing.max_standing_capacity),
    capacity_confidence: listing.capacity_confidence || "",
    one_line_summary: listing.summary || "",
    events_page_url: listing.events_page_url || "",
    published_pricing_text: listing.published_pricing_text || "",
    location_name: listing.name || "",
    address_line1: listing.address_line1 || "",
    postal_code: listing.postal_code || "",
    neighborhood: listing.neighborhood || "",
    lat: listing.lat || "",
    lng: listing.lng || "",
    website_url: listing.website_url || "",
    inquiry_url: listing.inquiry_url || "",
    phone: listing.phone || "",
    contact_email: listing.contact_email || "",
  };
  for (const field of PRODUCTION_SYNC_LISTING_FIELDS) {
    if ((csv[field] || "") !== loaded[field]) syncMismatches.push(`${id} ${field}`);
  }
}
check("production sync listing values survive the cleaner", syncMismatches.length === 0);
if (syncMismatches.length) console.error("sync mismatches", syncMismatches.slice(0, 20));

check(
  "hidden listings stay out of the seed",
  HIDDEN_LISTING_IDS.length === 128 &&
    HIDDEN_LISTING_IDS.every((id) => !seed.listings.some((row) => row.id === id)),
);
const hiddenPublicHits = [];
function walkHidden(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHidden(full);
    else if (/\.(html|json|txt|xml)$/.test(entry.name)) {
      const text = fs.readFileSync(full, "utf8");
      for (const id of HIDDEN_LISTING_IDS) {
        if (text.includes(id)) hiddenPublicHits.push(`${path.relative(root, full)} ${id}`);
      }
    }
  }
}
walkHidden(path.join(root, "public"));
check("removed venue ids stay out of generated pages", hiddenPublicHits.length === 0);
if (hiddenPublicHits.length) console.error(hiddenPublicHits.slice(0, 20).join("\n"));
check(
  "homepage links all planning guides",
  home.includes('href="/guides/seated-vs-standing-capacity"') &&
    home.includes('href="/guides/private-room-for-20-guests"') &&
    home.includes('href="/guides/private-dining-cost-for-20-guests"') &&
    home.includes('href="/guides/private-room-vs-restaurant-buyout"') &&
    home.includes('href="/guides/questions-to-ask-before-booking-a-party-venue"') &&
    home.includes('href="/guides/food-and-beverage-minimums-explained"') &&
    home.includes('href="/guides/kids-birthday-party-venue-cost"') &&
    home.includes('href="/guides/event-space-hourly-rental-cost"') &&
    home.includes('href="/guides/party-venues-that-allow-outside-food"') &&
    home.includes('href="/guides/private-dining-room-for-20-guests"'),
);
const sharedImageProblems = findSharedImageProblems(seed.listings, seed.images);
check("shared images stay within 300 m or on the allowlist", sharedImageProblems.length === 0);
if (sharedImageProblems.length) console.error(sharedImageProblems.slice(0, 12));
const duplicateWarnings = findDuplicateListingWarnings(seed.listings);
console.log(`duplicate listing warnings: ${duplicateWarnings.length}`);
for (const row of duplicateWarnings.slice(0, 40)) {
  console.log(`  ${row.left} / ${row.right}: ${row.why}`);
}

const twentyGuide = renderEditorialGuide("private-room-for-20-guests", seed.listings, {
  spaces: seed.spaces,
  thin: venueContext.thin,
});
const twentyStats = twentyGuestRoomStats(seed.listings, seed.spaces);
const twentyLd = JSON.parse(twentyGuide.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const twentyGraph = twentyLd["@graph"] || [];
const twentyFaq = twentyGraph.find((node) => node["@type"] === "FAQPage");
const twentyArticle = twentyGuide.match(/<article class="guide-article">([\s\S]*?)<\/article>/)?.[1] || "";
const twentyVisible = twentyArticle
  .replace(/<section class="plan-guides"[\s\S]*?<\/section>/gi, " ")
  .replace(/<section aria-labelledby="metro-hubs-h"[\s\S]*?<\/section>/gi, " ")
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/\s+/g, " ")
  .trim();
const twentyWords = twentyVisible.split(" ").filter(Boolean).length;
check(
  "private room for 20 guide uses computed first-party figures",
  twentyStats.rooms >= 20 &&
    twentyStats.venues >= 10 &&
    twentyGuide.includes(`${twentyStats.rooms.toLocaleString("en-US")} named rooms`) &&
    twentyGuide.includes("/guides/private-dining-cost-for-20-guests") &&
    twentyGuide.includes("/guides/seated-vs-standing-capacity") &&
    twentyGuide.includes("named rooms whose venue website publishes a capacity") &&
    twentyGraph.some((node) => node["@type"] === "Article") &&
    twentyGraph.some((node) => node["@type"] === "BreadcrumbList") &&
    (twentyFaq?.mainEntity?.length || 0) >= 4 &&
    twentyGuide.includes("<h1>How do you book a private room for about 20 guests?</h1>") &&
    twentyStats.examples.every((row) => twentyGuide.includes(`/venues/${row.listing.id}`)) &&
    twentyStats.examples.every((row) => !exampleBlockedSpaceIds(seed.listings, seed.spaces).has(row.space.id)) &&
    twentyStats.metros.every((row) => row.rooms >= 10) &&
    twentyWords >= 650 &&
    twentyWords <= 1200 &&
    !/\b(?:indexable|noindex|seed|listing data tier)\b/i.test(twentyVisible) &&
    !twentyGuide.includes("aggregateRating"),
);
if (twentyWords < 650 || twentyWords > 1200) console.error("twenty guide word count", twentyWords);

function visibleGuideWords(html) {
  const article = html.match(/<article class="guide-article">([\s\S]*?)<\/article>/)?.[1] || "";
  const visible = article
    .replace(/<nav class="crumbs"[\s\S]*?<\/nav>/gi, " ")
    .replace(/<section class="plan-guides"[\s\S]*?<\/section>/gi, " ")
    .replace(/<section aria-labelledby="metro-hubs-h"[\s\S]*?<\/section>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return visible.split(" ").filter(Boolean).length;
}

function faqMatchProblems(html) {
  const problems = [];
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const faq = (ld["@graph"] || []).find((node) => node["@type"] === "FAQPage");
  const visible = [...html.matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)].map(
    (match) => ({
      q: match[1]
        .replaceAll("&amp;", "&")
        .replaceAll("&quot;", '"')
        .replaceAll("&#39;", "'")
        .replaceAll("&lt;", "<")
        .replaceAll("&gt;", ">"),
      a: match[2]
        .replaceAll("&amp;", "&")
        .replaceAll("&quot;", '"')
        .replaceAll("&#39;", "'")
        .replaceAll("&lt;", "<")
        .replaceAll("&gt;", ">"),
    }),
  );
  if (!faq) problems.push("missing FAQPage");
  else if ((faq.mainEntity?.length || 0) !== visible.length) problems.push("faq count mismatch");
  else {
    faq.mainEntity.forEach((item, index) => {
      if (item.name !== visible[index].q) problems.push(`question mismatch ${index}`);
      if (item.acceptedAnswer?.text !== visible[index].a) problems.push(`answer mismatch ${index}`);
    });
  }
  return problems;
}

const roomsTwentyGuide = renderEditorialGuide("private-dining-room-for-20-guests", seed.listings, {
  spaces: seed.spaces,
  thin: venueContext.thin,
});
const roomsTwentyStats = roomsForTwentyStats(seed.listings, seed.spaces, { thin: venueContext.thin });
const roomsTwentyLd = JSON.parse(roomsTwentyGuide.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const roomsTwentyGraph = roomsTwentyLd["@graph"] || [];
const roomsTwentyFaq = roomsTwentyGraph.find((node) => node["@type"] === "FAQPage");
const roomsTwentyWords = visibleGuideWords(roomsTwentyGuide);
const roomsTwentyFaqProblems = faqMatchProblems(roomsTwentyGuide);
check(
  "private dining room for 20 by metro guide uses computed first-party figures",
  roomsTwentyStats.rooms >= 20 &&
    roomsTwentyStats.venues >= 10 &&
    roomsTwentyStats.seatedRooms + roomsTwentyStats.maxRooms === roomsTwentyStats.rooms &&
    roomsTwentyGuide.includes(`${roomsTwentyStats.rooms.toLocaleString("en-US")} named rooms`) &&
    roomsTwentyGuide.includes("/guides/private-room-for-20-guests") &&
    roomsTwentyGuide.includes("by-metro view of rooms sized for about 20") &&
    roomsTwentyGuide.includes("/metros/portland") &&
    roomsTwentyGuide.includes("/metros/san-antonio") &&
    roomsTwentyGraph.some((node) => node["@type"] === "Article") &&
    roomsTwentyGraph.some((node) => node["@type"] === "BreadcrumbList") &&
    (roomsTwentyFaq?.mainEntity?.length || 0) >= 4 &&
    (roomsTwentyFaq?.mainEntity?.length || 0) <= 6 &&
    roomsTwentyFaqProblems.length === 0 &&
    roomsTwentyWords >= 900 &&
    !/\b(?:indexable|noindex|seed|listing data tier)\b/i.test(roomsTwentyGuide) &&
    !roomsTwentyGuide.includes("aggregateRating") &&
    !roomsTwentyGuide.includes('"@type":"Offer"'),
);
if (roomsTwentyFaqProblems.length) console.error(roomsTwentyFaqProblems.join("\n"));
if (roomsTwentyWords < 900) console.error("rooms for twenty guide word count", roomsTwentyWords);

const expandedGuideSlugs = [
  "food-and-beverage-minimums-explained",
  "private-dining-cost-for-20-guests",
  "private-room-vs-restaurant-buyout",
  "questions-to-ask-before-booking-a-party-venue",
];
const expandedGuideProblems = [];
for (const slug of expandedGuideSlugs) {
  const html = renderEditorialGuide(slug, seed.listings, {
    spaces: seed.spaces,
    thin: venueContext.thin,
    packages: packageLoad.packages,
    hourlyRates: rateLoad.rates,
    outsideFoodRules: ruleLoad.rules,
  });
  const words = visibleGuideWords(html);
  const faqProblems = faqMatchProblems(html);
  if (words < 900) expandedGuideProblems.push(`${slug} word count ${words}`);
  if (faqProblems.length) expandedGuideProblems.push(`${slug} ${faqProblems.join(", ")}`);
}
check("expanded editorial guides have 900 words and matching FAQ markup", expandedGuideProblems.length === 0);
if (expandedGuideProblems.length) console.error(expandedGuideProblems.join("\n"));

const birthdayGuide = renderEditorialGuide("kids-birthday-party-venue-cost", seed.listings, {
  packages: packageLoad.packages,
});
const birthdayStats = birthdayCostStats(packageLoad.packages, seed.listings);
const birthdayLd = JSON.parse(birthdayGuide.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const birthdayGraph = birthdayLd["@graph"] || [];
const birthdayFaq = birthdayGraph.find((node) => node["@type"] === "FAQPage");
const birthdayArticle = birthdayGuide.match(/<article class="guide-article">([\s\S]*?)<\/article>/)?.[1] || "";
const birthdayVisible = birthdayArticle
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/\s+/g, " ")
  .trim();
check(
  "kids birthday cost guide uses computed first-party figures",
  birthdayStats.overall.n === 96 &&
    Math.round(birthdayStats.overall.median) === 350 &&
    birthdayGuide.includes("<h1>How much does a kids&#39; birthday party venue cost?</h1>") &&
    birthdayGuide.includes(`median of ${birthdayStats.overall.n} operators`) &&
    birthdayGuide.includes("before tax and tip") &&
    birthdayGuide.includes("weekday-only") &&
    birthdayGuide.includes("not a random sample") &&
    birthdayGuide.includes("/venues/chi-0209") &&
    birthdayGuide.includes("/venues/msp-0121") &&
    birthdayGuide.includes('"dateModified":"2026-12-25"') &&
    birthdayGraph.some((node) => node["@type"] === "Article") &&
    birthdayGraph.some((node) => node["@type"] === "BreadcrumbList") &&
    (birthdayFaq?.mainEntity?.length || 0) >= 4 &&
    !birthdayGuide.includes("aggregateRating") &&
    !birthdayGuide.includes('"@type":"Offer"') &&
    !/\b(?:indexable|noindex|seed|listing data tier)\b/i.test(birthdayVisible),
);
const packageVenueHtml = fs.existsSync(path.join(root, "public/venues/chi-0209/index.html"))
  ? fs.readFileSync(path.join(root, "public/venues/chi-0209/index.html"), "utf8")
  : "";
check(
  "venue pages with packages show the package table and omit quotes",
  packageVenueHtml.includes("Birthday party packages") &&
    packageVenueHtml.includes("Confirm the current price with the venue") &&
    packageVenueHtml.includes("https://www.10pinchicago.com/birthday-parties/") &&
    !packageVenueHtml.includes("Turkey - $32 Per Child") &&
    packageVenueHtml.includes("Spare"),
);

const hourlyGuide = renderEditorialGuide("event-space-hourly-rental-cost", seed.listings, {
  hourlyRates: rateLoad.rates,
});
const hourlyStats = hourlyCostStats(rateLoad.rates, seed.listings);
const hourlyLd = JSON.parse(hourlyGuide.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const hourlyGraph = hourlyLd["@graph"] || [];
const hourlyFaq = hourlyGraph.find((node) => node["@type"] === "FAQPage");
const hourlyArticle = hourlyGuide.match(/<article class="guide-article">([\s\S]*?)<\/article>/)?.[1] || "";
const hourlyVisible = hourlyArticle
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/\s+/g, " ")
  .trim();
check(
  "hourly rental cost guide uses computed first-party figures",
  hourlyStats.overall.n === 247 &&
    hourlyStats.overall.median === 150 &&
    hourlyStats.overall.q1 === 100 &&
    hourlyStats.overall.q3 === 275 &&
    hourlyStats.booking.median === 550 &&
    hourlyGuide.includes("<h1>How much does it cost to rent an event space per hour?</h1>") &&
    hourlyGuide.includes("often a weekday price or a small room") &&
    hourlyGuide.includes("not a random sample") &&
    hourlyGuide.includes("/venues/sfo-0843") &&
    hourlyGuide.includes("Room A") &&
    hourlyGuide.includes('"dateModified":"2026-12-26"') &&
    hourlyGraph.some((node) => node["@type"] === "Article") &&
    hourlyGraph.some((node) => node["@type"] === "BreadcrumbList") &&
    (hourlyFaq?.mainEntity?.length || 0) >= 4 &&
    !hourlyGuide.includes("aggregateRating") &&
    !hourlyGuide.includes('"@type":"Offer"') &&
    !/\b(?:indexable|noindex|seed|listing data tier)\b/i.test(hourlyVisible),
);
const hourlyVenueHtml = fs.existsSync(path.join(root, "public/venues/sfo-0843/index.html"))
  ? fs.readFileSync(path.join(root, "public/venues/sfo-0843/index.html"), "utf8")
  : "";
check(
  "venue pages with hourly rates show the rate table and omit quotes",
  hourlyVenueHtml.includes("Hourly rental rates") &&
    hourlyVenueHtml.includes("Confirm the current price with the venue") &&
    hourlyVenueHtml.includes("Room A") &&
    hourlyVenueHtml.includes("$50 per hour") &&
    !hourlyVenueHtml.includes("Monday to Friday reservations only") &&
    !hourlyVenueHtml.includes("$50–$279 per hour"),
);

const outsideFoodGuide = renderEditorialGuide("party-venues-that-allow-outside-food", seed.listings, {
  outsideFoodRules: ruleLoad.rules,
});
const outsideFoodGuideStats = outsideFoodStats(ruleLoad.rules, seed.listings);
const outsideFoodLd = JSON.parse(
  outsideFoodGuide.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1],
);
const outsideFoodGraph = outsideFoodLd["@graph"] || [];
const outsideFoodFaq = outsideFoodGraph.find((node) => node["@type"] === "FAQPage");
const outsideFoodArticle =
  outsideFoodGuide.match(/<article class="guide-article">([\s\S]*?)<\/article>/)?.[1] || "";
const outsideFoodVisible = outsideFoodArticle
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/\s+/g, " ")
  .trim();
check(
  "outside food guide uses computed first-party figures",
  outsideFoodGuideStats.food.n === 607 &&
    outsideFoodGuideStats.food.counts.own_food === 187 &&
    outsideFoodGuideStats.ownFoodVenues.length === 193 &&
    outsideFoodGuide.includes("<h1>Which party venues let you bring your own food?</h1>") &&
    outsideFoodGuide.includes("do not describe all venues") &&
    outsideFoodGuide.includes("Confirm the current rule in writing") &&
    outsideFoodGuide.includes("/venues/") &&
    outsideFoodGuide.includes('"dateModified":"2026-12-26"') &&
    outsideFoodGraph.some((node) => node["@type"] === "Article") &&
    outsideFoodGraph.some((node) => node["@type"] === "BreadcrumbList") &&
    (outsideFoodFaq?.mainEntity?.length || 0) >= 4 &&
    !outsideFoodGuide.includes("aggregateRating") &&
    !outsideFoodGuide.includes('"@type":"Offer"') &&
    !/\b(?:indexable|noindex|seed|listing data tier)\b/i.test(outsideFoodVisible),
);
const outsideFoodVenueHtml = fs.existsSync(path.join(root, "public/venues/atl-0005/index.html"))
  ? fs.readFileSync(path.join(root, "public/venues/atl-0005/index.html"), "utf8")
  : "";
check(
  "venue pages with outside food rules show the rules block and omit quotes",
  outsideFoodVenueHtml.includes("Outside food and drink rules") &&
    outsideFoodVenueHtml.includes("Confirm the current rule in writing with the venue") &&
    outsideFoodVenueHtml.includes("Outside food is not allowed") &&
    outsideFoodVenueHtml.includes("https://bigplayatl.com/parties") &&
    !outsideFoodVenueHtml.includes("No outside food or drink other than cake.") &&
    !outsideFoodVenueHtml.includes("Yes — cake is the one outside food item allowed."),
);

check(
  "stored lastmod state covers current sitemap urls",
  fs.existsSync(path.join(root, "data/lastmod.json")) &&
    sitemapEntries.every((entry) => {
      const urlPath = pathFromLoc(entry.loc);
      const stored = lastmodState.pages[urlPath];
      return Boolean(stored?.hash) && stored.hash === sitemapHashes.get(urlPath) && entry.lastmod === stored.date;
    }),
);

const sitemapMetroPaths = METROS.map(([, , slug]) => `/metros/${slug}`);
const sitemapGuidePaths = EDITORIAL_GUIDES.map((guide) => guide.path);
function pageHtml(urlPath) {
  if (urlPath === "/") return fs.readFileSync(path.join(root, "public/index.html"), "utf8");
  return fs.readFileSync(path.join(root, "public", urlPath.slice(1), "index.html"), "utf8");
}
function hrefsOn(html) {
  return new Set([...html.matchAll(/href="(\/[^"#?]*)"/g)].map((match) => match[1]));
}
const discoveryProblems = [];
const homeHrefs = hrefsOn(home);
for (const metroPath of sitemapMetroPaths) {
  if (!homeHrefs.has(metroPath)) discoveryProblems.push(`home missing ${metroPath}`);
}
for (const guidePath of sitemapGuidePaths) {
  if (!homeHrefs.has(guidePath)) discoveryProblems.push(`home missing ${guidePath}`);
}
if (!home.includes("Browse by metro")) discoveryProblems.push("home missing Browse by metro");
for (const [id, , slug] of METROS) {
  const html = pageHtml(`/metros/${slug}`);
  const hrefs = hrefsOn(html);
  for (const metroPath of sitemapMetroPaths) {
    if (metroPath !== `/metros/${slug}` && !hrefs.has(metroPath))
      discoveryProblems.push(`/metros/${slug} missing ${metroPath}`);
  }
  for (const guidePath of sitemapGuidePaths) {
    if (!hrefs.has(guidePath)) discoveryProblems.push(`/metros/${slug} missing ${guidePath}`);
  }
  if (!html.includes("Other metro areas") || !html.includes("Planning guides"))
    discoveryProblems.push(`/metros/${slug} missing discovery headings`);
}
const hubPaths = [
  ...pages.map((page) => page.path),
  ...capacityHubs.map((hub) => hub.path),
  ...categoryHubs.map((hub) => hub.path),
  ...hubs.map((hub) => `/cities/${hub.slug}`),
];
for (const hubPath of hubPaths) {
  const html = pageHtml(hubPath);
  const hrefs = hrefsOn(html);
  const metroId =
    pages.find((page) => page.path === hubPath)?.city?.metro ||
    [...capacityHubs, ...categoryHubs].find((hub) => hub.path === hubPath)?.city?.metro ||
    hubs.find((hub) => `/cities/${hub.slug}` === hubPath)?.metro;
  const metroHref = `/metros/${METROS.find(([metro]) => metro === metroId)?.[2] || ""}`;
  if (!metroId || !hrefs.has(metroHref)) discoveryProblems.push(`${hubPath} missing parent metro`);
  for (const guidePath of sitemapGuidePaths) {
    if (!hrefs.has(guidePath)) discoveryProblems.push(`${hubPath} missing ${guidePath}`);
  }
}
const guidesIndexHrefs = hrefsOn(pageHtml("/guides"));
for (const metroPath of sitemapMetroPaths) {
  if (!guidesIndexHrefs.has(metroPath)) discoveryProblems.push(`/guides missing ${metroPath}`);
}
for (const guide of EDITORIAL_GUIDES) {
  const hrefs = hrefsOn(pageHtml(guide.path));
  for (const other of sitemapGuidePaths) {
    if (other !== guide.path && !hrefs.has(other)) discoveryProblems.push(`${guide.path} missing ${other}`);
  }
  for (const metroPath of sitemapMetroPaths) {
    if (!hrefs.has(metroPath)) discoveryProblems.push(`${guide.path} missing ${metroPath}`);
  }
}
check("discovery links cover metros, guides, and parent hubs", discoveryProblems.length === 0);
if (discoveryProblems.length) console.error(discoveryProblems.slice(0, 20).join("\n"));

const unresolvedLinks = [];
function walkAllPublic(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkAllPublic(full);
    else if (entry.name.endsWith(".html")) {
      const html = fs.readFileSync(full, "utf8");
      for (const match of html.matchAll(/href="(\/[^"]*)"/g)) {
        if (!resolvePublicHref(match[1]) && unresolvedLinks.length < 20)
          unresolvedLinks.push(`${path.relative(root, full)} -> ${match[1]}`);
      }
    }
  }
}
walkAllPublic(path.join(root, "public"));
check("every internal href resolves", unresolvedLinks.length === 0);
if (unresolvedLinks.length) console.error(unresolvedLinks.join("\n"));

const sitemapIndexProblems = [];
for (const loc of sitemapLocs) {
  if (!loc.startsWith("https://partyvenuefinder.com")) continue;
  const urlPath = loc.replace("https://partyvenuefinder.com", "") || "/";
  if (urlPath.startsWith("/sitemap")) continue;
  if (redirectSources.has(urlPath)) sitemapIndexProblems.push(`redirected sitemap url ${urlPath}`);
  const file =
    urlPath === "/"
      ? path.join(root, "public/index.html")
      : path.join(root, "public", urlPath.slice(1), "index.html");
  if (!fs.existsSync(file)) {
    sitemapIndexProblems.push(`missing sitemap file ${urlPath}`);
    continue;
  }
  const robots = fs.readFileSync(file, "utf8").match(/<meta name="robots" content="([^"]*)"/)?.[1] || "";
  if (robots.includes("noindex")) sitemapIndexProblems.push(`noindex sitemap url ${urlPath}`);
}
check("sitemap urls are indexable and not redirected", sitemapIndexProblems.length === 0);
if (sitemapIndexProblems.length) console.error(sitemapIndexProblems.slice(0, 20).join("\n"));

if (failed.length) {
  console.error(failed.join("\n"));
  process.exit(1);
}
console.log("checks passed");
