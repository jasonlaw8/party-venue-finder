import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { runCommand } from "@/app/actions/command";
import { ActionForm, Details, SubmitButton } from "@/components/forms";
import { Badge, Card, Checkbox, Facts, Field, Input, PageHeader, Section } from "@/components/ui";
import { headcount, instant, money, serverNow, shortInstant } from "@/lib/format";
import { KINDS, PROPOSAL_STATUS, REQUEST_STATUS, exclusionLabel, matchReasonLabel } from "@/lib/labels";
import { load } from "@/lib/rpc";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Request history" };

type History = {
  request: Record<string, unknown> & {
    id: string; occasion: string; status: string; kind: string; area_label: string; headcount_min: number; headcount_max: number; time_zone: string;
    published_at: string; response_deadline_at: string; budget_type: string; budget_cents: number | null; is_test: boolean; is_spam: boolean;
    organizer_id: string; closed_reason: string | null; source: string | null; waves_sent: number; revision_no: number;
  };
  events: { at: string; actor_role: string; action: string; entity_type: string; location_id: string | null; data: Record<string, unknown> }[];
  matching: { wave: number; location_id: string; venue_name: string; eligible: boolean; invited: boolean; reasons: string[]; exclusions: string[]; score: number | null }[];
  shares: { id: string; label: string | null; created_at: string; expires_at: string; revoked_at: string | null; view_count: number }[];
};

type ProposalRow = { id: string; label: string; status: string; location_id: string; current_version_no: number; created_at: string; status_reason: string | null };

export default async function AdminRequestPage({ params }: PageProps<"/admin/requests/[id]">) {
  const { id } = await params;
  const data = await load<History>("admin_request_history", { p_request_id: id });
  if (!data) notFound();
  const { request, events, matching, shares } = data;
  const supabase = await createClient();
  const [proposalsResult, organizerResult] = await Promise.all([
    supabase.from("proposals").select("id, label, status, location_id, current_version_no, created_at, status_reason").eq("request_id", id).order("created_at"),
    supabase.from("profiles").select("email, full_name").eq("id", request.organizer_id).maybeSingle(),
  ]);
  const proposals = (proposalsResult.data ?? []) as ProposalRow[];
  const organizer = organizerResult.data as { email: string; full_name: string | null } | null;
  const venueNames = new Map(matching.map((m) => [m.location_id, m.venue_name]));
  const status = REQUEST_STATUS[request.status] ?? { label: request.status, tone: "neutral" as const };
  const tz = request.time_zone;
  const now = serverNow();

  return (
    <>
      <PageHeader
        back={{ href: "/admin/requests", label: "All requests" }}
        title={request.occasion}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={status.tone}>{status.label}</Badge>
            {request.is_test ? <Badge>Test</Badge> : null}
            {request.is_spam ? <Badge tone="bad">Spam</Badge> : null}
          </span>
        }
      />
      <Card>
        <Facts
          items={[
            { label: "Organizer", value: organizer ? `${organizer.full_name ?? "No name"} · ${organizer.email}` : request.organizer_id },
            { label: "Type", value: KINDS[request.kind] ?? request.kind },
            { label: "Guests", value: headcount(request.headcount_min, request.headcount_max) },
            { label: "Area", value: request.area_label },
            { label: "Budget", value: request.budget_type === "none" || request.budget_cents === null ? "Not set" : `${money(request.budget_cents)} ${request.budget_type === "per_person" ? "per person" : "total"}` },
            { label: "Published", value: instant(request.published_at, tz) },
            { label: "Offer deadline", value: instant(request.response_deadline_at, tz) },
            { label: "Matching waves sent", value: String(request.waves_sent) },
            { label: "Edits", value: String(request.revision_no - 1) },
            { label: "Source", value: request.source },
            { label: "Closed because", value: request.closed_reason },
            { label: "Request ID", value: request.id },
          ]}
        />
      </Card>

      <Section title="Flags" id="flags" description="Test and spam requests are left out of the pilot numbers. Marking as spam also closes the request.">
        <Card>
          <ActionForm action={runCommand} className="space-y-3" hidden={{ _command: "admin_flag_request", request_id: id }}>
            <div className="flex flex-wrap gap-x-6">
              <Checkbox name="is_test" defaultChecked={request.is_test} label="Test request" />
              <Checkbox name="is_spam" defaultChecked={request.is_spam} label="Spam or abuse" />
            </div>
            <Field label="Note" htmlFor="flag-note" optional>
              <Input id="flag-note" name="note" maxLength={500} />
            </Field>
            <SubmitButton variant="secondary" pendingLabel="Saving…">
              Save flags
            </SubmitButton>
          </ActionForm>
        </Card>
      </Section>

      <Section title={`Offers (${proposals.length})`} id="offers">
        {proposals.length === 0 ? (
          <p className="text-sm text-muted">No offers.</p>
        ) : (
          <ul className="space-y-2">
            {proposals.map((proposal) => {
              const proposalStatus = PROPOSAL_STATUS[proposal.status] ?? { label: proposal.status, tone: "neutral" as const };
              return (
                <li key={proposal.id}>
                  <Details
                    summary={
                      <span className="flex flex-wrap items-center gap-2">
                        {venueNames.get(proposal.location_id) ?? "Venue"}: {proposal.label}
                        <Badge tone={proposalStatus.tone}>{proposalStatus.label}</Badge>
                        <span className="font-normal text-muted">
                          version {proposal.current_version_no} · {shortInstant(proposal.created_at, tz)}
                        </span>
                      </span>
                    }
                  >
                    {proposal.status_reason ? <p className="mb-3 text-sm text-muted">Reason: {proposal.status_reason}</p> : null}
                    {proposal.status === "submitted" ? (
                      <ActionForm
                        action={runCommand}
                        confirm="Remove this offer? The organizer will no longer see it and the venue's usage is credited."
                        hidden={{ _command: "admin_void_proposal", proposal_id: proposal.id }}
                      >
                        <Field label="Why is this offer being removed?" htmlFor={`void-${proposal.id}`} hint="Kept in the audit log.">
                          <Input id={`void-${proposal.id}`} name="note" required maxLength={500} />
                        </Field>
                        <SubmitButton variant="danger" className="mt-2" pendingLabel="Removing…">
                          Remove offer
                        </SubmitButton>
                      </ActionForm>
                    ) : (
                      <p className="text-sm text-muted">Only live offers can be removed.</p>
                    )}
                  </Details>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Matching" id="matching" description="Every venue we looked at, and why it was or wasn't invited.">
        {matching.length === 0 ? (
          <p className="text-sm text-muted">Matching has not run yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-white">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th scope="col" className="px-3 py-2 font-medium">Wave</th>
                  <th scope="col" className="px-3 py-2 font-medium">Venue</th>
                  <th scope="col" className="px-3 py-2 font-medium">Result</th>
                  <th scope="col" className="px-3 py-2 font-medium">Why</th>
                </tr>
              </thead>
              <tbody>
                {matching.map((row, index) => (
                  <tr key={index} className="border-b border-line align-top last:border-0">
                    <td className="px-3 py-2 tabular-nums">{row.wave}</td>
                    <td className="px-3 py-2">{row.venue_name}</td>
                    <td className="px-3 py-2">
                      <Badge tone={row.invited ? "good" : row.eligible ? "info" : "neutral"}>{row.invited ? "Invited" : row.eligible ? "Eligible, not yet invited" : "Left out"}</Badge>
                    </td>
                    <td className="px-3 py-2 text-muted">
                      {(row.eligible ? row.reasons.map(matchReasonLabel) : row.exclusions.map(exclusionLabel)).join(" · ") || "No detail"}
                      {row.score !== null ? ` · score ${Number(row.score).toFixed(1)}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="History" id="history">
        <Card>
          {events.length === 0 ? (
            <p className="text-sm text-muted">Nothing recorded.</p>
          ) : (
            <ol className="space-y-2 text-sm">
              {events.map((event, index) => (
                <li key={index} className="grid gap-x-3 sm:grid-cols-[11rem_1fr]">
                  <span className="text-muted">{shortInstant(event.at, tz)}</span>
                  <span>
                    <span className="font-medium">{event.action}</span> <span className="text-muted">by {event.actor_role}</span>
                    {event.location_id && venueNames.get(event.location_id) ? <span className="text-muted"> · {venueNames.get(event.location_id)}</span> : null}
                    {Object.keys(event.data ?? {}).length > 0 ? <span className="block break-all font-mono text-xs text-muted">{JSON.stringify(event.data)}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </Section>

      {shares.length > 0 ? (
        <Section title="Share links" id="shares">
          <Card>
            <ul className="space-y-1 text-sm">
              {shares.map((share) => (
                <li key={share.id}>
                  {share.label ?? "Unnamed link"} · created {shortInstant(share.created_at, tz)} · {share.view_count} views ·{" "}
                  {share.revoked_at ? "switched off" : new Date(share.expires_at).getTime() < now ? "expired" : `expires ${shortInstant(share.expires_at, tz)}`}
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      ) : null}
    </>
  );
}
