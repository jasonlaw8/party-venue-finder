# Party Venue Finder

Post your party, group dinner, or company outing once. Restaurants and venues send you offers.

## Start building

Read the [product and engineering handoff](HANDOFF.md) for the launch scope, organizer and venue journeys, quote calculations, data and permissions, booking states, implementation milestones, and deployment acceptance tests.

## Running application

The homepage, organizer workspace, venue workspace, and review queue run on the same domain. Vercel serves the static UI and proxies `/api/v1/*` to the dedicated Supabase Edge Function. Sign-in and password recovery use Supabase Auth, a username, and a one-time recovery code. Accounts do not claim an email address. The browser receives HTTP-only cookies. Private actions validate the session on the server. Owners get in-app messages and status updates.

- Organizers open **Your brief**, save drafts across devices, publish to matching verified venues, compare offers, message, select, and see the venue’s booking confirmation.
- Operators open **For venues**, add locations and photos, submit for verification, view eligible requests, quote terms and deposits, reply, and confirm bookings. Matching uses city, capacity, and supported occasions. Publishing an event is separate from confirming an external reservation or deposit.
- **Import venues** supports JSON file or paste and scoped write-only API keys. For Grok’s remote MCP tool, use server URL `https://partyvenuefinder.com/api/v1/grok` and an Authorization Bearer import key. The server exposes one tool, `import_venue_drafts`. Alternatively, give an API-capable client [the OpenAPI file](https://partyvenuefinder.com/venue-import.openapi.json) and a key via its secret store. Import 1–25 venues per request. A stable external ID identifies a location within the key owner's workspace. Photo entries support HTTPS URLs, captions, attribution, and rights/source metadata. The venue editor also supports private JPEG, PNG, and WebP uploads. Importing creates private drafts. The key owner can revoke keys in the UI.
- Verified venues appear in the public directory. A reviewer independently verifies an operator’s authority and media rights before approving a profile. The review queue is restricted to designated accounts. A project owner can designate a reviewer by setting `pvf.accounts.admin` for the confirmed account UUID in the Supabase SQL editor. Never grant review access based solely on a supplied handle.
- Apply the SQL files in `supabase/migrations` in order. Deploy the `marketplace` and `grok-venues` functions from `supabase/functions/` to the dedicated project. The function handles user authentication, scoped import tokens, and the public directory internally. Its service-role key stays in the function runtime. Database functions are restricted to the service role. Each signed photo URL is valid for ten minutes.
- For a UI preview, run `python3 -m http.server 8000 --directory public`. Full login and API behavior require the Vercel rewrites and an HTTPS application origin. Use separate test accounts for organizer, venue operator, and reviewer. Never commit account passwords, recovery codes, or import keys.

Dining photograph by [Alberta Studios on Pexels](https://www.pexels.com/photo/photography-of-table-set-10394214/).

The occasion cards prefill the existing brief. Venue photos illustrate event types. Additional photography from Pexels: [venue interior](https://www.pexels.com/photo/empty-bar-filled-with-lights-260922/), [celebrations](https://www.pexels.com/photo/festive-decorated-area-with-presents-and-desserts-5610382/), [team outings](https://www.pexels.com/photo/a-man-in-denim-jacket-standing-on-bowling-alley-9834730/), and [wedding events](https://www.pexels.com/photo/rustic-outdoor-wedding-reception-table-decor-30539610/). The self-hosted DM Sans font license is included in `public/fonts/`.
