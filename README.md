# Party Venue Finder

Post your party, group dinner, or company outing once. Restaurants and venues send you offers.

An organizer describes a group event once. Local restaurants and venues that fit reply with real, itemized offers. The organizer compares them side by side and picks one, and the venue confirms the booking. Launch area: Portland, Oregon, including the west-side suburbs.

- **Organizers** start with **Find my venue**.
- **Restaurants and venues** start with **Get event requests**.
- **Operators** (you) use the admin tools at `/admin`.

The full product brief is in [HANDOFF.md](HANDOFF.md).

## What's in this repository

| Folder | What it is |
| --- | --- |
| `src/app` | The website: pages, forms and the small API (Next.js, TypeScript). |
| `src/lib` | Shared code: the price calculator (`quote/`), email, background jobs, formatting. |
| `supabase/migrations` | The database, in numbered files that run in order. All the booking rules and permissions live here. |
| `supabase/seed.sql` | Made-up demo data for your own computer. **Never run it in production.** |
| `tests/db` | Tests of the database rules (who can see what, no double bookings, and so on). |
| `tests/e2e` | Browser tests that click through the whole product like a person would. |
| `docs` | [Deployment guide](docs/DEPLOYMENT.md), [operations runbook](docs/OPERATIONS.md), [release notes](docs/RELEASE_NOTES.md). |

## Run it on your computer

You need [Node.js 22](https://nodejs.org) and [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Docker runs the local database). Then, in a terminal inside this folder:

```bash
npm install          # 1. download the code this project depends on
npm run db:start     # 2. start the local database, sign-in service and test inbox (first run takes a few minutes)
npm run setup:env    # 3. write .env.local with the local settings
npm run dev          # 4. start the website
```

Open <http://127.0.0.1:3000>.

**Signing in locally.** There are no passwords. Type an email address, then open the local test inbox at <http://127.0.0.1:54324> and copy the 6-digit code from the email. Nothing is really sent: every email the app sends on your computer lands in that inbox.

Demo accounts (created by the seed data):

| Email | Who it is |
| --- | --- |
| `organizer@example.com` | An organizer with one open request |
| `cedar@example.com` | Owner of Cedar & Salt Kitchen (restaurant, Beaverton) |
| `taproom@example.com` | Owner of a taproom in Hillsboro |
| `lanes@example.com` | Owner of Rose City Lanes (activity venue) |
| `admin@example.com` | Platform admin: can open `/admin` |

To try the whole flow: sign in as a new email address, post a request, sign in as `cedar@example.com` in a private browser window, send an offer, then go back and choose it.

To wipe the local database and start again: `npm run db:reset`. To stop it: `npm run db:stop`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the website for development. |
| `npm run build` then `npm run start` | Build and run the production version. |
| `npm run lint` | Check code style and common mistakes. |
| `npm run typecheck` | Check the TypeScript types. |
| `npm test` | Unit tests (price calculator, offer form, webhook checks). |
| `npm run test:db` | Database tests. Needs a plain PostgreSQL 16 at `127.0.0.1:5432` (user and password `postgres`); it creates and drops its own test databases. |
| `npm run test:e2e` | Browser tests. Needs `npm run db:start`, `npm run setup:env` and `npm run build` first. On a new machine also run `npx playwright install chromium` once. |
| `npm run test:all` | Lint, types, unit and database tests in one go. |
| `npm run db:start` / `db:stop` / `db:reset` | Start, stop or rebuild the local Supabase stack. |

Every pull request runs all of the above on GitHub (see `.github/workflows/ci.yml`), including the browser tests against a real local Supabase stack at desktop and phone sizes.

## How it works, briefly

- **One app, one database.** The website is a Next.js app. Data, sign-in and file storage are a [Supabase](https://supabase.com) project (PostgreSQL).
- **The database enforces the rules.** Every change (publish a request, send an offer, choose, confirm, cancel) is a database function that checks who is asking and what state things are in. Row-level security stops one venue seeing another venue's offers or one organizer seeing another's request, even if the website had a bug.
- **Prices are calculated, not typed.** `src/lib/quote/engine.ts` works in whole cents and produces one clear total from prices, minimums, fees, gratuity, tax and deposit. The server recalculates every offer; it never trusts the browser's numbers.
- **Email goes through an outbox.** Events queue an email in the database; a job runner sends it, retries failures with a growing delay, and never sends the same email twice. The provider is swappable (`console`, `smtp`, `resend`) in `src/lib/email`.
- **Background jobs** (inviting venues in waves, expiring offers, reminders) run every minute inside the database, and the website endpoint `/api/jobs/tick` delivers the email.
- **Free pilot, paid later.** Each offer a venue sends is metered. In `free_pilot` mode nothing is blocked. An admin can switch to `paid` mode, which uses Stripe Checkout for a subscription.
- **Payments for events are not processed here.** Venues collect any deposit themselves and record that they did.

## Deploying

Follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). It needs accounts and decisions only you can provide (a dedicated Supabase project, an email-sending domain, a web address); [docs/RELEASE_NOTES.md](docs/RELEASE_NOTES.md) lists exactly what is left.
