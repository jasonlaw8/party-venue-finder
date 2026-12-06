import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { runCommand } from "@/app/actions/command";
import { BookingPanel } from "@/components/booking";
import { BriefFacts } from "@/components/brief";
import { ClearDraft } from "@/components/clear-draft";
import { ActionForm, Details, SubmitButton } from "@/components/forms";
import { budgetVerdict, fitIssues, offerStateNote, whenText } from "@/components/offer";
import { CreateShareLink } from "@/components/share-links";
import { MessageThread } from "@/components/thread";
import { Badge, Card, Container, EmptyState, Field, LinkButton, Notice, PageHeader, Section, Select, Textarea } from "@/components/ui";
import { headcount, instant, money, relative } from "@/lib/format";
import { PRICE_TYPES, PROPOSAL_STATUS, REQUEST_STATUS, SPACE_KINDS, exclusionLabel, exclusionSuggestion } from "@/lib/labels";
import { load } from "@/lib/rpc";
import { requireViewer } from "@/lib/supabase/server";
import type { Offer, OrganizerRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Your request", robots: { index: false } };

function offerTotal(offer: Offer): string {
  const v = offer.version;
  if (v.price_type === "guest_pay") return "Guests pay their own";
  const range = v.quote.range;
  if (range && range.low.total_cents !== range.high.total_cents) return `${money(range.low.total_cents)} – ${money(range.high.total_cents)}`;
  return money(v.total_cents);
}

export default async function RequestPage({ params, searchParams }: PageProps<"/requests/[id]">) {
  const { id } = await params;
  const query = await searchParams;
  await requireViewer(`/requests/${id}`);
  const data = await load<OrganizerRequest>("organizer_request", { p_request_id: id });
  if (!data) notFound();

  const { request, offers, matching, selection, booking } = data;
  const tz = request.time_zone;
  const status = REQUEST_STATUS[request.status] ?? { label: request.status, tone: "neutral" as const };
  const live = offers.filter((o) => ["submitted", "selected", "booked"].includes(o.status));
  const past = offers.filter((o) => !["submitted", "selected", "booked"].includes(o.status));
  const selected = offers.find((o) => o.proposal_id === selection?.proposal_id);
  const open = request.status === "open";
  const noMatch = open && matching.waves_sent > 0 && matching.invited === 0;
  const reopenable = ["expired", "withdrawn", "closed_elsewhere", "cancelled"].includes(request.status);
  const base = `/requests/${id}`;

  return (
    <Container>
      {query.published ? <ClearDraft /> : null}
      <PageHeader
        back={{ href: "/requests", label: "My requests" }}
        title={request.occasion}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={status.tone}>{status.label}</Badge>
            <span>
              {headcount(request.headcount_min, request.headcount_max)} · {request.area_label}
            </span>
          </span>
        }
        actions={open ? <LinkButton href={`${base}/edit`} variant="secondary">Edit request</LinkButton> : null}
      />

      {query.published ? (
        <Notice tone="good" role="status" title="Your request is live" className="mb-4">
          We&apos;re inviting venues that fit. We&apos;ll email you when an offer arrives, so you can close this page.
        </Notice>
      ) : null}
      {query.edited === "material" ? (
        <Notice tone="warn" role="status" title="Changes saved" className="mb-4">
          Venues have been told what changed. Offers you already had are paused until each venue reconfirms.
        </Notice>
      ) : query.edited ? (
        <Notice tone="good" role="status" className="mb-4">
          Changes saved.
        </Notice>
      ) : null}

      {/* ---- Where things stand ------------------------------------------------ */}
      {open && !noMatch ? (
        <Card>
          <h2 className="font-semibold">{live.length > 0 ? "Offers are in" : matching.waves_sent === 0 ? "Finding venues that fit…" : "Waiting for venues to reply"}</h2>
          <p className="mt-1 text-sm text-muted">
            {matching.waves_sent === 0
              ? "This usually takes under a minute. Refresh the page to see who was invited."
              : `${matching.invited} ${matching.invited === 1 ? "venue has" : "venues have"} been invited. ${matching.working} still considering, ${matching.passed} passed.`}{" "}
            Up to {data.max_offers} venues can hold an offer at once.
          </p>
          <p className="mt-2 text-sm">
            {request.accepting_offers ? (
              <>
                Venues can reply until <strong>{instant(request.response_deadline_at, tz)}</strong> ({relative(request.response_deadline_at)}).
              </>
            ) : (
              <strong>The reply deadline has passed. You can still accept an offer below, or extend the deadline.</strong>
            )}
          </p>
        </Card>
      ) : null}

      {noMatch ? (
        <Notice tone="warn" title="No venues match every requirement yet" role="status">
          <p>
            We checked {matching.evaluated} {matching.evaluated === 1 ? "venue" : "venues"} and none could meet everything you asked for. Here&apos;s what
            ruled them out:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {matching.exclusions.map((item) => {
              const suggestion = exclusionSuggestion(item.reason);
              return (
                <li key={item.reason}>
                  <strong>
                    {item.venues} {item.venues === 1 ? "venue" : "venues"}
                  </strong>{" "}
                  {exclusionLabel(item.reason)}.{suggestion ? ` ${suggestion}` : ""}
                </li>
              );
            })}
          </ul>
          {matching.exclusions.length === 0 ? <p className="mt-2">There are no verified venues near that area yet. Try a wider travel distance.</p> : null}
          <div className="mt-3">
            <LinkButton href={`${base}/edit`}>Change my request</LinkButton>
          </div>
        </Notice>
      ) : null}

      {request.status === "selected" && selection && selected ? (
        <Card>
          <h2 className="font-semibold">Waiting for {selected.location.name} to confirm</h2>
          <p className="mt-1 text-sm text-muted">
            They have your contact details and will complete the booking in their own system. They have until{" "}
            <strong>{instant(selection.confirm_by, tz)}</strong> to confirm. If they don&apos;t, your request reopens automatically and you can choose
            another offer.
          </p>
          {selected.version.due_now_cents > 0 ? (
            <p className="mt-2 text-sm">
              The venue will ask you for <strong>{money(selected.version.due_now_cents)}</strong> to hold the date. Pay the venue directly, not through
              Party Venue Finder.
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <LinkButton href={`${base}/offers/${selected.proposal_id}`} variant="secondary">
              View the offer and booking steps
            </LinkButton>
            <ActionForm
              action={runCommand}
              hidden={{ _command: "withdraw_selection", selection_id: selection.id }}
              confirm="Take back your selection? The venue will be told and your request reopens."
            >
              <SubmitButton variant="ghost" pendingLabel="Working…">
                Change my mind
              </SubmitButton>
            </ActionForm>
          </div>
        </Card>
      ) : null}

      {reopenable ? (
        <Card>
          <h2 className="font-semibold">{status.label}</h2>
          <p className="mt-1 text-sm text-muted">
            {request.status === "expired"
              ? "The reply deadline passed without an offer you could accept."
              : request.status === "cancelled"
                ? "The booking for this request was cancelled."
                : "This request is closed."}{" "}
            You can reopen it to invite venues again.
          </p>
          <ActionForm action={runCommand} hidden={{ _command: "reopen_request", request_id: id }} className="mt-3">
            <SubmitButton pendingLabel="Reopening…">Reopen this request</SubmitButton>
          </ActionForm>
        </Card>
      ) : null}

      {/* ---- Booking ------------------------------------------------------------ */}
      {booking ? (
        <Section title="Your booking" id="booking">
          <BookingPanel booking={booking} viewerRole="organizer" />
          {booking.status === "confirmed" ? (
            <p className="mt-3 text-sm text-muted">
              Questions about the day? <Link href={`${base}/offers/${booking.proposal_id}#messages`} className="font-medium text-brand-800 underline">Message the venue</Link>.
            </p>
          ) : null}
        </Section>
      ) : null}

      {/* ---- Offers --------------------------------------------------------------- */}
      <Section title={`Offers (${live.length})`} id="offers" description={live.length > 1 ? "Compare the totals, what's due now and the fine print." : undefined}>
        {live.length === 0 ? (
          <EmptyState title="No offers yet">
            {open ? "Offers appear here as venues reply. We'll email you each time." : "This request has no live offers."}
          </EmptyState>
        ) : (
          <>
            {/* Phones and tablets: one card per offer. */}
            <ul className="space-y-3 lg:hidden">
              {live.map((offer) => {
                const note = offerStateNote(offer);
                const verdict = budgetVerdict(offer.version.quote, request);
                const issues = fitIssues(offer.fit);
                return (
                  <li key={offer.proposal_id} className="rounded-xl border border-line bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-lg font-semibold">{offer.location.name}</h3>
                        <p className="text-sm text-muted">{offer.label}</p>
                      </div>
                      {offer.status !== "submitted" ? <Badge tone={PROPOSAL_STATUS[offer.status]?.tone}>{offer.status === "selected" ? "Selected" : PROPOSAL_STATUS[offer.status]?.label}</Badge> : null}
                    </div>
                    <p className="mt-3 text-2xl font-bold tracking-tight">{offerTotal(offer)}</p>
                    <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                      {PRICE_TYPES[offer.version.price_type].label}
                      {offer.version.price_type !== "guest_pay" ? ` · ${money(offer.version.quote.per_person_cents)} per person` : ""}
                      {verdict ? <Badge tone={verdict.tone}>{verdict.label}</Badge> : null}
                    </p>
                    <dl className="mt-3 space-y-1 text-sm">
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">Due to hold the date</dt>
                        <dd className="font-medium">{offer.version.due_now_cents > 0 ? money(offer.version.due_now_cents) : "Nothing"}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">When</dt>
                        <dd className="text-right font-medium">{whenText(offer.version)}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">Space</dt>
                        <dd className="text-right font-medium">{offer.version.space_name}</dd>
                      </div>
                    </dl>
                    {issues.length > 0 ? (
                      <ul className="mt-3 list-disc pl-5 text-sm text-amber-900">
                        {issues.map((issue) => (
                          <li key={issue}>{issue}</li>
                        ))}
                      </ul>
                    ) : null}
                    {note ? (
                      <Notice tone={note.tone} className="mt-3">
                        {note.text}
                      </Notice>
                    ) : null}
                    <LinkButton href={`${base}/offers/${offer.proposal_id}`} className="mt-4 w-full">
                      View offer from {offer.location.name}
                    </LinkButton>
                    {offer.thread && offer.thread.unread > 0 ? <p className="mt-2 text-sm font-semibold text-brand-800">{offer.thread.unread} new message(s)</p> : null}
                  </li>
                );
              })}
            </ul>

            {/* Wide screens: a comparison table. */}
            <div className="hidden overflow-x-auto rounded-xl border border-line bg-white shadow-sm lg:block">
              <table className="w-full text-sm">
                <caption className="sr-only">Offers compared side by side</caption>
                <thead>
                  <tr className="border-b border-line bg-surface text-left">
                    <th scope="col" className="w-40 p-3 font-semibold text-muted">
                      <span className="sr-only">Detail</span>
                    </th>
                    {live.map((offer) => (
                      <th key={offer.proposal_id} scope="col" className="p-3 align-top">
                        <span className="block text-base font-semibold">{offer.location.name}</span>
                        <span className="block font-normal text-muted">{offer.label}</span>
                        {offer.status !== "submitted" ? <Badge tone={PROPOSAL_STATUS[offer.status]?.tone}>{offer.status === "selected" ? "Selected" : PROPOSAL_STATUS[offer.status]?.label}</Badge> : null}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="[&_td]:p-3 [&_td]:align-top [&_th]:p-3 [&_th]:text-left [&_th]:align-top [&_th]:font-medium [&_th]:text-muted [&_tr]:border-b [&_tr]:border-line">
                  <tr>
                    <th scope="row">Price</th>
                    {live.map((offer) => {
                      const verdict = budgetVerdict(offer.version.quote, request);
                      return (
                        <td key={offer.proposal_id}>
                          <span className="block text-xl font-bold">{offerTotal(offer)}</span>
                          <span className="block text-muted">{PRICE_TYPES[offer.version.price_type].label}</span>
                          {verdict ? <Badge tone={verdict.tone}>{verdict.label}</Badge> : null}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <th scope="row">Per person</th>
                    {live.map((offer) => (
                      <td key={offer.proposal_id}>
                        {offer.version.price_type === "guest_pay"
                          ? offer.version.quote.guest_per_person_cents > 0
                            ? `About ${money(offer.version.quote.guest_per_person_cents)} each, paid by guests`
                            : "Varies"
                          : `${money(offer.version.quote.per_person_cents)} for ${offer.version.quote.headcount_basis} guests`}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">Due to hold the date</th>
                    {live.map((offer) => (
                      <td key={offer.proposal_id}>{offer.version.due_now_cents > 0 ? money(offer.version.due_now_cents) : "Nothing"}</td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">When</th>
                    {live.map((offer) => (
                      <td key={offer.proposal_id}>
                        {whenText(offer.version)}
                        {offer.fit.is_alternative_date ? <span className="block text-amber-800">Different from your dates</span> : null}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">Space</th>
                    {live.map((offer) => (
                      <td key={offer.proposal_id}>
                        {offer.version.space_name}
                        <span className="block text-muted">{SPACE_KINDS[offer.version.space_kind]}</span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">Fit</th>
                    {live.map((offer) => {
                      const issues = fitIssues(offer.fit);
                      return (
                        <td key={offer.proposal_id}>
                          {issues.length === 0 ? (
                            <span className="text-emerald-800">Meets your must-haves</span>
                          ) : (
                            <ul className="list-disc pl-4 text-amber-900">
                              {issues.map((issue) => (
                                <li key={issue}>{issue}</li>
                              ))}
                            </ul>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <th scope="row">Cancellation</th>
                    {live.map((offer) => (
                      <td key={offer.proposal_id} className="max-w-xs whitespace-pre-line">
                        {offer.version.cancellation_terms || "Not stated"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">Valid until</th>
                    {live.map((offer) => {
                      const note = offerStateNote(offer);
                      return (
                        <td key={offer.proposal_id}>
                          {instant(offer.version.expires_at, tz, { zone: false })}
                          {note ? <span className="mt-1 block font-medium text-amber-900">{note.text}</span> : null}
                        </td>
                      );
                    })}
                  </tr>
                  <tr className="border-b-0!">
                    <th scope="row">
                      <span className="sr-only">Actions</span>
                    </th>
                    {live.map((offer) => (
                      <td key={offer.proposal_id}>
                        <LinkButton href={`${base}/offers/${offer.proposal_id}`}>
                          View offer<span className="sr-only"> from {offer.location.name}</span>
                        </LinkButton>
                        {offer.thread && offer.thread.unread > 0 ? <span className="mt-1 block font-semibold text-brand-800">{offer.thread.unread} new message(s)</span> : null}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}

        {past.length > 0 ? (
          <Details summary={`Earlier offers (${past.length})`} className="mt-4">
            <ul className="space-y-2 text-sm">
              {past.map((offer) => (
                <li key={offer.proposal_id} className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`${base}/offers/${offer.proposal_id}`} className="font-medium text-brand-800 underline">
                    {offer.location.name}: {offer.label}
                  </Link>
                  <Badge tone={PROPOSAL_STATUS[offer.status]?.tone}>
                    {offer.status === "declined" ? "Venue couldn't confirm" : (PROPOSAL_STATUS[offer.status]?.label ?? offer.status)}
                  </Badge>
                </li>
              ))}
            </ul>
          </Details>
        ) : null}
      </Section>

      {/* ---- Questions from venues ---------------------------------------------- */}
      {data.questions.length > 0 ? (
        <Section title="Questions from venues" id="messages" description="These venues haven't sent an offer yet. They can't see who you are.">
          <div className="space-y-4">
            {data.questions.map((thread, index) => (
              <Card key={thread.thread_id}>
                <h3 className="mb-3 font-semibold">{thread.venue_name}</h3>
                <MessageThread
                  thread={thread}
                  viewerRole="organizer"
                  requestId={id}
                  locationId={thread.location_id}
                  timeZone={tz}
                  canReply={open || request.status === "selected"}
                  otherName={thread.venue_name}
                  idPrefix={`q${index}`}
                />
              </Card>
            ))}
          </div>
        </Section>
      ) : null}

      {/* ---- Share ----------------------------------------------------------------- */}
      {live.length > 0 || data.shares.length > 0 ? (
        <Section title="Share with a co-host or decision-maker" id="share" description="They get a read-only page with the offers. It leaves out your contact details, your notes and your messages.">
          <Card>
            <CreateShareLink requestId={id} />
            {data.shares.length > 0 ? (
              <ul className="mt-5 divide-y divide-line border-t border-line text-sm">
                {data.shares.map((share) => (
                  <li key={share.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium">{share.label || "Share link"}</span>
                      <span className="text-muted">
                        {" "}
                        · {share.active ? `works until ${instant(share.expires_at, tz, { zone: false })}` : share.revoked_at ? "switched off" : "expired"} · opened{" "}
                        {share.view_count} {share.view_count === 1 ? "time" : "times"}
                      </span>
                    </span>
                    {share.active ? (
                      <ActionForm action={runCommand} hidden={{ _command: "revoke_share", share_id: share.id }}>
                        <SubmitButton variant="ghost" pendingLabel="Switching off…">
                          Switch off<span className="sr-only"> link {share.label}</span>
                        </SubmitButton>
                      </ActionForm>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        </Section>
      ) : null}

      {/* ---- The request itself ---------------------------------------------------- */}
      <Section title="Your request" id="request">
        <Card>
          <BriefFacts brief={request} />
        </Card>
      </Section>

      {open ? (
        <Section title="Manage this request" id="manage">
          <div className="space-y-3">
            <Details summary="Give venues more time">
              <ActionForm action={runCommand} hidden={{ _command: "extend_request", request_id: id }} className="flex flex-wrap items-end gap-3">
                <Field label="Extend the reply deadline by" htmlFor="extend-hours">
                  <Select id="extend-hours" name="hours" defaultValue="24">
                    <option value="24">1 day</option>
                    <option value="48">2 days</option>
                    <option value="72">3 days</option>
                    <option value="168">1 week</option>
                  </Select>
                </Field>
                <SubmitButton variant="secondary" pendingLabel="Extending…">
                  Extend deadline
                </SubmitButton>
              </ActionForm>
            </Details>
            <Details summary="Close this request">
              <ActionForm
                action={runCommand}
                hidden={{ _command: "close_request", request_id: id }}
                confirm="Close this request? Venues will be told it's no longer open."
                className="space-y-4"
              >
                <Field label="Why are you closing it?" htmlFor="close-outcome">
                  <Select id="close-outcome" name="outcome" defaultValue="withdrawn">
                    <option value="withdrawn">I no longer need a venue</option>
                    <option value="closed_elsewhere">I booked somewhere else</option>
                  </Select>
                </Field>
                <Field label="Anything you'd like to tell us?" htmlFor="close-reason" optional hint="Not shared with venues.">
                  <Textarea id="close-reason" name="reason" rows={2} maxLength={500} />
                </Field>
                <SubmitButton variant="danger" pendingLabel="Closing…">
                  Close request
                </SubmitButton>
              </ActionForm>
            </Details>
          </div>
        </Section>
      ) : null}
    </Container>
  );
}
