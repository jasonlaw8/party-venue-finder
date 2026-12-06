# Party Venue Finder

Post your party, group dinner, or company outing once. Restaurants and venues send you offers.

## Start building

Read the [product and engineering handoff](HANDOFF.md) for the launch scope, organizer and venue journeys, quote calculations, data and permissions, booking states, implementation milestones, and deployment acceptance tests.

## Current public site

The prelaunch homepage lives in `public/`. It lets organizers prepare and download an event brief locally. It does not transmit requests or solicit venue proposals. Run `python3 -m http.server 8000 --directory public` to preview it. Vercel serves this directory for the initial release. Replace the static build settings when the marketplace application is ready.

Dining photograph by [Alberta Studios on Pexels](https://www.pexels.com/photo/photography-of-table-set-10394214/).
