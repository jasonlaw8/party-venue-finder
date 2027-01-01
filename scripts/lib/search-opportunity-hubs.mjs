// First-party comparison copy for hub pages that already earn Search Console impressions.
// Figures come only from venue_site rooms, typed prices, hourly rates, outside-food rules,
// and birthday packages. Nothing here invents lead times, parking, discounts, or availability.

import path from "node:path";
import { publicSpaces } from "./clean.mjs";
import { categoryLabel, esc, fmt, metroLabel, metroSlug, safeUrl } from "./format.mjs";
import { indefinite } from "./seo.mjs";
import { groupBy, loadSeed } from "./model.mjs";
import { citySlug } from "./landings.mjs";
import { namedSpaces } from "./seo.mjs";
import { money, venuePriceLines } from "./prices.mjs";
import {
  defaultPackagesPath,
  loadBirthdayPackages,
  packagesByVenue,
} from "./birthday-packages.mjs";
import {
  defaultHourlyRatesPath,
  loadHourlyRates,
  ratesByVenue,
} from "./hourly-rates.mjs";
import {
  defaultOutsideFoodRulesPath,
  loadOutsideFoodRules,
  ruleSentence,
  rulesByVenue,
} from "./outside-food-rules.mjs";

function occasionPhrase(occasion) {
  const text = String(occasion || "").trim();
  // "private dining" is a mass noun, so "a private dining" is ungrammatical.
  if (/^private dining$/i.test(text)) return text;
  return indefinite(text);
}

const ROOT = path.resolve(import.meta.dirname, "../..");

export const SEARCH_OPPORTUNITY_PATHS = [
  "/event-spaces/irvine",
  "/event-spaces/seattle",
  "/event-spaces/san-diego",
  "/event-spaces/burlingame",
  "/metros/sacramento",
  "/cities/seattle",
  "/event-spaces/menlo-park",
  "/event-spaces/west-hollywood",
  "/event-spaces/costa-mesa",
  "/event-spaces/portland",
  "/event-spaces/burbank",
  "/event-spaces/pasadena",
  "/graduation-party-venues/los-angeles",
  "/holiday-party-venues/san-jose",
  "/cities/pasadena",
  "/event-spaces/tacoma",
  "/event-spaces/walnut-creek",
  "/event-spaces/chula-vista",
  "/event-spaces/manhattan-beach",
  "/event-spaces/oceanside",
  "/cities/tacoma",
  "/cities/bellevue",
  "/rehearsal-dinner-venues/portland",
  "/birthday-party-venues/los-angeles",
  "/restaurant-private-rooms/berkeley",
  "/holiday-party-venues/seattle",
  "/event-spaces/torrance",
  "/holiday-party-venues/san-marcos",
  "/baby-bridal-shower-venues/seattle",
  "/private-dining-venues/los-angeles",
  "/private-dining-venues/seattle",
  "/metros/bay-area",
];

const TARGETS = {
  "/event-spaces/irvine": {
    place: "Irvine",
    metro: "los_angeles",
    intent: "Irvine event spaces",
    occasion: "event space",
    formOccasion: "Other gathering",
    title: "Irvine Event Spaces: Named Rooms and Capacities",
    guides: [
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/event-spaces/costa-mesa", label: "Costa Mesa event spaces" },
      { href: "/metros/los-angeles", label: "Los Angeles metro venues" },
    ],
  },
  "/event-spaces/seattle": {
    place: "Seattle",
    metro: "seattle",
    intent: "Seattle event spaces",
    occasion: "event space",
    formOccasion: "Other gathering",
    title: "Seattle Event Spaces: Hourly Rates and Rooms",
    guides: [
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
    ],
    related: [
      { href: "/cities/seattle", label: "Seattle party venues" },
      { href: "/holiday-party-venues/seattle", label: "Seattle holiday party venues" },
      { href: "/cities/bellevue", label: "Bellevue party venues" },
    ],
  },
  "/event-spaces/san-diego": {
    place: "San Diego",
    metro: "san_diego",
    intent: "San Diego event spaces",
    occasion: "event space",
    formOccasion: "Other gathering",
    title: "San Diego Event Spaces: Rooms and Hourly Rates",
    guides: [
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
      { href: "/guides/kids-birthday-party-venue-cost", label: "kids birthday party venue cost" },
    ],
    related: [
      { href: "/event-spaces/chula-vista", label: "Chula Vista event spaces" },
      { href: "/event-spaces/oceanside", label: "Oceanside event spaces" },
      { href: "/metros/san-diego", label: "San Diego metro venues" },
    ],
  },
  "/event-spaces/burlingame": {
    place: "Burlingame",
    metro: "bay_area",
    intent: "Burlingame event spaces",
    occasion: "event space",
    formOccasion: "Other gathering",
    title: "Burlingame Event Spaces: Named Rooms and Rules",
    guides: [
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/metros/bay-area", label: "Bay Area party venues" },
      { href: "/event-spaces/menlo-park", label: "Menlo Park event spaces" },
    ],
  },
  "/metros/sacramento": {
    place: "Sacramento",
    metro: "sacramento",
    intent: "Sacramento event venues",
    occasion: "event",
    formOccasion: "",
    title: "Sacramento Event Venues: Rooms, Rates, Rules",
    guides: [
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/cities/sacramento", label: "Sacramento city venues" },
      { href: "/metros/bay-area", label: "Bay Area party venues" },
    ],
  },
  "/cities/seattle": {
    place: "Seattle",
    metro: "seattle",
    intent: "Seattle party venues",
    occasion: "party",
    formOccasion: "",
    title: "Seattle Party Venues: Rooms, Prices, Cake Rules",
    guides: [
      { href: "/guides/private-room-for-20-guests", label: "private room for 20 guests" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/event-spaces/seattle", label: "Seattle event spaces" },
      { href: "/holiday-party-venues/seattle", label: "Seattle holiday party venues" },
      { href: "/baby-bridal-shower-venues/seattle", label: "Seattle shower venues" },
    ],
  },
  "/event-spaces/menlo-park": {
    place: "Menlo Park",
    metro: "bay_area",
    intent: "Menlo Park event spaces",
    occasion: "team meeting or event",
    formOccasion: "Other gathering",
    title: "Menlo Park Event Spaces: Rooms for Meetings",
    guides: [
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/event-spaces/burlingame", label: "Burlingame event spaces" },
      { href: "/metros/bay-area", label: "Bay Area party venues" },
    ],
  },
  "/event-spaces/west-hollywood": {
    place: "West Hollywood",
    metro: "los_angeles",
    intent: "West Hollywood event spaces",
    occasion: "event space",
    formOccasion: "Other gathering",
    title: "West Hollywood Event Spaces: Named Rooms",
    guides: [
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/private-room-vs-restaurant-buyout", label: "private room vs restaurant buyout" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/private-dining-venues/los-angeles", label: "Los Angeles private dining" },
      { href: "/metros/los-angeles", label: "Los Angeles metro venues" },
    ],
  },
  "/event-spaces/costa-mesa": {
    place: "Costa Mesa",
    metro: "los_angeles",
    intent: "Costa Mesa event spaces",
    occasion: "event space",
    formOccasion: "Other gathering",
    title: "Costa Mesa Event Spaces: Studio Rate and Rules",
    guides: [
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/event-spaces/irvine", label: "Irvine event spaces" },
      { href: "/metros/los-angeles", label: "Los Angeles metro venues" },
    ],
  },
  "/event-spaces/portland": {
    place: "Portland",
    metro: "portland",
    intent: "Portland event spaces",
    occasion: "event space",
    formOccasion: "Other gathering",
    title: "Portland Event Spaces: Downtown Rooms and Rates",
    guides: [
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
    ],
    related: [
      { href: "/rehearsal-dinner-venues/portland", label: "Portland rehearsal dinner venues" },
      { href: "/metros/portland", label: "Portland metro venues" },
    ],
  },
  "/event-spaces/burbank": {
    place: "Burbank",
    metro: "los_angeles",
    intent: "Burbank event spaces",
    occasion: "banquet or event",
    formOccasion: "Other gathering",
    title: "Burbank Banquet Halls and Event Spaces",
    guides: [
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/event-spaces/pasadena", label: "Pasadena event spaces" },
      { href: "/cities/pasadena", label: "Pasadena party venues" },
      { href: "/metros/los-angeles", label: "Los Angeles metro venues" },
    ],
  },
  "/event-spaces/pasadena": {
    place: "Pasadena",
    metro: "los_angeles",
    intent: "Pasadena event spaces",
    occasion: "event space",
    formOccasion: "Other gathering",
    title: "Pasadena Event Spaces: Banquet Rooms and Sizes",
    guides: [
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
    ],
    related: [
      { href: "/cities/pasadena", label: "Pasadena party venues" },
      { href: "/event-spaces/burbank", label: "Burbank event spaces" },
      { href: "/metros/los-angeles", label: "Los Angeles metro venues" },
    ],
  },
  "/graduation-party-venues/los-angeles": {
    place: "Los Angeles",
    metro: "los_angeles",
    intent: "Los Angeles graduation party venues",
    occasion: "graduation party",
    formOccasion: "Graduation",
    title: "Los Angeles Graduation Party Venues and Rooms",
    guides: [
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/private-room-for-20-guests", label: "private room for 20 guests" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/birthday-party-venues/los-angeles", label: "Los Angeles birthday party venues" },
      { href: "/private-dining-venues/los-angeles", label: "Los Angeles private dining" },
      { href: "/metros/los-angeles", label: "Los Angeles metro venues" },
    ],
  },
  "/holiday-party-venues/san-jose": {
    place: "San Jose",
    metro: "bay_area",
    intent: "San Jose holiday party venues",
    occasion: "holiday party",
    formOccasion: "Holiday party",
    title: "San Jose Holiday Party Venues and Minimums",
    guides: [
      { href: "/guides/food-and-beverage-minimums-explained", label: "food and beverage minimums" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/metros/bay-area", label: "Bay Area party venues" },
      { href: "/holiday-party-venues/seattle", label: "Seattle holiday party venues" },
    ],
  },
  "/cities/pasadena": {
    place: "Pasadena",
    metro: "los_angeles",
    intent: "Pasadena party venues",
    occasion: "party",
    formOccasion: "",
    title: "Pasadena Party Venues: Private Rooms and Sizes",
    guides: [
      { href: "/guides/private-room-for-20-guests", label: "private room for 20 guests" },
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/event-spaces/pasadena", label: "Pasadena event spaces" },
      { href: "/event-spaces/burbank", label: "Burbank event spaces" },
      { href: "/metros/los-angeles", label: "Los Angeles metro venues" },
    ],
  },
  "/event-spaces/tacoma": {
    place: "Tacoma",
    metro: "seattle",
    intent: "Tacoma event spaces",
    occasion: "event space",
    formOccasion: "Other gathering",
    title: "Tacoma Event Spaces: Downtown Rooms and Rates",
    guides: [
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
    ],
    related: [
      { href: "/cities/tacoma", label: "Tacoma party venues" },
      { href: "/event-spaces/seattle", label: "Seattle event spaces" },
      { href: "/metros/seattle", label: "Seattle metro venues" },
    ],
  },
  "/event-spaces/walnut-creek": {
    place: "Walnut Creek",
    metro: "bay_area",
    intent: "Walnut Creek event spaces",
    occasion: "banquet or meeting",
    formOccasion: "Other gathering",
    title: "Walnut Creek Banquet Halls and Meeting Rooms",
    guides: [
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/metros/bay-area", label: "Bay Area party venues" },
      { href: "/restaurant-private-rooms/berkeley", label: "Berkeley restaurant private rooms" },
    ],
  },
  "/event-spaces/chula-vista": {
    place: "Chula Vista",
    metro: "san_diego",
    intent: "Chula Vista event spaces",
    occasion: "event or wedding",
    formOccasion: "Other gathering",
    title: "Chula Vista Event Spaces and Wedding Venues",
    guides: [
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
    ],
    related: [
      { href: "/event-spaces/san-diego", label: "San Diego event spaces" },
      { href: "/metros/san-diego", label: "San Diego metro venues" },
    ],
  },
  "/event-spaces/manhattan-beach": {
    place: "Manhattan Beach",
    metro: "los_angeles",
    intent: "Manhattan Beach event venues",
    occasion: "event space",
    formOccasion: "Other gathering",
    title: "Manhattan Beach Event Venues Near the Beach",
    guides: [
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
    ],
    related: [
      { href: "/event-spaces/torrance", label: "Torrance event spaces" },
      { href: "/metros/los-angeles", label: "Los Angeles metro venues" },
    ],
  },
  "/event-spaces/oceanside": {
    place: "Oceanside",
    metro: "san_diego",
    intent: "Oceanside event spaces",
    occasion: "conference or event",
    formOccasion: "Other gathering",
    title: "Oceanside Event Spaces and Conference Rooms",
    guides: [
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/event-spaces/san-diego", label: "San Diego event spaces" },
      { href: "/holiday-party-venues/san-marcos", label: "San Marcos holiday party venues" },
      { href: "/metros/san-diego", label: "San Diego metro venues" },
    ],
  },
  "/cities/tacoma": {
    place: "Tacoma",
    metro: "seattle",
    intent: "Tacoma party venues",
    occasion: "party",
    formOccasion: "",
    title: "Tacoma Party Venues: Rooms, Rates, Small Groups",
    guides: [
      { href: "/guides/private-room-for-20-guests", label: "private room for 20 guests" },
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/event-spaces/tacoma", label: "Tacoma event spaces" },
      { href: "/cities/seattle", label: "Seattle party venues" },
      { href: "/metros/seattle", label: "Seattle metro venues" },
    ],
  },
  "/cities/bellevue": {
    place: "Bellevue",
    metro: "seattle",
    intent: "Bellevue event spaces",
    occasion: "party",
    formOccasion: "",
    title: "Bellevue Event Spaces and Party Venues",
    guides: [
      { href: "/guides/private-room-for-20-guests", label: "private room for 20 guests" },
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/cities/seattle", label: "Seattle party venues" },
      { href: "/event-spaces/seattle", label: "Seattle event spaces" },
      { href: "/metros/seattle", label: "Seattle metro venues" },
    ],
  },
  "/rehearsal-dinner-venues/portland": {
    place: "Portland",
    metro: "portland",
    intent: "Portland rehearsal dinner venues",
    occasion: "rehearsal dinner",
    formOccasion: "Rehearsal dinner",
    title: "Portland Rehearsal Dinner Venues and Hotel Rooms",
    guides: [
      { href: "/guides/private-room-vs-restaurant-buyout", label: "private room vs restaurant buyout" },
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/food-and-beverage-minimums-explained", label: "food and beverage minimums" },
    ],
    related: [
      { href: "/event-spaces/portland", label: "Portland event spaces" },
      { href: "/metros/portland", label: "Portland metro venues" },
    ],
  },
  "/birthday-party-venues/los-angeles": {
    place: "Los Angeles",
    metro: "los_angeles",
    intent: "Los Angeles birthday party venues",
    occasion: "birthday party",
    formOccasion: "Birthday party",
    title: "Los Angeles Birthday Party Venues and Packages",
    guides: [
      { href: "/guides/kids-birthday-party-venue-cost", label: "kids birthday party venue cost" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
      { href: "/guides/private-room-for-20-guests", label: "private room for 20 guests" },
    ],
    related: [
      { href: "/graduation-party-venues/los-angeles", label: "Los Angeles graduation party venues" },
      { href: "/private-dining-venues/los-angeles", label: "Los Angeles private dining" },
      { href: "/metros/los-angeles", label: "Los Angeles metro venues" },
    ],
  },
  "/restaurant-private-rooms/berkeley": {
    place: "Berkeley",
    metro: "bay_area",
    intent: "Berkeley restaurants with private rooms",
    occasion: "private dining",
    formOccasion: "Private dining",
    title: "Berkeley Restaurants With Private Rooms",
    guides: [
      { href: "/guides/private-dining-cost-for-20-guests", label: "private dining cost for 20 guests" },
      { href: "/guides/private-room-vs-restaurant-buyout", label: "private room vs restaurant buyout" },
      { href: "/guides/private-dining-room-for-20-guests", label: "private dining room for 20 guests" },
    ],
    related: [
      { href: "/metros/bay-area", label: "Bay Area party venues" },
      { href: "/event-spaces/walnut-creek", label: "Walnut Creek event spaces" },
    ],
  },
  "/holiday-party-venues/seattle": {
    place: "Seattle",
    metro: "seattle",
    intent: "Seattle holiday party venues",
    occasion: "holiday party",
    formOccasion: "Holiday party",
    title: "Seattle Holiday Party Venues: Rooms and Rules",
    guides: [
      { href: "/guides/food-and-beverage-minimums-explained", label: "food and beverage minimums" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/cities/seattle", label: "Seattle party venues" },
      { href: "/event-spaces/seattle", label: "Seattle event spaces" },
      { href: "/baby-bridal-shower-venues/seattle", label: "Seattle shower venues" },
    ],
  },
  "/event-spaces/torrance": {
    place: "Torrance",
    metro: "los_angeles",
    intent: "Torrance event spaces",
    occasion: "event or family reunion",
    formOccasion: "Other gathering",
    title: "Torrance Event Spaces: Banquet Rooms Nearby",
    guides: [
      { href: "/guides/seated-vs-standing-capacity", label: "seated vs standing capacity" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/event-spaces/manhattan-beach", label: "Manhattan Beach event spaces" },
      { href: "/metros/los-angeles", label: "Los Angeles metro venues" },
    ],
  },
  "/holiday-party-venues/san-marcos": {
    place: "San Marcos",
    metro: "san_diego",
    intent: "San Marcos holiday party venues",
    occasion: "holiday party",
    formOccasion: "Holiday party",
    title: "San Marcos Holiday Party Venues and Rules",
    guides: [
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
      { href: "/guides/food-and-beverage-minimums-explained", label: "food and beverage minimums" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/event-spaces/oceanside", label: "Oceanside event spaces" },
      { href: "/event-spaces/san-diego", label: "San Diego event spaces" },
      { href: "/metros/san-diego", label: "San Diego metro venues" },
    ],
  },
  "/baby-bridal-shower-venues/seattle": {
    place: "Seattle",
    metro: "seattle",
    intent: "Seattle bridal and baby shower venues",
    occasion: "shower",
    formOccasion: "Baby or bridal shower",
    title: "Seattle Bridal and Baby Shower Venues",
    guides: [
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
      { href: "/guides/private-room-for-20-guests", label: "private room for 20 guests" },
      { href: "/guides/questions-to-ask-before-booking-a-party-venue", label: "questions to ask a venue" },
    ],
    related: [
      { href: "/cities/seattle", label: "Seattle party venues" },
      { href: "/holiday-party-venues/seattle", label: "Seattle holiday party venues" },
      { href: "/metros/seattle", label: "Seattle metro venues" },
    ],
  },
  "/private-dining-venues/los-angeles": {
    place: "Los Angeles",
    metro: "los_angeles",
    intent: "Los Angeles private dining",
    occasion: "private dining",
    formOccasion: "Private dining",
    title: "Los Angeles Private Dining Rooms and Minimums",
    guides: [
      { href: "/guides/private-dining-cost-for-20-guests", label: "private dining cost for 20 guests" },
      { href: "/guides/food-and-beverage-minimums-explained", label: "food and beverage minimums" },
      { href: "/guides/private-dining-room-for-20-guests", label: "private dining room for 20 guests" },
    ],
    related: [
      { href: "/birthday-party-venues/los-angeles", label: "Los Angeles birthday party venues" },
      { href: "/graduation-party-venues/los-angeles", label: "Los Angeles graduation party venues" },
      { href: "/metros/los-angeles", label: "Los Angeles metro venues" },
    ],
  },
  "/private-dining-venues/seattle": {
    place: "Seattle",
    metro: "seattle",
    intent: "Private dining in Seattle",
    occasion: "private dining",
    formOccasion: "Private dining",
    title: "Private dining in Seattle: Named rooms and capacities",
    guides: [
      { href: "/guides/private-dining-room-for-20-guests", label: "private dining room for 20 guests" },
      { href: "/guides/private-dining-cost-for-20-guests", label: "private dining cost for 20 guests" },
      { href: "/guides/food-and-beverage-minimums-explained", label: "food and beverage minimums" },
    ],
    related: [
      { href: "/event-spaces/seattle", label: "Seattle event spaces" },
      { href: "/cities/seattle", label: "Seattle party venues" },
      { href: "/holiday-party-venues/seattle", label: "Seattle holiday party venues" },
      { href: "/baby-bridal-shower-venues/seattle", label: "Seattle shower venues" },
    ],
  },
  "/metros/bay-area": {
    place: "Bay Area",
    metro: "bay_area",
    intent: "Bay Area party venues",
    occasion: "party",
    formOccasion: "",
    title: "Bay Area Party Venues: Rooms, Rates, and Rules",
    guides: [
      { href: "/guides/event-space-hourly-rental-cost", label: "event space hourly rental cost" },
      { href: "/guides/private-dining-cost-for-20-guests", label: "private dining cost for 20 guests" },
      { href: "/guides/party-venues-that-allow-outside-food", label: "venues that allow outside food" },
    ],
    related: [
      { href: "/event-spaces/burlingame", label: "Burlingame event spaces" },
      { href: "/event-spaces/menlo-park", label: "Menlo Park event spaces" },
      { href: "/holiday-party-venues/san-jose", label: "San Jose holiday party venues" },
      { href: "/restaurant-private-rooms/berkeley", label: "Berkeley restaurant private rooms" },
    ],
  },
};

const DESCRIPTION_COPY = {
  "/event-spaces/irvine": {
    lead: "Irvine event spaces with named rooms.",
    tail: "Compare Spectrum and airport-area capacities before you post.",
  },
  "/event-spaces/seattle": {
    lead: "Seattle event spaces with hourly rates.",
    tail: "Compare downtown and neighborhood rooms, then post once.",
  },
  "/event-spaces/san-diego": {
    lead: "San Diego event spaces and party venues.",
    tail: "Compare published rooms, hourly rates, and food rules.",
  },
  "/event-spaces/burlingame": {
    lead: "Burlingame event spaces and meeting rooms.",
    tail: "See named rooms, cake rules, and seated counts.",
  },
  "/metros/sacramento": {
    lead: "Sacramento event venues across the metro.",
    tail: "Compare published rooms, hourly rates, and food rules.",
  },
  "/cities/seattle": {
    lead: "Seattle party venues beyond event halls.",
    tail: "Compare restaurant rooms, cake rules, and capacities.",
  },
  "/event-spaces/menlo-park": {
    lead: "Menlo Park event spaces for team meetings.",
    tail: "Compare named rooms and seated counts before you post.",
  },
  "/event-spaces/west-hollywood": {
    lead: "West Hollywood event spaces and hotel rooms.",
    tail: "Compare named rooms by seated or standing count.",
  },
  "/event-spaces/costa-mesa": {
    lead: "Costa Mesa event spaces and studios.",
    tail: "See the published studio rate and outside-food rules.",
  },
  "/event-spaces/portland": {
    lead: "Portland event spaces, including downtown rooms.",
    tail: "Compare hourly rates and outside-food rules.",
  },
  "/event-spaces/burbank": {
    lead: "Burbank banquet halls and event spaces.",
    tail: "Compare seated dining rooms and unlabeled hall maximums.",
  },
  "/event-spaces/pasadena": {
    lead: "Pasadena event spaces and banquet rooms.",
    tail: "Compare seated ballrooms and published food rules.",
  },
  "/graduation-party-venues/los-angeles": {
    lead: "Los Angeles graduation party venues.",
    tail: "Compare named rooms and food-and-beverage minimums.",
  },
  "/holiday-party-venues/san-jose": {
    lead: "San Jose holiday party venues for work groups.",
    tail: "Compare private dining rooms and published minimums.",
  },
  "/cities/pasadena": {
    lead: "Pasadena party venues and private rooms.",
    tail: "Compare restaurant rooms separately from banquet halls.",
  },
  "/event-spaces/tacoma": {
    lead: "Tacoma event spaces, including downtown rooms.",
    tail: "Compare hourly rates and published food rules.",
  },
  "/event-spaces/walnut-creek": {
    lead: "Walnut Creek banquet halls and meeting rooms.",
    tail: "Compare hourly rates and outside-caterer rules.",
  },
  "/event-spaces/chula-vista": {
    lead: "Chula Vista event spaces and wedding venues.",
    tail: "Compare named rooms and published hourly rates.",
  },
  "/event-spaces/manhattan-beach": {
    lead: "Manhattan Beach event venues near the beach.",
    tail: "Compare hotel rooms and published seated counts.",
  },
  "/event-spaces/oceanside": {
    lead: "Oceanside event spaces and conference rooms.",
    tail: "Compare auditorium seating and hotel rooftop maximums.",
  },
  "/cities/tacoma": {
    lead: "Tacoma party venues for small and mid-size groups.",
    tail: "Compare rooms, hourly rates, and food rules.",
  },
  "/cities/bellevue": {
    lead: "Bellevue event spaces and party venues.",
    tail: "Compare private rooms, hourly rates, and capacities.",
  },
  "/rehearsal-dinner-venues/portland": {
    lead: "Portland rehearsal dinner venues and hotel rooms.",
    tail: "Compare private dining rooms and per-person prices.",
  },
  "/birthday-party-venues/los-angeles": {
    lead: "Los Angeles birthday party venues.",
    tail: "Compare named rooms, packages, and cake rules.",
  },
  "/restaurant-private-rooms/berkeley": {
    lead: "Berkeley restaurants with private rooms.",
    tail: "Compare named dining rooms and seated counts.",
  },
  "/holiday-party-venues/seattle": {
    lead: "Seattle holiday party venues and rentals.",
    tail: "Compare lounge seating and food-and-beverage minimums.",
  },
  "/event-spaces/torrance": {
    lead: "Torrance event spaces near the South Bay.",
    tail: "Compare banquet rooms and published alcohol rules.",
  },
  "/holiday-party-venues/san-marcos": {
    lead: "San Marcos holiday party venues.",
    tail: "Compare golf-course rooms and outside-caterer rules.",
  },
  "/baby-bridal-shower-venues/seattle": {
    lead: "Seattle bridal and baby shower venues.",
    tail: "Compare patio seating, cake fees, and wine corkage.",
  },
  "/private-dining-venues/los-angeles": {
    lead: "Los Angeles private dining and group bookings.",
    tail: "Compare named rooms and food-and-beverage minimums.",
  },
  "/private-dining-venues/seattle": {
    lead: "Private dining in Seattle.",
    tail: "Compare named rooms and seated counts before you post.",
  },
  "/metros/bay-area": {
    lead: "Bay Area party venues across the metro.",
    tail: "Compare named rooms, hourly rates, and food rules.",
  },
};

const JUNK_ROOM =
  /\b(?:square feet|sq\.?\s*ft|suit your|more room|room to roam|most accessible|ceiling swag|venue specifications|combine spaces|long-term rental|floor area|dining room max|patio is open|beautifully designed|most popular|not ada|largest, most flexible|every space we host|group dining options|catering, private dining|three ways to take|reserved sections|our most accessible)\b/i;

const NON_ROOM =
  /\b(?:restrooms?|bathrooms?|bartender|parking|wi-?fi|amenities|prep kitchen|commercial kitchen|professional kitchen|kitchen facilities|full kitchen experience)\b/i;

const ROOM_LABELS = {
  "dinners, receptions, and buyouts": "Full restaurant buyout",
  "buyouts and weddings": "Full restaurant buyout",
  "rent the theater": "Theater",
  "san diego's finest yacht charter": "Yacht charter",
  "a banquet hall built for the big days": "Banquet hall",
  "a hall with heart for your next gathering": "Hall",
  "intimate garden wedding": "Garden",
  "pickleball ambassador for full buyouts": "Full buyout",
};

let cachedData = null;

function httpsUrl(value) {
  const url = safeUrl(value);
  return url.startsWith("https://") ? url : "";
}

function listingCapacityOk(listing) {
  return listing.capacity_confidence !== "listing_only" && listing.capacity_confidence !== "low";
}

function titleCaseRoom(name) {
  if (name !== name.toUpperCase() || !/[A-Z]/.test(name)) return name;
  return name
    .toLowerCase()
    .replace(/\b([a-z])/g, (letter) => letter.toUpperCase())
    .replace(/\b(And|Or|Of|The|For|With)\b/g, (word) => word.toLowerCase())
    .replace(/^[a-z]/, (letter) => letter.toUpperCase());
}

function cleanRoomName(name) {
  const text = String(name || "").replace(/\s+/g, " ").trim();
  if (!text || text.length > 42) return "";
  if (JUNK_ROOM.test(text) || NON_ROOM.test(text)) return "";
  const mapped = ROOM_LABELS[text.toLowerCase().replace(/[’']/g, "'")];
  if (mapped) return mapped;
  return titleCaseRoom(text);
}

function roomScore(space) {
  let score = 0;
  const name = cleanRoomName(space.name);
  if (name) score += 6;
  if (space.seated_capacity != null) {
    score += 5;
    if (space.seated_capacity >= 8 && space.seated_capacity <= 40) score += 8;
  }
  if (space.standing_capacity != null) score += 2;
  if (space.max_capacity != null && space.seated_capacity == null) {
    if (space.max_capacity >= 8 && space.max_capacity <= 40) score += 4;
    else score += 1;
  }
  return score;
}

function amenityOnlySpaces(spaces) {
  const named = namedSpaces(publicSpaces(spaces)).filter((space) => space.source_type === "venue_site");
  return named.length > 0 && named.every((space) => NON_ROOM.test(String(space.name || "")));
}

function pickRoom(spaces, listing = null) {
  const named = namedSpaces(publicSpaces(spaces)).filter((space) => space.source_type === "venue_site");
  if (!named.length) return null;
  const clean = named.filter((space) => cleanRoomName(space.name));
  // Keep a capacity-bearing space for ranking, but never treat an amenity as the room.
  const usable = named.filter((space) => !NON_ROOM.test(String(space.name || "")));
  const pool = clean.length ? clean : usable;
  if (!pool.length) return null;
  const picked = pool
    .map((space, index) => ({ space, index, score: roomScore(space) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)[0].space;
  if (listing?.id === "san-0457") {
    // The published hourly charter rates are for the Triton catamaran, not Aquata.
    const catamaran = clean.find((space) => space.name === "A 75-Foot Catamaran");
    if (catamaran) return catamaran;
  }
  if (listing?.id === "san-0396") {
    const raven = clean.find((space) => /^raven$/i.test(space.name));
    if (raven) return raven;
  }
  return picked;
}

function capacityLabel(room, listing) {
  const bits = [];
  if (room?.seated_capacity != null) bits.push(`${fmt(room.seated_capacity)} seated`);
  if (room?.standing_capacity != null) bits.push(`${fmt(room.standing_capacity)} standing`);
  if (room && room.max_capacity != null) {
    if (room.seated_capacity == null && room.standing_capacity == null) {
      bits.push(`up to ${fmt(room.max_capacity)} guests`);
    } else if (room.max_capacity !== room.seated_capacity && room.max_capacity !== room.standing_capacity) {
      bits.push(`up to ${fmt(room.max_capacity)} guests`);
    }
  }
  if (!bits.length && listingCapacityOk(listing)) {
    if (listing.max_seated_capacity != null) bits.push(`${fmt(listing.max_seated_capacity)} seated at the venue`);
    if (listing.max_standing_capacity != null) bits.push(`${fmt(listing.max_standing_capacity)} standing at the venue`);
    if (
      listing.max_capacity_any != null &&
      listing.max_seated_capacity == null &&
      listing.max_standing_capacity == null
    ) {
      bits.push(`up to ${fmt(listing.max_capacity_any)} guests`);
    }
  }
  return bits.join(", ") || "Capacity not published on the venue site";
}

function rateAudienceLabel(row) {
  const quote = String(row?.quote || "").replace(/\s+/g, " ").trim();
  const community = quote.match(/Community\/Non-Profit(?: Rental Rates)?/i);
  if (community) return community[0];
  if (row?.audience === "nonprofit") return "Nonprofit rate";
  if (row?.audience === "member") return "Member rate";
  if (row?.audience === "resident") return "Resident rate";
  return "";
}

function hourlyBit(rates) {
  if (!rates.length) return "";
  const publicRates = rates.filter(
    (row) => !row.audience || row.audience === "public" || row.audience === "nonresident",
  );
  const pool = publicRates.length ? publicRates : rates;
  const amounts = pool.map((row) => row.rate_usd_per_hour).filter((n) => n != null);
  if (!amounts.length) return "";
  const low = Math.min(...amounts);
  const high = Math.max(...amounts);
  const startingAt = pool.some((row) => row.rate_note === "starting_at");
  // Distinct exact rates are a closed range. "from $min" is only for a published starting price.
  const amount = startingAt
    ? `from ${money(low)} per hour`
    : low !== high
      ? `${money(low)}–${money(high)} per hour`
      : `${money(low)} per hour`;
  if (publicRates.length) return amount;
  const labeled = pool.find((row) => row.rate_usd_per_hour === low) || pool[0];
  const label = rateAudienceLabel(labeled);
  return label ? `${label}: ${amount}` : amount;
}

function packageBit(packages) {
  if (!packages.length) return "";
  const row = packages[0];
  const price = row.price == null ? "" : money(row.price);
  if (!price) return row.package_name || "Birthday package published";
  const unit = row.basis === "per_guest" ? " per guest" : " per package";
  return `${row.package_name}: ${price}${unit}`;
}

function publishedPriceBits(row) {
  const bits = [];
  const hourly = hourlyBit(row.rates);
  for (const price of row.prices) {
    if (hourly && /\bper hour\b/i.test(price)) continue;
    if (row.listing?.id === "san-0396" && /\bper hour\b/i.test(price)) {
      bits.push("Raven $250 per hour");
      continue;
    }
    bits.push(price);
  }
  if (hourly) bits.push(hourly);
  const pack = packageBit(row.packages);
  if (pack) bits.push(pack);
  const seen = new Set();
  return bits.filter((bit) => {
    const key = String(bit || "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function uniqueLabels(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const key = String(item || "")
      .trim()
      .toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function hubRuleSentence(row) {
  if (row.topic === "food" && row.rule === "own_caterer") return "The host may hire an outside caterer.";
  return ruleSentence(row);
}

function ruleBits(rules) {
  return rules.slice(0, 3).map((row) => hubRuleSentence(row).replace(/\.$/, ""));
}

function sourceFor(row) {
  return (
    httpsUrl(row.room?.source_url) ||
    httpsUrl(row.rates[0]?.source_url) ||
    httpsUrl(row.rules[0]?.source_url) ||
    httpsUrl(row.packages[0]?.source_url) ||
    httpsUrl(row.listing.events_page_url) ||
    httpsUrl(row.listing.website_url)
  );
}

function checkedFor(row) {
  return (
    row.room?.date_checked ||
    row.rates[0]?.date_checked ||
    row.rules[0]?.date_checked ||
    row.packages[0]?.date_checked ||
    row.listing.date_checked ||
    ""
  );
}

function venueFactScore(row, pathName) {
  let score = 0;
  if (row.listing.indexable !== false) score += 20;
  if (row.room && cleanRoomName(row.room.name)) score += 12;
  else if (row.room) score += 4;
  else if (row.amenityOnly) score += 12;
  if (row.room?.seated_capacity != null) score += 6;
  if (row.prices.length) score += 6;
  if (row.rates.length) score += 5;
  if (row.rules.length) score += 4;
  if (row.packages.length) score += pathName.includes("birthday") ? 10 : 3;
  if (listingCapacityOk(row.listing) && (row.listing.max_seated_capacity != null || row.listing.max_standing_capacity != null)) {
    score += 3;
  }
  return score;
}

function hasPublishableFact(row) {
  return Boolean(
    (row.room && (cleanRoomName(row.room.name) || row.room.seated_capacity != null || row.room.max_capacity != null)) ||
      row.prices.length ||
      row.rates.length ||
      row.rules.length ||
      row.packages.length ||
      (listingCapacityOk(row.listing) &&
        (row.listing.max_seated_capacity != null ||
          row.listing.max_standing_capacity != null ||
          row.listing.max_capacity_any != null)),
  );
}

export function loadOpportunityData() {
  if (cachedData) return cachedData;
  const seed = loadSeed(path.join(ROOT, "data/seed"));
  const listingIds = seed.listings.map((row) => row.id);
  cachedData = {
    listings: seed.listings,
    spacesById: groupBy(seed.spaces, "listing_id"),
    packagesById: packagesByVenue(loadBirthdayPackages(defaultPackagesPath(ROOT), { listingIds }).packages),
    ratesById: ratesByVenue(loadHourlyRates(defaultHourlyRatesPath(ROOT), { listingIds }).rates),
    rulesById: rulesByVenue(loadOutsideFoodRules(defaultOutsideFoodRulesPath(ROOT), { listingIds }).rules),
  };
  return cachedData;
}

function enrichVenue(listing, data) {
  const spaces = data.spacesById.get(listing.id) || [];
  return {
    listing,
    room: pickRoom(spaces, listing),
    amenityOnly: amenityOnlySpaces(spaces),
    prices: venuePriceLines(listing),
    rates: data.ratesById.get(listing.id) || [],
    rules: data.rulesById.get(listing.id) || [],
    packages: data.packagesById.get(listing.id) || [],
  };
}

export function isSearchOpportunityHub(pathName) {
  return Boolean(TARGETS[pathName]);
}

export function opportunityTarget(pathName) {
  return TARGETS[pathName] || null;
}

export function selectComparisonRows(pathName, venues, data = loadOpportunityData()) {
  const ranked = (venues || [])
    .map((listing) => enrichVenue(listing, data))
    .filter(hasPublishableFact)
    .map((row, index) => ({ row, index, score: venueFactScore(row, pathName) }))
    .sort((a, b) => b.score - a.score || a.row.listing.name.localeCompare(b.row.listing.name) || a.index - b.index)
    .map((item) => item.row);
  const indexable = ranked.filter((row) => row.listing.indexable !== false);
  const rest = ranked.filter((row) => row.listing.indexable === false);
  const pool = indexable.length >= 5 ? indexable : [...indexable, ...rest];
  const picked = [];
  const seen = new Set();
  const seenNames = new Set();
  for (const row of pool) {
    if (seen.has(row.listing.id)) continue;
    const nameKey = String(row.listing.name || "")
      .trim()
      .toLowerCase();
    if (nameKey && seenNames.has(nameKey)) continue;
    seen.add(row.listing.id);
    if (nameKey) seenNames.add(nameKey);
    picked.push(row);
    if (picked.length >= 8) break;
  }
  if (picked.length >= 5 && !picked.some((row) => smallerRoom(row))) {
    const smaller = pool.find((row) => {
      const nameKey = String(row.listing.name || "")
        .trim()
        .toLowerCase();
      return smallerRoom(row) && !seen.has(row.listing.id) && !(nameKey && seenNames.has(nameKey));
    });
    if (smaller) {
      picked[picked.length - 1] = smaller;
    }
  }
  return picked;
}

function neighborhoodList(rows) {
  const counts = new Map();
  for (const row of rows) {
    const hood = String(row.listing.neighborhood || "").trim();
    const city = String(row.listing.city || "").trim();
    const label = hood && hood.toLowerCase() !== city.toLowerCase() ? hood : city;
    if (!label) continue;
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]) => name);
}

function joinNames(items) {
  if (!items.length) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}

function roomFits(row, guests) {
  const seated = row.room?.seated_capacity;
  const standing = row.room?.standing_capacity;
  const max = row.room?.max_capacity;
  if (seated != null) return seated >= guests;
  if (standing != null && seated == null) return standing >= guests;
  if (max != null) return max >= guests;
  if (!listingCapacityOk(row.listing)) return false;
  if (row.listing.max_seated_capacity != null) return row.listing.max_seated_capacity >= guests;
  if (row.listing.max_capacity_any != null) return row.listing.max_capacity_any >= guests;
  return false;
}

function smallerRoom(row) {
  const seated = row.room?.seated_capacity;
  const max = row.room?.max_capacity;
  if (seated != null) return seated <= 20;
  if (max != null && row.room?.standing_capacity == null) return max <= 20;
  return false;
}

function factSentence(row) {
  const name = row.listing.name;
  const roomName = cleanRoomName(row.room?.name);
  const cap = capacityLabel(row.room, row.listing);
  const bits = [];
  if (roomName) bits.push(`${name} publishes ${roomName} at ${cap}`);
  else bits.push(`${name} publishes ${cap}`);
  for (const price of publishedPriceBits(row)) bits.push(price.toLowerCase());
  if (row.rules[0]) bits.push(hubRuleSentence(row.rules[0]).replace(/\.$/, "").toLowerCase());
  return bits.join("; ");
}

function fitDescription(text) {
  let value = String(text || "").replace(/\s+/g, " ").trim();
  if (!/[.!?]$/.test(value)) value += ".";
  const pads = [
    " Figures come from venue sites and are not quotes.",
    " Ask the venue to confirm the current room and terms.",
    " Post the party once to request local proposals.",
  ];
  for (const pad of pads) {
    if (value.length >= 120) break;
    if ((value + pad).length <= 155) value += pad;
  }
  if (value.length > 155) {
    const sentences = value.split(/(?<=\.)\s+/);
    let kept = "";
    for (const sentence of sentences) {
      const next = kept ? `${kept} ${sentence}` : sentence;
      if (next.length <= 155) kept = next;
      else break;
    }
    value = kept || value.slice(0, 155).replace(/\s+\S*$/, "");
    if (!/[.!?]$/.test(value)) value = `${value.replace(/[.,;:]$/, "")}.`;
  }
  return value;
}

function shortFact(row) {
  if (!row) return "";
  const room = cleanRoomName(row.room?.name);
  const cap =
    row.room?.seated_capacity != null
      ? `${fmt(row.room.seated_capacity)} seated`
      : row.room?.standing_capacity != null
        ? `${fmt(row.room.standing_capacity)} standing`
        : row.room?.max_capacity != null
          ? `up to ${fmt(row.room.max_capacity)}`
          : listingCapacityOk(row.listing) && row.listing.max_seated_capacity != null
            ? `${fmt(row.listing.max_seated_capacity)} seated`
            : "";
  const price = publishedPriceBits(row)[0] || "";
  return [row.listing.name, room, cap, price].filter(Boolean).join(", ");
}

function describeRows(target, rows) {
  const fact = shortFact(rows[0]);
  const lead = target.descriptionLead || `${target.intent}.`;
  const tail = target.descriptionTail || "Compare published rooms before you post.";
  const candidates = [
    fact ? `${lead} ${fact}. ${tail}` : "",
    fact ? `${lead} ${fact}.` : "",
    `${lead} ${tail}`,
    lead,
  ].filter(Boolean);
  for (const candidate of candidates) {
    const fitted = fitDescription(candidate);
    if (fitted.length >= 120 && fitted.length <= 155 && /[.!?]$/.test(fitted) && !/\b(?:at|the|and|or|publishes)\.$/i.test(fitted)) {
      return fitted;
    }
  }
  return fitDescription(`${lead} ${tail}`);
}

function planningParagraphs(pathName, target, rows) {
  const hoods = neighborhoodList(rows).slice(0, 4);
  const hoodText = hoods.length
    ? `The detailed options on this page sit in ${joinNames(hoods)}.`
    : `These detailed options are the ${target.place} venues that published a named room, typed price, hourly rate, food rule, or birthday package.`;
  const small = rows.filter((row) => smallerRoom(row) || roomFits(row, 8) && !roomFits(row, 21));
  const large = rows.filter((row) => roomFits(row, 21));
  const smallNames = uniqueLabels(small.map((row) => row.listing.name)).slice(0, 3);
  const largeNames = uniqueLabels((large.length ? large : rows).map((row) => row.listing.name)).slice(0, 3);
  const occasion = target.occasion;
  const smallLine = smallNames.length
    ? `For a smaller ${occasion} of 8–20, start with ${joinNames(smallNames)}. Ask whether the published figure is seated or standing, whether the room can be held as private, and whether a smaller group still meets any minimum.`
    : `None of the rooms compared here publish a seated count of 20 or fewer. For a smaller ${occasion} of 8–20, ask whether a larger published room can be used and whether a minimum still applies.`;
  const largeLine = `For a larger ${occasion} of 21–40, compare ${joinNames(largeNames)}. A large published maximum does not prove a private room of that size, and a maximum below the guest count does not fit. Ask the venue to confirm seated capacity for speeches or a meal.`;
  const gapBits = [];
  if (!rows.some((row) => row.prices.length || row.rates.length)) {
    gapBits.push("Few of these venues publish a typed price or hourly rate, so ask for the room fee, food-and-beverage minimum, and what the minimum includes.");
  }
  if (!rows.some((row) => row.rules.length)) {
    gapBits.push("Outside food, cake, and alcohol rules are unpublished for most of these rooms, so ask those questions in writing.");
  }
  if (pathName.includes("birthday") && !rows.some((row) => row.packages.length)) {
    gapBits.push("Birthday packages are not published for the rooms compared here, so ask what a package includes and whether cake is allowed.");
  }
  if (pathName.includes("restaurant-private-rooms") || pathName.includes("private-dining")) {
    gapBits.push("A restaurant listing is not proof of a private room. Ask which named room is private and whether a buyout is required.");
  }
  if (pathName === "/private-dining-venues/seattle") {
    const hotelLine = seattleHotelDiningLine();
    if (hotelLine) gapBits.push(hotelLine);
  }
  return [hoodText, smallLine, largeLine, ...gapBits];
}

function seattleHotelDiningLine() {
  const data = loadOpportunityData();
  const hotels = data.listings.filter(
    (listing) =>
      listing.metro === "seattle" &&
      listing.city === "Seattle" &&
      listing.category === "hotel_event_space",
  );
  const notes = [];
  for (const listing of hotels) {
    const spaces = namedSpaces(publicSpaces(data.spacesById.get(listing.id) || [])).filter(
      (space) => space.source_type === "venue_site",
    );
    const dining = spaces.filter((space) => {
      const source = String(space.source_url || "");
      const name = cleanRoomName(space.name);
      return Boolean(name) && (/private-dining/i.test(source) || /private dining/i.test(name));
    });
    if (!dining.length) continue;
    const room = dining
      .map((space, index) => {
        const fit =
          space.seated_capacity != null
            ? space.seated_capacity
            : space.standing_capacity != null
              ? space.standing_capacity
              : space.max_capacity;
        const band = fit != null && fit >= 8 && fit <= 40 ? 20 : fit != null && fit <= 80 ? 8 : 0;
        return { space, index, score: roomScore(space) + band };
      })
      .sort((a, b) => b.score - a.score || a.index - b.index)[0].space;
    const roomName = cleanRoomName(room.name);
    if (!roomName) continue;
    notes.push({
      listing,
      room,
      text: `${listing.name} publishes ${roomName} at ${capacityLabel(room, listing)}`,
      seated: room.seated_capacity,
    });
  }
  notes.sort((a, b) => {
    const aFit = a.seated != null && a.seated >= 8 && a.seated <= 40 ? 1 : 0;
    const bFit = b.seated != null && b.seated >= 8 && b.seated <= 40 ? 1 : 0;
    return bFit - aFit || (a.seated || 99) - (b.seated || 99) || a.listing.name.localeCompare(b.listing.name);
  });
  const picked = notes.slice(0, 3).map((note) => note.text);
  if (!picked.length) return "";
  return `Hotel private dining is listed separately from this restaurant and bar guide. ${picked.join(". ")}. Ask each hotel whether the room is held as private dining and whether the published figure is seated.`;
}

function seattleNamedSeatedVenueCount(venues, data = loadOpportunityData()) {
  let count = 0;
  for (const listing of venues || []) {
    const spaces = namedSpaces(publicSpaces(data.spacesById.get(listing.id) || [])).filter(
      (space) => space.source_type === "venue_site" && cleanRoomName(space.name) && space.seated_capacity != null,
    );
    if (spaces.length) count += 1;
  }
  return count;
}

function comparisonFaqs(pathName, target, rows) {
  const a = rows[0];
  const b = rows[1];
  const c = rows[2];
  const faqs = [];
  if (a && b) {
    faqs.push({
      q: `Which ${target.place} venues publish named rooms or capacities for this search?`,
      a: `${factSentence(a)}. ${factSentence(b)}. These figures are copied from the venue sites and are not a quote.`,
    });
  } else if (a) {
    faqs.push({
      q: `Which ${target.place} venue publishes a named room or capacity for this search?`,
      a: `${factSentence(a)}. Other listings on this page may not publish a named room. Ask each venue to confirm the current layout.`,
    });
  }
  const small = rows.find((row) => smallerRoom(row));
  const large = rows.find((row) => roomFits(row, 21)) || b || a;
  if (small) {
    faqs.push({
      q: `Where can a group of 8–20 look first for ${occasionPhrase(target.occasion)} in ${target.place}?`,
      a: `${small.listing.name} is one published option: ${capacityLabel(small.room, small.listing)}. Ask whether that figure is seated, whether the room is private, and whether a smaller party still meets any minimum.`,
    });
  } else if (a) {
    faqs.push({
      q: `Where can a group of 8–20 look first for ${occasionPhrase(target.occasion)} in ${target.place}?`,
      a: `None of the rooms compared here publish a seated count of 20 or fewer. ${a.listing.name} publishes ${capacityLabel(a.room, a.listing)}. Ask whether a smaller party can use that room and whether a minimum still applies.`,
    });
  }
  if (large) {
    faqs.push({
      q: `What should a group of 21–40 confirm for ${occasionPhrase(target.occasion)} in ${target.place}?`,
      a: `${large.listing.name} publishes ${capacityLabel(large.room, large.listing)}. Confirm seated capacity for the actual layout. A large maximum does not guarantee a smaller private room.`,
    });
  }
  const priced = rows.find((row) => row.prices.length || row.rates.length || row.packages.length);
  const ruled = rows.find((row) => row.rules.length);
  if (priced) {
    const bits = publishedPriceBits(priced);
    faqs.push({
      q: `Which ${target.place} venue publishes a price, hourly rate, or package?`,
      a: `${priced.listing.name} publishes ${bits.join("; ")}. Ask whether tax, service, and the room fee sit on top of that figure.`,
    });
  } else if (ruled) {
    faqs.push({
      q: `Which ${target.place} venue publishes an outside-food, cake, or alcohol rule?`,
      a: `${ruled.listing.name}: ${ruleBits(ruled.rules).join(" ")} Confirm the current rule in writing with the venue.`,
    });
  } else if (c) {
    faqs.push({
      q: `What is still unknown for these ${target.place} venues?`,
      a: `${c.listing.name} is listed with ${capacityLabel(c.room, c.listing)}. Ask for the room fee, minimum, and outside-food rules if those terms are not published.`,
    });
  }
  faqs.push({
    q: `Does this ${target.place} page confirm that a date is open?`,
    a: "No. Party Venue Finder has not verified availability. Capacities, prices, and rules are only what the venues published on their own sites.",
  });
  faqs.push({
    q: `How do I request proposals for ${occasionPhrase(target.occasion)} in ${target.place}?`,
    a: `Post the occasion, city, date, guest count, and budget once. Posting is free. Venues are joining, so a reply is not guaranteed. Contact venues directly too.`,
  });
  const seen = new Set();
  return faqs.filter((item) => {
    if (seen.has(item.q)) return false;
    seen.add(item.q);
    return true;
  }).slice(0, 6);
}

function linkHtml(links) {
  return links
    .map((link) => `<a href="${esc(link.href)}">${esc(link.label)}</a>`)
    .join(", ");
}

export function opportunityBundle(pathName, venues) {
  const target = TARGETS[pathName];
  if (!target) return null;
  const copy = DESCRIPTION_COPY[pathName] || {};
  const rows = selectComparisonRows(pathName, venues);
  const metroHref = `/metros/${metroSlug(target.metro)}`;
  const metroLink = { href: metroHref, label: `${metroLabel(target.metro)} metro venues` };
  const related = [...target.related];
  if (!pathName.startsWith("/metros/") && !related.some((link) => link.href === metroHref)) {
    related.unshift(metroLink);
  }
  let descriptionLead = copy.lead;
  if (pathName === "/private-dining-venues/seattle") {
    const seatedVenues = seattleNamedSeatedVenueCount(venues);
    if (seatedVenues > 0) {
      descriptionLead = `Private dining in Seattle. ${fmt(seatedVenues)} venues publish named rooms with seated capacities.`;
    }
  }
  return {
    target,
    rows,
    title: target.title,
    description: describeRows(
      { ...target, ...copy, descriptionLead, descriptionTail: copy.tail },
      rows,
    ),
    planning: planningParagraphs(pathName, target, rows),
    faqs: comparisonFaqs(pathName, target, rows),
    guides: target.guides,
    related,
    sticky: `Post a free ${target.occasion} in ${target.place}`,
    lede: rows[0]
      ? `${factSentence(rows[0])}. Compare the published rooms below, then post this ${target.occasion} once.`
      : `Compare venue-published rooms in ${target.place}, then post this ${target.occasion} once.`,
  };
}

function priceCell(row) {
  const bits = [...publishedPriceBits(row), ...ruleBits(row.rules)].filter(Boolean);
  return bits.length ? bits.join(" · ") : "Price and food rules not published";
}

export function renderOpportunityComparison(bundle) {
  if (!bundle) return "";
  const { target, rows } = bundle;
  if (!rows.length) {
    return `<section class="compare-hub" aria-labelledby="compare-h"><h2 id="compare-h">Published ${esc(target.place)} venue details</h2><p>None of the venues on this page currently publish a named room, typed price, hourly rate, outside-food rule, or birthday package. Ask each venue for seated capacity, the minimum, and food rules.</p></section>`;
  }
  const body = rows
    .map((row) => {
      const roomName = cleanRoomName(row.room?.name) || "Whole venue";
      const source = sourceFor(row);
      const sourceHtml = source ? `<a href="${esc(source)}">Source</a>` : "—";
      const place = [row.listing.neighborhood, row.listing.city].filter(Boolean).join(", ");
      return `<tr><th scope="row"><a href="/venues/${esc(row.listing.id)}">${esc(row.listing.name)}</a><span class="note">${esc(place)}</span></th><td>${esc(roomName)}</td><td>${esc(capacityLabel(row.room, row.listing))}</td><td>${esc(priceCell(row))}</td><td>${sourceHtml}</td></tr>`;
    })
    .join("");
  const checkedDates = [...new Set(rows.map((row) => checkedFor(row)).filter(Boolean))].sort();
  const checkedNote = checkedDates.length
    ? ` Sources link to each venue’s own page. Checked ${
        checkedDates.length === 1 ? checkedDates[0] : `${checkedDates[0]} to ${checkedDates.at(-1)}`
      }.`
    : " Sources link to each venue’s own page.";
  return `<section class="compare-hub" aria-labelledby="compare-h">
<h2 id="compare-h">Compare published ${esc(target.place)} rooms</h2>
<p>These ${fmt(rows.length)} venues belong to this page and publish a named room, capacity, typed price, hourly rate, food rule, or birthday package. Seated and standing counts are listed when the venue published them. A figure shown as “up to” is the venue’s published maximum. A maximum below the guest count does not fit, and a large maximum does not guarantee a smaller private room.</p>
<p class="note table-hint">On a narrow screen, scroll the table sideways to see capacity, prices, and sources.</p>
<div class="table-scroll"><table>
<thead><tr><th scope="col">Venue</th><th scope="col">Room</th><th scope="col">Capacity</th><th scope="col">Price and rules</th><th scope="col">Source</th></tr></thead>
<tbody>${body}</tbody>
</table></div>
<p class="note">${esc(checkedNote.trim())}</p>
</section>`;
}

export function renderOpportunityPlanning(bundle) {
  if (!bundle) return "";
  const { target, planning, guides, related } = bundle;
  return `<section class="about compare-plan" aria-labelledby="plan-h"><h2 id="plan-h">Planning a party in ${esc(target.place)}</h2>
<p>This section is written for ${esc(occasionPhrase(target.occasion))}.</p>
${planning.map((line) => `<p>${esc(line)}</p>`).join("")}
<p>Read ${linkHtml(guides)} before you compare proposals. Nearby hubs: ${linkHtml(related)}.</p>
</section>`;
}

export function renderOpportunityLlmsSection() {
  const data = loadOpportunityData();
  const lines = [
    "## Local hubs with published room details",
    "",
    "These hubs compare named venue rooms, typed prices, hourly rates, outside-food rules, and birthday packages copied from venue sites.",
    "",
  ];
  for (const pathName of SEARCH_OPPORTUNITY_PATHS) {
    const target = TARGETS[pathName];
    lines.push(
      `- [${target.intent}](https://partyvenuefinder.com${pathName}) — ${target.place} ${target.occasion} hub with first-party room and price details`,
    );
  }
  lines.push("");
  void data;
  return lines;
}

export function opportunityVenueSet(pathName, listings) {
  const target = TARGETS[pathName];
  if (!target) return [];
  if (pathName.startsWith("/metros/")) {
    return listings.filter((listing) => listing.metro === target.metro);
  }
  if (pathName.startsWith("/cities/")) {
    const slug = pathName.slice("/cities/".length);
    return listings.filter((listing) => listing.metro === target.metro && citySlug(listing.city) === slug);
  }
  return [];
}

export function categoryLabelSafe(id) {
  return categoryLabel(id);
}
