import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, createUser, createVenue, invitationFor, openMarket, proposalPayload, publish, submit, tick, uniq, type Db, type Market, type Venue } from "./helpers";

/**
 * The first vertical slice from HANDOFF section 10: a verified organizer posts
 * a meal for 12, an eligible venue receives it and quotes, the organizer
 * selects, and venue staff confirm the reservation.
 */
describe("meal for 12: publish -> invite -> offer -> select -> confirm", () => {
  let db: Db;
  let market: Market;
  let venue: Venue;
  let organizer: string;
  let requestId: string;

  beforeAll(async () => {
    db = await createDb("journey");
    market = await openMarket(db);
    venue = await createVenue(db, market, { name: "Cedar Table" });
    organizer = await createUser(db, "olivia@example.test");
  });
  afterAll(() => db.close());

  it("refuses to publish for an unverified email", async () => {
    const unverified = await createUser(db, "unverified@example.test", false);
    await expect(publish(db, unverified, market)).rejects.toThrow("email_not_verified");
  });

  it("publishes and queues the dispatch job in the same transaction", async () => {
    requestId = await publish(db, organizer, market);
    const jobs = await db.sql("select kind, status from public.jobs where payload ->> 'request_id' = $1", [requestId]);
    expect(jobs).toEqual([{ kind: "dispatch_wave", status: "pending" }]);
    const [request] = await db.sql("select status, revision_no, time_zone from public.requests where id = $1", [requestId]);
    expect(request).toMatchObject({ status: "open", revision_no: 1, time_zone: "America/Los_Angeles" });
  });

  it("invites the eligible venue and emails its staff", async () => {
    await tick(db);
    const invitations = await db.sql("select location_id, status, wave from public.invitations where request_id = $1", [requestId]);
    expect(invitations).toEqual([{ location_id: venue.locationId, status: "invited", wave: 1 }]);
    const mail = await db.sql("select kind, recipient_user_id from public.outbox where kind = 'opportunity_new'");
    expect(mail).toEqual([{ kind: "opportunity_new", recipient_user_id: venue.owner }]);
  });

  it("shows the venue an anonymous brief", async () => {
    const invitationId = await invitationFor(db, requestId, venue);
    const view = await db.rpc<Record<string, any>>(venue.owner, "venue_opportunity", { p_invitation_id: invitationId });
    expect(view.brief.occasion).toBe("Graduation dinner");
    expect(view.can_propose).toBe(true);
    expect(view.invitation.status).toBe("viewed");
    const text = JSON.stringify(view);
    expect(text).not.toContain("olivia@example.test");
    expect(text).not.toContain(organizer);
    expect(view.selection).toBeNull();
  });

  let proposalId: string;
  let versionId: string;

  it("accepts the venue's offer and tells the organizer", async () => {
    const result = await submit(db, requestId, venue);
    proposalId = result.proposal_id;
    versionId = result.version_id;
    expect(result.version_no).toBe(1);

    const view = await db.rpc<Record<string, any>>(organizer, "organizer_request", { p_request_id: requestId });
    expect(view.offers).toHaveLength(1);
    expect(view.offers[0].location.name).toBe("Cedar Table");
    expect(view.offers[0].version.total_cents).toBe(64800); // 12 x $45 + 20% service
    expect(view.offers[0].version.due_now_cents).toBe(10000);
    expect(view.offers[0].version.handoff_url).toBeUndefined(); // only after selection
    const mail = await db.sql("select kind from public.outbox where recipient_user_id = $1 and kind = 'proposal_received'", [organizer]);
    expect(mail).toHaveLength(1);
  });

  it("requires the organizer to accept the exact version and its terms", async () => {
    await expect(
      db.rpc(organizer, "select_proposal", { p_proposal_id: proposalId, p_version_id: versionId, p_accept_terms: false, p_contact_name: "Olivia Park", p_contact_phone: null }),
    ).rejects.toThrow("terms_not_accepted");
    await expect(
      db.rpc(organizer, "select_proposal", { p_proposal_id: proposalId, p_version_id: "00000000-0000-4000-8000-000000000000", p_accept_terms: true, p_contact_name: "Olivia Park", p_contact_phone: null }),
    ).rejects.toThrow("version_superseded");
  });

  let selectionId: string;

  it("selecting puts the request in a pending state, not booked", async () => {
    const result = await db.rpc<{ selection_id: string }>(organizer, "select_proposal", {
      p_proposal_id: proposalId, p_version_id: versionId, p_accept_terms: true, p_contact_name: "Olivia Park", p_contact_phone: "503-555-0199",
    });
    selectionId = result.selection_id;
    const [request] = await db.sql("select status from public.requests where id = $1", [requestId]);
    expect(request.status).toBe("selected");
    expect(await db.sql("select 1 from public.bookings where request_id = $1", [requestId])).toHaveLength(0);

    // The venue now sees who to contact.
    const queue = await db.rpc<Record<string, any>>(venue.owner, "venue_bookings", { p_location_id: venue.locationId });
    expect(queue.awaiting).toHaveLength(1);
    expect(queue.awaiting[0]).toMatchObject({ contact_name: "Olivia Park", contact_email: "olivia@example.test", due_now_cents: 10000 });
  });

  it("a deposit offer cannot be confirmed without saying what happened to the deposit", async () => {
    await expect(
      db.rpc(venue.owner, "confirm_selection", { p_selection_id: selectionId, p_venue_reference: "OT-1", p_deposit_status: "not_required", p_payment_verification: null, p_payment_note: null }),
    ).rejects.toThrow("deposit_decision_required");
    await expect(
      db.rpc(venue.owner, "confirm_selection", { p_selection_id: selectionId, p_venue_reference: "OT-1", p_deposit_status: "collected_by_venue", p_payment_verification: null, p_payment_note: null }),
    ).rejects.toThrow("payment_verification_required");
  });

  it("authorised venue staff confirm, creating exactly one booking", async () => {
    const args = {
      p_selection_id: selectionId, p_venue_reference: "OT-88231", p_deposit_status: "collected_by_venue",
      p_payment_verification: "card_processor_record", p_payment_note: "Deposit taken by phone",
    };
    const first = await db.rpc<Record<string, any>>(venue.owner, "confirm_selection", args);
    expect(first.reference).toMatch(/^PVF-[A-Z2-9]{8}$/);
    expect(first.duplicate).toBe(false);

    // Replaying the confirmation changes nothing.
    const second = await db.rpc<Record<string, any>>(venue.owner, "confirm_selection", args);
    expect(second).toMatchObject({ booking_id: first.booking_id, reference: first.reference, duplicate: true });
    expect(await db.sql("select 1 from public.bookings where request_id = $1", [requestId])).toHaveLength(1);

    const view = await db.rpc<Record<string, any>>(organizer, "organizer_request", { p_request_id: requestId });
    expect(view.request.status).toBe("booked");
    expect(view.booking).toMatchObject({ reference: first.reference, status: "confirmed", deposit_status: "collected_by_venue", headcount: 12 });
    expect(view.booking.terms.cancellation_terms).toContain("72 hours");
    expect(view.booking.final_headcount_due_at).toBeTruthy();
    expect(view.offers[0].location.phone).toBe("503-555-0100");

    const mail = await db.sql("select kind from public.outbox where recipient_user_id = $1 and kind = 'booking_confirmed'", [organizer]);
    expect(mail).toHaveLength(1);
  });

  it("records an audit trail for the whole journey", async () => {
    const events = await db.sql<{ action: string }>("select action from public.audit_events where request_id = $1 order by id", [requestId]);
    expect(events.map((e) => e.action)).toEqual(["request.publish", "request.wave", "proposal.submit", "selection.create", "booking.confirm"]);
  });

  it("retrying a submit with the same key returns the same version", async () => {
    const other = await createUser(db, "second@example.test");
    const second = await publish(db, other, market);
    await tick(db);
    const invitationId = await invitationFor(db, second, venue);
    const key = uniq("retry");
    const payload = await proposalPayload(db, invitationId, venue);
    const a = await db.rpc<Record<string, any>>(venue.owner, "submit_proposal", { p_invitation_id: invitationId, p_proposal_id: null, p_payload: payload, p_idempotency_key: key });
    const b = await db.rpc<Record<string, any>>(venue.owner, "submit_proposal", { p_invitation_id: invitationId, p_proposal_id: null, p_payload: payload, p_idempotency_key: key });
    expect(b).toMatchObject({ proposal_id: a.proposal_id, version_id: a.version_id, duplicate: true });
    expect(await db.sql("select 1 from public.proposals where request_id = $1", [second])).toHaveLength(1);
  });
});
