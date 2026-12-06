import { NextResponse } from "next/server";
import { createAnonClient } from "@/lib/supabase/server";

/**
 * A simple "is the site up?" check for uptime monitors. It confirms the web
 * app can reach the database. It reveals no data and needs no sign-in.
 */
export async function GET() {
  const started = Date.now();
  let database = false;
  try {
    const { error } = await createAnonClient().rpc("public_config");
    database = !error;
  } catch {
    database = false;
  }
  return NextResponse.json(
    { ok: database, database: database ? "up" : "down", response_ms: Date.now() - started },
    { status: database ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
