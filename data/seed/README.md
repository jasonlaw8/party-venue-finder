# PartyVenueFinder seed venue dataset

> **Public directory decision (2026-12-06):** these unclaimed rows are shown on the public site. They stay unclaimed until an operator claims the listing, and they do not receive organizer briefs. `ratings.csv` is kept with the other files and is not imported or displayed. Nothing in it is a Party Venue Finder review.



Compiled 2026-12-05 (Seattle, Los Angeles, San Diego, and Sacramento appended 2026-12-06; Wave 2A New York City, Chicago, Austin, Miami, and Dallas–Fort Worth appended 2026-12-20; Wave 2B Denver, Nashville, Boston, Atlanta, and Phoenix appended 2026-12-20; Wave 2C Washington, DC, Philadelphia, Houston, Las Vegas, and New Orleans appended 2026-12-21; Wave 2D Minneapolis–St. Paul, Charlotte, Tampa, Orlando, and San Antonio appended 2026-12-22; duplicate, closed, and lapsed-domain listings removed 2026-12-24; four closed Los Angeles listings removed 2026-12-25; five listings suppressed after the evening link review on 2026-12-25). **10,821 venues and 17,061 space rows** across twenty-six metros:

| metro value | ID prefix | Venues | Spaces | Neighborhood filled |
|---|---|---|---|---|
| `portland` | `pdx-` | 694 | 744 | 649 (93.5%) |
| `bay_area` | `sfo-` | 1,393 | 2,242 | 880 (63.2%) |
| `seattle` | `sea-` | 1,123 | 1,411 | 825 (73.5%) |
| `los_angeles` | `lax-` | 1,437 | 2,185 | 961 (66.9%) |
| `san_diego` | `san-` | 691 | 1,075 | 622 (90.0%) |
| `sacramento` | `sac-` | 301 | 343 | 117 (38.9%) |
| `new_york` | `nyc-` | 363 | 626 | 328 (90.4%) |
| `chicago` | `chi-` | 297 | 615 | 195 (65.7%) |
| `austin` | `aus-` | 234 | 435 | 135 (57.7%) |
| `miami` | `mia-` | 227 | 370 | 146 (64.3%) |
| `dallas_fort_worth` | `dfw-` | 284 | 485 | 142 (50.0%) |
| `denver` | `den-` | 258 | 521 | 193 (74.8%) |
| `nashville` | `bna-` | 267 | 447 | 208 (77.9%) |
| `boston` | `bos-` | 272 | 553 | 199 (73.2%) |
| `atlanta` | `atl-` | 233 | 484 | 174 (74.7%) |
| `phoenix` | `phx-` | 247 | 469 | 177 (71.7%) |
| `washington_dc` | `dca-` | 272 | 535 | 233 (85.7%) |
| `philadelphia` | `phl-` | 273 | 529 | 152 (55.7%) |
| `houston` | `iah-` | 273 | 401 | 164 (60.1%) |
| `las_vegas` | `las-` | 273 | 413 | 250 (91.6%) |
| `new_orleans` | `msy-` | 197 | 285 | 166 (84.3%) |
| `minneapolis` | `msp-` | 262 | 445 | 197 (75.2%) |
| `charlotte` | `clt-` | 240 | 396 | 161 (67.1%) |
| `tampa` | `tpa-` | 271 | 399 | 177 (65.3%) |
| `orlando` | `mco-` | 235 | 353 | 158 (67.2%) |
| `san_antonio` | `sat-` | 204 | 300 | 104 (51.0%) |

Every venue has `status = unclaimed`: none has been verified or opted in, so none may be shown as a participating venue until the operator claims and verifies it (HANDOFF.md section 1). Unclaimed rows are recruiting pipeline and profile seed data.

## Files (same layout for every metro; ids are unique across metros)

| File | Grain | Handoff table |
|---|---|---|
| `organizations.csv` | one row per business (chains/multi-location share an org) | organizations |
| `venues.csv` | one row per physical location | locations |
| `spaces.csv` | one row per named (or unnamed) space with capacity | spaces |
| `sources.csv` | one row per source URL per venue, with which fields it supports | provenance |
| `images.csv` | image URLs published on the venue's own website (never downloaded) | n/a |
| `ratings.csv` | star rating / review count only where actually seen on a page or search result | n/a |

West Coast metros, the Wave 2A metros (New York City, Chicago, Austin, Miami, and Dallas–Fort Worth), the Wave 2B metros (Denver, Nashville, Boston, Atlanta, and Phoenix), the Wave 2C metros (Washington, DC, Philadelphia, Houston, Las Vegas, and New Orleans), and the Wave 2D metros (Minneapolis–St. Paul, Charlotte, Tampa, Orlando, and San Antonio) are in these CSVs.

## Rules the data follows
- Nothing is estimated or invented. A blank means unknown. Booleans are `true` or blank.
- Facts come from the venue's own website first; OpenStreetMap (address, lat/lng, hours tags), Eventective listing data (address, geo, phone, listing capacity, space names, listed price range) and PartySlate listing data (name, address) fill gaps and are labeled by source. Competitor descriptions and photos are not copied. `one_line_summary` is generated from the extracted facts.
- No photos are downloaded or stored. `images.csv` holds URLs only: the venue site's `og:image` (`kind=og_image`) and up to 3 images from its events page (`kind=events_page`). Images from Google, Yelp, Peerspace, Eventective, PartySlate, TripAdvisor and social CDNs are filtered out. Display with credit and link back to `source_page_url`, and give venues a remove/replace option.
- No review text or reviewer names are collected. `ratings.csv` is nearly empty: Yelp returns 403 to automated fetches, and Google ratings were not collected (no Places API).
- Permanently closed venues were screened from OSM flags and "permanently closed" text on the venue site. Closure of venues known only from a competitor listing could not always be verified.
- Venues that appear in public listings are treated like every other row, with no special handling.

## venues.csv columns
`venue_id`, `metro`, `organization_id`, `organization_name`, `location_name`, `slug`, `category`, `status`, `data_quality_tier`, `address_line1`, `city`, `state`, `postal_code`, `neighborhood` (OSM/Nominatim suburb or neighbourhood; thinner in sprawling metros), `lat`, `lng`, `address_source`, `latlng_source`, `website_url`, `phone`, `phone_source`, `contact_email` (role addresses only, such as info@ or events@; personal addresses dropped), `inquiry_url`, `events_page_url` (private dining / events / parties page), `gallery_url` (venue's own photo gallery page, same domain), `google_maps_url` (only when the venue's own site links its Maps page), `google_maps_search_url` (standard Maps search link built from name + address; not a Place ID), `google_place_id` (always blank: no Google API is used), `yelp_url` (only when found on the venue's own site or in a search result), `price_level` (only if the venue's schema.org data states $-$$$$), `age_policy` + `age_text` (verbatim line from the site), `accessibility_notes`, `booking_software` (booking tools linked from the venue site, as shown), `hours_text` + `hours_source`, `has_private_events_page`, `occasion_tags` (pipe-separated, only occasions named on the venue's events page: corporate_event, holiday_party, birthday, rehearsal_dinner, team_outing, graduation, baby_shower, bridal_shower, happy_hour, celebration_of_life, kids_party, wedding_reception, bachelor_bachelorette, anniversary, retirement, fundraiser, reunion, engagement_party, meeting_workshop, tasting_event), `max_seated_capacity`, `max_standing_capacity`, `max_capacity_any` (largest capacity figure extracted from the venue's site), `capacity_confidence` (`high` = explicit named room, `medium` = explicit capacity sentence without a room name, `listing_only` = only Eventective's listing number), `listing_max_capacity` (Eventective), `has_published_minimum` (loose flag: a line with a price, minimum, room fee or hourly rate was found; read `published_pricing_text`), `published_pricing_text` (verbatim short lines, `||` separated), `competitor_platforms`, `eventective_url`, `partyslate_url`, `peerspace_url` (blank: Peerspace listings are anonymous host spaces and could not be matched), `one_line_summary`, `osm_id`, `date_checked`, `notes`.

`category` values: restaurant, bar_pub, brewery_taproom, winery_wine_bar, distillery_cidery, cafe, event_space, hotel_event_space, activity_bowling_arcade, activity_golf, activity_axe_throwing, activity_escape_room, activity_other.

`data_quality_tier`: **A** = events page found, capacity extracted, contact available. **B** = events page and/or competitor listing plus a phone/email/inquiry link, but no capacity extracted from the venue's site. Tier C/D candidates were dropped.

## spaces.csv columns
`space_id`, `venue_id`, `name` (`(name not published)` when the capacity sentence did not name a room; `name_published` says which), `seated_capacity`, `standing_capacity`, `max_capacity` (an unlabeled "up to N" or the larger of seated/standing), `capacity_evidence` (the venue's own sentence, truncated to 200 chars), `confidence` (`high`, `medium`, or `listing_name_only` for space names taken from an Eventective listing with no capacity), `source_type`, `source_url`, `date_checked`.

Space capacities were extracted by pattern matching and spot-checked, not hand-verified. **Treat tier A spaces as "needs a human glance before public display."** Rows where a chain's page covers several locations were only assigned when the surrounding text names this location's city or street, or when the page title clearly belongs to this city and the local window does not name a different city. Rooms whose published name contains another city (the Comal/Oakland-style leak) are dropped. A remaining limitation: a shared chain page can still attach a sibling room when the local text does not name any city.

## sources.csv / images.csv / ratings.csv
`sources.csv`: `source_id, venue_id, source_type (venue_site|openstreetmap|eventective_listing|partyslate_listing|web_search|nominatim), url, fields_supported, date_checked`.
`images.csv`: `venue_id, image_url, source_page_url, kind (og_image|events_page), date_checked`.
`ratings.csv`: `venue_id, platform (google|yelp|peerspace|eventective|partyslate|tripadvisor|other), rating, review_count, listing_url, note, date_checked`. Only numbers actually seen are recorded.

## Import mapping to Supabase
`organizations.csv` -> organizations; `venues.csv` -> locations (`organization_id` FK, `metro` as a text/enum column); `spaces.csv` -> spaces (`venue_id` -> location id). Keep `status='unclaimed'` and require verification before public listing. `occasion_tags` and `competitor_platforms` are pipe-separated and map cleanly to `text[]`.

## Attribution
Address, coordinates, hours tags and some names come from OpenStreetMap contributors (ODbL, https://www.openstreetmap.org/copyright); neighborhood and a few coordinates come from Nominatim. Attribute OSM on pages that show derived map data.

## Coverage

### Portland (`metro=portland`)
Cities: Portland 506, Beaverton 51, Hillsboro 44, Lake Oswego 28, Tigard 25, West Linn 15, Sherwood 10, Forest Grove 9, Tualatin 7, Wilsonville 6, Cornelius 1, Lake Grove 1.
Neighborhood: 658 of 703. The other 45 were reverse-geocoded but Nominatim had no neighbourhood/suburb tag (common for some west-side suburbs).
Tiers: A 183, B 520.

### Bay Area (`metro=bay_area`)
Cities: San Francisco 588, San Jose 166, Oakland 116, Berkeley 89, Palo Alto 40, Sunnyvale 39, Mountain View 33, San Mateo 30, Los Gatos 27, Burlingame 26, Santa Clara 25, Alameda 24, Redwood City 24, Walnut Creek 23, Campbell 21, Cupertino 19, Milpitas 18, Menlo Park 17, Emeryville 16, South San Francisco 14, Los Altos 13, San Carlos 10, Saratoga 10, Albany 9, Belmont 6, Daly City 6, Brisbane 3, Millbrae 3, San Bruno 3, Colma 2, Atherton 1, East Palo Alto 1.
Categories: event_space 525, restaurant 506, bar_pub 131, hotel_event_space 96, brewery_taproom 36, activity_other 34, activity_golf 29, winery_wine_bar 29, activity_bowling_arcade 16, cafe 10, activity_escape_room 8, activity_axe_throwing 2.
Tiers: A 476, B 946.
Fields filled (of 1,422): phone 1,305, contact email 589, events page 1,159, inquiry URL 1,232, capacity from the venue's site 481 (172 of 506 restaurants), Eventective listing capacity 724, published pricing/minimum text 615, occasion tags 878, hours 585, accessibility notes 612, neighborhood 895, Yelp URL 182, gallery URL 317. Every venue has at least one of phone, email, or inquiry URL.
Images: 3,319 venue-site URLs (798 `og_image`, 2,521 `events_page`).

### Seattle (`metro=seattle`)
Cities: Seattle 712, Tacoma 68, Bellevue 51, Woodinville 36, Redmond 31, Everett 28, Kirkland 26, Renton 26, Edmonds 20, Bothell 16, Issaquah 16, Federal Way 11, Kent 11, Lynnwood 11, Puyallup 11, Auburn 9, Maple Valley 7, Mill Creek 7, Tukwila 7, Mukilteo 6, Shoreline 5, Lakewood 4, Kenmore 3, Sammamish 3, SeaTac 3, Mercer Island 2, Milton 2, Burien 1, Des Moines 1, Fife 1, Lake Forest Park 1, Mountlake Terrace 1, Ruston 1.
Categories: restaurant 422, event_space 340, bar_pub 128, hotel_event_space 88, brewery_taproom 41, activity_other 36, winery_wine_bar 32, cafe 20, activity_golf 10, activity_bowling_arcade 8, activity_escape_room 6, activity_axe_throwing 5, distillery_cidery 2.
Tiers: A 507, B 631.
Fields filled (of 1,138): phone 1,037, contact email 405, events page 1,130, inquiry URL 1,132, capacity from the venue's site 507 (152 of 422 restaurants), Eventective listing capacity 437, site or listing capacity 700, published pricing/minimum text 402, occasion tags 906, hours 648, accessibility notes 483, neighborhood 835, Yelp URL 83, gallery URL 240. Every venue has at least one of phone, email, or inquiry URL. Two manual Redmond activity venues (Pacific Axes Redmond, Conundroom Downtown Redmond) have address but no lat/lng (Nominatim returned no forward hit; values left blank).
Images: 2,372 venue-site URLs (516 `og_image`, 1,856 `events_page`).

### Los Angeles (`metro=los_angeles`)
Scope: City of Los Angeles (neighborhoods recorded under city Los Angeles), plus Santa Monica, Pasadena, Burbank, Glendale, Long Beach, Culver City, West Hollywood, Beverly Hills, Manhattan / Hermosa / Redondo Beach, Torrance, Marina del Rey, and Orange County core (Irvine, Anaheim, Costa Mesa, Newport Beach, Huntington Beach, Santa Ana, Orange, Tustin, Fountain Valley).
Cities: Los Angeles 655, Pasadena 96, Long Beach 79, Anaheim 70, Santa Monica 64, West Hollywood 60, Irvine 54, Newport Beach 40, Burbank 39, Santa Ana 33, Beverly Hills 32, Glendale 30, Costa Mesa 29, Marina del Rey 28, Torrance 27, Huntington Beach 24, Orange 22, Culver City 21, Redondo Beach 20, Manhattan Beach 15, Fountain Valley 11, Tustin 10, Hermosa Beach 7.
Categories: event_space 819, restaurant 299, hotel_event_space 174, bar_pub 58, brewery_taproom 28, activity_other 23, activity_golf 20, activity_bowling_arcade 19, winery_wine_bar 11, cafe 8, activity_escape_room 7.
Tiers: A 573, B 893.
Fields filled (of 1,466): phone 1,410, contact email 527, events page 1,456, inquiry URL 1,460, capacity from the venue's site 573 (84 of 299 restaurants), Eventective listing capacity 997, site or listing capacity 1,114, published pricing/minimum text 659, occasion tags 1,341, hours 401, accessibility notes 675, neighborhood 977, Yelp URL 159, gallery URL 349. Every venue has at least one of phone, email, or inquiry URL. Every venue has coordinates.
Images: 2,365 venue-site URLs after dropping 2 Instagram CDN URLs that appeared on venue events pages (not used).

### San Diego (`metro=san_diego`)
Scope: City of San Diego (neighborhoods recorded under city San Diego, including La Jolla), plus Del Mar, Carlsbad, Encinitas, Oceanside, Escondido, Chula Vista, La Mesa, El Cajon, Coronado, Solana Beach, National City, Poway, and San Marcos. Adjacent cities not in that list (Vista, Santee, Lemon Grove, Rancho Santa Fe) were excluded.
Cities: San Diego 499, Carlsbad 36, Escondido 24, Oceanside 23, Chula Vista 21, San Marcos 17, El Cajon 13, La Mesa 13, Poway 13, Del Mar 11, Solana Beach 10, Coronado 8, Encinitas 8, National City 3.
La Jolla is stored as a San Diego neighborhood, not a city (24 "La Jolla", plus 1 "La Jolla Farms" and 1 "Mount La Jolla").
Categories: event_space 322, restaurant 166, hotel_event_space 88, bar_pub 37, brewery_taproom 33, activity_golf 16, activity_other 15, winery_wine_bar 11, activity_bowling_arcade 6, cafe 3, activity_escape_room 2.
Tiers: A 310, B 389.
Fields filled (of 699): phone 667, contact email 247, events page 698, inquiry URL 698, capacity from the venue's site 310 (52 of 166 restaurants), Eventective listing capacity 421, site or listing capacity 497, published pricing/minimum text 297, occasion tags 637, hours 155, accessibility notes 302, neighborhood 629, Yelp URL 87, gallery URL 176. Every venue has at least one of phone, email, or inquiry URL. Every venue has coordinates.
Spaces: 719 high confidence, 148 medium, 522 listing_name_only.
Competitor listings matched: Eventective 449, PartySlate 97, Peerspace 0 (city pages loaded; listings are anonymous host spaces and were not matched).
Images: 1,206 venue-site URLs (194 `og_image`, 1,012 `events_page`). No third-party or Instagram CDN URLs.
Notes: Cleveland's at Petco Park and Island Prime were seeded from official events URLs but those pages failed (SSL error and 404) and were left out; no workaround was used. A duplicate Stone Liberty Station seed with a failing host was dropped because the official stonebrewing.com Liberty Station listing was already kept. Some PartySlate city pages returned 202 with an empty body (for example Coronado page 2) and were left as-is. date_checked is 2026-12-06.

### Sacramento (`metro=sacramento`)
Scope: City of Sacramento (neighborhoods recorded under city Sacramento), plus Roseville, Folsom, Elk Grove, Davis, Rocklin, Citrus Heights, Rancho Cordova, West Sacramento, El Dorado Hills, Granite Bay, and Lincoln. Nearby unincorporated or adjacent places not in that list (Carmichael, Fair Oaks, Arden-Arcade, Orangevale, Auburn, Woodland, Galt) were excluded as cities.
Cities: Sacramento 160, Roseville 40, Elk Grove 23, Folsom 17, Davis 14, Rocklin 12, Lincoln 10, Rancho Cordova 8, Citrus Heights 6, Granite Bay 6, West Sacramento 5, El Dorado Hills 3.
Categories: event_space 157, hotel_event_space 56, restaurant 37, activity_other 23, winery_wine_bar 8, activity_golf 7, brewery_taproom 6, bar_pub 5, cafe 3, activity_bowling_arcade 2.
Tiers: A 121, B 183.
Fields filled (of 304): phone 279, contact email 78, events page 302, inquiry URL 303, capacity from the venue's site 122 (14 of 37 restaurants), Eventective listing capacity 193, site or listing capacity 224, published pricing/minimum text 158, occasion tags 271, hours 58, accessibility notes 143, neighborhood 119, Yelp URL 17, gallery URL 81. Every venue has at least one of phone, email, or inquiry URL. Every venue has coordinates.
Spaces: 290 high confidence, 51 medium, 141 listing_name_only.
Competitor listings matched: Eventective 209, PartySlate 23, Peerspace 0 (city pages loaded where available; listings are anonymous host spaces and were not matched).
Images: 388 venue-site URLs (75 `og_image`, 313 `events_page`). No third-party or Instagram CDN URLs.
Notes: Neighborhood fill is thinner here (39.1%), especially in the suburbs, because Nominatim often has no neighbourhood/suburb tag. A few Sacramento-city rows have an Arden-Arcade neighborhood tag from Nominatim; those mailing addresses were recorded as Sacramento. The Firehouse (Old Sacramento) official events URL was empty/404, The Hall Midtown failed with an SSL error, and the Sudwerk events URL was 404 — they were left out, with no workaround. Some PartySlate city pages returned 202 with an empty body (for example Lincoln page 1) and were left as-is. date_checked is 2026-12-06.

### New York City (`metro=new_york`)
Cities: New York 274, Long Island City 22, Jersey City 20, Brooklyn 18, Astoria 15, Hoboken 12, Bronx 1, Little Neck 1, Richmond Hill 1, South Richmond Hill 1, Staten Island 1.
Categories: event_space 154, restaurant 119, bar_pub 44, hotel_event_space 24, brewery_taproom 9, winery_wine_bar 7, activity_bowling_arcade 5, activity_golf 2, activity_axe_throwing 1, distillery_cidery 1.
Tiers: A 210, B 109, C 47.
Fields filled (of 366): phone 348, contact email 193, events page 236, inquiry URL 242, capacity from the venue's site 141, neighborhood 331.
Spaces: 409 high, 361 medium.
Images: 910 venue-site URLs (228 `og_image`, 682 `events_page`).
Notes: Wave 2A seed appended 2026-12-20. date_checked is 2026-12-20.

### Chicago (`metro=chicago`)
Cities: Chicago 239, Naperville 11, Schaumburg 11, Evanston 9, Oak Park 8, Rosemont 8, Oak Brook 7, Highwood 1, Lombard 1, Melrose Park 1, Orland Park 1, Roselle 1, Saint Charles 1.
Categories: event_space 112, restaurant 99, bar_pub 27, hotel_event_space 21, activity_golf 10, activity_bowling_arcade 10, brewery_taproom 10, winery_wine_bar 9, activity_escape_room 1.
Tiers: A 192, B 86, C 21.
Fields filled (of 299): phone 291, contact email 128, events page 217, inquiry URL 205, capacity from the venue's site 99, neighborhood 197.
Spaces: 247 high, 408 medium.
Images: 778 venue-site URLs (162 `og_image`, 616 `events_page`).
Notes: Wave 2A seed appended 2026-12-20. date_checked is 2026-12-20.

### Austin (`metro=austin`)
Cities: Austin 190, Dripping Springs 12, Georgetown 12, Round Rock 10, Leander 4, Cedar Park 3, Bastrop 1, Buda 1, New Braunfels 1, Pflugerville 1.
Categories: event_space 111, hotel_event_space 34, restaurant 31, bar_pub 18, activity_golf 15, activity_bowling_arcade 13, brewery_taproom 7, winery_wine_bar 5, activity_escape_room 1.
Tiers: A 138, B 60, C 37.
Fields filled (of 235): phone 233, contact email 106, events page 161, inquiry URL 161, capacity from the venue's site 77, neighborhood 135.
Spaces: 187 high, 269 medium.
Images: 621 venue-site URLs (141 `og_image`, 480 `events_page`). One presigned S3 URL that embedded an access key id was dropped.
Notes: Wave 2A seed appended 2026-12-20. date_checked is 2026-12-20.

### Miami (`metro=miami`)
Cities: Miami 193, Miami Beach 19, Fort Lauderdale 7, Hialeah 4, Key Biscayne 2, Davie 1, North Miami Beach 1.
Categories: event_space 105, restaurant 48, hotel_event_space 27, bar_pub 18, activity_golf 11, activity_bowling_arcade 8, brewery_taproom 4, winery_wine_bar 3, distillery_cidery 2, activity_axe_throwing 1.
Tiers: A 134, B 61, C 32.
Fields filled (of 227): phone 225, contact email 108, events page 152, inquiry URL 150, capacity from the venue's site 71, neighborhood 146.
Spaces: 141 high, 264 medium.
Images: 634 venue-site URLs (139 `og_image`, 495 `events_page`).
Notes: Wave 2A seed appended 2026-12-20. date_checked is 2026-12-20.

### Dallas–Fort Worth (`metro=dallas_fort_worth`)
Cities: Dallas 180, Frisco 20, Plano 19, Fort Worth 18, Grapevine 15, Arlington 14, Irving 7, Addison 6, Garland 2, Mansfield 2, Denton 1, Duncanville 1, Grand Prairie 1, Hutchins 1, Midlothian 1.
Categories: event_space 146, restaurant 52, hotel_event_space 35, bar_pub 16, activity_bowling_arcade 14, activity_golf 11, winery_wine_bar 7, brewery_taproom 4, distillery_cidery 1, activity_axe_throwing 1, activity_escape_room 1.
Tiers: A 170, B 72, C 46.
Fields filled (of 288): phone 282, contact email 125, events page 186, inquiry URL 192, capacity from the venue's site 84, neighborhood 143.
Spaces: 209 high, 327 medium.
Images: 697 venue-site URLs (155 `og_image`, 542 `events_page`).
Notes: Wave 2A seed appended 2026-12-20. date_checked is 2026-12-20.

### Denver (`metro=denver`)
Cities: Denver 193, Boulder 18, Aurora 14, Arvada 7, Golden 5, Westminster 5, Broomfield 4, Englewood 2, Larkspur 1, Woodland Park 1, Longmont 1, Wheat Ridge 1, Henderson 1, Commerce City 1, Evergreen 1, Niwot 1, Breckenridge 1, Lone Tree 1, Littleton 1.
Categories: event_space 109, restaurant 49, hotel_event_space 33, activity_golf 17, activity_bowling_arcade 16, brewery_taproom 14, bar_pub 13, winery_wine_bar 7, activity_escape_room 1.
Tiers: A 177, B 55, C 27.
Fields filled (of 259): phone 253, contact email 109, events page 191, inquiry URL 178, capacity from the venue's site 86, neighborhood 194.
Spaces: 559.
Images: 689 venue-site URLs (146 `og_image`, 543 `events_page`).
Notes: Wave 2B seed appended 2026-12-20. date_checked is 2026-12-20.

### Nashville (`metro=nashville`)
Cities: Nashville 174, Franklin 29, Murfreesboro 16, Brentwood 6, Hendersonville 6, Spring Hill 5, Gallatin 4, Madison 3, Mount Juliet 3, Lebanon 3, Whites Creek 2, Hermitage 2, Woodbury 2, Arrington 1, Old Hickory 1, Goodlettsville 1, Antioch 1, Fairview 1, Thompsons Station 1, La Vergne 1, Nolensville 1, Beechgrove 1, Readyville 1, Bell Buckle 1, Eagleville 1, Lascassas 1, Smyrna 1.
Categories: event_space 148, restaurant 42, hotel_event_space 30, activity_golf 13, bar_pub 11, brewery_taproom 9, winery_wine_bar 5, activity_bowling_arcade 5, activity_escape_room 3, distillery_cidery 2, activity_axe_throwing 1.
Tiers: A 153, B 71, C 45.
Fields filled (of 269): phone 261, contact email 98, events page 172, inquiry URL 175, capacity from the venue's site 81, neighborhood 210.
Spaces: 488.
Images: 630 venue-site URLs (157 `og_image`, 473 `events_page`).
Notes: Wave 2B seed appended 2026-12-20. date_checked is 2026-12-20.

### Boston (`metro=boston`)
Cities: Boston 151, Cambridge 24, Quincy 11, Somerville 7, Dedham 6, Brookline 6, Brighton 5, Everett 5, Watertown 4, Malden 4, Revere 4, Waltham 4, Allston 3, Needham 3, Charlestown 3, Chestnut Hill 2, Arlington 2, Newton 2, Medford 2, Winchester 2, Melrose 2, Roslindale 2, Rockland 1, Wakefield 1, Wareham 1, Salem 1, Newton Upper Falls 1, Braintree 1, Randolph 1, Mattapan 1, Winthrop 1, West Newton 1, East Weymouth 1, Weymouth 1, Lexington 1, Stoneham 1, Westwood 1, Woburn 1, Swampscott 1, Nahant 1, Milton 1.
Categories: event_space 117, restaurant 81, hotel_event_space 29, bar_pub 17, activity_bowling_arcade 8, brewery_taproom 8, activity_golf 8, winery_wine_bar 3, activity_escape_room 1, distillery_cidery 1.
Tiers: A 169, B 67, C 37.
Fields filled (of 273): phone 270, contact email 113, events page 201, inquiry URL 189, capacity from the venue's site 77, neighborhood 200.
Spaces: 580.
Images: 713 venue-site URLs (159 `og_image`, 554 `events_page`).
Notes: Wave 2B seed appended 2026-12-20. date_checked is 2026-12-20.

### Atlanta (`metro=atlanta`)
Cities: Atlanta 208, Decatur 13, Marietta 3, Smyrna 2, Lithonia 1, Kennesaw 1, Fayetteville 1, Cumming 1, Buford 1, Roswell 1, Alpharetta 1, Tyrone 1, Avondale Estates 1, Austell 1.
Categories: event_space 112, restaurant 47, hotel_event_space 32, bar_pub 18, activity_bowling_arcade 9, brewery_taproom 7, activity_golf 5, winery_wine_bar 4, activity_escape_room 1, distillery_cidery 1.
Tiers: A 128, B 74, C 34.
Fields filled (of 236): phone 234, contact email 97, events page 142, inquiry URL 138, capacity from the venue's site 69, neighborhood 176.
Spaces: 530.
Images: 532 venue-site URLs (108 `og_image`, 424 `events_page`).
Notes: Wave 2B seed appended 2026-12-20. date_checked is 2026-12-20.

### Phoenix (`metro=phoenix`)
Scope: Phoenix metro, including Scottsdale.
Cities: Phoenix 117, Scottsdale 79, Tempe 23, Paradise Valley 7, Mesa 5, Laveen 5, Chandler 5, Glendale 2, Peoria 1, Goodyear 1, Wickenburg 1, Gilbert 1.
Categories: event_space 103, restaurant 48, activity_golf 30, hotel_event_space 26, activity_bowling_arcade 20, bar_pub 10, winery_wine_bar 4, brewery_taproom 3, activity_axe_throwing 1, distillery_cidery 1, activity_escape_room 1.
Tiers: A 153, B 69, C 25.
Fields filled (of 247): phone 246, contact email 96, events page 172, inquiry URL 168, capacity from the venue's site 70, neighborhood 177.
Spaces: 533.
Images: 620 venue-site URLs (144 `og_image`, 476 `events_page`).
Notes: Wave 2B seed appended 2026-12-20. date_checked is 2026-12-20.

### Washington, DC (`metro=washington_dc`)
Cities: Washington 193, Arlington 15, Alexandria 14, Bethesda 7, Silver Spring 7, Falls Church 6, Rockville 6, Chevy Chase 4, Oxon Hill 3, Vienna 2, McLean 2, Greenbelt 2, College Park 2, Capitol Heights 1, Centreville 1, Baltimore 1, Nokesville 1, Temple Hills 1, Hyattsville 1, Glen Echo 1, Beltsville 1, Springfield 1, Annandale 1, Potomac 1, Brookeville 1.
Categories: restaurant 92, event_space 80, hotel_event_space 43, bar_pub 24, activity_bowling_arcade 11, activity_golf 9, brewery_taproom 7, winery_wine_bar 5, activity_axe_throwing 2, activity_escape_room 2.
Tiers: A 221, B 54.
Fields filled (of 275): phone 274, contact email 157, events page 244, inquiry URL 216, capacity from the venue's site 124, neighborhood 236.
Spaces: 567.
Images: 730 venue-site URLs (172 `og_image`, 558 `events_page`).
Notes: Wave 2C seed appended 2026-12-21. date_checked is 2026-12-21.

### Philadelphia (`metro=philadelphia`)
Cities: Philadelphia 162, King of Prussia 8, Cherry Hill 6, Malvern 5, Wayne 5, Feasterville Trevose 4, Conshohocken 3, Huntingdon Valley 3, Bala Cynwyd 3, Maple Shade 3, Glenside 3, Bensalem 3, Lafayette Hill 3, Berwyn 3, Collegeville 3, Newtown Square 3, Camden 2, Merchantville 2, Bryn Athyn 2, Riverside 2, Mount Laurel 2, Elkins Park 2, Blue Bell 2, Ambler 2, Villanova 2, Phoenixville 2, Abington 1, New Hope 1, Oaklyn 1, Flourtown 1, Gloucester City 1, Jenkintown 1, Collingswood 1, Cheltenham 1, Merion Station 1, Fort Washington 1, Croydon 1, Cinnaminson 1, Audubon 1, Moorestown 1, Darby 1, Pottstown 1, Princeton 1, Glassboro 1, Trenton 1, Stone Harbor 1, Atlantic City 1, Avondale 1, West Chester 1, Toms River 1, Kennett Square 1, West Point 1, Marlton 1, Plymouth Meeting 1, Oaks 1, Drexel Hill 1, Bryn Mawr 1, Upper Darby 1, Devon 1, Royersford 1, Bridgeport 1.
Categories: event_space 88, restaurant 77, hotel_event_space 44, activity_golf 22, brewery_taproom 15, bar_pub 13, winery_wine_bar 10, activity_bowling_arcade 6.
Tiers: A 211, B 64.
Fields filled (of 275): phone 274, contact email 136, events page 234, inquiry URL 224, capacity from the venue's site 102, neighborhood 153.
Spaces: 556.
Images: 786 venue-site URLs (150 `og_image`, 636 `events_page`).
Notes: Wave 2C seed appended 2026-12-21. date_checked is 2026-12-21.

### Houston (`metro=houston`)
Cities: Houston 211, Katy 22, Sugar Land 12, Richmond 5, Stafford 4, Cypress 3, Spring 2, Hockley 2, Montgomery 2, Missouri City 2, Tomball 2, Sealy 1, Humble 1, South Houston 1, Bellaire 1, Magnolia 1, Kingwood 1, Brazoria 1, Pearland 1.
Categories: event_space 131, hotel_event_space 43, restaurant 40, activity_golf 23, bar_pub 14, activity_bowling_arcade 13, brewery_taproom 7, winery_wine_bar 3, activity_escape_room 1.
Tiers: A 170, B 105.
Fields filled (of 275): phone 275, contact email 116, events page 213, inquiry URL 201, capacity from the venue's site 97, neighborhood 165.
Spaces: 418.
Images: 641 venue-site URLs (154 `og_image`, 487 `events_page`).
Notes: Wave 2C seed appended 2026-12-21. date_checked is 2026-12-21.

### Las Vegas (`metro=las_vegas`)
Cities: Las Vegas 245, Henderson 28, Boulder City 2.
Categories: event_space 88, restaurant 80, hotel_event_space 33, activity_golf 27, bar_pub 24, activity_bowling_arcade 13, brewery_taproom 5, winery_wine_bar 5.
Tiers: A 152, B 99, C 24.
Fields filled (of 275): phone 269, contact email 108, events page 198, inquiry URL 203, capacity from the venue's site 81, neighborhood 252.
Spaces: 428.
Images: 643 venue-site URLs (153 `og_image`, 490 `events_page`).
Notes: Wave 2C seed appended 2026-12-21. date_checked is 2026-12-21.

### New Orleans (`metro=new_orleans`)
Cities: New Orleans 169, Kenner 8, Metairie 4, Harvey 3, Gretna 3, Madisonville 2, Westwego 2, Slidell 1, Covington 1, Abita Springs 1, Chalmette 1, Marrero 1, Arabi 1, Braithwaite 1.
Categories: event_space 82, restaurant 55, hotel_event_space 38, bar_pub 8, activity_golf 6, activity_bowling_arcade 4, brewery_taproom 2, winery_wine_bar 2, distillery_cidery 1.
Tiers: A 99, B 74, C 25.
Fields filled (of 198): phone 192, contact email 97, events page 142, inquiry URL 136, capacity from the venue's site 63, neighborhood 167.
Spaces: 295.
Images: 449 venue-site URLs (96 `og_image`, 353 `events_page`).
Notes: Wave 2C seed appended 2026-12-21. date_checked is 2026-12-21.

### Minneapolis–St. Paul (`metro=minneapolis`)
Cities: Minneapolis 133, Saint Paul 90, Osseo 6, Bloomington 5, Eden Prairie 5, Hopkins 3, Excelsior 2, Burnsville 2, Minnetonka 2, Rosemount 2, South Saint Paul 2, Lake Elmo 2.
Categories: event_space 104, restaurant 47, activity_golf 30, hotel_event_space 26, activity_bowling_arcade 25, bar_pub 11, brewery_taproom 11, winery_wine_bar 7, activity_escape_room 2, activity_axe_throwing 1, distillery_cidery 1.
Tiers: A 170, B 79, C 16.
Fields filled (of 265): phone 258, contact email 126, events page 208, inquiry URL 205, capacity from the venue's site 93, neighborhood 200.
Spaces: 459.
Images: 629 venue-site URLs (141 `og_image`, 488 `events_page`).
Notes: Wave 2D seed appended 2026-12-22. date_checked is 2026-12-21.

### Charlotte (`metro=charlotte`)
Cities: Charlotte 134, Concord 14, Fort Mill 13, Mooresville 10, Huntersville 9, Cornelius 6, Matthews 5, Waxhaw 4, Pineville 4, Rock Hill 4, Kannapolis 3, Albemarle 3.
Categories: event_space 118, restaurant 30, activity_golf 25, hotel_event_space 25, activity_bowling_arcade 14, bar_pub 10, brewery_taproom 10, winery_wine_bar 7, activity_axe_throwing 2, activity_escape_room 1.
Tiers: A 138, B 67, C 37.
Fields filled (of 242): phone 240, contact email 80, events page 159, inquiry URL 157, capacity from the venue's site 70, neighborhood 163.
Spaces: 417.
Images: 483 venue-site URLs (108 `og_image`, 375 `events_page`).
Notes: Wave 2D seed appended 2026-12-22. date_checked is 2026-12-21.

### Tampa (`metro=tampa`)
Cities: Tampa 110, Saint Petersburg 62, Clearwater 22, Brandon 11, Clearwater Beach 10, Dunedin 7, Oldsmar 5, Riverview 4, Palm Harbor 4, Plant City 3, Largo 3, New Port Richey 3.
Categories: event_space 112, hotel_event_space 51, restaurant 49, activity_golf 29, bar_pub 10, winery_wine_bar 8, activity_bowling_arcade 7, brewery_taproom 4, activity_axe_throwing 1.
Tiers: A 150, B 85, C 36.
Fields filled (of 271): phone 270, contact email 112, events page 192, inquiry URL 186, capacity from the venue's site 78, neighborhood 177.
Spaces: 408.
Images: 615 venue-site URLs (147 `og_image`, 468 `events_page`).
Notes: Wave 2D seed appended 2026-12-22. date_checked is 2026-12-21.

### Orlando (`metro=orlando`)
Cities: Orlando 172, Winter Park 26, Altamonte Springs 6, Kissimmee 5, Casselberry 5, Sanford 3, Oviedo 3, Apopka 3, Winter Springs 2, Winter Garden 2, Maitland 2, Longwood 2.
Categories: event_space 78, hotel_event_space 44, restaurant 44, activity_golf 26, activity_bowling_arcade 17, bar_pub 14, winery_wine_bar 6, activity_escape_room 4, activity_axe_throwing 3, brewery_taproom 2.
Tiers: A 139, B 58, C 41.
Fields filled (of 238): phone 237, contact email 89, events page 159, inquiry URL 153, capacity from the venue's site 78, neighborhood 161.
Spaces: 374.
Images: 539 venue-site URLs (123 `og_image`, 416 `events_page`). Two static map-tile URLs that embedded a Mapbox access token were dropped.
Notes: Wave 2D seed appended 2026-12-22. date_checked is 2026-12-21.

### San Antonio (`metro=san_antonio`)
Cities: San Antonio 156, New Braunfels 16, Canyon Lake 5, Spring Branch 5, Seguin 4, Helotes 3, San Marcos 3, Universal City 2, Schertz 2, Boerne 1, Bulverde 1, Marion 1.
Categories: event_space 97, restaurant 28, hotel_event_space 25, activity_golf 19, activity_bowling_arcade 12, bar_pub 10, brewery_taproom 6, winery_wine_bar 4, distillery_cidery 2, activity_axe_throwing 1.
Tiers: A 103, B 67, C 34.
Fields filled (of 204): phone 202, contact email 73, events page 140, inquiry URL 137, capacity from the venue's site 52, neighborhood 111.
Spaces: 309.
Images: 448 venue-site URLs (110 `og_image`, 338 `events_page`).
Notes: Wave 2D seed appended 2026-12-22. date_checked is 2026-12-21.
