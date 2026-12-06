import { execFileSync } from "node:child_process";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, createUser, createVenue, invitationFor, openMarket, proposalPayload, publish, tick, uniq, type Db, type Market } from "./helpers";

describe("venue workspace: offer timing, team and settings", () => {
  let db: Db;
  let market: Market;

  beforeAll(async () => {
    db = await createDb("venue");
    market = await openMarket(db);
  });
  afterAll(() => db.close());

  it("works out offer expiry and hold times from hours, never past the event", async () => {
    const venue = await createVenue(db, market, { place: "Hillsboro" });
    const organizer = await createUser(db, `org-${uniq()}@example.test`);
    const requestId = await publish(db, organizer, market, { place_id: market.places["Hillsboro"], radius_km: 2 });
    await tick(db);
    const invitationId = await invitationFor(db, requestId, venue);

    const payload = await proposalPayload(db, invitationId, venue, {
      expires_at: undefined, valid_hours: 48, availability_status: "hold", hold_hours: 24,
    });
    delete payload.expires_at;
    const sent = await db.rpc<Record<string, any>>(venue.owner, "submit_proposal", {
      p_invitation_id: invitationId, p_proposal_id: null, p_payload: payload, p_idempotency_key: uniq("hours"),
    });
    const [version] = await db.sql<{ expires_in: number; hold_in: number }>(
      `select extract(epoch from expires_at - published_at)::int as expires_in,
              extract(epoch from hold_until - published_at)::int as hold_in
       from public.proposal_versions where id = $1`, [sent.version_id]);
    expect(Math.abs(version.expires_in - 48 * 3600)).toBeLessThan(5);
    expect(Math.abs(version.hold_in - 24 * 3600)).toBeLessThan(5);

    // A very long validity is cut back to one hour before the event starts.
    const long = await proposalPayload(db, invitationId, venue, { valid_hours: 9000, label: "Second package" });
    delete long.expires_at;
    const second = await db.rpc<Record<string, any>>(venue.owner, "submit_proposal", {
      p_invitation_id: invitationId, p_proposal_id: null, p_payload: long, p_idempotency_key: uniq("hours"),
    });
    const [capped] = await db.sql<{ gap: number }>(
      "select extract(epoch from starts_at - expires_at)::int as gap from public.proposal_versions where id = $1", [second.version_id]);
    expect(capped.gap).toBe(3600);

    // With neither an expiry time nor a number of hours the offer is refused.
    const none = await proposalPayload(db, invitationId, venue, { label: "Third package" });
    delete none.expires_at;
    await expect(db.rpc(venue.owner, "submit_proposal", {
      p_invitation_id: invitationId, p_proposal_id: null, p_payload: none, p_idempotency_key: uniq("hours"),
    })).rejects.toThrow("invalid_proposal");
  });

  it("only owners can read the team list; colleagues' details stay hidden from everyone else", async () => {
    const venue = await createVenue(db, market, { place: "Tigard" });
    const sales = await createUser(db, `sales-${uniq()}@example.test`);
    const outsider = await createUser(db, `outsider-${uniq()}@example.test`);
    const [{ email }] = await db.sql<{ email: string }>("select email from auth.users where id = $1", [sales]);

    await db.rpc(venue.owner, "invite_member", {
      p_org_id: venue.orgId, p_email: email, p_role: "sales", p_can_confirm: false, p_can_manage_billing: false, p_location_ids: null,
    });
    const before = await db.rpc<Record<string, any>>(venue.owner, "venue_team", { p_org_id: venue.orgId });
    expect(before.members).toHaveLength(1);
    expect(before.invites.map((i: any) => i.email)).toEqual([email]);

    // The colleague signs in: opening their venue list accepts the invitation.
    const home = await db.rpc<Record<string, any>>(sales, "venue_home", {});
    expect(home.joined).toBe(1);
    expect(home.locations.map((l: any) => l.id)).toEqual([venue.locationId]);
    expect(home.locations[0].can).toMatchObject({ propose: true, manage: false, confirm: false, access: false });

    const after = await db.rpc<Record<string, any>>(venue.owner, "venue_team", { p_org_id: venue.orgId });
    expect(after.invites).toHaveLength(0);
    expect(after.members.map((m: any) => m.role).sort()).toEqual(["owner", "sales"]);
    expect(after.members.find((m: any) => m.role === "sales")).toMatchObject({ email, is_me: false, can_confirm: false });

    await expect(db.rpc(sales, "venue_team", { p_org_id: venue.orgId })).rejects.toThrow("not_allowed");
    await expect(db.rpc(outsider, "venue_team", { p_org_id: venue.orgId })).rejects.toThrow("not_allowed");
    await expect(db.rpc(null, "venue_team", { p_org_id: venue.orgId })).rejects.toThrow(/permission denied/);

    // Sales staff cannot read a colleague's profile directly either.
    const profiles = await db.as(sales, (q) => q("select id from public.profiles where id = $1", [venue.owner]));
    expect(profiles).toHaveLength(0);
  });

  it("managers can change venue settings; sales staff and strangers cannot", async () => {
    const venue = await createVenue(db, market, { place: "Lake Oswego" });
    const sales = await createUser(db, `sales-${uniq()}@example.test`);
    const outsider = await createUser(db, `outsider-${uniq()}@example.test`);
    const [{ email }] = await db.sql<{ email: string }>("select email from auth.users where id = $1", [sales]);
    await db.rpc(venue.owner, "invite_member", {
      p_org_id: venue.orgId, p_email: email, p_role: "sales", p_can_confirm: false, p_can_manage_billing: false, p_location_ids: null,
    });
    await db.rpc(sales, "venue_home", {});

    const update = (who: string) =>
      db.as(who, (q) => q("update public.locations set features = $2, min_notice_hours = 72 where id = $1 returning id",
        [venue.locationId, JSON.stringify({ parking: "yes" })]));
    expect(await update(venue.owner)).toHaveLength(1);
    expect(await update(sales)).toHaveLength(0);
    expect(await update(outsider)).toHaveLength(0);

    // Status and verification are never editable from the settings page.
    await expect(db.as(venue.owner, (q) => q("update public.locations set status = 'verified' where id = $1", [venue.locationId])))
      .rejects.toThrow(/permission denied/);

    const addSpace = (who: string) =>
      db.as(who, (q) => q("insert into public.spaces (location_id, name, kind, seated_capacity) values ($1, 'Patio', 'semi_private', 20) returning id",
        [venue.locationId]));
    expect(await addSpace(venue.owner)).toHaveLength(1);
    await expect(addSpace(sales)).rejects.toThrow(/row-level security/);
    await expect(addSpace(outsider)).rejects.toThrow(/row-level security/);

    const hours = (who: string) =>
      db.as(who, (q) => q("insert into public.service_windows (location_id, weekday, start_time, end_time) values ($1, 5, '17:00', '22:00') returning id",
        [venue.locationId]));
    expect(await hours(venue.owner)).toHaveLength(1);
    await expect(hours(sales)).rejects.toThrow(/row-level security/);

    // Sales staff may save a reusable package, but only under their own name.
    const template = (who: string, author: string) =>
      db.as(who, (q) => q("insert into public.offer_templates (location_id, name, payload, created_by) values ($1, 'Dinner', '{}', $2) returning id",
        [venue.locationId, author]));
    expect(await template(sales, sales)).toHaveLength(1);
    await expect(template(sales, venue.owner)).rejects.toThrow(/row-level security/);
    await expect(template(outsider, outsider)).rejects.toThrow(/row-level security/);
  });
});

describe("seed data", () => {
  it("builds a working demo marketplace from the migrations and seed", async () => {
    const database = "pvf_test_seed";
    const env = {
      ...process.env,
      PGHOST: process.env.PGHOST ?? "127.0.0.1",
      PGPORT: process.env.PGPORT ?? "5432",
      PGUSER: process.env.PGUSER ?? "postgres",
      PGPASSWORD: process.env.PGPASSWORD ?? "postgres",
      SEED: "1",
    };
    execFileSync(path.resolve(import.meta.dirname, "reset.sh"), [database], { env, stdio: ["ignore", "ignore", "pipe"] });
    const pool = new pg.Pool({ host: env.PGHOST, port: Number(env.PGPORT), user: env.PGUSER, password: env.PGPASSWORD, database });
    try {
      const one = async (text: string) => (await pool.query(text)).rows[0].n as number;
      expect(await one("select count(*)::int as n from public.locations where status = 'verified' and opted_in")).toBe(3);
      expect(await one("select count(*)::int as n from public.platform_admins")).toBe(1);
      expect(await one("select count(*)::int as n from public.requests where status = 'open'")).toBe(1);
      expect(await one("select count(*)::int as n from public.invitations")).toBeGreaterThan(0);
      expect(await one("select count(*)::int as n from public.service_areas where accepting_requests")).toBe(1);
      // The local job secret in .env.example unlocks the job runner.
      const tick = await pool.query("select public.job_tick('local-dev-job-secret-not-for-production') as result");
      expect(tick.rows[0].result).toBeTruthy();
    } finally {
      await pool.end();
    }
  });
});
