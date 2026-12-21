import { citySlug } from "./landings.mjs";

// Unique planning copy for markets already earning Search Console impressions.
// Facts stay tied to directory neighborhoods and published listing types.

const CITY_GUIDES = {
  "menlo-park": {
    nearby: [
      { href: "/cities/palo-alto", label: "Palo Alto" },
      { href: "/cities/redwood-city", label: "Redwood City" },
      { href: "/cities/san-mateo", label: "San Mateo" },
      { href: "/cities/mountain-view", label: "Mountain View" },
      { href: "/event-spaces/palo-alto", label: "Palo Alto event spaces" },
      { href: "/event-spaces/san-mateo", label: "San Mateo event spaces" },
    ],
    planning: [
      "Menlo Park parties of 8–40 usually land in one of three pockets: downtown around Santa Cruz Avenue, Sharon Heights near Sand Hill Road, or the Willows and Felton Gables closer to El Camino. Downtown rooms fit a seated dinner; Sharon Heights and hotel spaces are easier when the group needs a presentation setup or a slightly larger reception.",
      "For 8–16 guests, a restaurant private room or a small event space is usually enough. For 20–40, ask whether the published capacity is seated or standing, and whether speeches need a mic. A full buyout is rarely required at this size unless the host wants the whole room closed to the public.",
      "Weeknight team dinners can often be booked two to four weeks out. Weekend celebrations and graduation or holiday dates are tighter, so start four to eight weeks ahead. Post the party once on PartyVenueFinder.com with the guest count, date window, and whether you need a private room; verified venues can reply with a proposal instead of a long email thread.",
    ],
    faqs: [
      {
        q: "Where should I look first for a Menlo Park party of 8–40?",
        a: "Start downtown if you want a walkable dinner, Sharon Heights if the group is coming from Sand Hill offices, and hotel or conference rooms when you need AV or a reception layout. Then compare published capacity on each listing.",
      },
      {
        q: "Is private dining or a full buyout better in Menlo Park?",
        a: "Most groups of 8–40 do better with a private or semi-private room. Ask for a buyout only if you need exclusive use, a late end time, or a setup the main dining room cannot give you.",
      },
    ],
  },
  irvine: {
    nearby: [
      { href: "/cities/newport-beach", label: "Newport Beach" },
      { href: "/cities/costa-mesa", label: "Costa Mesa" },
      { href: "/cities/tustin", label: "Tustin" },
      { href: "/cities/santa-ana", label: "Santa Ana" },
      { href: "/event-spaces/newport-beach", label: "Newport Beach event spaces" },
      { href: "/event-spaces/costa-mesa", label: "Costa Mesa event spaces" },
    ],
    planning: [
      "Irvine listings cluster in two places guests already know: Irvine Spectrum and the Irvine Business Complex near the airport hotels. Spectrum is the easier pick for a birthday, graduation dinner, or casual team outing. Business Complex hotels and conference rooms work better for a company dinner, offsite, or a group flying into SNA.",
      "An 8–20 person group can usually use a restaurant private room or a hotel boardroom. A 24–40 person group should confirm seated capacity, parking, and whether the room is exclusive. Many Irvine venues publish a much larger maximum, which still helps if they can split off a smaller room.",
      "Book Spectrum weekends and December hotel dates earlier, often four to eight weeks ahead. Weeknight rooms can be closer to two to four weeks. Post one brief on PartyVenueFinder.com with neighborhood preference, headcount, and budget so verified Irvine venues can send a direct proposal.",
    ],
    faqs: [
      {
        q: "Should an Irvine party be near the Spectrum or the airport hotels?",
        a: "Choose Irvine Spectrum for celebrations and easy parking near restaurants. Choose the Irvine Business Complex when guests are flying in or the event is a meeting plus dinner.",
      },
      {
        q: "How far ahead should I book an Irvine event space for 8–40 guests?",
        a: "Give Spectrum weekends and holiday hotel dates four to eight weeks. A weeknight private room can be closer to two to four weeks, then confirm the seated count in the proposal.",
      },
    ],
  },
  burlingame: {
    nearby: [
      { href: "/cities/san-mateo", label: "San Mateo" },
      { href: "/cities/redwood-city", label: "Redwood City" },
      { href: "/cities/san-francisco", label: "San Francisco" },
      { href: "/event-spaces/san-mateo", label: "San Mateo event spaces" },
      { href: "/event-spaces/palo-alto", label: "Palo Alto event spaces" },
    ],
    planning: [
      "Burlingame splits into downtown rooms along Burlingame Avenue, hotel and meeting space toward the bay and SFO, and club or restaurant rooms toward the hills. Downtown is the natural fit for a dinner of 8–24. Bayfront and airport hotels help when guests are flying in or the group wants a waterfront setting.",
      "For 8–16 guests, ask restaurants about a private table or side room. For 20–40, confirm whether the published number is seated, whether the room can close for speeches, and how parking works on a weekend night. A buyout is useful only when the host needs the whole restaurant or a hotel room held as exclusive.",
      "Downtown weekend dinners and December hotel dates fill first, so start four to eight weeks out. A weeknight room can be closer to two to four weeks. Post the party on PartyVenueFinder.com with the guest count and whether you want downtown, waterfront, or airport access; verified venues can reply with a proposal.",
    ],
    faqs: [
      {
        q: "Where are Burlingame event spaces for a private party?",
        a: "Look downtown on and around Burlingame Avenue for dinners, toward the bay and SFO for hotel meeting rooms, and at club or restaurant listings when the group wants a quieter room.",
      },
      {
        q: "Can I find a waterfront or airport meeting room in Burlingame?",
        a: "Yes. Several hotel listings sit on the bay side near SFO. Confirm the room name, seated capacity, and whether the rate is a room fee, a food-and-beverage minimum, or both.",
      },
    ],
  },
  "los-angeles": {
    nearby: [
      { href: "/cities/santa-monica", label: "Santa Monica" },
      { href: "/cities/pasadena", label: "Pasadena" },
      { href: "/cities/burbank", label: "Burbank" },
      { href: "/cities/culver-city", label: "Culver City" },
      { href: "/graduation-party-venues/pasadena", label: "Pasadena graduation parties" },
      { href: "/graduation-party-venues/burbank", label: "Burbank graduation parties" },
    ],
    planning: [
      "Los Angeles graduation parties of 8–40 work best when the neighborhood matches where guests already are. Downtown, Hollywood, Koreatown, Los Feliz, Westchester, and the Valley show up often in this directory. Pick one area, then compare rooms instead of asking everyone to cross the city.",
      "A family dinner of 8–16 usually fits a restaurant private room. A 20–40 person party may need a larger event room, a patio, or a buyout with a set menu. Ask whether the published capacity is seated, whether speeches are allowed, and whether the venue can hold a cake or a slideshow.",
      "May and June weekends book early. Start four to eight weeks ahead for a Saturday dinner, and earlier if the date is tied to a campus ceremony. Post the party once on PartyVenueFinder.com with the school, date window, and guest count so verified venues can send proposals you can compare side by side.",
    ],
    faqs: [
      {
        q: "Which Los Angeles neighborhoods work for a graduation party of 8–40?",
        a: "Downtown, Hollywood, Koreatown, Los Feliz, Westchester, and Valley neighborhoods such as Woodland Hills all have matching listings. Choose the area that keeps travel short for the graduate’s guests.",
      },
      {
        q: "When should I book a Los Angeles graduation party venue?",
        a: "Treat May and June weekends as peak dates. Start four to eight weeks ahead, share a backup date in the brief, and ask venues to quote the same guest count.",
      },
    ],
  },
  "san-marcos": {
    nearby: [
      { href: "/cities/san-diego", label: "San Diego" },
      { href: "/cities/carlsbad", label: "Carlsbad" },
      { href: "/cities/escondido", label: "Escondido" },
      { href: "/cities/oceanside", label: "Oceanside" },
      { href: "/holiday-party-venues/san-diego", label: "San Diego holiday parties" },
      { href: "/event-spaces/san-marcos", label: "San Marcos event spaces" },
    ],
    planning: [
      "San Marcos holiday parties of 8–40 usually stay close to North City, the Creek District, La Mirada, or Twin Oaks. The local list is short, so compare those rooms first, then look at San Diego, Carlsbad, Escondido, or Oceanside if you need a backup.",
      "Groups of 8–16 can often use a restaurant room or a smaller event hall. Groups of 20–40 should confirm seated capacity, parking, and whether the space can handle a gift exchange or a short program. A buyout is useful when the host wants the room closed for the evening.",
      "November and December weekends book first. Start six to ten weeks ahead for a Saturday holiday party, and keep a weeknight as a backup. Post the party on PartyVenueFinder.com with the date window and guest count so verified venues can send a direct proposal.",
    ],
    faqs: [
      {
        q: "Where can I host a holiday party of 8–40 in San Marcos?",
        a: "Start with listings in North City, the Creek District, La Mirada, and Twin Oaks. If those rooms do not fit the date or headcount, compare nearby San Diego, Carlsbad, Escondido, and Oceanside guides.",
      },
      {
        q: "How early should I book a San Marcos holiday party venue?",
        a: "December weekends go first. Start six to ten weeks ahead, include a weeknight backup in the brief, and ask each venue to quote the same guest count.",
      },
    ],
  },
};

const PAGE_GUIDES = {
  "/event-spaces/menlo-park": {
    title: "Menlo Park Event Spaces for 8–40 Guests",
    description:
      "Find Menlo Park event spaces for private parties of 8–40. Compare downtown, Sharon Heights, and hotel rooms, then post once for venue proposals. Free.",
    h1: "Menlo Park event spaces for private parties",
    featured: ["sfo-0264", "sfo-0269", "sfo-0270", "sfo-0271", "sfo-0272", "sfo-0267"],
    extraLinks: [
      { href: "/team-offsite-venues/palo-alto", label: "Palo Alto team offsites" },
      { href: "/private-dining-venues/palo-alto", label: "Palo Alto private dining" },
    ],
  },
  "/event-spaces/irvine": {
    title: "Irvine Event Spaces for Parties of 8–40",
    description:
      "Compare Irvine event spaces near the Spectrum and airport hotels for parties of 8–40. Check published rooms, then post once for venue proposals. Free.",
    h1: "Irvine event spaces for private parties",
    featured: ["lax-0290", "lax-0270", "lax-0291", "lax-0276", "lax-0297", "lax-0273"],
    extraLinks: [
      { href: "/holiday-party-venues/newport-beach", label: "Newport Beach holiday parties" },
      { href: "/birthday-party-venues/newport-beach", label: "Newport Beach birthday parties" },
    ],
  },
  "/event-spaces/burlingame": {
    title: "Burlingame Event Spaces for 8–40 Guests",
    description:
      "Browse Burlingame event spaces for parties of 8–40, from downtown rooms to bayfront hotels. Compare listings, then post once for venue proposals. Free.",
    h1: "Burlingame event spaces for private parties",
    featured: ["sfo-0142", "sfo-0143", "sfo-0144", "sfo-0140", "sfo-0139"],
    extraLinks: [
      { href: "/private-dining-venues/san-mateo", label: "San Mateo private dining" },
      { href: "/birthday-party-venues/san-mateo", label: "San Mateo birthday parties" },
    ],
  },
  "/graduation-party-venues/los-angeles": {
    title: "Los Angeles Graduation Party Venues, 8–40 Guests",
    description:
      "Find Los Angeles graduation party venues for 8–40 guests. Compare neighborhoods and rooms, then post once so venues can send proposals. Free to use.",
    h1: "Los Angeles graduation party venues",
    featured: ["lax-0534", "lax-0945", "lax-0922", "lax-0398", "lax-0400"],
    extraLinks: [
      { href: "/event-spaces/santa-monica", label: "Santa Monica event spaces" },
      { href: "/private-dining-venues/santa-monica", label: "Santa Monica private dining" },
    ],
  },
  "/holiday-party-venues/san-marcos": {
    title: "San Marcos Holiday Party Venues for 8–40",
    description:
      "Compare San Marcos holiday party venues for groups of 8–40. See local rooms, nearby North County backups, and post once for venue proposals. Free.",
    h1: "San Marcos holiday party venues",
    featured: ["san-0678", "san-0673", "san-0687", "san-0674", "san-0676", "san-0683"],
    extraLinks: [
      { href: "/event-spaces/carlsbad", label: "Carlsbad event spaces" },
      { href: "/birthday-party-venues/escondido", label: "Escondido birthday parties" },
    ],
  },
};

export function cityGuide(cityOrSlug) {
  const slug = cityOrSlug?.slug || citySlug(cityOrSlug?.name || cityOrSlug);
  return CITY_GUIDES[slug] || null;
}

export function pageGuide(path) {
  return PAGE_GUIDES[path] || null;
}

export function guideTitle(page, fallback) {
  return pageGuide(page.path)?.title || fallback;
}

export function guideDescription(page, fallback) {
  return pageGuide(page.path)?.description || fallback;
}

export function guideH1(page, fallback) {
  return pageGuide(page.path)?.h1 || fallback;
}

export function localPlanning(page) {
  const city = cityGuide(page.city);
  const extra = pageGuide(page.path);
  return [...(city?.planning || []), ...(extra?.planning || [])];
}

export function localFaqs(page) {
  const city = cityGuide(page.city);
  const extra = pageGuide(page.path);
  return [...(city?.faqs || []), ...(extra?.faqs || [])];
}

export function nearbyCityLinks(page) {
  const city = cityGuide(page.city);
  const extra = pageGuide(page.path);
  const links = [...(city?.nearby || []), ...(extra?.extraLinks || [])];
  const seen = new Set([page.path]);
  return links.filter((link) => {
    if (!link?.href || seen.has(link.href)) return false;
    seen.add(link.href);
    return true;
  });
}

export function featuredVenues(page, thin = new Set()) {
  const ids = pageGuide(page.path)?.featured || [];
  if (!ids.length) return [];
  const byId = new Map((page.venues || []).map((venue) => [venue.id, venue]));
  return ids.map((id) => byId.get(id)).filter((venue) => venue && !thin.has(venue.id));
}

export function templateGuideTitle(page) {
  if (page.occasion) {
    return `${page.city.name} ${page.occasion.noun} for 8–40 guests`;
  }
  if (page.spec) {
    return `${page.city.name} ${page.spec.label.toLowerCase()} for 8–40 guests`;
  }
  return page.h1;
}

export function templateGuideDescription(page, facts) {
  const count = page.venues.length;
  const noun = page.occasion?.noun || page.spec?.noun || "venues";
  const priceBit = facts?.priceSummary?.range
    ? ` Typical published prices center near $${Math.round(facts.priceSummary.median).toLocaleString("en-US")}.`
    : "";
  return `${count} ${noun} in ${page.city.name} for private parties of 8–40.${priceBit} Post once for venue proposals — free.`;
}
