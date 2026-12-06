# Release notes: 0.1.0 (pilot)

The first complete version of Party Venue Finder: a marketplace where an organizer posts a group event once, venues reply with itemized offers, the organizer picks one, and the venue confirms the booking.

## What's included

**Organizers**
- A five-step request form (event, guests and dates, budget, details, review) that keeps a draft in the browser and works on a phone.
- Passwordless sign-in with a 6-digit email code.
- A request page that shows matching progress and stays useful with zero replies (extend, edit, withdraw).
- Side-by-side comparison of offers with one calculated total, price type (fixed, estimate, guests pay), budget verdict, what's due now, and exact terms.
- Private messaging with each venue, read-only share links that can be revoked, choosing an offer with explicit acceptance of its terms, and booking changes that need both sides' consent.

**Venues**
- Claiming a venue (reviewed by an admin), spaces, hours, blackout dates, features, team members with separate confirm and billing permissions.
- An inbox of matching requests with the reasons each one was sent.
- An offer builder with a live price preview, reusable packages, up to three offers per request, revisions, withdrawal and file attachments in private storage.
- Confirming or declining a selection, recording how a deposit was collected, bookings list and outcomes.
- Usage and billing page: free during the pilot, Stripe Checkout subscription in paid mode.

**Operators**
- Overview dashboard (match backlog, overdue requests, confirmations waiting, failed email, rejected provider events, items to reconcile) and pilot results.
- Venue review and controls, request history and matching log, job and email retry, suppression list, account erasure, marketplace settings, and switching areas on and off.

**Under the hood**
- Every state change is a permission-checked database function; row-level security on every table.
- Matching in fair waves with a cap on distinct offers; expiry, reminders and reopening on a one-minute scheduler.
- An email outbox with retries, backoff, de-duplication, bounce/complaint suppression, and a swappable provider (console, SMTP, Resend).
- Health check at `/api/health`.

## Database migrations

Run in this order by `npx supabase db push` (a fresh install; there is no earlier production schema to upgrade from):

| ID | Contents |
| --- | --- |
| `20261206000100_foundation` | Profiles, admins, settings, service areas and places, waitlist, audit log |
| `20261206000200_venues` | Organizations, memberships, locations, spaces, hours, blackouts, packages |
| `20261206000300_marketplace` | Requests, invitations, offers and versions, messages, attachments, selections, bookings, shares |
| `20261206000400_operations` | Jobs, email outbox, suppressions, usage ledger, billing events, reconciliation |
| `20261206000500_access_policies` | Row-level security and the private storage bucket |
| `20261206000600_request_commands` | Publish, edit, close, extend, reopen, waitlist |
| `20261206000700_matching` | Eligibility rules and invitation waves |
| `20261206000800_proposal_commands` | Send, revise, withdraw and reconfirm offers; messages |
| `20261206000900_booking_commands` | Select, confirm, decline, cancel, change requests |
| `20261206001000_venue_commands` | Venue claims, team invites, settings |
| `20261206001100_jobs` | Job runner, expiry sweeps, outbox delivery functions, every-minute schedule |
| `20261206001200_admin_commands` | Admin tools and the dashboard |
| `20261206001300_read_models` | Read functions used by the pages |
| `20261206001400_viewer` | Who-am-I function |
| `20261206001500_venue_team` | Team listing for owners |
| `20261206001600_web_tick` | Database-to-website email schedule |
| `20261206001700_account_erasure` | Erasing a person's data on request |

## How it was verified

Run on every pull request by GitHub Actions (`.github/workflows/ci.yml`):

- `npm run lint`, `npm run typecheck`, `npm run build`.
- `npm test`: unit tests, including the two 20-guest quote fixtures from the product brief (which must match to the cent), separate checks, zero deposits, unknown totals, partial prepayment and included gratuity.
- `npm run test:db`: database tests on a fresh database built from the migrations. They cover the release-blocking rules: private-room and must-have matching, the offer cap under concurrent submissions, exactly one winner under concurrent selections, duplicate publish/confirm/delivery, expired and superseded offers, reopening after a declined or lapsed selection, versioned consent for changes, isolation between venues and between organizers, revoked share links, separate confirm and billing permissions, job failure, retry, retry exhaustion and operator recovery.
- `npm run test:e2e`: a real browser, at desktop and phone sizes, against the full local stack (real Supabase sign-in, database and storage, with email captured in a local inbox). One organizer and one venue account go from a blank request to a confirmed booking with a shared reference, reading their sign-in codes and notifications from the inbox.

## What is not done: launch blockers

These need an account, a payment or a decision that only the owner can provide. Steps for each are in [DEPLOYMENT.md](DEPLOYMENT.md).

1. **A dedicated Supabase project.** Not created. The only existing project on the account belongs to a different product and must not be shared.
2. **An email sender.** A provider account (Resend or SMTP) and a verified sending domain, for both sign-in codes (configured in Supabase) and notifications (configured in Vercel). Without it nobody can sign in on a live site.
3. **A Vercel project and environment variables**, including two new random secrets (`JOB_SECRET`, `CRON_SECRET`), plus the matching database entries.
4. **A domain name.** `NEXT_PUBLIC_SITE_URL`, the Supabase site URL and redirect URLs must all use it. Links in emails and the sitemap depend on it.
5. **A first admin** (one SQL statement after your first sign-in), then the **support email** and **alert email** in Admin → Settings. Until changed, the site shows `support@example.com`.
6. **Real venues.** The Portland area is switched off for requests by default and shows a waitlist. Switch it on only after real venues are verified and have coordinates set.
7. **Legal review.** The privacy notice and terms describe how the product actually works but were not written or reviewed by a lawyer.
8. **Not yet tested on a live deployment.** Delivery to a real inbox, the bounce webhook and a phone smoke test on the production address can only be done after items 1 to 4.

## Things to know

- **Payments for events are not processed by the site.** Venues take deposits themselves and record how they verified the payment. This is by design for the pilot and is stated in the terms.
- **Paid mode is built but dormant.** It needs a Stripe account, a price and a webhook before it is switched on. It has unit and database tests but has not been run against Stripe's live or test API.
- **Venue coordinates are set by an admin**, not looked up automatically from the address. New venues start at the centre of the neighbourhood they pick.
- **`supabase/seed.sql` is demo data for local development only.** It creates accounts with well-known addresses. Never run it in production.
- **Backups.** Supabase's free plan has no restorable backups. Move to a paid plan before real bookings depend on the data.
