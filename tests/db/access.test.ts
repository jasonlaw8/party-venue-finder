import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, createUser, createVenue, invitationFor, openMarket, publish, submit, tick, uniq, type Db, type Market, type Venue } from "./helpers";

/** Row-level security and permission boundaries (HANDOFF section 7). */
describe("access boundaries", () => {
  let db: Db;
  let market: Market;
  let venueA: Venue;
  let venueB: Venue;
  let organizerA: string;
  let organizerB: string;
  let requestA: string;
  let requestB: string;
  let offerA: { proposal_id: string; version_id: string };
  let offerB: { proposal_id: string; version_id: string };

  const count = async (userId: string | null, table: string, where = "true", params: unknown[] = []) =>
    (await db.as(userId, (q) => q<{ n: number }>(`select count(*)::int as n from ${table} where ${where}`, params)))[0].n;

  beforeAll(async () => {
    db = await createDb("access");
    market = await openMarket(db);
    venueA = await createVenue(db, market, { place: "Beaverton", name: "Alder House" });
    venueB = await createVenue(db, market, { place: "Beaverton", name: "Birch Hall" });
    organizerA = await createUser(db, "anna@example.test");
    organizerB = await createUser(db, "ben@example.test");
    requestA = await publish(db, organizerA, market, { occasion: "Anna's rehearsal dinner", dietary_notes: "One guest has a nut allergy." });
    requestB = await publish(db, organizerB, market, { occasion: "Ben's birthday" });
    await tick(db);
    offerA = await submit(db, requestA, venueA);
    offerB = await submit(db, requestA, venueB);
    await db.rpc(venueA.owner, "send_message", { p_request_id: requestA, p_location_id: venueA.locationId, p_message_id: crypto.randomUUID(), p_body: "Alder House question: any allergies?" });
    await db.rpc(venueB.owner, "send_message", { p_request_id: requestA, p_location_id: venueB.locationId, p_message_id: crypto.randomUUID(), p_body: "Birch Hall can do Friday." });
    await db.sql(
      "insert into public.attachments (location_id, proposal_id, storage_path, file_name, mime_type, size_bytes, created_by) values ($1, $2, $3, 'menu.pdf', 'application/pdf', 1000, $4), ($5, $6, $7, 'menu.pdf', 'application/pdf', 1000, $8)",
      [venueA.locationId, offerA.proposal_id, `${venueA.locationId}/menu.pdf`, venueA.owner, venueB.locationId, offerB.proposal_id, `${venueB.locationId}/menu.pdf`, venueB.owner],
    );
    await db.sql("insert into storage.objects (bucket_id, name) values ('attachments', $1), ('attachments', $2)", [`${venueA.locationId}/menu.pdf`, `${venueB.locationId}/menu.pdf`]);
  });
  afterAll(() => db.close());

  it("two unrelated venues cannot see each other's terms, files or messages", async () => {
    // Venue A sees only its own offer, versions, price lines, thread, messages and files.
    expect(await count(venueA.owner, "public.proposals")).toBe(1);
    expect(await count(venueA.owner, "public.proposals", "location_id = $1", [venueB.locationId])).toBe(0);
    expect(await count(venueA.owner, "public.proposal_versions")).toBe(1);
    expect(await count(venueA.owner, "public.proposal_versions", "id = $1", [offerB.version_id])).toBe(0);
    expect(await count(venueA.owner, "public.proposal_price_lines", "version_id = $1", [offerB.version_id])).toBe(0);
    expect(await count(venueA.owner, "public.threads")).toBe(1);
    expect(await count(venueA.owner, "public.messages", "body like 'Birch%'")).toBe(0);
    expect(await count(venueA.owner, "public.messages")).toBe(1);
    expect(await count(venueA.owner, "public.attachments")).toBe(1);
    expect(await count(venueA.owner, "storage.objects")).toBe(1);
    expect(await count(venueA.owner, "public.invitations", "location_id = $1", [venueB.locationId])).toBe(0);
    expect(await count(venueA.owner, "public.locations")).toBe(1);
    expect(await count(venueA.owner, "public.spaces")).toBe(1);
    expect(await count(venueA.owner, "public.usage_ledger", "location_id = $1", [venueB.locationId])).toBe(0);

    // The read models agree: nothing about venue B anywhere in venue A's view.
    const view = await db.rpc<Record<string, any>>(venueA.owner, "venue_opportunity", { p_invitation_id: await invitationFor(db, requestA, venueA) });
    const text = JSON.stringify(view);
    expect(text).not.toContain("Birch Hall");
    expect(text).not.toContain(venueB.locationId);
    expect(view.slots).toEqual({ max: 3, taken: 2, mine: true }); // it learns only how many slots are taken

    // And it cannot open venue B's invitation, write to its thread or files.
    await expect(db.rpc(venueA.owner, "venue_opportunity", { p_invitation_id: await invitationFor(db, requestA, venueB) })).rejects.toThrow("not_found");
    await expect(db.rpc(venueA.owner, "send_message", { p_request_id: requestA, p_location_id: venueB.locationId, p_message_id: crypto.randomUUID(), p_body: "hi" })).rejects.toThrow("not_found");
    await expect(db.rpc(venueA.owner, "withdraw_proposal", { p_proposal_id: offerB.proposal_id, p_reason: "x" })).rejects.toThrow("not_found");
    await expect(db.as(venueA.owner, (q) => q("insert into storage.objects (bucket_id, name) values ('attachments', $1)", [`${venueB.locationId}/evil.pdf`]))).rejects.toThrow(/row-level security/);
    await expect(db.as(venueA.owner, (q) => q("insert into public.spaces (location_id, name, kind) values ($1, 'x', 'shared_dining')", [venueB.locationId]))).rejects.toThrow(/row-level security/);
  });

  it("venues never read organizer records directly, only the anonymous brief", async () => {
    expect(await count(venueA.owner, "public.requests")).toBe(0);
    expect(await count(venueA.owner, "public.request_date_options")).toBe(0);
    expect(await count(venueA.owner, "public.request_revisions")).toBe(0);
    expect(await count(venueA.owner, "public.profiles", "id = $1", [organizerA])).toBe(0);
    expect(await count(venueA.owner, "public.selections")).toBe(0);
    const view = await db.rpc<Record<string, any>>(venueA.owner, "venue_opportunity", { p_invitation_id: await invitationFor(db, requestA, venueA) });
    expect(view.brief.dietary_notes).toBe("One guest has a nut allergy."); // released to invited venues
    expect(JSON.stringify(view)).not.toContain("anna@example.test");
    // A venue that was not invited gets nothing at all.
    const outsider = await createVenue(db, market, { place: "Vancouver, WA" });
    expect((await db.rpc<unknown[]>(outsider.owner, "venue_inbox", { p_location_id: outsider.locationId }))).toEqual([]);
    await expect(db.rpc(outsider.owner, "venue_inbox", { p_location_id: venueA.locationId })).rejects.toThrow("not_allowed");
  });

  it("organizer A cannot see organizer B's request", async () => {
    expect(await count(organizerA, "public.requests")).toBe(1);
    expect(await count(organizerA, "public.requests", "id = $1", [requestB])).toBe(0);
    expect(await count(organizerB, "public.proposals")).toBe(0);
    expect(await count(organizerB, "public.messages")).toBe(0);
    await expect(db.rpc(organizerB, "organizer_request", { p_request_id: requestA })).rejects.toThrow("not_found");
    await expect(db.rpc(organizerB, "close_request", { p_request_id: requestA, p_outcome: "withdrawn", p_reason: null })).rejects.toThrow("not_found");
    await expect(db.rpc(organizerB, "select_proposal", { p_proposal_id: offerA.proposal_id, p_version_id: offerA.version_id, p_accept_terms: true, p_contact_name: "Ben", p_contact_phone: null })).rejects.toThrow("not_found");
    await expect(db.rpc(organizerB, "create_share", { p_request_id: requestA, p_label: null, p_days: 7 })).rejects.toThrow("not_found");
    // Organizers see venue offers on their own request, including files.
    expect(await count(organizerA, "public.proposals")).toBe(2);
    expect(await count(organizerA, "public.attachments")).toBe(2);
    expect(await count(organizerA, "storage.objects")).toBe(2);
    expect(await count(organizerA, "public.invitations")).toBe(0); // but not who else was invited
    expect(await count(organizerA, "public.match_log")).toBe(0);
  });

  it("anonymous visitors can read only reference data and the public functions", async () => {
    expect(await count(null, "public.service_areas")).toBe(1);
    expect(await count(null, "public.area_places")).toBeGreaterThan(5);
    for (const table of ["requests", "proposals", "profiles", "locations", "bookings", "outbox", "shares", "platform_settings"]) {
      await expect(count(null, `public.${table}`)).rejects.toThrow(/permission denied/);
    }
    await expect(db.rpc(null, "organizer_requests", {})).rejects.toThrow(/permission denied/);
    await expect(db.rpc(null, "publish_request", { p_payload: {}, p_idempotency_key: "anonymous-key" })).rejects.toThrow(/permission denied/);
    await expect(db.as(null, (q) => q("select private.tick()"))).rejects.toThrow(/permission denied/);
    const config = await db.rpc<Record<string, any>>(null, "public_config", {});
    expect(config.areas[0]).toMatchObject({ slug: "portland", accepting_requests: true });
    await db.rpc(null, "join_waitlist", { p_email: "Curious@Example.test", p_area_slug: "portland" });
    await db.rpc(null, "join_waitlist", { p_email: "curious@example.test", p_area_slug: "portland" });
    expect(await db.sql("select email from public.waitlist")).toEqual([{ email: "curious@example.test" }]);
  });

  it("signed-in users cannot write tables directly or run internal functions", async () => {
    await expect(db.as(organizerA, (q) => q("update public.requests set status = 'booked' where id = $1", [requestA]))).rejects.toThrow(/permission denied/);
    await expect(db.as(venueA.owner, (q) => q("update public.proposals set status = 'booked'"))).rejects.toThrow(/permission denied/);
    await expect(db.as(venueA.owner, (q) => q("update public.locations set status = 'verified', duplicate_of = null where id = $1", [venueA.locationId]))).rejects.toThrow(/permission denied/);
    await expect(db.as(venueA.owner, (q) => q("insert into public.platform_admins (user_id) values ($1)", [venueA.owner]))).rejects.toThrow(/permission denied/);
    await expect(db.as(venueA.owner, (q) => q("select private.dispatch_wave($1)", [requestA]))).rejects.toThrow(/permission denied/);
    await expect(db.as(venueA.owner, (q) => q("select * from private.app_secrets"))).rejects.toThrow(/permission denied/);
    await expect(db.as(organizerA, (q) => q("select token_hash from public.shares"))).rejects.toThrow(/permission denied/);
    // Venue settings may be edited directly, but only whitelisted columns.
    await db.as(venueA.owner, (q) => q("update public.locations set description = 'Wood-fired kitchen' where id = $1", [venueA.locationId]));
    expect(await db.as(venueA.owner, (q) => q("update public.locations set description = 'hacked' where id = $1 returning id", [venueB.locationId]))).toEqual([]);
    // Non-admins cannot use admin tools.
    await expect(db.rpc(venueA.owner, "admin_dashboard", {})).rejects.toThrow("not_allowed");
    await expect(db.rpc(organizerA, "admin_set_location_status", { p_location_id: venueA.locationId, p_status: "suspended", p_note: null })).rejects.toThrow("not_allowed");
    await expect(db.rpc(organizerA, "admin_request_history", { p_request_id: requestA })).rejects.toThrow("not_allowed");
  });

  it("a share link is read-only, hides private details, and stops working when revoked", async () => {
    const share = await db.rpc<{ share_id: string; token: string }>(organizerA, "create_share", { p_request_id: requestA, p_label: "For my co-host", p_days: 7 });
    expect(share.token.length).toBeGreaterThanOrEqual(40);
    // Only the hash is stored.
    expect(await db.sql("select 1 from public.shares where token_hash = $1", [share.token])).toHaveLength(0);

    const shortlist = await db.rpc<Record<string, any>>(null, "shared_shortlist", { p_token: share.token });
    expect(shortlist.request.occasion).toBe("Anna's rehearsal dinner");
    expect(shortlist.offers).toHaveLength(2);
    const text = JSON.stringify(shortlist);
    expect(text).not.toContain("nut allergy"); // dietary details stay private
    expect(text).not.toContain("anna@example.test");
    expect(text).not.toContain("handoff_url");
    expect(text).not.toContain("Alder House question"); // no messages

    expect(await db.rpc(null, "shared_shortlist", { p_token: "x".repeat(43) })).toBeNull();
    await expect(db.rpc(organizerB, "revoke_share", { p_share_id: share.share_id })).rejects.toThrow("not_found");
    await db.rpc(organizerA, "revoke_share", { p_share_id: share.share_id });
    expect(await db.rpc(null, "shared_shortlist", { p_token: share.token })).toBeNull();

    const expiring = await db.rpc<{ share_id: string; token: string }>(organizerA, "create_share", { p_request_id: requestA, p_label: null, p_days: 1 });
    await db.sql("update public.shares set expires_at = now() - interval '1 second' where id = $1", [expiring.share_id]);
    expect(await db.rpc(null, "shared_shortlist", { p_token: expiring.token })).toBeNull();
  });

  it("the organizer's contact details reach only the venue they select", async () => {
    const { selection_id } = await db.rpc<{ selection_id: string }>(organizerA, "select_proposal", {
      p_proposal_id: offerA.proposal_id, p_version_id: offerA.version_id, p_accept_terms: true, p_contact_name: "Anna Kim", p_contact_phone: "503-555-0142",
    });
    const chosen = await db.rpc<Record<string, any>>(venueA.owner, "venue_opportunity", { p_invitation_id: await invitationFor(db, requestA, venueA) });
    expect(chosen.selection).toMatchObject({ contact_name: "Anna Kim", contact_email: "anna@example.test", contact_phone: "503-555-0142" });
    const other = await db.rpc<Record<string, any>>(venueB.owner, "venue_opportunity", { p_invitation_id: await invitationFor(db, requestA, venueB) });
    expect(other.selection).toBeNull();
    expect(JSON.stringify(other)).not.toContain("Anna Kim");
    expect(await count(venueB.owner, "public.selections")).toBe(0);
    expect(await count(venueA.owner, "public.selections")).toBe(1);
    // Venue B cannot confirm venue A's selection.
    await expect(db.rpc(venueB.owner, "confirm_selection", { p_selection_id: selection_id, p_venue_reference: null, p_deposit_status: "waived", p_payment_verification: null, p_payment_note: null })).rejects.toThrow("not_found");
  });

  it("support access to a request's history is itself audited", async () => {
    const history = await db.rpc<Record<string, any>>(market.admin, "admin_request_history", { p_request_id: requestA });
    expect(history.events.length).toBeGreaterThan(3);
    expect(history.matching.length).toBeGreaterThan(0);
    expect(JSON.stringify(history.request)).not.toContain("nut allergy");
    const audit = await db.sql("select actor_id from public.audit_events where action = 'support.view_history' and request_id = $1", [requestA]);
    expect(audit).toEqual([{ actor_id: market.admin }]);
  });

  it("the job runner functions need the job secret", async () => {
    await db.sql("insert into private.app_secrets (name, secret_hash) values ('job_runner', private.sha256_hex($1))", ["a-long-random-job-secret-for-tests"]);
    await expect(db.rpc(null, "job_tick", { p_secret: "wrong-secret-wrong-secret-wrong" })).rejects.toThrow("not_allowed");
    await expect(db.rpc(organizerA, "outbox_claim", { p_secret: "", p_limit: 5 })).rejects.toThrow("not_allowed");
    const result = await db.rpc<Record<string, any>>(null, "job_tick", { p_secret: "a-long-random-job-secret-for-tests" });
    expect(result).toHaveProperty("jobs");
    void uniq;
  });
});
