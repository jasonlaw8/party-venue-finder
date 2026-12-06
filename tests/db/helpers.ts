import { execFileSync } from "node:child_process";
import path from "node:path";
import pg from "pg";
import { calculateQuote, type QuoteInput } from "../../src/lib/quote/engine";

/**
 * Database test helpers. Each test file gets its own freshly migrated
 * database on a plain PostgreSQL server (see tests/db/reset.sh).
 */

const host = process.env.PGHOST ?? "127.0.0.1";
const port = Number(process.env.PGPORT ?? 5432);
const user = process.env.PGUSER ?? "postgres";
const password = process.env.PGPASSWORD ?? "postgres";

pg.types.setTypeParser(20, (v) => Number(v)); // bigint -> number (cents fit easily)

export type Db = {
  pool: pg.Pool;
  /** Run SQL as the database owner (bypasses row-level security). */
  sql: <T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params?: unknown[]) => Promise<T[]>;
  /** Run a callback as a signed-in user, inside one transaction. */
  as: <T>(userId: string | null, fn: (q: Query) => Promise<T>) => Promise<T>;
  /** Call an RPC as a signed-in user and return its result. */
  rpc: <T = unknown>(userId: string | null, fn: string, args: Record<string, unknown>) => Promise<T>;
  close: () => Promise<void>;
};

export type Query = <T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params?: unknown[]) => Promise<T[]>;

export async function createDb(name: string): Promise<Db> {
  const database = `pvf_test_${name}`;
  execFileSync(path.resolve(import.meta.dirname, "reset.sh"), [database], {
    env: { ...process.env, PGHOST: host, PGPORT: String(port), PGUSER: user, PGPASSWORD: password },
    stdio: ["ignore", "ignore", "pipe"],
  });
  const pool = new pg.Pool({ host, port, user, password, database, max: 10 });

  const sql: Db["sql"] = async (text, params) => (await pool.query(text, params as unknown[])).rows;

  const as: Db["as"] = async (userId, fn) => {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query(`set local role ${userId ? "authenticated" : "anon"}`);
      await client.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify(userId ? { sub: userId, role: "authenticated" } : { role: "anon" }),
      ]);
      const result = await fn(async (text, params) => (await client.query(text, params as unknown[])).rows);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  };

  const rpc: Db["rpc"] = (userId, fn, args) =>
    as(userId, async (q) => {
      const names = Object.keys(args);
      const list = names.map((n, i) => `${n} => $${i + 1}`).join(", ");
      const values = names.map((n) => {
        const v = args[n];
        return v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) ? JSON.stringify(v) : v;
      });
      const rows = await q<{ result: unknown }>(`select public.${fn}(${list}) as result`, values);
      return rows[0]?.result as never;
    });

  return { pool, sql, as, rpc, close: () => pool.end() };
}

let counter = 0;
export function uniq(prefix = "k"): string {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function createUser(db: Db, email: string, verified = true): Promise<string> {
  const rows = await db.sql<{ id: string }>(
    "insert into auth.users (email, email_confirmed_at) values ($1, $2) returning id",
    [email, verified ? new Date() : null],
  );
  return rows[0].id;
}

/** A local date `days` from today, as YYYY-MM-DD. */
export function dateIn(days: number): string {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

export type Market = {
  admin: string;
  areaId: string;
  places: Record<string, string>;
};

/** An admin, and Portland switched on for requests. */
export async function openMarket(db: Db): Promise<Market> {
  const admin = await createUser(db, `admin-${uniq()}@example.test`);
  await db.sql("insert into public.platform_admins (user_id) values ($1)", [admin]);
  const [area] = await db.sql<{ id: string }>(
    "update public.service_areas set accepting_requests = true where slug = 'portland' returning id",
  );
  const places = await db.sql<{ id: string; name: string }>("select id, name from public.area_places");
  return { admin, areaId: area.id, places: Object.fromEntries(places.map((p) => [p.name, p.id])) };
}

export type Venue = { owner: string; orgId: string; locationId: string; spaceId: string };

export type VenueOptions = {
  name?: string;
  place?: string;
  venueType?: string;
  space?: Record<string, unknown>;
  location?: Record<string, unknown>;
  verify?: boolean;
  optIn?: boolean;
};

/** A verified, opted-in venue with one space, created through the real commands. */
export async function createVenue(db: Db, market: Market, options: VenueOptions = {}): Promise<Venue> {
  const name = options.name ?? `Venue ${uniq()}`;
  const owner = await createUser(db, `owner-${uniq()}@example.test`);
  const created = await db.rpc<{ org_id: string; location_id: string }>(owner, "create_venue", {
    p_payload: {
      name,
      venue_type: options.venueType ?? "restaurant",
      place_id: market.places[options.place ?? "Beaverton"],
      role_at_venue: "General manager",
      evidence: "Listed as GM on the venue website.",
      phone: "503-555-0100",
    },
  });
  if (options.verify !== false) {
    const [claim] = await db.sql<{ id: string }>("select id from public.venue_claims where location_id = $1", [created.location_id]);
    await db.rpc(market.admin, "admin_review_claim", { p_claim_id: claim.id, p_approve: true, p_note: null });
  }
  const loc: Record<string, unknown> = { opted_in: options.optIn !== false, min_notice_hours: 24, ...(options.location ?? {}) };
  const sets = Object.keys(loc).map((k, i) => `${k} = $${i + 2}`);
  await db.sql(`update public.locations set ${sets.join(", ")} where id = $1`, [
    created.location_id,
    ...Object.values(loc).map((v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v)),
  ]);

  const space: Record<string, unknown> = {
    location_id: created.location_id,
    name: "Main dining room",
    kind: "shared_dining",
    seated_capacity: 60,
    standing_capacity: 80,
    offers_meal: true,
    offers_activity: false,
    ...(options.space ?? {}),
  };
  const cols = Object.keys(space);
  const [row] = await db.as(owner, (q) =>
    q<{ id: string }>(
      `insert into public.spaces (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
      Object.values(space).map((v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v)),
    ),
  );
  return { owner, orgId: created.org_id, locationId: created.location_id, spaceId: row.id };
}

export function requestPayload(market: Market, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: "meal",
    occasion: "Graduation dinner",
    place_id: market.places["Beaverton"],
    radius_km: 20,
    headcount_min: 12,
    headcount_max: 12,
    includes_minors: false,
    duration_minutes: 120,
    dates_flexible: false,
    budget_type: "per_person",
    budget_cents: 6000,
    budget_strict: false,
    payer: "organizer",
    seating: "one_table",
    privacy: "shared_ok",
    privacy_required: false,
    service_style: "family_style",
    separate_checks: false,
    requirements: [],
    notes: "Celebrating a graduation.",
    date_options: [{ local_date: dateIn(21), start_time: "18:30" }],
    ...overrides,
  };
}

export async function publish(db: Db, organizer: string, market: Market, overrides: Record<string, unknown> = {}): Promise<string> {
  const result = await db.rpc<{ request_id: string }>(organizer, "publish_request", {
    p_payload: requestPayload(market, overrides),
    p_idempotency_key: uniq("draft"),
  });
  return result.request_id;
}

/** Run the job runner the way pg_cron does. */
export async function tick(db: Db): Promise<void> {
  await db.sql("select private.tick()");
}

export const dinnerQuote: QuoteInput = {
  mode: "calculated",
  headcount: { min: 12, max: 12, basis: 12 },
  items: [{ label: "Family-style dinner", kind: "food", unit: "per_person", unit_cents: 4500, payer: "organizer" }],
  charges: [{ label: "Service charge (20%)", kind: "service_charge", base: "food", rate_bps: 2000 }],
  gratuity: "not_included",
  taxes: "included_in_prices",
  deposit: { cents: 10000, credited: true },
};

/** A proposal payload exactly as the web app builds it. */
export async function proposalPayload(
  db: Db,
  invitationId: string,
  venue: Venue,
  overrides: Record<string, unknown> = {},
  quoteInput: QuoteInput = dinnerQuote,
): Promise<Record<string, unknown>> {
  const [inv] = await db.sql<{ request_id: string }>("select request_id from public.invitations where id = $1", [invitationId]);
  const [option] = await db.sql<{ id: string }>(
    "select id from public.request_date_options where request_id = $1 and removed_at is null order by starts_at limit 1",
    [inv.request_id],
  );
  const quote = calculateQuote(quoteInput);
  return {
    label: "Dinner in the main room",
    space_id: venue.spaceId,
    date_option_id: option.id,
    end_time: "20:30",
    headcount_min: quoteInput.headcount.min,
    headcount_max: quoteInput.headcount.max,
    headcount_basis: quoteInput.headcount.basis,
    price_type: quote.price_type,
    quote_input: quoteInput,
    quote,
    total_cents: quote.total_cents,
    due_now_cents: quote.due_now_cents,
    payer: "organizer",
    seating: "One long table for 12",
    cancellation_terms: "Free cancellation up to 72 hours before. After that the deposit is kept.",
    availability_status: "confirmed",
    expires_at: new Date(Date.now() + 5 * 86400000).toISOString(),
    verified_requirements: {},
    links: [],
    ...overrides,
  };
}

export async function invitationFor(db: Db, requestId: string, venue: Venue): Promise<string> {
  const rows = await db.sql<{ id: string }>("select id from public.invitations where request_id = $1 and location_id = $2", [
    requestId,
    venue.locationId,
  ]);
  if (!rows[0]) throw new Error("venue was not invited");
  return rows[0].id;
}

export async function submit(
  db: Db,
  requestId: string,
  venue: Venue,
  overrides: Record<string, unknown> = {},
  quoteInput: QuoteInput = dinnerQuote,
): Promise<{ proposal_id: string; version_id: string; version_no: number; duplicate: boolean }> {
  const invitationId = await invitationFor(db, requestId, venue);
  return db.rpc(venue.owner, "submit_proposal", {
    p_invitation_id: invitationId,
    p_proposal_id: null,
    p_payload: await proposalPayload(db, invitationId, venue, overrides, quoteInput),
    p_idempotency_key: uniq("offer"),
  });
}
