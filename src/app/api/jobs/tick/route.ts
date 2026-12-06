import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { runJobs } from "@/lib/jobs";
import { bearerMatches } from "@/lib/webhooks";

// Sending a batch of email can take a while.
export const maxDuration = 60;

/**
 * Runs due background work: matching waves, deadline sweeps and queued email.
 * Called on a schedule (Vercel Cron or the database scheduler) with
 * `Authorization: Bearer <CRON_SECRET>`. Safe to call as often as you like.
 */
export async function GET(request: NextRequest) {
  if (!bearerMatches(request.headers.get("authorization"), env.cronSecret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const summary = await runJobs({ maxEmails: 100 });
  return NextResponse.json(summary, { status: summary.ran ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}

export const POST = GET;
