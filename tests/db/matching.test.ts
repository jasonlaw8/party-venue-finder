import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, createUser, createVenue, dateIn, invitationFor, openMarket, publish, requestPayload, submit, tick, uniq, type Db, type Market } from "./helpers";

describe("matching", () => {
  let db: Db;
  let market: Market;
  let n = 0;
  const organizer = async () => createUser(db, `org-${++n}-${uniq()}@example.test`);
  const log = (requestId: string) =>
    db.sql<{ location_id: string; eligible: boolean; invited: boolean; exclusions: string[]; reasons: string[] }>(
      "select location_id, eligible, invited, exclusions, reasons from public.match_log where request_id = $1",
      [requestId],
    );
  const invited = async (requestId: string) =>
    (await db.sql<{ location_id: string }>("select location_id from public.invitations where request_id = $1", [requestId])).map((r) => r.location_id);

  beforeAll(async () => {
    db = await createDb("matching");
    market = await openMarket(db);
  });
  afterAll(() => db.close());

  // Each scenario uses its own neighbourhood and a tight radius so that the
  // venues of one scenario never leak into another.
  it("a private-room requirement excludes shared dining", async () => {
    const shared = await createVenue(db, market, { place: "Hillsboro", space: { kind: "shared_dining" } });
    const privateRoom = await createVenue(db, market, { place: "Hillsboro", space: { kind: "private_room", name: "Back room", seated_capacity: 30 } });
    const requestId = await publish(db, await organizer(), market, {
      place_id: market.places["Hillsboro"], radius_km: 3, privacy: "private_room", privacy_required: true, headcount_min: 16, headcount_max: 16,
    });
    await tick(db);

    expect(await invited(requestId)).toEqual([privateRoom.locationId]);
    const entries = await log(requestId);
    expect(entries.find((e) => e.location_id === shared.locationId)).toMatchObject({ eligible: false, invited: false, exclusions: ["not_private"] });
    expect(entries.find((e) => e.location_id === privateRoom.locationId)?.reasons).toContain("private_space");

    // As a preference rather than a must-have, shared dining is offered as an alternative.
    const soft = await publish(db, await organizer(), market, {
      place_id: market.places["Hillsboro"], radius_km: 3, privacy: "private_room", privacy_required: false, headcount_min: 16, headcount_max: 16,
    });
    await tick(db);
    expect((await invited(soft)).sort()).toEqual([shared.locationId, privateRoom.locationId].sort());
  });

  it("an unknown must-have requires the venue to verify it before its offer is accepted", async () => {
    const unknown = await createVenue(db, market, { place: "Tigard" });
    const no = await createVenue(db, market, { place: "Tigard", location: { features: { wheelchair_access: "no" } } });
    const yes = await createVenue(db, market, { place: "Tigard", location: { features: { wheelchair_access: "yes" } } });
    const who = await organizer();
    const requestId = await publish(db, who, market, {
      place_id: market.places["Tigard"], radius_km: 3, requirements: [{ key: "wheelchair_access", level: "must" }],
    });
    await tick(db);

    expect((await invited(requestId)).sort()).toEqual([unknown.locationId, yes.locationId].sort());
    const entries = await log(requestId);
    expect(entries.find((e) => e.location_id === no.locationId)?.exclusions).toEqual(["missing_wheelchair_access"]);

    const [pending] = await db.sql<{ needs_verification: string[] }>(
      "select needs_verification from public.invitations where request_id = $1 and location_id = $2", [requestId, unknown.locationId]);
    expect(pending.needs_verification).toEqual(["wheelchair_access"]);

    // Without the venue's answer the offer is refused...
    await expect(submit(db, requestId, unknown)).rejects.toThrow("requirement_unverified");
    // ...and with it, the organizer sees the must-have as confirmed.
    await submit(db, requestId, unknown, { verified_requirements: { wheelchair_access: true } });
    await submit(db, requestId, yes);
    const view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    for (const offer of view.offers) {
      expect(offer.fit.must_haves).toEqual([{ key: "wheelchair_access", confirmed: true }]);
    }
  });

  it("an open-to-either brief can receive one dinner and one activity quote", async () => {
    const restaurant = await createVenue(db, market, { place: "Sherwood", name: "Sherwood Supper Club" });
    const lanes = await createVenue(db, market, {
      place: "Sherwood", name: "Sherwood Lanes", venueType: "activity",
      space: { kind: "activity_area", name: "Lanes 1-6", offers_meal: false, offers_activity: true, seated_capacity: null, standing_capacity: 40, active_capacity: 36 },
    });
    const who = await organizer();
    const requestId = await publish(db, who, market, {
      kind: "either", occasion: "Team outing", place_id: market.places["Sherwood"], radius_km: 3, headcount_min: 24, headcount_max: 24, participants: 24,
    });
    await tick(db);
    expect((await invited(requestId)).sort()).toEqual([restaurant.locationId, lanes.locationId].sort());

    await submit(db, requestId, restaurant, {}, {
      mode: "calculated", headcount: { min: 24, max: 24, basis: 24 }, gratuity: "not_included", taxes: "included_in_prices", charges: [],
      items: [{ label: "Dinner", kind: "food", unit: "per_person", unit_cents: 4000, payer: "organizer" }],
    });
    await submit(db, requestId, lanes, {}, {
      mode: "calculated", headcount: { min: 24, max: 24, basis: 24 }, gratuity: "not_included", taxes: "included_in_prices", charges: [],
      items: [{ label: "Two hours of bowling", kind: "activity", unit: "per_person", unit_cents: 2500, payer: "organizer" }],
    });
    const view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    expect(view.offers.map((o: any) => o.location.venue_type).sort()).toEqual(["activity", "restaurant"]);

    // A meal-only brief never reaches the activity-only space.
    const mealOnly = await publish(db, await organizer(), market, { place_id: market.places["Sherwood"], radius_km: 3 });
    await tick(db);
    expect(await invited(mealOnly)).toEqual([restaurant.locationId]);
  });

  it("excludes venues whose age rules are incompatible and asks others to confirm", async () => {
    const bar = await createVenue(db, market, { place: "Milwaukie", location: { age_policy: "adults_only" } });
    const brewery = await createVenue(db, market, { place: "Milwaukie", location: { age_policy: "minors_until_evening" } });
    const family = await createVenue(db, market, { place: "Milwaukie" });
    const requestId = await publish(db, await organizer(), market, { place_id: market.places["Milwaukie"], radius_km: 3, includes_minors: true });
    await tick(db);
    expect((await invited(requestId)).sort()).toEqual([brewery.locationId, family.locationId].sort());
    expect((await log(requestId)).find((e) => e.location_id === bar.locationId)?.exclusions).toEqual(["age_restricted"]);
    const [inv] = await db.sql<{ needs_verification: string[] }>(
      "select needs_verification from public.invitations where request_id = $1 and location_id = $2", [requestId, brewery.locationId]);
    expect(inv.needs_verification).toEqual(["minors_at_event_time"]);
  });

  it("uses budget only when the cap is strict and the venue has stated a minimum", async () => {
    const pricey = await createVenue(db, market, { place: "Gresham", space: { fb_minimum_cents: 200000 } });
    const unknown = await createVenue(db, market, { place: "Gresham", space: { fb_minimum_cents: null } });
    const cheap = await createVenue(db, market, { place: "Gresham", space: { fb_minimum_cents: 30000 } });
    const brief = { place_id: market.places["Gresham"], radius_km: 3, budget_type: "total", budget_cents: 80000 };

    const strict = await publish(db, await organizer(), market, { ...brief, budget_strict: true });
    await tick(db);
    expect((await invited(strict)).sort()).toEqual([unknown.locationId, cheap.locationId].sort());
    const entries = await log(strict);
    expect(entries.find((e) => e.location_id === pricey.locationId)?.exclusions).toEqual(["minimum_over_budget"]);
    // An unknown minimum is not evidence of a fit.
    expect(entries.find((e) => e.location_id === unknown.locationId)?.reasons).not.toContain("minimum_within_budget");
    expect(entries.find((e) => e.location_id === cheap.locationId)?.reasons).toContain("minimum_within_budget");

    const flexible = await publish(db, await organizer(), market, { ...brief, budget_strict: false });
    await tick(db);
    expect(await invited(flexible)).toHaveLength(3);
  });

  it("respects capacity, notice, blackout dates and service windows", async () => {
    const day = dateIn(30);
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    const small = await createVenue(db, market, { place: "Tualatin", space: { seated_capacity: 10 } });
    const slow = await createVenue(db, market, { place: "Tualatin", location: { min_notice_hours: 24 * 45 } });
    const closed = await createVenue(db, market, { place: "Tualatin" });
    await db.sql("insert into public.blackouts (location_id, start_date, end_date, reason) values ($1, $2, $2, 'Private event')", [closed.locationId, day]);
    const lunchOnly = await createVenue(db, market, { place: "Tualatin" });
    await db.sql("insert into public.service_windows (location_id, weekday, start_time, end_time) values ($1, $2, '11:00', '14:00')", [lunchOnly.locationId, weekday]);
    const open = await createVenue(db, market, { place: "Tualatin" });
    await db.sql("insert into public.service_windows (location_id, weekday, start_time, end_time) values ($1, $2, '17:00', '22:00')", [open.locationId, weekday]);

    const brief = { place_id: market.places["Tualatin"], radius_km: 3, date_options: [{ local_date: day, start_time: "18:30" }] };
    const requestId = await publish(db, await organizer(), market, brief);
    await tick(db);
    expect(await invited(requestId)).toEqual([open.locationId]);
    const reason = async (id: string) => (await log(requestId)).find((e) => e.location_id === id)?.exclusions;
    expect(await reason(small.locationId)).toEqual(["over_capacity"]);
    expect(await reason(slow.locationId)).toEqual(["insufficient_notice"]);
    expect(await reason(closed.locationId)).toEqual(["no_feasible_date"]);
    expect(await reason(lunchOnly.locationId)).toEqual(["no_feasible_date"]);

    // With flexible dates a venue that cannot do the stated time may still propose another.
    const flexible = await publish(db, await organizer(), market, { ...brief, dates_flexible: true });
    await tick(db);
    expect((await invited(flexible)).sort()).toEqual([open.locationId, closed.locationId, lunchOnly.locationId].sort());
  });

  it("only invites live venues inside the radius, and never duplicates", async () => {
    const live = await createVenue(db, market, { place: "Lake Oswego" });
    const unverified = await createVenue(db, market, { place: "Lake Oswego", verify: false });
    const optedOut = await createVenue(db, market, { place: "Lake Oswego", optIn: false });
    const paused = await createVenue(db, market, { place: "Lake Oswego" });
    await db.rpc(market.admin, "admin_set_location_status", { p_location_id: paused.locationId, p_status: "paused", p_note: "Renovation" });
    const duplicate = await createVenue(db, market, { place: "Lake Oswego" });
    await db.rpc(market.admin, "admin_mark_duplicate", { p_location_id: duplicate.locationId, p_duplicate_of: live.locationId });
    const farAway = await createVenue(db, market, { place: "Vancouver, WA" });

    const requestId = await publish(db, await organizer(), market, { place_id: market.places["Lake Oswego"], radius_km: 2 });
    await tick(db);
    expect(await invited(requestId)).toEqual([live.locationId]);
    const seen = (await log(requestId)).map((e) => e.location_id);
    for (const v of [unverified, optedOut, paused, duplicate, farAway]) expect(seen).not.toContain(v.locationId);
  });

  it("invites five in the first wave, keeps a slot for a new venue, and tops up when venues pass", async () => {
    const venues = [];
    for (let i = 0; i < 8; i++) venues.push(await createVenue(db, market, { place: "Aloha", name: `Aloha ${i}` }));
    // Seven established venues with a good response history; one newcomer.
    const established = venues.slice(0, 7);
    const newcomer = venues[7];
    for (const v of established) {
      await db.sql("update public.locations set verified_at = now() - interval '200 days' where id = $1", [v.locationId]);
      for (let k = 0; k < 4; k++) {
        const filler = await db.sql<{ id: string }>(
          `insert into public.requests (organizer_id, kind, occasion, service_area_id, place_id, area_label, lat, lng, radius_km, time_zone,
             headcount_min, headcount_max, duration_minutes, payer, response_deadline_at, idempotency_key, status, is_test)
           select $1, 'meal', 'History', a.id, p.id, p.name, p.lat, p.lng, 5, a.time_zone, 10, 10, 120, 'organizer', now() - interval '20 days', $2, 'expired', true
           from public.area_places p join public.service_areas a on a.id = p.service_area_id where p.name = 'Aloha' returning id`,
          [market.admin, uniq("hist")]);
        await db.sql(
          "insert into public.invitations (request_id, location_id, wave, status, invited_at) values ($1, $2, 1, 'proposed', now() - interval '25 days')",
          [filler[0].id, v.locationId]);
      }
    }

    const who = await organizer();
    const requestId = await publish(db, who, market, { place_id: market.places["Aloha"], radius_km: 3 });
    await tick(db);
    const first = await invited(requestId);
    expect(first).toHaveLength(5);
    expect(first).toContain(newcomer.locationId); // exposure for the newly verified venue
    expect((await log(requestId)).filter((e) => e.eligible)).toHaveLength(8);

    // Running the dispatcher again does not invite more while five are working.
    await db.sql("select private.dispatch_wave($1)", [requestId]);
    expect(await invited(requestId)).toHaveLength(5);

    // Three venues pass: fewer than three remain plus offers, so a top-up wave goes out.
    for (const locationId of first.slice(0, 3)) {
      const v = venues.find((x) => x.locationId === locationId)!;
      await db.rpc(v.owner, "pass_invitation", { p_invitation_id: await invitationFor(db, requestId, v), p_reason: "Fully booked" });
    }
    await tick(db);
    const after = await db.sql<{ status: string; wave: number }>("select status, wave from public.invitations where request_id = $1", [requestId]);
    expect(after.filter((i) => i.status === "passed")).toHaveLength(3);
    expect(after.filter((i) => i.wave === 2)).toHaveLength(3); // the remaining three venues
    expect(after).toHaveLength(8);

    // Passes never use quota.
    expect(await db.sql("select 1 from public.usage_ledger where request_id = $1", [requestId])).toHaveLength(0);
  });

  it("tells the organizer which constraint left them with no venues", async () => {
    await createVenue(db, market, { place: "North Portland", space: { kind: "shared_dining" } });
    await createVenue(db, market, { place: "North Portland", space: { kind: "shared_dining" } });
    const who = await organizer();
    const requestId = await publish(db, who, market, {
      place_id: market.places["North Portland"], radius_km: 3, privacy: "private_room", privacy_required: true,
    });
    await tick(db);
    expect(await invited(requestId)).toHaveLength(0);

    const view = await db.rpc<Record<string, any>>(who, "organizer_request", { p_request_id: requestId });
    expect(view.matching).toMatchObject({ invited: 0, evaluated: 2, exclusions: [{ reason: "not_private", venues: 2 }] });
    expect(view.request.status).toBe("open"); // still useful: it can be broadened
    expect(await db.sql("select 1 from public.outbox where kind = 'request_no_match' and recipient_user_id = $1", [who])).toHaveLength(1);

    // Broadening (with the organizer's explicit edit) reaches those venues.
    const payload = requestPayload(market, {
      place_id: market.places["North Portland"], radius_km: 3, privacy: "private_room", privacy_required: false,
    });
    const [dates] = await db.sql<{ local_date: string; start_time: string }>(
      "select to_char(local_date, 'YYYY-MM-DD') as local_date, to_char(start_time, 'HH24:MI') as start_time from public.request_date_options where request_id = $1", [requestId]);
    const edit = await db.rpc<Record<string, any>>(who, "edit_request", {
      p_request_id: requestId, p_payload: { ...payload, date_options: [dates] }, p_expected_revision: 1,
    });
    expect(edit).toMatchObject({ material: true, revision_no: 2, changed_fields: ["setup"] });
    await tick(db);
    expect(await invited(requestId)).toHaveLength(2);
  });

  it("rejects requests in areas that are not open, and bad briefs", async () => {
    const who = await organizer();
    await db.sql("update public.service_areas set accepting_requests = false");
    await expect(publish(db, who, market)).rejects.toThrow("area_not_open");
    await db.sql("update public.service_areas set accepting_requests = true");

    await expect(publish(db, who, market, { date_options: [{ local_date: dateIn(-1), start_time: "18:00" }] })).rejects.toThrow("date_too_soon");
    await expect(publish(db, who, market, { date_options: [] })).rejects.toThrow("invalid_request");
    await expect(publish(db, who, market, { requirements: [{ key: "helicopter_pad", level: "must" }] })).rejects.toThrow("invalid_request");
    await expect(publish(db, who, market, { headcount_min: 20, headcount_max: 10 })).rejects.toThrow();
  });
});
