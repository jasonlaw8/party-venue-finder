import "server-only";
import { after } from "next/server";
import { env } from "@/lib/env";
import { createAnonClient } from "@/lib/supabase/server";
import { renderEmail } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/send";

/**
 * The web side of the job runner. The database does the real work (matching
 * waves, expiry sweeps); this asks it to run and then delivers queued email.
 *
 * It authenticates with JOB_SECRET, which only unlocks the job functions.
 */

type OutboxRow = { id: number; kind: string; recipient_email: string; payload: Record<string, unknown>; dedupe_key: string; attempts: number };

export type JobRunSummary = {
  ran: boolean;
  reason?: string;
  tick?: unknown;
  email: { sent: number; failed: number };
};

export async function runJobs(options: { maxEmails?: number } = {}): Promise<JobRunSummary> {
  const secret = env.jobSecret;
  const summary: JobRunSummary = { ran: false, email: { sent: 0, failed: 0 } };
  if (!secret) {
    summary.reason = "JOB_SECRET is not set";
    return summary;
  }
  const supabase = createAnonClient();

  const tick = await supabase.rpc("job_tick", { p_secret: secret });
  if (tick.error) {
    summary.reason = `job_tick failed: ${tick.error.message}`;
    console.error("[jobs] job_tick failed", tick.error.message);
    return summary;
  }
  summary.ran = true;
  summary.tick = tick.data;

  const maxEmails = options.maxEmails ?? 40;
  let handled = 0;
  while (handled < maxEmails) {
    const claimed = await supabase.rpc("outbox_claim", { p_secret: secret, p_limit: Math.min(10, maxEmails - handled) });
    if (claimed.error) {
      console.error("[jobs] outbox_claim failed", claimed.error.message);
      break;
    }
    const rows = (claimed.data ?? []) as OutboxRow[];
    if (rows.length === 0) break;

    for (const row of rows) {
      handled += 1;
      let result: Awaited<ReturnType<typeof sendEmail>>;
      try {
        const content = renderEmail(row.kind, row.payload, env.siteUrl);
        result = await sendEmail({ ...content, to: row.recipient_email, idempotencyKey: `outbox-${row.id}-${row.dedupe_key}` });
      } catch (error) {
        result = { ok: false, provider: env.email.provider, error: error instanceof Error ? error.message : String(error) };
      }
      const done = await supabase.rpc("outbox_complete", {
        p_secret: secret,
        p_outbox_id: row.id,
        p_ok: result.ok,
        p_provider: result.provider,
        p_provider_message_id: result.ok ? result.messageId : null,
        p_error: result.ok ? null : result.error,
      });
      if (done.error) console.error("[jobs] outbox_complete failed", done.error.message);
      if (result.ok) summary.email.sent += 1;
      else {
        summary.email.failed += 1;
        console.error(`[jobs] email ${row.id} (${row.kind}) failed: ${result.error}`);
      }
    }
  }
  return summary;
}

/**
 * Runs the jobs right after the current response is sent, so a new request
 * is matched and its emails go out without waiting for the next cron run.
 */
export function kickJobs(): void {
  after(async () => {
    try {
      await runJobs({ maxEmails: 20 });
    } catch (error) {
      console.error("[jobs] background run failed", error);
    }
  });
}
