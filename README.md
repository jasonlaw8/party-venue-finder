# Party Venue Finder

Post your party, group dinner, or company outing once. Restaurants and venues send you offers.

## Start building

Read the [product and engineering handoff](HANDOFF.md) for the launch scope, organizer and venue journeys, quote calculations, data and permissions, booking states, implementation milestones, and deployment acceptance tests.

## Current public site

The prelaunch homepage lives in `public/`. It lets organizers prepare and download an event brief locally. It does not transmit requests or solicit venue proposals. Run `python3 -m http.server 8000 --directory public` to preview it. Vercel serves this directory for the initial release. Replace the static build settings when the marketplace application is ready.

Dining photograph by [Alberta Studios on Pexels](https://www.pexels.com/photo/photography-of-table-set-10394214/).

The occasion cards prefill the existing brief. Venue photos illustrate event types. Additional photography from Pexels: [venue interior](https://www.pexels.com/photo/empty-bar-filled-with-lights-260922/), [celebrations](https://www.pexels.com/photo/festive-decorated-area-with-presents-and-desserts-5610382/), [team outings](https://www.pexels.com/photo/a-man-in-denim-jacket-standing-on-bowling-alley-9834730/), and [wedding events](https://www.pexels.com/photo/rustic-outdoor-wedding-reception-table-decor-30539610/). The self-hosted DM Sans font license is included in `public/fonts/`.
