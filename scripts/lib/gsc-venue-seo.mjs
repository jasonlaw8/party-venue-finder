// Search snippets for venue pages with Google Search Console impressions.
// Facts were checked on each venue's own website. Street addresses remain in the page details.
export const GSC_VENUE_SEO = {
  "lax-0214": {
    "title": "Metropol Event Venue in Glendale — Banquet Halls",
    "h1": "Metropol Event Venue in Glendale",
    "description": "Metropol Event Venue in Glendale, CA offers banquet halls with seating, lighting, and a stage for weddings, special occasions, and corporate events.",
    "source": "https://metropolbanquet.com/"
  },
  "lax-0265": {
    "title": "Rancho San Joaquin, Irvine — Events for 100 Guests",
    "h1": "Rancho San Joaquin Golf Course in Irvine",
    "description": "Rancho San Joaquin Golf Course in Irvine, CA hosts small gatherings, milestone celebrations, and business functions for up to 100 guests.",
    "source": "https://www.ranchosanjoaquin.com/"
  },
  "lax-0401": {
    "title": "Lucky Strike Mar Vista, Los Angeles — 28 Lanes",
    "h1": "Lucky Strike Mar Vista in Los Angeles",
    "description": "Lucky Strike Mar Vista in Los Angeles has 28 bowling lanes, an arcade, a lounge, and a sports bar for corporate events and birthday parties.",
    "source": "https://www.luckystrikeent.com/location/lucky-strike-mar-vista"
  },
  "lax-1145": {
    "title": "The Vintage Rose in Orange — Events up to 400",
    "h1": "The Vintage Rose in Orange, CA",
    "description": "The Vintage Rose in Orange, CA hosts seated events for 250 guests and cocktail events for up to 400, with a Ballroom and Chapel.",
    "source": "https://rosewadeevents.com/f-a-q/"
  },
  "lax-1442": {
    "title": "Dialog Café at Sun Rose Hotel — West Hollywood",
    "h1": "Dialog Café at Sun Rose Hotel on the Sunset Strip, West Hollywood",
    "description": "Dialog Café at Sun Rose Hotel on the Sunset Strip in West Hollywood serves food, coffee, matcha, and smoothies daily from 6:30 AM to 9 PM.",
    "source": "https://www.thesunrosehotel.com/dine-drink/dialog/"
  },
  "pdx-0350": {
    "title": "Portland Center Stage — The Armory, Pearl District",
    "h1": "Portland Center Stage at The Armory in Pearl District, Portland",
    "description": "Portland Center Stage at The Armory in Portland's Pearl District offers event rentals for conferences, holiday parties, and weddings.",
    "source": "https://www.pcs.org/rent/rent-the-armory"
  },
  "san-0101": {
    "title": "Avocado House Sanctuary in Nordahl, Escondido",
    "h1": "Avocado House Sanctuary & Garden Spa in Nordahl, Escondido",
    "description": "Avocado House Sanctuary & Garden Spa in Nordahl, Escondido describes itself as a private members-only estate focused on wellness.",
    "source": "https://avocadohouse.love/"
  },
  "sea-0112": {
    "title": "Edward D. Hansen Conference Center in Everett",
    "h1": "The Edward D. Hansen Conference Center in Everett",
    "description": "The Edward D. Hansen Conference Center in Everett, WA offers an 11,385-square-foot Grand Ballroom and an Executive Boardroom for meetings.",
    "source": "https://www.angelofthewindsarena.com/edward-d-hansen-conference-center/about-the-conference-center"
  },
  "sea-0122": {
    "title": "Lombardi's Italian Restaurant, Everett Marina",
    "h1": "Lombardi's Italian Restaurant at Everett Marina",
    "description": "Lombardi's Italian Restaurant at Everett Marina in Everett, WA offers private dining and catering for birthdays, rehearsals, and business meetings.",
    "source": "https://www.lombardisitalian.com/private-dining-catering"
  },
  "sea-0625": {
    "title": "Rich Rich in Uptown, Seattle — Private Parties",
    "h1": "Rich Rich in Uptown, Seattle",
    "description": "Rich Rich in Uptown, Seattle offers full-venue private parties for 35 seated or 75 standing guests, with sound equipment and bar staff.",
    "source": "https://richrichseattle.com/contact/bookings-events/"
  },
  "sea-0684": {
    "title": "WithinSodo in Seattle — Events for up to 250",
    "h1": "WithinSodo in Seattle",
    "description": "WithinSodo in Seattle hosts weddings, corporate gatherings, and private celebrations for up to 250 guests across connected event spaces.",
    "source": "https://withinsodo.com/milestone-social"
  },
  "sfo-0091": {
    "title": "UC Berkeley Event Services — Berkeley Event Spaces",
    "h1": "UC Berkeley Event Services on the Berkeley Campus",
    "description": "UC Berkeley Event Services manages event spaces on the Berkeley campus, including Pauley Ballroom, which seats 560 guests for banquets.",
    "source": "https://eventservices.berkeley.edu/venues/"
  },
  "sfo-0182": {
    "title": "Lucky Strike Cupertino — Bowling Parties & Events",
    "h1": "Lucky Strike Cupertino — Bowling in Cupertino, CA",
    "description": "Lucky Strike Cupertino in Cupertino, CA has 32 bowling lanes and hosts birthday parties, corporate events, and holiday parties.",
    "source": "https://www.luckystrikeent.com/location/lucky-strike-cupertino"
  },
  "sfo-0622": {
    "title": "The Grand in South of Market, San Francisco",
    "h1": "The Grand in South of Market, San Francisco",
    "description": "The Grand in South of Market, San Francisco offers 10,000 square feet on two levels, an on-site kitchen, catering, and four bars.",
    "source": "https://www.grandnightclub.com/private-events"
  }
};

export function gscVenueSeo(listing) {
  return GSC_VENUE_SEO[listing?.id] || null;
}
