import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, createUser, createVenue, openMarket, publish, type Db, type Market } from "./helpers";

/** Deleting a person's data on request (privacy notice; docs/OPERATIONS.md). */
describe("account erasure", () => {
  let db: Db;
  let market: Market;

  beforeAll(async () => {
    db = await createDb("erasure");
    market = await openMarket(db);
  });
  afterAll(() => db.close());

  const erase = (as: string | null, email: string) => db.rpc<{ user_id: string; requests: number }>(as, "admin_erase_user", { p_email: email });

  it("only admins can erase, and never another admin", async () => {
    const someone = await createUser(db, "nosy@example.test");
    await createUser(db, "target@example.test");
    await expect(erase(someone, "target@example.test")).rejects.toThrow(/not_allowed/);
    await expect(erase(null, "target@example.test")).rejects.toThrow();
    await expect(erase(market.admin, "nobody@example.test")).rejects.toThrow(/not_found/);
    const [{ email }] = await db.sql<{ email: string }>("select email from auth.users where id = $1", [market.admin]);
    await expect(erase(market.admin, email)).rejects.toThrow(/erase_admin/);
  });

  it("refuses while the organizer has a live request, then removes their personal details", async () => {
    const organizer = await createUser(db, "Olive.Leaving@Example.test".toLowerCase());
    await db.sql("update public.profiles set full_name = 'Olive Leaving', phone = '503-555-0100' where id = $1", [organizer]);
    const requestId = await publish(db, organizer, market, { notes: "Call me Olive", dietary_notes: "One vegan" });
    await db.sql("insert into public.waitlist (email, area_slug) values ('olive.leaving@example.test', 'portland')");

    await expect(erase(market.admin, "olive.leaving@example.test")).rejects.toThrow(/erase_active_events/);

    await db.rpc(organizer, "close_request", { p_request_id: requestId, p_outcome: "withdrawn", p_reason: "Plans changed" });
    const result = await erase(market.admin, " Olive.Leaving@example.test ");
    expect(result.user_id).toBe(organizer);
    expect(result.requests).toBe(1);

    const [user] = await db.sql<Record<string, any>>("select email, banned_until > now() + interval '100 years' as banned, raw_user_meta_data from auth.users where id = $1", [organizer]);
    expect(user.email).toBe(`erased-${organizer}@erased.invalid`);
    expect(user.banned).toBe(true);
    expect(await db.sql("select email, full_name, phone from public.profiles where id = $1", [organizer])).toEqual([
      { email: `erased-${organizer}@erased.invalid`, full_name: null, phone: null },
    ]);
    expect(await db.sql("select notes, dietary_notes, status from public.requests where id = $1", [requestId])).toEqual([
      { notes: null, dietary_notes: null, status: "withdrawn" },
    ]);
    expect(await db.sql("select 1 from public.waitlist where email = 'olive.leaving@example.test'")).toEqual([]);
    // Nothing is still addressed to the old email, and nothing more will be sent.
    expect(
      await db.sql("select 1 from public.outbox where recipient_email = 'olive.leaving@example.test' or (recipient_user_id = $1 and status in ('pending', 'failed'))", [organizer]),
    ).toEqual([]);
    const [audit] = await db.sql<Record<string, any>>("select actor_id, data from public.audit_events where action = 'user.erased' and entity_id = $1", [organizer]);
    expect(audit.actor_id).toBe(market.admin);
    expect(JSON.stringify(audit.data)).not.toContain("olive");
  });

  it("a venue's only owner can be erased when nothing is in progress, and the venue stops receiving requests", async () => {
    const venue = await createVenue(db, market, { place: "Beaverton", name: "Closing Cafe" });
    const [{ email }] = await db.sql<{ email: string }>("select email from auth.users where id = $1", [venue.owner]);

    // With a colleague on the team, ownership has to be handed over first.
    const colleague = await createUser(db, "colleague@example.test");
    await db.sql("insert into public.memberships (org_id, user_id, role) values ($1, $2, 'manager')", [venue.orgId, colleague]);
    await expect(erase(market.admin, email)).rejects.toThrow(/erase_sole_owner/);
    await db.sql("delete from public.memberships where user_id = $1", [colleague]);

    await erase(market.admin, email);
    expect(await db.sql("select status from public.organizations where id = $1", [venue.orgId])).toEqual([{ status: "suspended" }]);
    expect(await db.sql("select 1 from public.memberships where user_id = $1", [venue.owner])).toEqual([]);
    expect(await db.sql("select private.location_is_live(l) as live from public.locations l where l.id = $1", [venue.locationId])).toEqual([{ live: false }]);
  });
});
