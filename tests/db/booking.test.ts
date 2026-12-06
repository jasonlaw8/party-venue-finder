import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, createUser, createVenue, dateIn, openMarket, publish, submit, tick, uniq, type Db, type Market, type Venue } from "./helpers";

describe("selection, confirmation, cancellation and changes", () => {
  let db: Db;
  let market: Market;
  let n = 0;
  const organizer = async () => createUser(db, `org-${++n}-${uniq()}@example.test`);
  const select = (who: string, proposalId: string, versionId: string) =>
    db.rpc<{ selection_id: string }>(who, "select_proposal", {
      p_proposal_id: proposalId, p_version_id: versionId, p_accept_terms: true, p_contact_name: "Test Organizer", p_contact_phone: null,
    });
  const confirm = (who: string, selectionId: string) =>
    db.rpc<Record<string, any>>(who, "confirm_selection", {
      p_selection_id: selectionId, p_venue_reference: "REF-1", p_deposit_status: "collected_by_venue",
      p_payment_verification: "card_processor_record", p_payment_note: null,
    });
  const status = async (requestId: string) => (await db.sql<{ status: string }>("select status from public.requests where id = $1", [requestId]))[0].status;

  beforeAll(async () => {
    db = await createDb("booking");
    market = await openMarket(db);
  });
  afterAll(() => db.close());

  async function scene(place: string, venues: number, overrides: Record<string, unknown> = {}) {
    const list: Venue[] = [];
    for (let i = 0; i < venues; i++) list.push(await createVenue(db, market, { place, name: `${place} ${i}` }));
    const who = await organizer();
    const requestId = await publish(db, who, market, { place_id: market.places[place], radius_km: 2, ...overrides });
    await tick(db);
    const offers = [];
    for (const v of list) offers.push(await submit(db, requestId, v));
    return { who, requestId, venues: list, offers };
  }

  it("concurrent selections produce exactly one active winner", async () => {
    const { who, requestId, offers } = await scene("Hillsboro", 3);
    const results = await Promise.allSettled(offers.map((o) => select(who, o.proposal_id, o.version_id)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results.filter((x) => x.status === "rejected") as PromiseRejectedResult[]) {
      expect(String(r.reason)).toContain("already_selected");
    }
    expect(await db.sql("select 1 from public.selections where request_id = $1 and status = 'pending'", [requestId])).toHaveLength(1);
    expect(await db.sql("select 1 from public.proposals where request_id = $1 and status = 'selected'", [requestId])).toHaveLength(1);
  });

  it("other venues are only told, and their offers only closed, on confirmation", async () => {
    const { who, requestId, venues, offers } = await scene("Tigard", 2);
    const { selection_id } = await select(who, offers[0].proposal_id, offers[0].version_id);
    // Pending: the other offer is untouched and its venue has heard nothing.
    expect((await db.sql<{ status: string }>("select status from public.proposals where id = $1", [offers[1].proposal_id]))[0].status).toBe("submitted");
    expect(await db.sql("select 1 from public.outbox where kind = 'proposal_closed' and recipient_user_id = $1", [venues[1].owner])).toHaveLength(0);
    // An unconfirmed selection is not a booking.
    expect(await db.sql("select 1 from public.bookings where request_id = $1", [requestId])).toHaveLength(0);

    await confirm(venues[0].owner, selection_id);
    expect((await db.sql<{ status: string }>("select status from public.proposals where id = $1", [offers[1].proposal_id]))[0].status).toBe("closed");
    expect(await db.sql("select 1 from public.outbox where kind = 'proposal_closed' and recipient_user_id = $1", [venues[1].owner])).toHaveLength(1);
    // The losing venue never learns who won or at what price.
    const loser = await db.rpc<Record<string, any>>(venues[1].owner, "venue_opportunity", {
      p_invitation_id: (await db.sql<{ id: string }>("select id from public.invitations where request_id = $1 and location_id = $2", [requestId, venues[1].locationId]))[0].id,
    });
    expect(loser.offers).toHaveLength(1);
    expect(loser.booking).toBeNull();
    expect(JSON.stringify(loser)).not.toContain(venues[0].locationId);
  });

  it("a failed payment reopens the request and the organizer can pick another offer", async () => {
    const { who, requestId, venues, offers } = await scene("Sherwood", 2);
    const { selection_id } = await select(who, offers[0].proposal_id, offers[0].version_id);
    await db.rpc(venues[0].owner, "decline_selection", { p_selection_id: selection_id, p_reason_code: "payment_failed", p_note: "Card declined twice" });

    expect(await status(requestId)).toBe("open");
    expect(await db.sql("select 1 from public.bookings where request_id = $1", [requestId])).toHaveLength(0);
    const view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    expect(view.selection).toMatchObject({ status: "declined" });
    expect(view.offers.find((o: any) => o.proposal_id === offers[0].proposal_id).status).toBe("declined");
    expect(await db.sql("select 1 from public.outbox where kind = 'selection_released' and recipient_user_id = $1", [who])).toHaveLength(1);

    // Its own lock is released: the second offer can now be selected and confirmed.
    const second = await select(who, offers[1].proposal_id, offers[1].version_id);
    await confirm(venues[1].owner, second.selection_id);
    expect(await status(requestId)).toBe("booked");
    // The declined selection cannot be confirmed afterwards.
    const late = await confirm(venues[0].owner, selection_id);
    expect(late).toEqual({ error: "selection_expired" });
    expect(await db.sql("select 1 from public.bookings where request_id = $1", [requestId])).toHaveLength(1);
  });

  it("an unconfirmed selection expires; a late confirmation is queued for reconciliation, not honoured", async () => {
    const { who, requestId, venues, offers } = await scene("Gresham", 2);
    const { selection_id } = await select(who, offers[0].proposal_id, offers[0].version_id);
    await db.sql("update public.selections set confirm_by = now() - interval '1 minute' where id = $1", [selection_id]);

    // The venue tries to confirm after the deadline, before the sweep has run.
    const late = await confirm(venues[0].owner, selection_id);
    expect(late).toEqual({ error: "selection_expired" });
    expect(await status(requestId)).toBe("open");
    expect(await db.sql("select 1 from public.bookings where request_id = $1", [requestId])).toHaveLength(0);
    const items = await db.sql<{ kind: string; status: string }>("select kind, status from public.reconciliation_items where request_id = $1", [requestId]);
    expect(items).toEqual([{ kind: "late_confirmation", status: "open" }]);

    // The released offer must be reconfirmed before it can be chosen again...
    await expect(select(who, offers[0].proposal_id, offers[0].version_id)).rejects.toThrow("needs_reconfirmation");
    // ...and the organizer has meanwhile chosen and booked the other venue.
    const other = await select(who, offers[1].proposal_id, offers[1].version_id);
    const booking = await confirm(venues[1].owner, other.selection_id);
    // Another late attempt cannot displace the winner.
    expect(await confirm(venues[0].owner, selection_id)).toEqual({ error: "selection_expired" });
    const bookings = await db.sql<{ reference: string; location_id: string }>("select reference, location_id from public.bookings where request_id = $1", [requestId]);
    expect(bookings).toEqual([{ reference: booking.reference, location_id: venues[1].locationId }]);

    await db.rpc(market.admin, "admin_resolve_item", { p_item_id: (await db.sql<{ id: number }>("select id from public.reconciliation_items where request_id = $1 order by id limit 1", [requestId]))[0].id, p_note: "Venue informed." });
  });

  it("the sweep expires overdue selections and tells both sides", async () => {
    const { who, requestId, venues, offers } = await scene("Tualatin", 1);
    const { selection_id } = await select(who, offers[0].proposal_id, offers[0].version_id);
    await db.sql("update public.selections set confirm_by = now() - interval '1 minute' where id = $1", [selection_id]);
    await tick(db);
    expect(await status(requestId)).toBe("open");
    expect((await db.sql<{ status: string }>("select status from public.selections where id = $1", [selection_id]))[0].status).toBe("expired");
    const mail = await db.sql<{ recipient_user_id: string }>("select recipient_user_id from public.outbox where kind = 'selection_released' and payload ->> 'request_id' = $1", [requestId]);
    expect(mail.map((m) => m.recipient_user_id).sort()).toEqual([who, venues[0].owner].sort());
  });

  it("the organizer can withdraw a pending selection", async () => {
    const { who, requestId, offers } = await scene("Milwaukie", 1);
    const { selection_id } = await select(who, offers[0].proposal_id, offers[0].version_id);
    await db.rpc(who, "withdraw_selection", { p_selection_id: selection_id });
    expect(await status(requestId)).toBe("open");
    await select(who, offers[0].proposal_id, offers[0].version_id); // still available
  });

  it("confirming and billing are separate permissions", async () => {
    const { who, venues, offers } = await scene("Aloha", 1);
    const venue = venues[0];
    const host = await createUser(db, `host-${uniq()}@example.test`);
    const bookkeeper = await createUser(db, `books-${uniq()}@example.test`);
    const closer = await createUser(db, `closer-${uniq()}@example.test`);
    const email = async (id: string) => (await db.sql<{ email: string }>("select email from public.profiles where id = $1", [id]))[0].email;
    await db.rpc(venue.owner, "invite_member", { p_org_id: venue.orgId, p_email: await email(host), p_role: "sales", p_can_confirm: false, p_can_manage_billing: false, p_location_ids: null });
    await db.rpc(venue.owner, "invite_member", { p_org_id: venue.orgId, p_email: await email(bookkeeper), p_role: "sales", p_can_confirm: false, p_can_manage_billing: true, p_location_ids: null });
    await db.rpc(venue.owner, "invite_member", { p_org_id: venue.orgId, p_email: await email(closer), p_role: "sales", p_can_confirm: true, p_can_manage_billing: false, p_location_ids: null });
    for (const u of [host, bookkeeper, closer]) expect(await db.rpc(u, "claim_invites", {})).toBe(1);

    const home = async (u: string) => (await db.rpc<Record<string, any>>(u, "venue_home", {})).locations[0].can;
    expect(await home(host)).toMatchObject({ propose: true, manage: false, confirm: false, billing: false, access: false });
    expect(await home(bookkeeper)).toMatchObject({ confirm: false, billing: true });
    expect(await home(closer)).toMatchObject({ confirm: true, billing: false });

    const { selection_id } = await select(who, offers[0].proposal_id, offers[0].version_id);
    await expect(confirm(host, selection_id)).rejects.toThrow("confirm_permission_required");
    await expect(confirm(bookkeeper, selection_id)).rejects.toThrow("confirm_permission_required");
    // Staff cannot grant themselves access.
    await expect(db.rpc(host, "invite_member", { p_org_id: venue.orgId, p_email: "friend@example.test", p_role: "owner", p_can_confirm: true, p_can_manage_billing: true, p_location_ids: null })).rejects.toThrow("not_allowed");
    const booking = await confirm(closer, selection_id);
    expect(booking.reference).toMatch(/^PVF-/);

    // The last owner cannot be removed or demoted.
    const [ownerMembership] = await db.sql<{ id: string }>("select id from public.memberships where org_id = $1 and role = 'owner'", [venue.orgId]);
    await expect(db.rpc(venue.owner, "remove_member", { p_membership_id: ownerMembership.id })).rejects.toThrow("last_owner");
    await expect(db.rpc(venue.owner, "update_member", { p_membership_id: ownerMembership.id, p_role: "sales", p_can_confirm: false, p_can_manage_billing: false, p_location_ids: null })).rejects.toThrow("last_owner");
  });

  it("cancellation preserves terms and history, keeps refund status separate, and allows reopening", async () => {
    const { who, requestId, venues, offers } = await scene("Lake Oswego", 2);
    const { selection_id } = await select(who, offers[0].proposal_id, offers[0].version_id);
    const booking = await confirm(venues[0].owner, selection_id);

    await db.rpc(who, "cancel_booking", { p_booking_id: booking.booking_id, p_reason: "Guest of honour is unwell" });
    await db.rpc(who, "cancel_booking", { p_booking_id: booking.booking_id, p_reason: "Guest of honour is unwell" }); // replay
    let view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    expect(view.request.status).toBe("cancelled");
    expect(view.booking).toMatchObject({ status: "cancelled", cancelled_by_role: "organizer", refund_status: "venue_managed_pending" });
    expect(view.booking.terms.cancellation_terms).toContain("72 hours"); // accepted terms preserved
    // A cancelled event is excluded from active bookings.
    expect(await db.sql("select 1 from public.bookings where request_id = $1 and status = 'confirmed'", [requestId])).toHaveLength(0);
    expect(await db.sql("select 1 from public.outbox where kind = 'booking_cancelled' and recipient_user_id = $1", [venues[0].owner])).toHaveLength(1);

    // "Pending" is not "refunded" until the venue says so.
    await db.rpc(venues[0].owner, "record_refund", { p_booking_id: booking.booking_id, p_refund_status: "refund_confirmed", p_note: "Refunded to card" });
    view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    expect(view.booking.refund_status).toBe("refund_confirmed");

    // The organizer looks again: venues may respond afresh.
    await db.rpc(who, "reopen_request", { p_request_id: requestId });
    expect(await status(requestId)).toBe("open");
    const again = await submit(db, requestId, venues[1]);
    const second = await select(who, again.proposal_id, again.version_id);
    const rebooked = await confirm(venues[1].owner, second.selection_id);
    expect(rebooked.reference).not.toBe(booking.reference);
    expect(await db.sql("select status from public.bookings where request_id = $1 order by created_at", [requestId])).toEqual([{ status: "cancelled" }, { status: "confirmed" }]);
  });

  it("changes to a booking need the other side's consent and never alter the accepted terms", async () => {
    const { who, requestId, venues, offers } = await scene("Outer Southeast", 1);
    const venue = venues[0];
    const { selection_id } = await select(who, offers[0].proposal_id, offers[0].version_id);
    const booking = await confirm(venue.owner, selection_id);
    const propose = (u: string, args: Record<string, unknown>) =>
      db.rpc<string>(u, "propose_booking_change", {
        p_booking_id: booking.booking_id, p_new_headcount: null, p_new_local_date: null, p_new_start_time: null,
        p_new_end_time: null, p_new_total_cents: null, p_note: "Change", ...args,
      });

    // Organizer asks for 14 guests. Nothing changes until the venue agrees.
    const changeId = await propose(who, { p_new_headcount: 14, p_note: "Two more guests" });
    let view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    expect(view.booking).toMatchObject({ headcount: 12, change_seq: 0 });
    await expect(db.rpc(who, "respond_booking_change", { p_change_id: changeId, p_accept: true })).rejects.toThrow("own_change");
    await expect(propose(venue.owner, { p_new_total_cents: 90000 })).rejects.toThrow("change_already_pending");
    await expect(propose(who, { p_new_total_cents: 100 })).rejects.toThrow();

    await db.rpc(venue.owner, "respond_booking_change", { p_change_id: changeId, p_accept: true });
    view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    expect(view.booking).toMatchObject({ headcount: 14, change_seq: 1 });
    expect(view.booking.terms.headcount_basis).toBe(12); // the accepted offer is frozen
    expect(view.booking.changes).toHaveLength(1);

    // Venue proposes a new price and time; the organizer declines.
    const second = await propose(venue.owner, { p_new_total_cents: 75600, p_new_start_time: "19:00", p_new_end_time: "21:00", p_note: "Price for 14, later start" });
    await db.rpc(who, "respond_booking_change", { p_change_id: second, p_accept: false });
    view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    expect(view.booking).toMatchObject({ headcount: 14, total_cents: 64800, change_seq: 1 });
    expect(view.booking.changes.map((c: any) => c.status)).toEqual(["accepted", "rejected"]);

    // Outcome can only be recorded once the event has started.
    await expect(db.rpc(venue.owner, "record_outcome", { p_booking_id: booking.booking_id, p_outcome: "completed" })).rejects.toThrow("event_not_started");
    await db.sql("update public.bookings set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' where id = $1", [booking.booking_id]);
    await db.rpc(venue.owner, "record_outcome", { p_booking_id: booking.booking_id, p_outcome: "completed" });
    expect(await status(requestId)).toBe("completed");
  });

  it("withdrawing or closing a request closes its offers and stops new ones", async () => {
    const { who, requestId, venues } = await scene("Southwest Portland", 2);
    await db.rpc(who, "close_request", { p_request_id: requestId, p_outcome: "closed_elsewhere", p_reason: "Booked with a friend's restaurant" });
    expect(await status(requestId)).toBe("closed_elsewhere");
    expect(await db.sql("select distinct status from public.proposals where request_id = $1", [requestId])).toEqual([{ status: "closed" }]);
    await expect(submit(db, requestId, venues[0])).rejects.toThrow("request_not_open");
    expect(await db.sql("select 1 from public.outbox where kind = 'proposal_closed' and payload ->> 'request_id' = $1", [requestId])).toHaveLength(2);
  });

  it("a request past its deadline with no offers expires and can be extended", async () => {
    await createVenue(db, market, { place: "Inner Northeast" });
    const who = await organizer();
    const requestId = await publish(db, who, market, { place_id: market.places["Inner Northeast"], radius_km: 2, date_options: [{ local_date: dateIn(40), start_time: "18:00" }] });
    await tick(db);
    await db.sql("update public.requests set response_deadline_at = now() - interval '1 minute' where id = $1", [requestId]);
    await tick(db);
    expect(await status(requestId)).toBe("expired");
    expect(await db.sql("select 1 from public.outbox where kind = 'request_expired' and recipient_user_id = $1", [who])).toHaveLength(1);

    await db.rpc(who, "extend_request", { p_request_id: requestId, p_hours: 48 });
    expect(await status(requestId)).toBe("open");
    const [inv] = await db.sql<{ status: string }>("select status from public.invitations where request_id = $1", [requestId]);
    expect(inv.status).toBe("invited");
  });
});
