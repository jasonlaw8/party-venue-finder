import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, createUser, createVenue, openMarket, publish, submit, tick, uniq, type Db, type Market, type Venue } from "./helpers";

const SECRET = "a-long-random-job-secret-for-tests";

/** Jobs, the email outbox, billing events and time zones (HANDOFF sections 5, 8 and 10). */
describe("operations: jobs, email outbox, billing events, time zones", () => {
  let db: Db;
  let market: Market;
  let venue: Venue;
  let organizer: string;

  const secretRpc = <T,>(fn: string, args: Record<string, unknown>) => db.rpc<T>(null, fn, { p_secret: SECRET, ...args });
  const claimAll = async () =>
    (await db.as(null, (q) => q<Record<string, any>>("select * from public.outbox_claim($1, 100)", [SECRET])));

  beforeAll(async () => {
    db = await createDb("ops");
    market = await openMarket(db);
    await db.sql("insert into private.app_secrets (name, secret_hash) values ('job_runner', private.sha256_hex($1))", [SECRET]);
    await db.sql("update public.platform_settings set alert_email = 'ops@example.test'");
    venue = await createVenue(db, market, { place: "Beaverton", name: "Cedar Table" });
    organizer = await createUser(db, "olive@example.test");
  });
  afterAll(() => db.close());

  it("publishing queues matching and email atomically, and each email is queued once", async () => {
    const requestId = await publish(db, organizer, market);
    expect(await db.sql("select kind, status from public.jobs where payload ->> 'request_id' = $1", [requestId])).toEqual([
      { kind: "dispatch_wave", status: "pending" },
    ]);
    await tick(db);
    await tick(db); // a second run does nothing new
    const mail = await db.sql<{ kind: string; n: number }>(
      "select kind, count(*)::int as n from public.outbox where payload ->> 'request_id' = $1 group by kind order by kind",
      [requestId],
    );
    expect(mail).toEqual([
      { kind: "opportunity_new", n: 1 },
      { kind: "request_published", n: 1 },
    ]);
    // Replaying the wave by hand does not invite or email anyone twice.
    await db.sql("update public.jobs set status = 'pending', run_at = now() where kind = 'dispatch_wave'");
    await tick(db);
    expect(await db.sql("select count(*)::int as n from public.invitations where request_id = $1", [requestId])).toEqual([{ n: 1 }]);
    expect(await db.sql("select count(*)::int as n from public.outbox where kind = 'opportunity_new' and payload ->> 'request_id' = $1", [requestId])).toEqual([{ n: 1 }]);
  });

  it("the email worker claims each message once, records attempts, retries and then alerts", async () => {
    await db.sql("update public.outbox set next_attempt_at = now() where status = 'pending'");
    const first = await claimAll();
    expect(first.length).toBeGreaterThanOrEqual(2);
    expect(await claimAll()).toEqual([]); // a second worker gets nothing
    const [ok, bad] = first;

    expect(await secretRpc("outbox_complete", { p_outbox_id: ok.id, p_ok: true, p_provider: "test", p_provider_message_id: "msg-1", p_error: null })).toBe("sent");
    // Duplicate completion callbacks are ignored.
    expect(await secretRpc("outbox_complete", { p_outbox_id: ok.id, p_ok: false, p_provider: "test", p_provider_message_id: null, p_error: "late duplicate" })).toBe("sent");
    for (const other of first.slice(2)) {
      await secretRpc("outbox_complete", { p_outbox_id: other.id, p_ok: true, p_provider: "test", p_provider_message_id: null, p_error: null });
    }

    // A failing message backs off, then is declared dead after five attempts.
    expect(await secretRpc("outbox_complete", { p_outbox_id: bad.id, p_ok: false, p_provider: "test", p_provider_message_id: null, p_error: "smtp 451" })).toBe("failed");
    expect(await claimAll()).toEqual([]); // not due again yet
    let status = "failed";
    for (let attempt = 2; attempt <= 5; attempt += 1) {
      await db.sql("update public.outbox set next_attempt_at = now() where id = $1", [bad.id]);
      const again = await claimAll();
      expect(again.map((m) => m.id)).toEqual([bad.id]);
      expect(again[0].attempts).toBe(attempt);
      status = await secretRpc<string>("outbox_complete", { p_outbox_id: bad.id, p_ok: false, p_provider: "test", p_provider_message_id: null, p_error: "smtp 451" });
    }
    expect(status).toBe("dead");
    expect(await db.sql("select count(*)::int as n from public.delivery_attempts where outbox_id = $1", [bad.id])).toEqual([{ n: 5 }]);
    const alerts = await db.sql<{ recipient_email: string }>("select recipient_email from public.outbox where kind = 'ops_alert' and dedupe_key = $1", [`email_dead:${bad.id}`]);
    expect(alerts).toEqual([{ recipient_email: "ops@example.test" }]);

    // An admin can put it back in the queue; nobody else can.
    await expect(db.rpc(organizer, "admin_retry_email", { p_outbox_id: bad.id })).rejects.toThrow("not_allowed");
    await db.rpc(market.admin, "admin_retry_email", { p_outbox_id: bad.id });
    const retried = (await claimAll()).find((m) => m.id === bad.id);
    expect(retried?.attempts).toBe(1);
    expect(await secretRpc("outbox_complete", { p_outbox_id: bad.id, p_ok: true, p_provider: "test", p_provider_message_id: "msg-2", p_error: null })).toBe("sent");
    await expect(db.rpc(market.admin, "admin_retry_email", { p_outbox_id: bad.id })).rejects.toThrow("not_retryable");
  });

  it("a worker that dies mid-send does not strand the email", async () => {
    await publish(db, organizer, market, { occasion: "Stranded email" });
    await db.sql("update public.outbox set next_attempt_at = now() where status in ('pending', 'failed')");
    const claimed = await claimAll();
    expect(claimed.length).toBeGreaterThan(0);
    await db.sql("update public.outbox set locked_at = now() - interval '11 minutes' where id = $1", [claimed[0].id]);
    await tick(db);
    expect(await db.sql("select status from public.outbox where id = $1", [claimed[0].id])).toEqual([{ status: "failed" }]);
    for (const m of claimed.slice(1)) await secretRpc("outbox_complete", { p_outbox_id: m.id, p_ok: true });
    const again = await claimAll();
    expect(again.map((m) => m.id)).toContain(claimed[0].id);
    for (const m of again) await secretRpc("outbox_complete", { p_outbox_id: m.id, p_ok: true });
  });

  it("a failing job retries with backoff, dies, alerts, and can be retried by an admin", async () => {
    const [job] = await db.sql<{ id: number }>(
      "insert into public.jobs (kind, payload, dedupe_key) values ('dispatch_wave', '{}'::jsonb, 'broken-job') returning id",
    );
    await tick(db);
    let [row] = await db.sql<Record<string, any>>("select status, attempts, last_error, run_at > now() as delayed from public.jobs where id = $1", [job.id]);
    expect(row).toMatchObject({ status: "failed", attempts: 1, delayed: true });
    expect(row.last_error).toContain("no request_id");
    await tick(db); // not due yet: nothing happens
    expect((await db.sql("select attempts from public.jobs where id = $1", [job.id]))[0].attempts).toBe(1);
    for (let i = 0; i < 4; i += 1) {
      await db.sql("update public.jobs set run_at = now() where id = $1", [job.id]);
      await tick(db);
    }
    [row] = await db.sql("select status, attempts from public.jobs where id = $1", [job.id]);
    expect(row).toMatchObject({ status: "dead", attempts: 5 });
    expect(await db.sql("select count(*)::int as n from public.outbox where dedupe_key = $1", [`job_dead:${job.id}`])).toEqual([{ n: 1 }]);
    const dashboard = await db.rpc<Record<string, any>>(market.admin, "admin_dashboard", {});
    expect(JSON.stringify(dashboard)).toContain("dead");

    // One broken job never blocks the healthy ones.
    const requestId = await publish(db, organizer, market, { occasion: "Second dinner" });
    await tick(db);
    expect((await db.sql("select count(*)::int as n from public.invitations where request_id = $1", [requestId]))[0].n).toBe(1);

    // Fix the cause, retry, and it completes.
    await db.sql("update public.jobs set payload = jsonb_build_object('request_id', $2::text) where id = $1", [job.id, requestId]);
    await db.rpc(market.admin, "admin_retry_job", { p_job_id: job.id });
    await tick(db);
    expect(await db.sql("select status, last_error from public.jobs where id = $1", [job.id])).toEqual([{ status: "done", last_error: null }]);
    expect((await db.sql("select count(*)::int as n from public.invitations where request_id = $1", [requestId]))[0].n).toBe(1);
  });

  it("bounces suppress future email to that address", async () => {
    const bouncer = await createUser(db, "bounce@example.test");
    const requestId = await publish(db, bouncer, market, { occasion: "Bouncy" });
    await expect(secretRpc("record_email_event", { p_email: "x@example.test", p_reason: "opened", p_detail: null })).rejects.toThrow("invalid_request");
    await secretRpc("record_email_event", { p_email: "Bounce@Example.test", p_reason: "bounce", p_detail: "550 mailbox not found" });
    expect(await db.sql("select status from public.outbox where recipient_email = 'bounce@example.test'")).toEqual([{ status: "suppressed" }]);
    await db.rpc(bouncer, "close_request", { p_request_id: requestId, p_outcome: "withdrawn", p_reason: null });
    await tick(db);
    const later = await db.sql<{ status: string }>("select distinct status from public.outbox where recipient_email = 'bounce@example.test'");
    expect(later).toEqual([{ status: "suppressed" }]);
    expect((await claimAll()).filter((m) => m.recipient_email === "bounce@example.test")).toEqual([]);
    await db.rpc(market.admin, "admin_remove_suppression", { p_email: "bounce@example.test" });
    expect(await db.sql("select 1 from public.email_suppressions where email = 'bounce@example.test'")).toEqual([]);
  });

  it("notification preferences turn off non-urgent mail only", async () => {
    await db.as(venue.owner, (q) => q("update public.profiles set notification_prefs = '{\"opportunities\":\"off\"}'::jsonb where id = $1", [venue.owner]));
    const before = (await db.sql("select count(*)::int as n from public.outbox where recipient_user_id = $1 and kind = 'opportunity_new'", [venue.owner]))[0].n;
    const requestId = await publish(db, organizer, market, { occasion: "Quiet one" });
    await tick(db);
    expect((await db.sql("select count(*)::int as n from public.outbox where recipient_user_id = $1 and kind = 'opportunity_new'", [venue.owner]))[0].n).toBe(before);
    // Still invited, and urgent mail (a selection) still arrives.
    const offer = await submit(db, requestId, venue);
    await db.rpc(organizer, "select_proposal", { p_proposal_id: offer.proposal_id, p_version_id: offer.version_id, p_accept_terms: true, p_contact_name: "Olive", p_contact_phone: null });
    expect((await db.sql("select count(*)::int as n from public.outbox where recipient_user_id = $1 and kind = 'selection_made'", [venue.owner]))[0].n).toBe(1);
    await db.as(venue.owner, (q) => q("update public.profiles set notification_prefs = '{}'::jsonb where id = $1", [venue.owner]));
  });

  it("billing events are applied once, in order, and bad ones go to reconciliation", async () => {
    const event = (id: string, at: string, status: string, extra: Record<string, unknown> = {}) =>
      secretRpc<string>("apply_billing_event", {
        p_provider_event_id: id, p_type: "customer.subscription.updated", p_occurred_at: at,
        p_payload: { location_id: venue.locationId, subscription_id: "sub_123", customer_id: "cus_123", status, current_period_end: "2027-02-01T00:00:00Z", ...extra },
      });
    const state = async () => (await db.sql<Record<string, any>>("select subscription_status, subscription_id from public.locations where id = $1", [venue.locationId]))[0];

    expect(await event("evt_2", "2026-12-02T10:00:00Z", "active")).toBe("applied");
    expect(await state()).toEqual({ subscription_status: "active", subscription_id: "sub_123" });
    expect(await event("evt_2", "2026-12-02T10:00:00Z", "active")).toBe("duplicate");
    // An older event that arrives late must not overwrite newer state.
    expect(await event("evt_1", "2026-12-01T10:00:00Z", "past_due")).toBe("ignored");
    expect((await state()).subscription_status).toBe("active");
    expect(await event("evt_3", "2026-12-03T10:00:00Z", "past_due")).toBe("applied");
    expect((await state()).subscription_status).toBe("past_due");
    expect(await event("evt_3", "2026-12-03T10:00:00Z", "canceled")).toBe("duplicate");
    expect((await state()).subscription_status).toBe("past_due");

    expect(await event("evt_4", "2026-12-04T10:00:00Z", "active", { location_id: crypto.randomUUID() })).toBe("rejected");
    expect(await event("evt_5", "2026-12-04T10:00:00Z", "weird")).toBe("rejected");
    const items = await db.sql("select kind from public.reconciliation_items where kind = 'rejected_provider_event'");
    expect(items).toHaveLength(2);
    expect(await db.sql("select status, count(*)::int as n from public.billing_events group by status order by status")).toEqual([
      { status: "applied", n: 2 },
      { status: "ignored", n: 1 },
      { status: "rejected", n: 2 },
    ]);
    expect((await db.sql("select billing_customer_id from public.organizations where id = $1", [venue.orgId]))[0].billing_customer_id).toBe("cus_123");
    await expect(db.rpc(null, "apply_billing_event", { p_secret: "not-the-secret-not-the-secret", p_provider_event_id: "evt_9", p_type: "x", p_occurred_at: "2026-12-05T10:00:00Z", p_payload: {} })).rejects.toThrow("not_allowed");

    const [item] = await db.sql<{ id: number }>("select id from public.reconciliation_items where status = 'open' limit 1");
    await db.rpc(market.admin, "admin_resolve_item", { p_item_id: item.id, p_note: "Checked with the provider dashboard." });
    expect(await db.sql("select status, resolved_by from public.reconciliation_items where id = $1", [item.id])).toEqual([{ status: "resolved", resolved_by: market.admin }]);
  });

  it("event times are stored as instants in the venue's time zone, across daylight-saving changes", async () => {
    // US daylight saving starts on Sunday 14 March 2027 at 2:00 am Pacific.
    const planner = await createUser(db, "dst@example.test");
    const requestId = await publish(db, planner, market, {
      occasion: "Spring forward",
      dates_flexible: true,
      date_options: [
        { local_date: "2027-03-13", start_time: "18:00" }, // still standard time (UTC-8)
        { local_date: "2027-03-14", start_time: "18:00" }, // daylight time (UTC-7)
        { local_date: "2027-11-07", start_time: "18:00" }, // back on standard time
      ],
    });
    const options = await db.sql<{ local_date: string; start_time: string; utc: string }>(
      "select local_date::text, start_time::text, to_char(starts_at at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI') as utc from public.request_date_options where request_id = $1 order by starts_at",
      [requestId],
    );
    expect(options).toEqual([
      { local_date: "2027-03-13", start_time: "18:00:00", utc: "2027-03-14T02:00" },
      { local_date: "2027-03-14", start_time: "18:00:00", utc: "2027-03-15T01:00" },
      { local_date: "2027-11-07", start_time: "18:00:00", utc: "2027-11-08T02:00" },
    ]);
    // What people see is always the wall-clock date and time they entered.
    const view = await db.rpc<Record<string, any>>(planner, "organizer_request", { p_request_id: requestId });
    expect(view.request.time_zone).toBe("America/Los_Angeles");
    expect(view.request.date_options.map((d: Record<string, string>) => `${d.local_date} ${String(d.start_time).slice(0, 5)}`)).toEqual([
      "2027-03-13 18:00", "2027-03-14 18:00", "2027-11-07 18:00",
    ]);
  });

  it("billing periods follow the venue's anniversary date in its own time zone", async () => {
    await db.sql("update public.locations set billing_anchor = '2026-01-31' where id = $1", [venue.locationId]);
    const period = async (at: string) =>
      (await db.sql<{ d: string }>("select private.billing_period_start($1, $2::timestamptz)::text as d", [venue.locationId, at]))[0].d;
    expect(await period("2026-01-31T20:00:00Z")).toBe("2026-01-31");
    expect(await period("2026-02-27T20:00:00Z")).toBe("2026-01-31");
    expect(await period("2026-02-28T20:00:00Z")).toBe("2026-02-28"); // short month: last day
    expect(await period("2026-03-30T20:00:00Z")).toBe("2026-02-28");
    expect(await period("2026-03-31T20:00:00Z")).toBe("2026-03-31");
    // 06:30 UTC on 1 May is still 30 April in Portland.
    expect(await period("2026-05-01T06:30:00Z")).toBe("2026-04-30");
    expect(await period("2026-05-01T08:30:00Z")).toBe("2026-04-30");
  });

  it("replaying jobs and sweeps leaves a confirmed booking untouched", async () => {
    const planner = await createUser(db, "replay@example.test");
    const requestId = await publish(db, planner, market, { occasion: "Replay dinner" });
    await tick(db);
    const offer = await submit(db, requestId, venue);
    const { selection_id } = await db.rpc<{ selection_id: string }>(planner, "select_proposal", { p_proposal_id: offer.proposal_id, p_version_id: offer.version_id, p_accept_terms: true, p_contact_name: "Rae", p_contact_phone: null });
    const booking = await db.rpc<{ booking_id: string; reference: string }>(venue.owner, "confirm_selection", { p_selection_id: selection_id, p_venue_reference: "R-1", p_deposit_status: "waived", p_payment_verification: null, p_payment_note: null });
    const snapshot = async () => ({
      booking: await db.sql("select status, reference, terms_snapshot from public.bookings where id = $1", [booking.booking_id]),
      request: await db.sql("select status from public.requests where id = $1", [requestId]),
      mail: (await db.sql("select count(*)::int as n from public.outbox where payload ->> 'request_id' = $1", [requestId]))[0].n,
      invitations: (await db.sql("select count(*)::int as n from public.invitations where request_id = $1", [requestId]))[0].n,
    });
    const before = await snapshot();
    expect(before.request).toEqual([{ status: "booked" }]);

    await db.sql("update public.jobs set status = 'pending', attempts = 0, run_at = now() where payload ->> 'request_id' = $1", [requestId]);
    await db.sql("update public.requests set response_deadline_at = now() - interval '1 hour' where id = $1", [requestId]);
    await db.sql("update public.selections set confirm_by = now() - interval '1 hour' where id = $1", [selection_id]);
    await tick(db);
    await tick(db);
    expect(await snapshot()).toEqual(before);
    // Confirming again returns the same booking rather than a second one.
    const again = await db.rpc<{ booking_id: string; duplicate: boolean }>(venue.owner, "confirm_selection", { p_selection_id: selection_id, p_venue_reference: "R-1", p_deposit_status: "waived", p_payment_verification: null, p_payment_note: null });
    expect(again).toMatchObject({ booking_id: booking.booking_id, duplicate: true });
  });

  it("the database asks the web app to send email only when it has been told where", async () => {
    // Nothing installed (plain Postgres, local development): a quiet no-op.
    const [{ r: bare }] = await db.sql<{ r: string }>("select private.call_web_tick() as r");
    expect(bare).toContain("skipped");

    // Stand-ins for Supabase's Vault and pg_net that record the call.
    await db.sql(`
      create schema vault;
      create table vault.decrypted_secrets (name text primary key, decrypted_secret text);
      create schema net;
      create table net.calls (url text, headers jsonb);
      create function net.http_get(url text, headers jsonb default '{}', timeout_milliseconds integer default 5000)
      returns bigint language sql as $f$ insert into net.calls values (url, headers) returning 1::bigint $f$;
    `);
    const [{ r: unset }] = await db.sql<{ r: string }>("select private.call_web_tick() as r");
    expect(unset).toContain("not set");

    await db.sql("insert into vault.decrypted_secrets values ('pvf_tick_url', 'http://insecure.example/api/jobs/tick'), ('pvf_cron_secret', 's3cret')");
    const [{ r: insecure }] = await db.sql<{ r: string }>("select private.call_web_tick() as r");
    expect(insecure).toContain("https");

    await db.sql("update vault.decrypted_secrets set decrypted_secret = 'https://site.example/api/jobs/tick' where name = 'pvf_tick_url'");
    const [{ r: called }] = await db.sql<{ r: string }>("select private.call_web_tick() as r");
    expect(called).toBe("called");
    const calls = await db.sql<{ url: string; headers: Record<string, string> }>("select * from net.calls");
    expect(calls).toEqual([{ url: "https://site.example/api/jobs/tick", headers: { Authorization: "Bearer s3cret" } }]);

    // Signed-in users can never trigger it or read the secret.
    const user = await createUser(db, `tick-${uniq()}@example.test`);
    await expect(db.as(user, (q) => q("select private.call_web_tick()"))).rejects.toThrow(/permission denied/);
  });
});
