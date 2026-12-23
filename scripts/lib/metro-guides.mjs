// Unique planning copy for the 26 metro hub pages.
// Facts stay tied to directory cities, neighborhoods, and published listing types.

const METRO_GUIDES = {
  portland: {
    title: "Portland Metro Party Venues for 8–40 Guests",
    description:
      "703 Portland-area venues for private parties of 8–40. Compare Downtown, Buckman, and Beaverton rooms, then post once for proposals. Free.",
    h1: "Portland metro party venues for 8–40 guests",
    featured: ["pdx-0499", "pdx-0541", "pdx-0505", "pdx-0504", "pdx-0133", "pdx-0627"],
    planning: [
      "Portland parties of 8–40 usually start in one of a few pockets guests already know: Downtown and the Pearl for a walkable dinner, Buckman and Kerns for neighborhood restaurants, or the west side in Beaverton, Hillsboro, and Lake Oswego when the group lives or works there. Pick one side of the river first so people are not crossing town for a two-hour meal.",
      "A group of 8–16 often fits a restaurant private room or a reserved table. A group of 20–40 should confirm seated capacity, whether speeches need a quieter room, and whether the published number is for the dining room or a buyout. Breweries and taprooms work well for casual birthdays; hotel rooms help when some guests are flying into PDX.",
      "Weeknight team dinners can often come together in two to four weeks. Weekend celebrations, graduation weekends, and December dates are tighter, so start four to eight weeks ahead. Post the party once on PartyVenueFinder.com with the neighborhood, guest count, and date window; venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Which Portland neighborhoods work first for a party of 8–40?",
        a: "Start with Downtown, the Pearl District, and Buckman if the group wants a central dinner. Use Beaverton, Hillsboro, or Lake Oswego when most guests are already on the west side.",
      },
      {
        q: "Is private dining or a buyout more common in Portland?",
        a: "Most groups of 8–40 do better with a private or semi-private room. Ask for a buyout only if you need exclusive use, a later end time, or a setup the main dining room cannot give you.",
      },
      {
        q: "How far ahead should I book a Portland party venue?",
        a: "Give weekend celebrations and holiday dates four to eight weeks. A weeknight room can be closer to two to four weeks, then confirm the seated count in the proposal.",
      },
    ],
  },
  bay_area: {
    title: "Bay Area Party Venues for Groups of 8–40",
    description:
      "1,422 Bay Area venues for private parties of 8–40. Compare SF, Oakland, and San Jose rooms, then post once for proposals. Free.",
    h1: "Bay Area party venues for 8–40 guests",
    featured: ["sfo-0926", "sfo-1041", "sfo-0606", "sfo-0367", "sfo-1061", "sfo-0914"],
    planning: [
      "The Bay Area is several party markets, not one. San Francisco listings cluster in SoMa, the Mission, Union Square, and the Financial District. Oakland and Berkeley cover the East Bay. San Jose, Palo Alto, Sunnyvale, and Mountain View cover the South Bay and Peninsula. Choose the city that keeps travel short before you compare rooms.",
      "For 8–16 guests, a restaurant private room or a small event space is usually enough. For 20–40, ask whether the published capacity is seated or standing, and whether a presentation or toast needs AV. A full buyout is rarely required at this size unless the host wants the whole room closed.",
      "Weeknight team dinners in SoMa or downtown San Jose can often be booked two to four weeks out. Weekend celebrations, graduation season, and December hotel dates are tighter, so start four to eight weeks ahead. Post once on PartyVenueFinder.com with the city, guest count, and whether you need a private room.",
    ],
    faqs: [
      {
        q: "Should a Bay Area party stay in San Francisco, the East Bay, or the South Bay?",
        a: "Stay in the city where most guests already are. San Francisco fits a central dinner, Oakland and Berkeley fit East Bay groups, and San Jose or the Peninsula fit South Bay offices and families.",
      },
      {
        q: "What private-party formats are typical in the Bay Area?",
        a: "Restaurant private dining is the usual fit for 8–24. Groups of 25–40 more often need a larger event room, a hotel space, or a partial buyout with a set menu.",
      },
      {
        q: "How early should I book a Bay Area venue for 8–40 guests?",
        a: "Start four to eight weeks ahead for weekend celebrations and December dates. Weeknight rooms can be closer to two to four weeks if you share a backup date.",
      },
    ],
  },
  seattle: {
    title: "Seattle-Area Party Venues for 8–40 Guests",
    description:
      "1,138 Seattle-area venues for private parties of 8–40. Compare Belltown, Ballard, and Bellevue rooms, then post once. Free.",
    h1: "Seattle metro party venues for 8–40 guests",
    featured: ["sea-0393", "sea-0668", "sea-0407", "sea-0451", "sea-0099", "sea-0337"],
    planning: [
      "Seattle parties of 8–40 usually land in Belltown, downtown, Ballard, Fremont, or South Lake Union. Eastside groups often stay in Bellevue, Redmond, Kirkland, or Woodinville. Tacoma and Everett are the right backups when the guests already live south or north of the city.",
      "An 8–20 person group can usually use a restaurant private room, a brewery side room, or a small event space. A 24–40 person group should confirm seated capacity, parking, and whether the room is exclusive. Woodinville wineries and breweries are a common fit for casual celebrations.",
      "Summer weekends and December dates fill first. Start four to eight weeks ahead for a Saturday dinner, and keep a weeknight as a backup. Post the party once on PartyVenueFinder.com with the neighborhood and guest count so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Where should I look first for a Seattle party of 8–40?",
        a: "Start in Belltown, downtown, Ballard, or Fremont for a city dinner. Use Bellevue, Redmond, or Woodinville when the group is already on the Eastside.",
      },
      {
        q: "Do Seattle groups usually book private dining or a buyout?",
        a: "Private dining or a reserved side room covers most groups of 8–40. A buyout is useful when the host wants exclusive use or a brewery closed to the public.",
      },
      {
        q: "How far ahead should I book a Seattle-area venue?",
        a: "Give summer weekends and holiday dates four to eight weeks. A weeknight private room can be closer to two to four weeks.",
      },
    ],
  },
  los_angeles: {
    title: "Los Angeles Party Venues for 8–40 Guests",
    description:
      "1,466 Los Angeles venues for private parties of 8–40. Compare Downtown, Pasadena, and Santa Monica rooms, then post once. Free.",
    h1: "Los Angeles party venues for 8–40 guests",
    featured: ["lax-0316", "lax-0451", "lax-0735", "lax-0444", "lax-0829", "lax-0956"],
    planning: [
      "Los Angeles parties of 8–40 work best when the neighborhood matches where guests already are. Downtown, Hollywood, Santa Monica, Pasadena, Long Beach, West Hollywood, and Irvine show up often in this directory. Pick one area, then compare rooms instead of asking everyone to cross the city.",
      "A family dinner of 8–16 usually fits a restaurant private room. A 20–40 person party may need a larger event room, a patio, or a buyout with a set menu. Ask whether the published capacity is seated, whether speeches are allowed, and how parking works on a weekend night.",
      "May, June, and December weekends book early. Start four to eight weeks ahead for a Saturday dinner, and earlier if the date is tied to a campus ceremony or a holiday office party. Post once on PartyVenueFinder.com with the area, date window, and guest count.",
    ],
    faqs: [
      {
        q: "Which Los Angeles areas work for a private party of 8–40?",
        a: "Downtown, Hollywood, Santa Monica, Pasadena, Long Beach, West Hollywood, and Irvine all have matching listings. Choose the area that keeps travel short for the guests.",
      },
      {
        q: "Is private dining enough for a Los Angeles group of 20–40?",
        a: "Sometimes. Confirm seated capacity first. If the restaurant room is too small, compare event spaces and hotel rooms in the same part of the metro.",
      },
      {
        q: "When should I book a Los Angeles party venue?",
        a: "Treat late spring weekends and December as peak dates. Start four to eight weeks ahead and share a backup date in the brief.",
      },
    ],
  },
  san_diego: {
    title: "San Diego Party Venues for Groups of 8–40",
    description:
      "699 San Diego venues for private parties of 8–40. Compare Downtown, La Jolla, and North County rooms, then post once. Free.",
    h1: "San Diego party venues for 8–40 guests",
    featured: ["san-0329", "san-0225", "san-0458", "san-0176", "san-0373", "san-0048"],
    planning: [
      "San Diego parties of 8–40 usually stay close to Downtown, the Gaslamp and waterfront, North Park, La Jolla, or Mission Valley. North County groups often look at Carlsbad, Oceanside, Escondido, or San Marcos instead of driving into the city.",
      "Groups of 8–16 can often use a restaurant room or a brewery side space. Groups of 20–40 should confirm seated capacity, parking, and whether the space can handle a short program. Hotel rooms help when guests are flying into SAN.",
      "Summer weekends and December dates book first. Start four to eight weeks ahead for a Saturday celebration, and keep a weeknight as a backup. Post the party on PartyVenueFinder.com with the neighborhood and guest count so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Where can I host a San Diego party of 8–40?",
        a: "Start with Downtown, North Park, La Jolla, and Mission Valley. If those rooms do not fit, compare Carlsbad, Oceanside, Escondido, and San Marcos.",
      },
      {
        q: "Are brewery rooms a good fit in San Diego?",
        a: "Yes, for casual birthdays and team outings. Confirm whether the published capacity is seated, whether the space is exclusive, and whether outside cake is allowed.",
      },
      {
        q: "How early should I book a San Diego party venue?",
        a: "Summer weekends and December dates go first. Start four to eight weeks ahead and include a backup date in the brief.",
      },
    ],
  },
  sacramento: {
    title: "Sacramento Metro Party Venues for 8–40",
    description:
      "304 Sacramento-area venues for private parties of 8–40. Compare Downtown, Midtown, and Roseville rooms, then post once. Free.",
    h1: "Sacramento metro party venues for 8–40 guests",
    featured: ["sac-0168", "sac-0296", "sac-0289", "sac-0158", "sac-0294", "sac-0199"],
    planning: [
      "Sacramento parties of 8–40 usually start Downtown, in Midtown and Lavender Heights, or in Old Sacramento. Suburban groups often stay in Roseville, Elk Grove, Folsom, or Davis. Pick the city that matches where guests already are before comparing rooms.",
      "The local mix leans toward event spaces and hotel rooms, with a smaller set of restaurants and wine bars. An 8–20 person dinner can still use a private room. A 24–40 person party should confirm seated capacity, parking, and whether the room can close for speeches.",
      "Weekend celebrations and December dates fill first. Start four to eight weeks ahead, and keep a weeknight as a backup. Post once on PartyVenueFinder.com with the city and guest count so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Should a Sacramento party stay downtown or go to Roseville?",
        a: "Stay downtown or in Midtown for a walkable dinner. Use Roseville, Elk Grove, or Folsom when most guests already live or work in those suburbs.",
      },
      {
        q: "What venue types are most common around Sacramento?",
        a: "Event spaces and hotel rooms make up much of the local list, with restaurants, wine bars, and a few breweries for smaller dinners.",
      },
      {
        q: "How far ahead should I book a Sacramento party venue?",
        a: "Give weekend and holiday dates four to eight weeks. A weeknight room can be closer to two to four weeks.",
      },
    ],
  },
  new_york: {
    title: "New York City Party Venues for 8–40 Guests",
    description:
      "366 New York City venues for private parties of 8–40. Compare Midtown, Chelsea, and Brooklyn rooms, then post once. Free.",
    h1: "New York City party venues for 8–40 guests",
    featured: ["nyc-0138", "nyc-0070", "nyc-0273", "nyc-0268", "nyc-0067", "nyc-0224"],
    planning: [
      "New York parties of 8–40 usually stay in one neighborhood so guests are not crossing boroughs. Midtown West, Chelsea, the East Village, Tribeca, and the Flatiron show up often. Long Island City, Jersey City, Hoboken, and Brooklyn are the right backups when the group already lives or works there.",
      "Private dining is the usual fit for 8–20. Groups of 24–40 more often need a dedicated event room, a restaurant buyout, or a hotel space. Ask whether the published capacity is seated, whether there is a room fee or food-and-beverage minimum, and how late the room can run.",
      "Weekend dinners and December dates book early. Start four to eight weeks ahead, and earlier for holiday office parties. Post the party once on PartyVenueFinder.com with the neighborhood, guest count, and budget so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Which New York neighborhoods work for a party of 8–40?",
        a: "Midtown West, Chelsea, the East Village, Tribeca, and the Flatiron are common starting points. Use Long Island City, Jersey City, or Brooklyn when that is closer for the guests.",
      },
      {
        q: "Do New York groups usually book private dining or a buyout?",
        a: "Private dining covers most groups of 8–24. A buyout or event room is more common at 25–40, especially if you need speeches or a later end time.",
      },
      {
        q: "How early should I book a New York party venue?",
        a: "Start four to eight weeks ahead for weekend dinners and December dates. Share a backup date if the first choice is a Friday or Saturday.",
      },
    ],
  },
  chicago: {
    title: "Chicago Party Venues for Private Groups of 8–40",
    description:
      "299 Chicago venues for private parties of 8–40. Compare West Loop, River North, and Lincoln Park rooms, then post once. Free.",
    h1: "Chicago party venues for 8–40 guests",
    featured: ["chi-0152", "chi-0179", "chi-0129", "chi-0110", "chi-0120", "chi-0196"],
    planning: [
      "Chicago parties of 8–40 usually start in the West Loop, River North, the Loop, Streeterville, Lakeview, or Lincoln Park. Suburban groups often stay in Naperville, Schaumburg, Evanston, or Oak Park instead of coming downtown.",
      "A dinner of 8–16 often fits a restaurant private room. A group of 20–40 should confirm seated capacity, whether the room is exclusive, and how winter coats and parking will work. Breweries and hotel rooms are useful backups when restaurant rooms are full.",
      "December holiday dates and summer weekends book first. Start four to eight weeks ahead, and keep a weeknight as a backup. Post once on PartyVenueFinder.com with the neighborhood and guest count so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Where should I look first for a Chicago party of 8–40?",
        a: "Start in the West Loop, River North, Streeterville, Lakeview, or Lincoln Park. Use Naperville, Evanston, or Oak Park when most guests are already in the suburbs.",
      },
      {
        q: "Is a Chicago restaurant room enough for 20–40 guests?",
        a: "Sometimes. Confirm the seated count and whether the room can close for speeches. If not, compare event spaces and hotel rooms in the same neighborhood.",
      },
      {
        q: "How far ahead should I book a Chicago party venue?",
        a: "Give December dates and summer weekends four to eight weeks. A weeknight private room can be closer to two to four weeks.",
      },
    ],
  },
  austin: {
    title: "Austin Party Venues for Groups of 8–40 Guests",
    description:
      "235 Austin venues for private parties of 8–40. Compare Downtown, East Austin, and South Congress rooms, then post once. Free.",
    h1: "Austin party venues for 8–40 guests",
    featured: ["aus-0035", "aus-0063", "aus-0167", "aus-0190", "aus-0113"],
    planning: [
      "Austin parties of 8–40 usually stay Downtown, in East Austin, on South Congress, or near the Domain and Westlake. Hill Country backups include Dripping Springs and Georgetown when the group wants a ranch, winery, or smaller-town room.",
      "Event spaces make up much of the local list, with restaurants, bars, and hotel rooms for seated dinners. An 8–20 person group can often use a private room. A 24–40 person party should confirm seated capacity, parking, and whether outdoor space is part of the plan.",
      "SXSW, football weekends, and December dates fill first. Start four to eight weeks ahead, and earlier if the date overlaps a major event. Post the party once on PartyVenueFinder.com with the neighborhood and guest count.",
    ],
    faqs: [
      {
        q: "Which Austin neighborhoods work for a private party of 8–40?",
        a: "Downtown, East Austin, South Congress, the Domain, and Westlake are common starting points. Dripping Springs and Georgetown work when the group wants a Hill Country setting.",
      },
      {
        q: "Are Austin event spaces or restaurants better for 8–40 guests?",
        a: "Restaurants and bars fit smaller dinners. Event spaces and hotel rooms are often easier once the group needs a program, AV, or a room that can close.",
      },
      {
        q: "How early should I book an Austin party venue?",
        a: "Start four to eight weeks ahead, and earlier around SXSW, football weekends, and December. Include a backup date in the brief.",
      },
    ],
  },
  miami: {
    title: "Miami Party Venues for Private Groups of 8–40",
    description:
      "227 Miami venues for private parties of 8–40. Compare Brickell, Wynwood, and Miami Beach rooms, then post once for proposals. Free.",
    h1: "Miami party venues for 8–40 guests",
    featured: ["mia-0036", "mia-0221", "mia-0156", "mia-0111", "mia-0025"],
    planning: [
      "Miami parties of 8–40 usually stay in Brickell, Wynwood, Coral Gables, Coconut Grove, or Downtown. Miami Beach and South Beach work when guests are already on the beach or flying in. Doral is a practical backup for airport and business groups.",
      "Event spaces and hotel rooms are common, with restaurants and bars for smaller dinners. For 8–16 guests, a private dining room is often enough. For 20–40, confirm seated capacity, whether the room is indoors, and how parking or rideshare drop-off works.",
      "Winter season, Art Week, and December dates book early. Start four to eight weeks ahead, and earlier for holiday weekends. Post once on PartyVenueFinder.com with the neighborhood and guest count so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Should a Miami party stay in Brickell, Wynwood, or Miami Beach?",
        a: "Choose Brickell or Downtown for a central dinner, Wynwood for a casual celebration, and Miami Beach when guests are already on the beach.",
      },
      {
        q: "What private-party formats are typical in Miami?",
        a: "Restaurant private dining fits smaller groups. Event spaces and hotel rooms are more common once the party needs a reception layout or exclusive use.",
      },
      {
        q: "How far ahead should I book a Miami party venue?",
        a: "Give winter weekends and December dates four to eight weeks. A weeknight room can be closer to two to four weeks.",
      },
    ],
  },
  dallas_fort_worth: {
    title: "Dallas–Fort Worth Party Venues for 8–40",
    description:
      "288 Dallas–Fort Worth venues for private parties of 8–40. Compare Uptown, Deep Ellum, and Frisco rooms, then post once. Free.",
    h1: "Dallas–Fort Worth party venues for 8–40 guests",
    featured: ["dfw-0162", "dfw-0151", "dfw-0049", "dfw-0042", "dfw-0138", "dfw-0245"],
    planning: [
      "Dallas–Fort Worth parties of 8–40 usually start in Downtown Dallas, Uptown, the Design District, Deep Ellum, or Lower Greenville. North-suburb groups often stay in Frisco, Plano, or Legacy West. Fort Worth, Arlington, and Grapevine are the right backups when guests already live west of Dallas.",
      "Event spaces and hotel rooms make up much of the local list. A dinner of 8–16 can still use a restaurant private room. A group of 20–40 should confirm seated capacity, parking, and whether the room can close for a short program.",
      "December dates and spring weekends book first. Start four to eight weeks ahead, and keep a weeknight as a backup. Post the party once on PartyVenueFinder.com with the city and guest count so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Should a DFW party stay in Dallas or go to Frisco or Fort Worth?",
        a: "Stay in Dallas neighborhoods such as Uptown or Deep Ellum for a central dinner. Use Frisco, Plano, Fort Worth, or Arlington when that is closer for the guests.",
      },
      {
        q: "What venue types are most common in Dallas–Fort Worth?",
        a: "Event spaces and hotel rooms are the largest share of the local list, with restaurants and bars for smaller private dinners.",
      },
      {
        q: "How early should I book a Dallas–Fort Worth party venue?",
        a: "Give December dates and spring weekends four to eight weeks. A weeknight room can be closer to two to four weeks.",
      },
    ],
  },
  denver: {
    title: "Denver Metro Party Venues for 8–40 Guests",
    description:
      "259 Denver-area venues for private parties of 8–40. Compare LoDo, RiNo, and Boulder rooms, then post once for proposals. Free.",
    h1: "Denver metro party venues for 8–40 guests",
    featured: ["den-0180", "den-0125", "den-0091", "den-0156", "den-0117", "den-0237"],
    planning: [
      "Denver parties of 8–40 usually start in LoDo, RiNo, Capitol Hill, LoHi, or Cherry Creek. Boulder is the right backup when the group is already north of the city. Aurora and the west suburbs work when guests want a shorter drive.",
      "Event spaces, restaurants, hotel rooms, and breweries all show up in the local list. An 8–20 person dinner often fits a private room. A 24–40 person party should confirm seated capacity, whether the room is exclusive, and how winter weather affects arrival.",
      "Ski-season weekends and December dates fill first. Start four to eight weeks ahead, and keep a weeknight as a backup. Post once on PartyVenueFinder.com with the neighborhood and guest count so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Which Denver neighborhoods work for a party of 8–40?",
        a: "LoDo, RiNo, Capitol Hill, LoHi, and Cherry Creek are common starting points. Use Boulder when most guests are already north of Denver.",
      },
      {
        q: "Are Denver brewery rooms a good fit for 8–40 guests?",
        a: "Yes, for casual birthdays and team outings. Confirm seated capacity, whether the space is exclusive, and whether food is in-house or brought in.",
      },
      {
        q: "How far ahead should I book a Denver party venue?",
        a: "Give ski-season weekends and December dates four to eight weeks. A weeknight private room can be closer to two to four weeks.",
      },
    ],
  },
  nashville: {
    title: "Nashville Party Venues for Groups of 8–40",
    description:
      "269 Nashville-area venues for private parties of 8–40. Compare the Gulch, Downtown, and Franklin rooms, then post once. Free.",
    h1: "Nashville metro party venues for 8–40 guests",
    featured: ["bna-0099", "bna-0157", "bna-0072", "bna-0091", "bna-0219", "bna-0170"],
    planning: [
      "Nashville parties of 8–40 usually stay in the Gulch, Downtown, SoBro, East Nashville, or 12South. Franklin, Cool Springs, and Murfreesboro are the right backups when the group already lives south of the city.",
      "Event spaces make up much of the local list, with restaurants, hotel rooms, and breweries for smaller dinners. For 8–16 guests, a private room is often enough. For 20–40, confirm seated capacity, parking, and whether live music or a late end time is allowed.",
      "Bachelorette weekends, CMA week, and December dates book early. Start four to eight weeks ahead, and earlier if the date overlaps a major event. Post the party once on PartyVenueFinder.com with the neighborhood and guest count.",
    ],
    faqs: [
      {
        q: "Where should I look first for a Nashville party of 8–40?",
        a: "Start in the Gulch, Downtown, SoBro, or East Nashville. Use Franklin or Murfreesboro when most guests already live south of the city.",
      },
      {
        q: "Do Nashville groups usually book private dining or an event space?",
        a: "Private dining fits smaller dinners. Event spaces and hotel rooms are more common once the group needs a program, exclusive use, or a later end time.",
      },
      {
        q: "How early should I book a Nashville party venue?",
        a: "Start four to eight weeks ahead, and earlier around major weekends and December. Share a backup date in the brief.",
      },
    ],
  },
  boston: {
    title: "Boston Metro Party Venues for 8–40 Guests",
    description:
      "273 Boston-area venues for private parties of 8–40. Compare Back Bay, Seaport, and Cambridge rooms, then post once. Free.",
    h1: "Boston metro party venues for 8–40 guests",
    featured: ["bos-0200", "bos-0193", "bos-0113", "bos-0106", "bos-0039", "bos-0126"],
    planning: [
      "Boston parties of 8–40 usually start in Back Bay, the Seaport, the North End, Beacon Hill, or the Financial District. Cambridge and Somerville are the right backups when guests are already across the river. Quincy and Brookline work for closer-in suburb groups.",
      "A dinner of 8–16 often fits a restaurant private room. A group of 20–40 should confirm seated capacity, whether the room can close for speeches, and how winter weather and parking will work. Hotel rooms help when some guests are flying into Logan.",
      "Graduation weekends, fall foliage weekends, and December dates fill first. Start four to eight weeks ahead, and keep a weeknight as a backup. Post once on PartyVenueFinder.com with the neighborhood and guest count.",
    ],
    faqs: [
      {
        q: "Which Boston neighborhoods work for a private party of 8–40?",
        a: "Back Bay, the Seaport, the North End, and Beacon Hill are common starting points. Use Cambridge when most guests are already across the river.",
      },
      {
        q: "Is private dining enough for a Boston group of 20–40?",
        a: "Sometimes. Confirm the seated count first. If the restaurant room is too small, compare event spaces and hotel rooms in the same neighborhood.",
      },
      {
        q: "How far ahead should I book a Boston party venue?",
        a: "Give graduation weekends and December dates four to eight weeks. A weeknight room can be closer to two to four weeks.",
      },
    ],
  },
  atlanta: {
    title: "Atlanta Party Venues for Private Groups of 8–40",
    description:
      "236 Atlanta venues for private parties of 8–40. Compare Midtown, Buckhead, and West Midtown rooms, then post once. Free.",
    h1: "Atlanta party venues for 8–40 guests",
    featured: ["atl-0096", "atl-0050", "atl-0223", "atl-0046", "atl-0118", "atl-0065"],
    planning: [
      "Atlanta parties of 8–40 usually stay in Midtown, Buckhead, West Midtown, Downtown, or Virginia-Highland. Decatur is a common backup when the group already lives east of the city. Pick one side of town first so guests are not sitting in traffic.",
      "Event spaces and hotel rooms are common, with restaurants and bars for smaller dinners. For 8–16 guests, a private dining room is often enough. For 20–40, confirm seated capacity, parking, and whether the room can close for a short program.",
      "Spring weekends, graduation season, and December dates book first. Start four to eight weeks ahead, and keep a weeknight as a backup. Post the party once on PartyVenueFinder.com with the neighborhood and guest count.",
    ],
    faqs: [
      {
        q: "Where can I host an Atlanta party of 8–40?",
        a: "Start in Midtown, Buckhead, West Midtown, or Downtown. Decatur is a useful backup when most guests already live east of the city.",
      },
      {
        q: "What private-party formats are typical in Atlanta?",
        a: "Restaurant private dining fits smaller groups. Event spaces and hotel rooms are more common once the party needs exclusive use or a reception layout.",
      },
      {
        q: "How early should I book an Atlanta party venue?",
        a: "Give spring weekends and December dates four to eight weeks. A weeknight private room can be closer to two to four weeks.",
      },
    ],
  },
  phoenix: {
    title: "Phoenix Metro Party Venues for 8–40 Guests",
    description:
      "247 Phoenix-area venues for private parties of 8–40. Compare Roosevelt Row, Scottsdale, and Tempe rooms, then post once. Free.",
    h1: "Phoenix metro party venues for 8–40 guests",
    featured: ["phx-0050", "phx-0025", "phx-0109", "phx-0093", "phx-0172", "phx-0163"],
    planning: [
      "Phoenix parties of 8–40 usually start Downtown, on Roosevelt Row, or in Arcadia and the Biltmore area. Scottsdale groups often stay in Old Town, Kierland, or North Scottsdale. Tempe works when guests are already near campus or the lake.",
      "Event spaces, hotel rooms, and golf or activity venues make up much of the local list. An 8–20 person dinner can still use a restaurant room. A 24–40 person party should confirm seated capacity, indoor backup for heat, and parking.",
      "Winter season and spring weekends fill first, when more visitors are in town. Start four to eight weeks ahead, and earlier for holiday dates. Post once on PartyVenueFinder.com with the city and guest count so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Should a Phoenix party stay in the city or go to Scottsdale?",
        a: "Stay in Phoenix for Downtown, Roosevelt Row, or Arcadia. Use Scottsdale when most guests already live or are staying there.",
      },
      {
        q: "Do Phoenix groups need an indoor backup?",
        a: "Yes for summer dates. Confirm whether the published capacity includes a patio, and ask for an indoor room if the party cannot move outside.",
      },
      {
        q: "How far ahead should I book a Phoenix-area party venue?",
        a: "Give winter weekends and holiday dates four to eight weeks. A weeknight room can be closer to two to four weeks.",
      },
    ],
  },
  washington_dc: {
    title: "Washington, DC Party Venues for 8–40 Guests",
    description:
      "275 Washington, DC venues for private parties of 8–40. Compare Shaw, Dupont, and Georgetown rooms, then post once. Free.",
    h1: "Washington, DC party venues for 8–40 guests",
    featured: ["dca-0024", "dca-0237", "dca-0106", "dca-0258", "dca-0035", "dca-0263"],
    planning: [
      "Washington parties of 8–40 usually start in Shaw, Downtown, U Street, NoMa, Dupont Circle, Penn Quarter, or Georgetown. Arlington and Alexandria are the right backups when guests already live or work in Northern Virginia. Bethesda and Silver Spring work for Maryland-side groups.",
      "Private dining is common for 8–20. Groups of 24–40 more often need a restaurant buyout, a hotel room, or a dedicated event space. Ask whether the published capacity is seated, whether there is a room fee or minimum, and how Metro or parking will work.",
      "Cherry blossom weekends, graduation season, and December dates book early. Start four to eight weeks ahead, and earlier for holiday office parties. Post the party once on PartyVenueFinder.com with the neighborhood and guest count.",
    ],
    faqs: [
      {
        q: "Which DC neighborhoods work for a private party of 8–40?",
        a: "Shaw, U Street, Dupont Circle, Penn Quarter, NoMa, and Georgetown are common starting points. Use Arlington or Alexandria when most guests are in Northern Virginia.",
      },
      {
        q: "Do DC groups usually book private dining or a buyout?",
        a: "Private dining covers most groups of 8–24. A buyout or hotel room is more common at 25–40, especially if you need speeches or a quieter room.",
      },
      {
        q: "How early should I book a Washington, DC party venue?",
        a: "Start four to eight weeks ahead for spring weekends and December dates. Share a backup date if the first choice is a Friday or Saturday.",
      },
    ],
  },
  philadelphia: {
    title: "Philadelphia Party Venues for Groups of 8–40",
    description:
      "275 Philadelphia venues for private parties of 8–40. Compare Center City, Old City, and Rittenhouse rooms, then post once. Free.",
    h1: "Philadelphia party venues for 8–40 guests",
    featured: ["phl-0074", "phl-0091", "phl-0054", "phl-0159", "phl-0130", "phl-0036"],
    planning: [
      "Philadelphia parties of 8–40 usually stay in Center City, Old City, Northern Liberties, Rittenhouse Square, or University City. Main Line and King of Prussia rooms are the right backups when the group already lives west of the city.",
      "A dinner of 8–16 often fits a restaurant private room. A group of 20–40 should confirm seated capacity, whether the room is exclusive, and how parking works on a weekend night. Breweries and hotel rooms are useful backups when restaurant rooms are full.",
      "Graduation weekends and December dates fill first. Start four to eight weeks ahead, and keep a weeknight as a backup. Post once on PartyVenueFinder.com with the neighborhood and guest count so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Where should I look first for a Philadelphia party of 8–40?",
        a: "Start in Center City, Old City, Northern Liberties, or Rittenhouse Square. Use King of Prussia or the Main Line when most guests already live west of the city.",
      },
      {
        q: "Is a Philadelphia restaurant room enough for 20–40 guests?",
        a: "Sometimes. Confirm the seated count and whether speeches need a closed room. If not, compare event spaces and hotel rooms nearby.",
      },
      {
        q: "How far ahead should I book a Philadelphia party venue?",
        a: "Give graduation weekends and December dates four to eight weeks. A weeknight private room can be closer to two to four weeks.",
      },
    ],
  },
  houston: {
    title: "Houston Party Venues for Private Groups of 8–40",
    description:
      "275 Houston venues for private parties of 8–40. Compare Downtown, the Heights, and Galleria rooms, then post once. Free.",
    h1: "Houston party venues for 8–40 guests",
    featured: ["iah-0043", "iah-0136", "iah-0140", "iah-0095", "iah-0134", "iah-0112"],
    planning: [
      "Houston parties of 8–40 usually start Downtown, on Washington Avenue, in the Heights, Midtown, Montrose, or near the Galleria and Memorial. Katy and Sugar Land are the right backups when the group already lives west or southwest of the city.",
      "Event spaces and hotel rooms make up much of the local list. An 8–20 person dinner can still use a restaurant private room. A 24–40 person party should confirm seated capacity, parking, and whether the room can close for speeches.",
      "Spring weekends, graduation season, and December dates book first. Start four to eight weeks ahead, and keep a weeknight as a backup. Post the party once on PartyVenueFinder.com with the neighborhood and guest count.",
    ],
    faqs: [
      {
        q: "Which Houston areas work for a private party of 8–40?",
        a: "Downtown, Washington Avenue, the Heights, Midtown, and the Galleria are common starting points. Use Katy or Sugar Land when most guests already live there.",
      },
      {
        q: "What venue types are most common in Houston?",
        a: "Event spaces and hotel rooms are the largest share of the local list, with restaurants and bars for smaller private dinners.",
      },
      {
        q: "How early should I book a Houston party venue?",
        a: "Give spring weekends and December dates four to eight weeks. A weeknight room can be closer to two to four weeks.",
      },
    ],
  },
  las_vegas: {
    title: "Las Vegas Party Venues for Groups of 8–40",
    description:
      "275 Las Vegas venues for private parties of 8–40. Compare the Strip, Downtown, and Summerlin rooms, then post once. Free.",
    h1: "Las Vegas party venues for 8–40 guests",
    featured: ["las-0218", "las-0015", "las-0133", "las-0003", "las-0235", "las-0041"],
    planning: [
      "Las Vegas parties of 8–40 usually stay on the Strip, in Paradise, Downtown, or in Summerlin. Henderson is the right backup when the group already lives or is staying southeast of the city. Locals’ parties often skip the Strip unless guests are flying in.",
      "Restaurant private dining and hotel rooms are common for seated groups. Event spaces and activity venues work for casual birthdays and team outings. For 20–40 guests, confirm seated capacity, whether the room is exclusive, and how resort fees or parking will work.",
      "Convention weeks, holiday weekends, and fight weekends book early. Start four to eight weeks ahead, and earlier if the date overlaps a major event. Post once on PartyVenueFinder.com with the neighborhood and guest count.",
    ],
    faqs: [
      {
        q: "Should a Las Vegas party stay on the Strip or in Summerlin?",
        a: "Use the Strip or Downtown when guests are flying in. Use Summerlin or Henderson when the group already lives in the valley and wants easier parking.",
      },
      {
        q: "Do Las Vegas groups usually book private dining or a buyout?",
        a: "Private dining and hotel rooms cover most groups of 8–40. A buyout is useful when the host wants exclusive use or a later end time.",
      },
      {
        q: "How far ahead should I book a Las Vegas party venue?",
        a: "Start four to eight weeks ahead, and earlier around conventions and holiday weekends. Share a backup date in the brief.",
      },
    ],
  },
  new_orleans: {
    title: "New Orleans Party Venues for 8–40 Guests",
    description:
      "198 New Orleans venues for private parties of 8–40. Compare the Warehouse District, CBD, and French Quarter, then post once. Free.",
    h1: "New Orleans party venues for 8–40 guests",
    featured: ["msy-0020", "msy-0018", "msy-0181", "msy-0158", "msy-0076", "msy-0083"],
    planning: [
      "New Orleans parties of 8–40 usually start in the Warehouse District, the Central Business District, the French Quarter, Bywater, Mid-City, or Uptown. The Warehouse District has the densest set of listings in this directory. Kenner and Metairie work when guests are already near the airport or in the suburbs.",
      "Event spaces, restaurants, and hotel rooms are the usual mix. A dinner of 8–16 often fits a private room. A group of 20–40 should confirm seated capacity, whether the room can close for speeches, and how parade or festival weekends affect arrival.",
      "Mardi Gras season, Jazz Fest, and December dates book early. Start six to ten weeks ahead for those weekends, and four to eight weeks for ordinary Saturdays. Post the party once on PartyVenueFinder.com with the neighborhood and guest count.",
    ],
    faqs: [
      {
        q: "Where should I look first for a New Orleans party of 8–40?",
        a: "Start in the Warehouse District and the CBD, then compare the French Quarter, Bywater, Mid-City, and Uptown if those rooms fit the group better.",
      },
      {
        q: "Is private dining or an event space better in New Orleans?",
        a: "Private dining fits smaller dinners. Event spaces and hotel rooms are more common once the group needs exclusive use, a program, or a later end time.",
      },
      {
        q: "How early should I book a New Orleans party venue?",
        a: "Give Mardi Gras, Jazz Fest, and December dates six to ten weeks. An ordinary weekend can be closer to four to eight weeks.",
      },
    ],
  },
  minneapolis: {
    title: "Minneapolis–St. Paul Party Venues for 8–40",
    description:
      "265 Twin Cities venues for private parties of 8–40. Compare North Loop, Uptown, and Saint Paul rooms, then post once. Free.",
    h1: "Minneapolis–St. Paul party venues for 8–40 guests",
    featured: ["msp-0008", "msp-0010", "msp-0018", "msp-0022", "msp-0024", "msp-0012"],
    planning: [
      "Minneapolis–St. Paul parties of 8–40 usually stay on one side of the river so guests are not crossing the metro for a two-hour meal. Minneapolis listings cluster in the North Loop, Uptown, Loring Park, Marcy-Holmes, and Downtown. Saint Paul groups often start on West Seventh or in downtown Saint Paul. Bloomington, Eden Prairie, and Osseo work when the group already lives or works in those suburbs.",
      "Event spaces, restaurants, golf venues, and hotel rooms make up much of the local list, with breweries and bars for casual birthdays. A dinner of 8–16 often fits a private room. A group of 20–40 should confirm seated capacity, whether the room can close for speeches, and how winter coats and parking will work.",
      "December dates, graduation weekends, and summer patio season book first. Start four to eight weeks ahead, and keep a weeknight as a backup. Post the party once on PartyVenueFinder.com with the city, neighborhood, and guest count so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Should a Twin Cities party stay in Minneapolis or Saint Paul?",
        a: "Stay in the city where most guests already are. Minneapolis fits a North Loop, Uptown, or downtown dinner. Saint Paul fits West Seventh and downtown Saint Paul groups.",
      },
      {
        q: "What venue types are most common in Minneapolis–St. Paul?",
        a: "Event spaces and restaurants are the largest share of the local list, with golf venues, hotel rooms, bowling alleys, and breweries as backups for casual groups.",
      },
      {
        q: "How early should I book a Minneapolis–St. Paul party venue?",
        a: "Give weekend celebrations and December dates four to eight weeks. A weeknight private room can be closer to two to four weeks.",
      },
    ],
  },
  charlotte: {
    title: "Charlotte Party Venues for Groups of 8–40",
    description:
      "242 Charlotte-area venues for private parties of 8–40. Compare Uptown, South End, and Ballantyne rooms, then post once. Free.",
    h1: "Charlotte party venues for 8–40 guests",
    featured: ["clt-0003", "clt-0004", "clt-0008", "clt-0013", "clt-0024", "clt-0007"],
    planning: [
      "Charlotte parties of 8–40 usually start Uptown, in South End, Plaza Midwood, Ballantyne, or Optimist Park. Concord, Huntersville, Mooresville, and Matthews cover the north and east suburbs. Fort Mill and Rock Hill are the right backups when guests already live across the South Carolina line.",
      "Event spaces are the largest share of the local list, with restaurants, hotel rooms, golf venues, and breweries for smaller dinners. An 8–20 person group can often use a private room. A 24–40 person party should confirm seated capacity, parking, and whether the room is exclusive.",
      "Spring weekends, graduation season, and December dates book first. Start four to eight weeks ahead, and keep a weeknight as a backup. Post once on PartyVenueFinder.com with the neighborhood and guest count so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Which Charlotte neighborhoods work for a party of 8–40?",
        a: "Uptown, South End, Plaza Midwood, and Ballantyne are common starting points. Use Concord, Huntersville, or Fort Mill when most guests already live there.",
      },
      {
        q: "Is private dining or an event space better in Charlotte?",
        a: "Private dining fits smaller dinners. Event spaces and hotel rooms are more common once the group needs exclusive use, a program, or a later end time.",
      },
      {
        q: "How far ahead should I book a Charlotte party venue?",
        a: "Give spring weekends and December dates four to eight weeks. A weeknight room can be closer to two to four weeks.",
      },
    ],
  },
  tampa: {
    title: "Tampa Bay Party Venues for 8–40 Guests",
    description:
      "271 Tampa Bay venues for private parties of 8–40. Compare Downtown Tampa, Ybor City, and St. Pete rooms, then post once. Free.",
    h1: "Tampa Bay party venues for 8–40 guests",
    featured: ["tpa-0006", "tpa-0007", "tpa-0020", "tpa-0034", "tpa-0001", "tpa-0011"],
    planning: [
      "Tampa Bay parties of 8–40 work best when the city matches where guests already are. Tampa listings cluster Downtown, in Ybor City, Westshore, South Tampa, and Hyde Park. Saint Petersburg and Clearwater cover the beaches and downtown St. Pete. Brandon, Dunedin, and Clearwater Beach are useful backups when the group is already on that side of the bay.",
      "Event spaces and hotel rooms make up much of the local list, with restaurants for smaller private dinners. A group of 8–16 often fits a restaurant room. A group of 20–40 should confirm seated capacity, whether the published number is seated or standing, and how weekend parking will work.",
      "Winter season, spring weekends, and December dates book early. Start four to eight weeks ahead, and earlier if guests are flying into TPA. Post the party once on PartyVenueFinder.com with the city and guest count.",
    ],
    faqs: [
      {
        q: "Should a Tampa Bay party stay in Tampa, St. Pete, or Clearwater?",
        a: "Stay on the side of the bay where most guests already are. Tampa fits Downtown, Ybor, and Westshore. Saint Petersburg and Clearwater fit beach and downtown St. Pete groups.",
      },
      {
        q: "What venue types are most common around Tampa?",
        a: "Event spaces and hotel rooms are the largest share of the local list, with restaurants, golf venues, and a smaller set of bars and wineries.",
      },
      {
        q: "How early should I book a Tampa Bay party venue?",
        a: "Give winter-season weekends and December dates four to eight weeks. A weeknight private room can be closer to two to four weeks.",
      },
    ],
  },
  orlando: {
    title: "Orlando Party Venues for Groups of 8–40",
    description:
      "238 Orlando venues for private parties of 8–40. Compare International Drive, Downtown, and Winter Park rooms, then post once. Free.",
    h1: "Orlando party venues for 8–40 guests",
    featured: ["mco-0007", "mco-0034", "mco-0047", "mco-0046", "mco-0026", "mco-0049"],
    planning: [
      "Orlando parties of 8–40 usually start on International Drive, in Downtown Orlando, Winter Park, Audubon Park, or College Park. Kissimmee and Lake Buena Vista work when guests are already near the theme-park corridor. Altamonte Springs, Sanford, and Winter Garden are the right backups for north and west suburban groups.",
      "Event spaces, hotel rooms, and restaurants are the usual mix, with golf and activity venues for casual birthdays and team outings. An 8–20 person dinner can still use a private room. A 24–40 person party should confirm seated capacity, whether the room is exclusive, and how resort or parking fees will work if guests are staying nearby.",
      "Holiday weeks, spring break, and convention dates book first. Start four to eight weeks ahead, and earlier if the date overlaps a major event. Post once on PartyVenueFinder.com with the neighborhood and guest count.",
    ],
    faqs: [
      {
        q: "Where should I look first for an Orlando party of 8–40?",
        a: "Start on International Drive or in Downtown Orlando and Winter Park. Use Kissimmee or Lake Buena Vista when guests are already staying near the parks.",
      },
      {
        q: "Do Orlando groups usually book a hotel room or a restaurant?",
        a: "Hotel rooms and event spaces cover many groups of 20–40, especially when guests are flying in. Restaurant private dining is the usual fit for smaller local dinners.",
      },
      {
        q: "How far ahead should I book an Orlando party venue?",
        a: "Start four to eight weeks ahead, and earlier around holidays, spring break, and convention weeks. Share a backup date in the brief.",
      },
    ],
  },
  san_antonio: {
    title: "San Antonio Party Venues for 8–40 Guests",
    description:
      "204 San Antonio venues for private parties of 8–40. Compare Downtown, the Pearl, and North Central rooms, then post once. Free.",
    h1: "San Antonio party venues for 8–40 guests",
    featured: ["sat-0001", "sat-0017", "sat-0032", "sat-0009", "sat-0040", "sat-0008"],
    planning: [
      "San Antonio parties of 8–40 usually start Downtown, on the River Walk, in the Pearl District, Tobin Hill, King William, Alamo Heights, or North Central. Stone Oak and Northeast San Antonio work when the group already lives north of downtown. New Braunfels, Canyon Lake, and Spring Branch are the right backups when guests are already in the Hill Country.",
      "Event spaces and hotel rooms make up much of the local list, with restaurants and bars for smaller dinners. A group of 8–16 often fits a private room. A group of 20–40 should confirm seated capacity, whether speeches need a quieter room, and how weekend parking near the River Walk will work.",
      "Fiesta season, spring weekends, and December dates book early. Start four to eight weeks ahead, and earlier for April dates. Post the party once on PartyVenueFinder.com with the neighborhood and guest count so venues are joining, so contact venues directly too.",
    ],
    faqs: [
      {
        q: "Which San Antonio areas work for a private party of 8–40?",
        a: "Downtown, the River Walk, the Pearl, Alamo Heights, and North Central are common starting points. Use New Braunfels when most guests are already in the Hill Country.",
      },
      {
        q: "Is private dining enough for a San Antonio group of 20–40?",
        a: "Sometimes. Confirm seated capacity first. If the restaurant room is too small, compare event spaces and hotel rooms in the same part of the metro.",
      },
      {
        q: "How early should I book a San Antonio party venue?",
        a: "Give Fiesta, spring weekends, and December dates four to eight weeks. A weeknight room can be closer to two to four weeks.",
      },
    ],
  },
};

export function metroGuide(metroId) {
  return METRO_GUIDES[metroId] || null;
}

export function metroGuideTitle(metroId, fallback) {
  return metroGuide(metroId)?.title || fallback;
}

export function metroGuideDescription(metroId, fallback) {
  return metroGuide(metroId)?.description || fallback;
}

export function metroGuideH1(metroId, fallback) {
  return metroGuide(metroId)?.h1 || fallback;
}

export function metroPlanning(metroId) {
  return metroGuide(metroId)?.planning || [];
}

export function metroFaqs(metroId) {
  return metroGuide(metroId)?.faqs || [];
}

export function metroFeaturedVenues(metroId, listings, thin = new Set()) {
  const ids = metroGuide(metroId)?.featured || [];
  if (!ids.length) return [];
  const byId = new Map((listings || []).map((venue) => [venue.id, venue]));
  return ids.map((id) => byId.get(id)).filter((venue) => venue && !thin.has(venue.id));
}

export function metroGuideIds() {
  return Object.keys(METRO_GUIDES);
}
