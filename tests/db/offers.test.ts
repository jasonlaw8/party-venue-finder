import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, createUser, createVenue, dinnerQuote, invitationFor, openMarket, proposalPayload, publish, requestPayload, submit, tick, uniq, type Db, type Market, type Venue } from "./helpers";

describe("offers: caps, quota, revisions and expiry", () => {
  let db: Db;
  let market: Market;
  let n = 0;
  const organizer = async () => createUser(db, `org-${++n}-${uniq()}@example.test`);
  const select = (who: string, proposalId: string, versionId: string) =>
    db.rpc<{ selection_id: string }>(who, "select_proposal", {
      p_proposal_id: proposalId, p_version_id: versionId, p_accept_terms: true, p_contact_name: "Test Organizer", p_contact_phone: null,
    });

  beforeAll(async () => {
    db = await createDb("offers");
    market = await openMarket(db);
  });
  afterAll(() => db.close());

  async function scene(place: string, venues: number) {
    const list: Venue[] = [];
    for (let i = 0; i < venues; i++) list.push(await createVenue(db, market, { place, name: `${place} ${i}` }));
    const who = await organizer();
    const requestId = await publish(db, who, market, { place_id: market.places[place], radius_km: 2 });
    await tick(db);
    return { who, requestId, venues: list };
  }

  it("concurrent submissions respect the three-distinct-venue cap", async () => {
    const { requestId, venues } = await scene("Hillsboro", 5);
    const results = await Promise.allSettled(venues.map((v) => submit(db, requestId, v)));
    const ok = results.filter((r) => r.status === "fulfilled");
    const refused = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(3);
    expect(refused).toHaveLength(2);
    for (const r of refused) expect(String(r.reason)).toContain("offer_cap_reached");
    const [{ count }] = await db.sql<{ count: number }>(
      "select count(distinct location_id)::int as count from public.proposals where request_id = $1 and status = 'submitted'", [requestId]);
    expect(count).toBe(3);
  });

  it("revisions and alternate packages do not use extra slots or quota; withdrawal frees a slot", async () => {
    const { who, requestId, venues } = await scene("Tigard", 4);
    const [a, b, c, d] = venues;
    const first = await submit(db, requestId, a);
    await submit(db, requestId, b);
    await submit(db, requestId, c);

    // Venue A revises its offer and adds a second package: still three venues.
    const invitationId = await invitationFor(db, requestId, a);
    const revised = await db.rpc<Record<string, any>>(a.owner, "submit_proposal", {
      p_invitation_id: invitationId, p_proposal_id: first.proposal_id,
      p_payload: await proposalPayload(db, invitationId, a, { label: "Dinner, revised" }), p_idempotency_key: uniq("rev"),
    });
    expect(revised.version_no).toBe(2);
    await submit(db, requestId, a, { label: "Lunch alternative" });

    const usage = await db.sql<{ location_id: string; quantity: number }>(
      "select location_id, quantity from public.usage_ledger where request_id = $1", [requestId]);
    expect(usage).toHaveLength(3); // one entry per venue, not per version or package
    expect(usage.every((u) => u.quantity === 1)).toBe(true);

    await expect(submit(db, requestId, d)).rejects.toThrow("offer_cap_reached");
    const blocked = await db.rpc<Record<string, any>>(d.owner, "venue_opportunity", { p_invitation_id: await invitationFor(db, requestId, d) });
    expect(blocked).toMatchObject({ can_propose: false, blocked_reason: "offer_cap_reached" });

    // A withdraws only one package: the slot stays taken.
    await db.rpc(a.owner, "withdraw_proposal", { p_proposal_id: first.proposal_id, p_reason: "Replaced" });
    await expect(submit(db, requestId, d)).rejects.toThrow("offer_cap_reached");

    // B withdraws completely: the slot is restored for D.
    const [bProposal] = await db.sql<{ id: string }>("select id from public.proposals where request_id = $1 and location_id = $2", [requestId, b.locationId]);
    await db.rpc(b.owner, "withdraw_proposal", { p_proposal_id: bProposal.id, p_reason: "Double booked" });
    await submit(db, requestId, d);

    const view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    const live = view.offers.filter((o: any) => o.status === "submitted");
    expect(new Set(live.map((o: any) => o.location.id)).size).toBe(3);
    // The version history is immutable.
    await expect(db.sql("update public.proposal_versions set total_cents = 1 where id = $1", [first.version_id])).rejects.toThrow("version_immutable");
  });

  it("rejects offers whose numbers do not add up or whose links are unsafe", async () => {
    const { requestId, venues } = await scene("Sherwood", 1);
    await expect(submit(db, requestId, venues[0], { total_cents: 1 })).rejects.toThrow("invalid_proposal");
    await expect(submit(db, requestId, venues[0], { links: [{ label: "Menu", url: "javascript:alert(1)" }] })).rejects.toThrow("invalid_proposal");
    await expect(submit(db, requestId, venues[0], { handoff_url: "http://insecure.example.com/book" })).rejects.toThrow();
    await expect(submit(db, requestId, venues[0], { expires_at: new Date(Date.now() - 1000).toISOString() })).rejects.toThrow("invalid_proposal");
    // Alternative dates are only allowed when the organizer said dates are flexible.
    await expect(submit(db, requestId, venues[0], { date_option_id: null, local_date: "2030-01-05", start_time: "18:00" })).rejects.toThrow("alternative_date_not_allowed");
    const ok = await submit(db, requestId, venues[0], {
      links: [{ label: "Menu", url: "https://example.com/menu.pdf" }], handoff_url: "https://www.opentable.com/r/example",
    });
    expect(ok.version_no).toBe(1);
  });

  it("a material edit flags offers; a flagged or superseded offer cannot be accepted until reconfirmed", async () => {
    const { who, requestId, venues } = await scene("Gresham", 1);
    const offer = await submit(db, requestId, venues[0]);

    const [dates] = await db.sql<{ local_date: string; start_time: string }>(
      "select to_char(local_date, 'YYYY-MM-DD') as local_date, to_char(start_time, 'HH24:MI') as start_time from public.request_date_options where request_id = $1", [requestId]);
    const brief = requestPayload(market, { place_id: market.places["Gresham"], radius_km: 2, date_options: [dates] });

    // A note-only edit is not material.
    const minor = await db.rpc<Record<string, any>>(who, "edit_request", { p_request_id: requestId, p_payload: { ...brief, notes: "Bringing a cake." }, p_expected_revision: 1 });
    expect(minor).toMatchObject({ material: false, revision_no: 1 });

    // Changing the budget is.
    const major = await db.rpc<Record<string, any>>(who, "edit_request", { p_request_id: requestId, p_payload: { ...brief, budget_cents: 5000 }, p_expected_revision: 1 });
    expect(major).toMatchObject({ material: true, revision_no: 2, changed_fields: ["budget"] });
    await expect(db.rpc(who, "edit_request", { p_request_id: requestId, p_payload: brief, p_expected_revision: 1 })).rejects.toThrow("stale_revision");
    expect(await db.sql("select revision_no from public.request_revisions where request_id = $1 order by 1", [requestId])).toEqual([{ revision_no: 1 }, { revision_no: 2 }]);
    expect(await db.sql("select 1 from public.outbox where kind = 'request_edited' and recipient_user_id = $1", [venues[0].owner])).toHaveLength(1);

    let view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    expect(view.offers[0]).toMatchObject({ needs_reconfirmation: true });
    expect(view.offers[0].fit.written_for_current_brief).toBe(false);
    await expect(select(who, offer.proposal_id, offer.version_id)).rejects.toThrow("needs_reconfirmation");

    const again = await db.rpc<Record<string, any>>(venues[0].owner, "reconfirm_proposal", { p_proposal_id: offer.proposal_id });
    expect(again.version_id).not.toBe(offer.version_id);
    // The old version is superseded; only the new one can be accepted.
    await expect(select(who, offer.proposal_id, offer.version_id)).rejects.toThrow("version_superseded");
    view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    expect(view.offers[0].fit.written_for_current_brief).toBe(true);
    await select(who, offer.proposal_id, again.version_id);
  });

  it("expired offers cannot be accepted and are swept", async () => {
    const { who, requestId, venues } = await scene("Tualatin", 2);
    const stale = await submit(db, requestId, venues[0]);
    const fresh = await submit(db, requestId, venues[1]);
    // Time passes: the first offer's expiry goes by.
    await db.sql("alter table public.proposal_versions disable trigger proposal_versions_immutable");
    await db.sql("update public.proposal_versions set expires_at = now() - interval '1 minute' where id = $1", [stale.version_id]);
    await db.sql("alter table public.proposal_versions enable trigger proposal_versions_immutable");

    await expect(select(who, stale.proposal_id, stale.version_id)).rejects.toThrow("proposal_expired");
    await tick(db);
    const [row] = await db.sql<{ status: string }>("select status from public.proposals where id = $1", [stale.proposal_id]);
    expect(row.status).toBe("expired");
    await expect(select(who, stale.proposal_id, stale.version_id)).rejects.toThrow("proposal_not_available");
    await select(who, fresh.proposal_id, fresh.version_id);
  });

  it("free pilot meters usage without blocking; paid mode enforces the quota server-side", async () => {
    const venue = await createVenue(db, market, { place: "Outer Southeast", name: "Quota Cafe" });
    const requests: string[] = [];
    for (let i = 0; i < 5; i++) requests.push(await publish(db, await organizer(), market, { place_id: market.places["Outer Southeast"], radius_km: 2 }));
    await tick(db);

    // Free pilot: four offers go through, all metered.
    for (const id of requests.slice(0, 4)) await submit(db, id, venue);
    let usage = await db.rpc<Record<string, any>>(venue.owner, "venue_usage", { p_location_id: venue.locationId });
    expect(usage).toMatchObject({ billing_mode: "free_pilot", used: 4, free_proposals_per_period: 3, subscription_status: "none" });

    // Paid mode: over the free quota without a subscription is refused...
    await db.rpc(market.admin, "admin_update_settings", { p_payload: { billing_mode: "paid" } });
    await expect(submit(db, requests[4], venue)).rejects.toThrow("quota_exceeded");
    // ...but revising an existing offer is always allowed...
    const invitationId = await invitationFor(db, requests[0], venue);
    const [existing] = await db.sql<{ id: string }>("select id from public.proposals where request_id = $1", [requests[0]]);
    await db.rpc(venue.owner, "submit_proposal", {
      p_invitation_id: invitationId, p_proposal_id: existing.id, p_payload: await proposalPayload(db, invitationId, venue), p_idempotency_key: uniq("rev"),
    });
    // ...existing conversations stay reachable...
    await db.rpc(venue.owner, "send_message", { p_request_id: requests[0], p_location_id: venue.locationId, p_message_id: crypto.randomUUID(), p_body: "Still here." });
    // ...and an active subscription lifts the limit.
    await db.sql("update public.locations set subscription_status = 'active' where id = $1", [venue.locationId]);
    await submit(db, requests[4], venue);
    usage = await db.rpc<Record<string, any>>(venue.owner, "venue_usage", { p_location_id: venue.locationId });
    expect(usage.used).toBe(5);

    // Voiding a spam proposal reverses its usage with a ledger entry.
    const [spam] = await db.sql<{ id: string }>("select id from public.proposals where request_id = $1", [requests[4]]);
    await db.rpc(market.admin, "admin_void_proposal", { p_proposal_id: spam.id, p_note: "Spam content" });
    await db.rpc(market.admin, "admin_void_proposal", { p_proposal_id: spam.id, p_note: "Spam content" });
    usage = await db.rpc<Record<string, any>>(venue.owner, "venue_usage", { p_location_id: venue.locationId });
    expect(usage.used).toBe(4);
    expect(usage.entries.filter((e: any) => e.kind === "void")).toHaveLength(1);

    await db.rpc(market.admin, "admin_update_settings", { p_payload: { billing_mode: "free_pilot" } });
  });

  it("separate checks with a waived deposit can be offered and confirmed without collecting payment", async () => {
    const { who, requestId, venues } = await scene("Bethany / Cedar Mill", 1);
    const offer = await submit(db, requestId, venues[0], {
      payer: "guests", check_rules: "Separate checks for up to 12 guests.", guarantee: "No organizer guarantee.",
    }, {
      ...dinnerQuote,
      items: [{ label: "Order from the regular menu", kind: "food", unit: "per_person", unit_cents: 0, payer: "guests", variable: true }],
      charges: [], deposit: null,
    });
    const view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    expect(view.offers[0].version).toMatchObject({ price_type: "guest_pay", total_cents: 0, due_now_cents: 0, check_rules: "Separate checks for up to 12 guests." });
    const { selection_id } = await select(who, offer.proposal_id, offer.version_id);
    const booking = await db.rpc<Record<string, any>>(venues[0].owner, "confirm_selection", {
      p_selection_id: selection_id, p_venue_reference: null, p_deposit_status: "not_required", p_payment_verification: null, p_payment_note: null,
    });
    expect(booking.reference).toMatch(/^PVF-/);
  });
});
