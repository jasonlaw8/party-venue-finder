# Party Venue Finder — product and engineering handoff

Build a production web app where someone posts a group dinner, party, or company outing once and local restaurants and venues submit proposals. The organizer compares actual offers and selects a venue. Venues handle quoting, agreements, deposits and the event itself. Platform staff manage supply quality and exceptions. There is no concierge or staff-operated matching step.

**Launch copy:** “Post your party, group dinner, or company outing once. Restaurants and venues send you offers.” Primary action: **Find my venue**. Supplier action: **Get event requests**. Start in Portland, including its west-side suburbs. Use a configurable service area and venue-local time zones. The initial audience is roughly 8–40 guests, but capacity belongs to each space. Do not reject a group solely because it falls outside that recruitment range.

## 1. Delivery contract

Ship the whole organizer → venue → offer → confirmed booking journey on mobile and desktop, with real authentication, durable records, working email, support controls and operational visibility. This file describes the intended release, not features already implemented. The repository began as documentation. Do not treat a rendered demo, stubbed checkout, static venue list or local-only session as a shipped marketplace.

- Deliver one responsive Next.js/TypeScript application backed by a dedicated Supabase PostgreSQL/Auth project. Store private attachments outside the public web root. Use a transactional email provider behind a small interface. Use versioned migrations, row-level access policies, and a retryable job runner for matching and notifications.
- Organizers use the service free. Launch supports bookings at real venues regardless of reservation software. A venue can confirm an externally collected deposit or a zero-deposit reservation in its dashboard. The platform never needs to receive diners’ credit card numbers to complete this flow.
- The initial public release can run as a free pilot. Include durable venue usage metering and a configurable subscription mode. A paid rollout needs a working hosted subscription checkout, cancellation, verified billing events and reconciliation. Clearly distinguish the published free pilot from an enabled paid plan.
- Build with synthetic venues locally. A publicly listed venue must be verified and opted in. Launch real service areas only once genuine venues can respond. Keep pilot recruitment and payment-provider access separate from application correctness.

## 2. Who uses it and why

| Situation | Details that change the match or proposal | Successful result |
| --- | --- | --- |
| Graduation dinner for 12 | Guests want one long table in a shared dining room, a children’s option and separate checks. | A restaurant can confirm the arrangement and state who guarantees any minimum. No room rental or deposit is required by default. |
| Rehearsal dinner, shower or memorial meal | Privacy is required, guests need seats for speeches, the organizer pays for a set menu. | Compare rooms, service style, minimum, included fees, noise/privacy, deposit and cancellation terms. |
| Team outing for 24 | Flexible dates, hard company budget, optional games, appetizers, mixed drink preferences. | A restaurant and an activity venue can compete on the same brief. Separate hosted spend from guest-paid drinks. |
| Birthday, holiday party or reception | Number seated versus standing, setup time, exclusive area, hosted bar cap, cake or outside vendors. | Venue quotes a specific interval and identifies what's exclusive, included and optional. |
| Sports team or youth group | Adults and minors, participation versus spectator capacity, supervision, adjacent seating and age restrictions. | Confirm eligibility before showing an offer. A venue with incompatible age rules is excluded. |
| Workshop or client meeting | Quiet space, presentation equipment, accessible entry, meeting plus food. | Venue verifies mandatory equipment and access. Unverified details remain pending. |
| Organizers with an uncertain headcount or date | Range of guests, several dates or dayparts, total or per-person budget, optional alternative date. | Offers identify which date and headcount they price and show how a range changes the bill. |
| Restaurant, brewery or multi-location venue | Main dining room and private room have different capacity, weekdays, notice and minimums. | Staff reuse space-specific terms, can pass quickly, and receive opportunities only at eligible locations. |
| Full or unavailable venue | An organizer consents to send a brief to other venues. | Attribute the referral and expose contact details only with permission. |

One request books one venue. Single-venue buyouts fit the core flow. Multi-stop itineraries, hotel blocks, ticket sales, fundraising disbursements, and series contracts can be handled as separate future products. Do not advertise unsupported fulfillment.

## 3. Organizer experience

1. **Landing and discovery** — City/category pages for group dining, private dining and team outings lead into one form. Show how proposals work, service coverage and response expectations. Do not fabricate reviews, prices, confirmed availability or venue participation.
2. **Request intake** — Branch on Group meal, Activity or event, or Open to either. Ask location/radius, date windows and flexibility, duration, exact or ranged headcount, total or per-person budget (or pricing ideas), and who pays. Ask dining groups about one table versus adjacent tables, privacy, service style, separate checks and group-level dietary requirements. Ask event groups about participation, setup and equipment. Label must-haves versus preferences. Preview the anonymous brief.
3. **Publish and manage** — Allow drafting before sign-in. Verify email on publish, restore the draft after verification, deduplicate resubmission and show the response deadline. Expose edit, withdraw, extend and close-as-booked-elsewhere. A material edit creates a request revision and flags affected offers for reconfirmation. Show a no-match state, including the specific constraint and options to broaden it with consent.
4. **Review and compare** — Show who offered, area, date, duration, suitability, seating/privacy, exact terms, price type, payer, amount due now, expiry and hold status. Use phone-friendly stacked cards and a desktop comparison. Prioritize differences. Highlight proposed alternatives to flexible preferences. Never label an offer compliant when a hard requirement is unresolved. Provide a private Q&A thread per venue and a revocable, read-only shortlist link for a co-host.
5. **Select and confirm** — Require acceptance of the exact proposal version and its cancellation terms. Selection temporarily locks other selections. If another agreement, deposit or card guarantee is needed, show the venue’s verified handoff and a pending status. Confirm only on authorized venue acknowledgment or a verified system event. Close other proposals and notify those venues only on confirmation. Provide a booking reference, terms snapshot, final headcount deadline and event-day contact.
6. **After selection** — Handle failed payment or hold, withdrawn offers, change requests, confirmed cancellation and re-opening. Show deadline and next action. Log outcomes, including whether the event took place. Clearly distinguish venue-managed refunds from refunds actually confirmed.

## 4. Venue and operations experience

- **Onboarding:** Verify operator access to the venue before sending demand. Support organizations with multiple locations. Configure spaces, combinable resources, seated/standing/active-player capacity, time zone, radius, service periods, blackout dates, notice, minimums, privacy, access, age restrictions and notification preferences. Add menus, cancellation terms and reusable offer templates.
- **Opportunity inbox:** Show eligible anonymized briefs, timing, why each matched, requirements, budget and remaining response time. Staff can propose, ask a clarification, snooze or pass with a reason. Secure email links land in the relevant opportunity after sign-in. Expired or withdrawn opportunities cannot be quoted.
- **Composer:** Pick a room or resources, exact interval, headcount, price breakdown, pricing basis, seating, inclusions, bar rules, expiry, availability status, deposit and terms. Preview the same card the organizer sees. Support revisions and alternate dates or packages from the same venue. Each published version is immutable. Private links and scanned attachments can include menus and photos.
- **Venue booking queue:** Display selected offers awaiting action, amount to collect, external reservation or agreement link, venue reference and confirmation deadline. Authorized staff can confirm, decline, record changes or cancel with an audit trail. Record how external payment was verified separately from the booking status.
- **Admin:** Verify claims, merge or suppress duplicate listings, investigate abuse, suspend spam, pause a venue, inspect job/email failures, retry safely, revoke links and review event history. Support access is scoped and audited. No operator has to manually find venues or negotiate a quote for the standard flow.
- **Venue roles:** Organization owner manages access and billing. Location manager manages assigned spaces, terms and bookings. Sales staff propose and message for assigned locations. Only authorized confirmers finalize bookings. Platform admins use separate access controls. Invited collaborators can only view the shortlist they were given.

## 5. Matching and fair access

Filter by geography, requested service, feasible service windows and lead time, space capacity, age/access requirements and known hard constraints. Use budget only where compatible with the request’s strictness and the available price evidence. An unknown minimum or unanswered accessibility question cannot establish fit. A venue may be asked to verify a missing requirement before its proposal is presented.

Rank eligible spaces using fit and response history, including some exposure for newly verified venues. Collapse to distinct venues. Pilot defaults: invite five in the first wave; show up to three distinct venue offers. Support additional waves before the deadline if coverage is thin, explicit organizer changes, and restoring a slot after withdrawal. Record why a match was included or excluded. Revisions, alternate packages, retried jobs and duplicate venue records must not consume extra proposal slots. Enforce caps transactionally. Paid status cannot buy ranking or access to competitors’ prices.

## 6. Quote engine and worked acceptance fixtures

Store integer minor units and currency, payer, quantity, unit basis, eligible food-and-beverage amount, mandatory charges with their bases, taxes supplied by the venue, optional tips, credits, due-now amount and cancellation schedule. Snapshot calculated lines and policy text at publication. Distinguish fixed total, committed minimum and estimate. Show what guests pay separately and who owes a minimum shortfall. Deposits credited toward the bill reduce the outstanding balance, not the quote total.

For a single F&B minimum, add only max(0, minimum − eligible spend). If both per-person and room minimums apply, require an explicit rule about whether they overlap. Apply fees only to the configured base. Never add gratuity twice when already included. A venue can provide an itemized confirmed quote for a rule the calculator cannot model. Variable bar spend and unresolved taxes/fees prevent a guaranteed “within budget” label. Define rounding and test it.

| Fixture, 20 guests, illustrative USD | Expected display |
| --- | --- |
| Family-style meal at $45 each; $1,000 F&B minimum; 20% service on the minimum; credited $250 deposit | Food $900, shortfall $100, service $200. Committed minimum $1,200 / $60 per guest. Due now $250, minimum remaining $950. |
| Private room; $55 per guest; separate $150 room fee; 20% service on food only; $300 credited deposit | Food $1,100, room $150, service $220. Fixed total $1,470 / $73.50 per guest. Due now $300, remaining $1,170. |
| Twelve people in regular dining room; guests pay their own tabs; venue waives deposit | Show seating arrangement, check rules and any organizer guarantee. Due now $0. Verified staff may confirm without collecting payment. |
| Quote for 18–24 with consumption bar | Show both endpoints and the count used for the deposit. Mark variable spend explicitly. A minimum alone never proves the final total fits a hard cap. |

## 7. Data, access and application boundaries

Suggested model: organizations, memberships with scoped roles, locations, spaces/resources, service windows, blackouts and templates; requests and request revisions, date options, requirement flags and invitations; proposals, immutable versions and price lines; threads/messages and attachment ownership; selections, holds, booking confirmations, cancellations, shares, quota ledger, outbox, delivery attempts and audit events.

- Organizer reads/writes owned requests. Eligible venues read only the brief fields released to them. Each venue sees only its own offers and threads. Use dedicated views or projections rather than returning full organizer records. Keep names, email, telephone, exact personal addresses and dietary details out of analytics and public URLs.
- Enforce authorization on the server and through database policies, including storage objects. Index invitation/status/deadline and org/location lookups. Share tokens are random, scoped, expiring and revocable. Use a server-side allowlist for approved booking-link protocols and reject unsafe uploads. Protect service credentials in server-only secret storage.
- Persist local event time zone and UTC instants. Handle daylight-saving transitions and venue-local dates. Make confirmation deadlines, hold expiration and offer expiration separate fields.
- Public surfaces: home, service areas, how it works, venue signup and support. Private surfaces: organizer request/compare/thread/booking, venue inbox/templates/confirmations, admin review and failures. Render loading, empty, permission-denied, offline/retry and expired-link states. Never index private requests or proposals.
- Implement commands for publish, edit, invite, pass, submit/revise/withdraw, ask/reply, shortlist/share, select, confirm, decline, expire, cancel and close. Validate state/version and role for each. Give repeatable commands stable idempotency keys and store audit evidence.

## 8. Booking correctness and integrations

| Transition | Preconditions and side effects |
| --- | --- |
| Draft → open | Verified organizer, valid request and geography. Create the dispatch event atomically with publication. |
| Open → selected, pending confirmation | Current version, unexpired offer, availability rechecked, required terms accepted. Use a transaction and unique active selection per request. |
| Selected → booked | Verified venue reference or authorized signed provider event plus the applicable guarantee, contract or payment requirements. Atomically finalize once. |
| Selected → open | Staff decline, failed payment, expired hold/selection or organizer withdrawal. Release only its own lock/hold. Revalidate alternative offers before showing them as available. |
| Booked → changed/cancelled | Preserve accepted terms and booking history. Material changes require fresh consent. Record the outcome and external refund status independently. |

The venue can mark space confirmed available as of a timestamp, on hold until a time, or pending recheck. Show which. A redirect from checkout is never proof of payment. Store provider event IDs, tolerate duplicates and out-of-order callbacks, and reconcile pending selections. A late confirmation after expiry is an exception for reconciliation and cannot silently displace another winner.

Use venue-owned OpenTable, Tripleseat or other booking links plus authorized staff confirmation for launch. Support SimBook venues via the same flow. A later adapter can read opted-in availability, hold contiguous resources, create one event and receive signed outcomes after verifying supported APIs. Keep marketplace credentials and data separate. No dependency on another company’s production database is required to ship.

## 9. Notifications and business model

Email verification, matched opportunities, questions, proposal arrival/revision, selection, expiry, cancellation and confirmation use a transactional outbox, deduplicated deliveries, bounded retries and failure alerts. Include the right actor’s deep link and local deadline. Group non-urgent updates and honor preferences. Track bounces and suppress invalid recipients.

Pricing experiment: three submitted proposals per location per month free, then $49/month for unlimited eligible responses. Organizers pay no listing or checkout fee. No marketplace commission. Measure usage before enabling enforcement. Revisions, passes, duplicate delivery and voided spam do not consume quota. Use a location’s documented billing period and idempotent usage entries. If paid plans are enabled, enforce entitlements server-side, use hosted billing, support cancellation and payment recovery, and preserve access to existing conversations and bookings after downgrade.

## 10. Implementation sequence and definition of done

1. **Foundation and repeatable local setup.** Scaffold app, pin dependencies and lockfile, add database migrations/policies, local seed, example environment file with placeholders, and CI. Document exact install, local database reset, development, typecheck, lint, test and production-build commands. Seed a fictional organizer, two restaurant types and an activity venue. Keep test email captured locally.
2. **First vertical slice.** A verified user posts a meal for 12, an eligible venue receives it and quotes from a template, the organizer selects, and venue staff confirm the reservation. Build on durable storage and permission checks from the first slice. Then extend to multiple venues, date options, group payments and itemized comparison.
3. **Marketplace completeness.** Ship venue claims, invite waves, messaging, templates, revisions, deadlines, confirmation handoffs, cancellations, read-only shares, admin recovery and responsive layouts. The request stays useful when there are zero replies.
4. **Release engineering.** Configure isolated environments, migration ordering, email sender, auth redirect URLs, scheduler, logging/alerts, a support contact, privacy notice and venue/organizer terms reflecting the actual launch flow. Set service-origin and canonical URLs only after domain ownership and routing are verified. Prepare a rollback and reconciliation procedure. Keep all production and personal information outside the public repo.
5. **Deploy and verify.** Run clean install + migration from scratch and upgrade against a representative previous schema; run unit, policy and end-to-end tests; lint/typecheck; generate a production build. Smoke-test on the deployment at desktop and phone widths with separate organizer and venue accounts. Deliver release notes with exact commands, migration IDs, tested URL, revision, external configuration and any remaining launch blockers. A feature with simulated production behavior must be clearly identified before release.

### Release-blocking tests

- A private-room requirement excludes shared dining. A mandatory accommodation that is unknown requires venue verification. An open-to-either brief can receive one dinner and one activity quote.
- Both 20-guest fixtures above match exactly; separate checks, zero deposits, unknown totals, partial prepayment and included gratuity are covered.
- Concurrent venue submissions respect the distinct-offer cap. Concurrent organizer selections produce one active winner. Duplicate publish, confirmation and delivery events do not duplicate records or email.
- Expired or superseded offers cannot be accepted. Payment failure reopens the request. An unconfirmed selection and a cancelled event are excluded from bookings. Changes require versioned consent.
- Two unrelated venues cannot see each other’s terms, files or messages. Organizer A cannot see organizer B’s request. A revoked shortlist link stops working. Confirmation and billing permissions are distinct.
- From a phone an organizer can publish, compare, message and accept using normal navigation. Test keyboard focus, labeled inputs, accessible error feedback, currency formatting and dates. Target WCAG 2.2 AA.
- Test a real delivery to a controlled inbox, stale link, failed background job, retry, retry exhaustion and operator recovery. Verify an already-confirmed booking stays intact across rollback or replay.

## 11. Pilot measurement and day-two operations

Define a qualified request as verified, genuine and within the enabled service area. Count zero-match requests in the denominator; exclude tests, duplicates and spam. Attribute request source, time to first/second compatible offer, proposal views, selection, confirmation and cancellation. Report group meals, private dining and activities separately. Proposed first-50 targets: 70% receive two eligible venue-confirmed offers within 24 hours; 20% convert to a confirmed booking within 14 days, measured on mature cohorts. Watch repeat-quote preparation time (target two minutes) and staff intervention per booking.

Operational dashboard: match backlog, overdue requests, confirmations awaiting staff, failed mail, rejected provider events and unexpected quota changes. Provide an owner and recovery procedure for each alert. Launch city/category pages only where operators can fulfill actual demand.

## Agent starting point

Start with milestone 1 and the 12-person dinner. Commit executable code and migrations in small reviewable increments, then finish the remaining release gates. The deliverable is the working marketplace and its verified deployment. Record concrete blockers when an external credential, production account, verified sender or business decision is required. Local Supabase and an email catcher let implementation proceed independently of cloud provisioning.
