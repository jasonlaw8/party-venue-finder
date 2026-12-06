import type { Metadata } from "next";
import Link from "next/link";
import { runCommand } from "@/app/actions/command";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, Input, Section } from "@/components/ui";
import { relative, shortInstant } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Operations" };

type Job = { id: number; kind: string; status: string; attempts: number; max_attempts: number; run_at: string; last_error: string | null; payload: Record<string, unknown> };
type Email = { id: number; kind: string; recipient_email: string; status: string; attempts: number; last_error: string | null; created_at: string; next_attempt_at: string };
type Item = { id: number; kind: string; request_id: string | null; location_id: string | null; detail: Record<string, unknown>; created_at: string };
type Suppression = { email: string; reason: string; detail: string | null; created_at: string };
type BillingEvent = { id: number; provider_event_id: string; type: string; status: string; detail: string | null; received_at: string };

const ITEM_KINDS: Record<string, string> = {
  late_confirmation: "A venue confirmed after the deadline",
  rejected_provider_event: "A billing event could not be applied",
};

export default async function AdminOpsPage() {
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const [jobsResult, emailsResult, itemsResult, suppressionsResult, billingResult, waitlistResult, lastSent] = await Promise.all([
    supabase.from("jobs").select("id, kind, status, attempts, max_attempts, run_at, last_error, payload").in("status", ["pending", "failed", "dead"]).order("run_at").limit(100),
    supabase.from("outbox").select("id, kind, recipient_email, status, attempts, last_error, created_at, next_attempt_at").in("status", ["failed", "dead", "pending", "sending"]).order("created_at").limit(100),
    supabase.from("reconciliation_items").select("id, kind, request_id, location_id, detail, created_at").eq("status", "open").order("created_at").limit(100),
    supabase.from("email_suppressions").select("email, reason, detail, created_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("billing_events").select("id, provider_event_id, type, status, detail, received_at").order("received_at", { ascending: false }).limit(20),
    supabase.from("waitlist").select("*", { count: "exact", head: true }),
    supabase.from("outbox").select("sent_at").eq("status", "sent").order("sent_at", { ascending: false }).limit(1),
  ]);
  const jobs = (jobsResult.data ?? []) as Job[];
  const emails = (emailsResult.data ?? []) as Email[];
  const items = (itemsResult.data ?? []) as Item[];
  const suppressions = (suppressionsResult.data ?? []) as Suppression[];
  const billing = (billingResult.data ?? []) as BillingEvent[];
  const stuckJobs = jobs.filter((j) => j.status !== "pending" || j.run_at <= nowIso);
  const scheduled = jobs.length - stuckJobs.length;
  const problemEmails = emails.filter((e) => e.status === "failed" || e.status === "dead");
  const queued = emails.length - problemEmails.length;
  const lastSentAt = (lastSent.data?.[0] as { sent_at: string } | undefined)?.sent_at;

  return (
    <>
      <h1 className="sr-only">Operations</h1>
      <Card>
        <p className="text-sm">
          Last email sent: <strong>{lastSentAt ? relative(lastSentAt) : "never"}</strong> · {queued} queued · {scheduled} jobs scheduled for later ·{" "}
          {waitlistResult.count ?? 0} people on the waitlist
        </p>
        <p className="mt-1 text-sm text-muted">
          Jobs run every minute inside the database. Email is sent by the web app after each action and by the scheduled call to /api/jobs/tick.
        </p>
      </Card>

      <Section title={`Jobs needing attention (${stuckJobs.length})`} id="jobs" description="Matching waves that are overdue, failing or have given up.">
        {stuckJobs.length === 0 ? (
          <p className="text-sm text-muted">None.</p>
        ) : (
          <ul className="space-y-2">
            {stuckJobs.map((job) => (
              <li key={job.id}>
                <Card className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold">
                      #{job.id} {job.kind} <Badge tone={job.status === "dead" ? "bad" : job.status === "failed" ? "warn" : "info"}>{job.status}</Badge>
                    </p>
                    <p className="text-muted">
                      Due {relative(job.run_at)} · attempt {job.attempts} of {job.max_attempts}
                      {typeof job.payload.request_id === "string" ? (
                        <>
                          {" · "}
                          <Link href={`/admin/requests/${job.payload.request_id}`} className="underline">
                            request
                          </Link>
                        </>
                      ) : null}
                    </p>
                    {job.last_error ? <p className="mt-1 break-all font-mono text-xs text-red-800">{job.last_error}</p> : null}
                  </div>
                  {job.status !== "pending" ? (
                    <ActionForm action={runCommand} hidden={{ _command: "admin_retry_job", job_id: job.id }}>
                      <SubmitButton variant="secondary" pendingLabel="Queuing…">
                        Retry
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={`Emails failing (${problemEmails.length})`} id="email" description="Failed emails retry automatically with a growing delay. After the last attempt they stop and wait here.">
        {problemEmails.length === 0 ? (
          <p className="text-sm text-muted">None.</p>
        ) : (
          <ul className="space-y-2">
            {problemEmails.map((email) => (
              <li key={email.id}>
                <Card className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold">
                      #{email.id} {email.kind} <Badge tone={email.status === "dead" ? "bad" : "warn"}>{email.status === "dead" ? "gave up" : "retrying"}</Badge>
                    </p>
                    <p className="break-all text-muted">
                      To {email.recipient_email} · queued {relative(email.created_at)} · {email.attempts} attempts
                      {email.status === "failed" ? ` · next try ${relative(email.next_attempt_at)}` : ""}
                    </p>
                    {email.last_error ? <p className="mt-1 break-all font-mono text-xs text-red-800">{email.last_error}</p> : null}
                  </div>
                  <ActionForm action={runCommand} hidden={{ _command: "admin_retry_email", outbox_id: email.id }}>
                    <SubmitButton variant="secondary" pendingLabel="Queuing…">
                      Send again now
                    </SubmitButton>
                  </ActionForm>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={`To reconcile (${items.length})`} id="reconcile" description="Exceptions the system would not decide on its own.">
        {items.length === 0 ? (
          <p className="text-sm text-muted">None.</p>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.id}>
                <Card>
                  <p className="text-sm font-semibold">{ITEM_KINDS[item.kind] ?? item.kind}</p>
                  <p className="text-sm text-muted">
                    {relative(item.created_at)}
                    {item.request_id ? (
                      <>
                        {" · "}
                        <Link href={`/admin/requests/${item.request_id}`} className="underline">
                          open the request
                        </Link>
                      </>
                    ) : null}
                  </p>
                  <p className="mt-1 break-all font-mono text-xs text-muted">{JSON.stringify(item.detail)}</p>
                  <ActionForm action={runCommand} className="mt-3 flex flex-wrap items-end gap-3" hidden={{ _command: "admin_resolve_item", item_id: item.id }}>
                    <div className="min-w-56 flex-1">
                      <Field label="What did you do about it?" htmlFor={`resolve-${item.id}`}>
                        <Input id={`resolve-${item.id}`} name="note" required maxLength={500} />
                      </Field>
                    </div>
                    <SubmitButton variant="secondary" pendingLabel="Saving…">
                      Mark resolved
                    </SubmitButton>
                  </ActionForm>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={`Addresses we no longer email (${suppressions.length})`} id="suppressions" description="Added automatically after a bounce or a spam complaint.">
        {suppressions.length === 0 ? (
          <p className="text-sm text-muted">None.</p>
        ) : (
          <Card>
            <ul className="divide-y divide-line text-sm">
              {suppressions.map((row) => (
                <li key={row.email} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="break-all">
                    <span className="font-medium">{row.email}</span>
                    <span className="text-muted">
                      {" "}
                      · {row.reason} · {shortInstant(row.created_at)}
                    </span>
                  </span>
                  <ActionForm action={runCommand} confirm="Start emailing this address again?" hidden={{ _command: "admin_remove_suppression", email: row.email }}>
                    <SubmitButton variant="ghost" pendingLabel="Removing…">
                      Remove
                    </SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Section>

      <Section
        title="Erase a person's data"
        id="erase"
        description="Use this when someone asks for their account to be deleted. Their name, email address, phone number, notes and messages are removed and they can no longer sign in. Bookings and offers stay as anonymous records. This can't be undone."
      >
        <Card>
          <ActionForm
            action={runCommand}
            resetOnSuccess
            className="flex flex-wrap items-end gap-3"
            confirm="Erase this person's account and personal details? This can't be undone."
            hidden={{ _command: "admin_erase_user" }}
          >
            <div className="min-w-64 flex-1">
              <Field label="Their email address" htmlFor="erase-email" hint="It must match the address they sign in with.">
                <Input id="erase-email" name="email" type="email" required autoComplete="off" aria-describedby="erase-email-hint" />
              </Field>
            </div>
            <SubmitButton variant="danger" pendingLabel="Erasing…">
              Erase account
            </SubmitButton>
          </ActionForm>
        </Card>
      </Section>

      <Section title="Recent billing events" id="billing">
        {billing.length === 0 ? (
          <p className="text-sm text-muted">None. Billing events only arrive in paid mode.</p>
        ) : (
          <Card>
            <ul className="divide-y divide-line text-sm">
              {billing.map((event) => (
                <li key={event.id} className="flex flex-wrap items-center gap-2 py-2">
                  <Badge tone={event.status === "applied" ? "good" : event.status === "rejected" ? "bad" : "neutral"}>{event.status}</Badge>
                  <span>{event.type}</span>
                  <span className="break-all text-muted">
                    {event.provider_event_id} · {shortInstant(event.received_at)}
                    {event.detail ? ` · ${event.detail}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Section>
    </>
  );
}
