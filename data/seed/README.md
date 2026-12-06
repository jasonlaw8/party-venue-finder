# PartyVenueFinder seed venue dataset

> **Public directory decision (2026-12-06):** these unclaimed rows are shown on the public site. They stay unclaimed until an operator claims the listing, and they do not receive organizer briefs. `ratings.csv` is kept with the other files and is not imported or displayed. Nothing in it is a Party Venue Finder review.



Compiled 2026-12-05 (Seattle, Los Angeles, San Diego, and Sacramento appended 2026-12-06). **5,732 venues and 9,521 space rows** across six metros:

| metro value | ID prefix | Venues | Spaces | Neighborhood filled |
|---|---|---|---|---|
| `portland` | `pdx-` | 703 | 781 | 658 (93.6%) |
| `bay_area` | `sfo-` | 1,422 | 2,349 | 895 (62.9%) |
| `seattle` | `sea-` | 1,138 | 1,779 | 835 (73.4%) |
| `los_angeles` | `lax-` | 1,466 | 2,741 | 977 (66.6%) |
| `san_diego` | `san-` | 699 | 1,389 | 629 (90.0%) |
| `sacramento` | `sac-` | 304 | 482 | 119 (39.1%) |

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

All planned West Coast metros are in these CSVs.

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
