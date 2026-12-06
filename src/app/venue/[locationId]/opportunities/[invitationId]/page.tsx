import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { runCommand } from "@/app/actions/command";
import { uploadAttachment } from "@/app/actions/venue";
import { BookingPanel } from "@/components/booking";
import { BriefFacts } from "@/components/brief";
import { ActionForm, Details, SubmitButton } from "@/components/forms";
import { AttachmentList, FitList, OfferTerms, PriceHeadline, QuoteBreakdown, whenText } from "@/components/offer";
import { OfferComposer } from "@/components/offer-composer";
import { MessageThread } from "@/components/thread";
import { Badge, Card, Field, Input, LinkButton, Notice, PageHeader, Section, Select } from "@/components/ui";
import { SelectionPanel } from "@/components/venue-selection";
import { headcount, instant, relative } from "@/lib/format";
import { BLOCKED_REASONS, PROPOSAL_STATUS, matchReasonLabel, requirementLabel } from "@/lib/labels";
import { defaultOfferDraft, draftFromOffer } from "@/lib/offer-draft";
import { load, rpc } from "@/lib/rpc";
import type { Offer, VenueOpportunity } from "@/lib/types";
import { requireLocation } from "@/lib/venue";

export const metadata: Metadata = { title: "Event request", robots: { index: false } };

const MAX_PACKAGES = 3;

function venueOfferNote(offer: Offer): { tone: "warn" | "neutral"; text: string } | null {
  if (offer.status !== "submitted") return null;
  if (offer.needs_reconfirmation) {
    return { tone: "warn", text: "The organizer changed their request. Reconfirm this offer still stands, or revise it. They can't accept it until you do." };
  }
  if (offer.is_expired) return { tone: "neutral", text: "This offer has expired. Revise it to make it available again." };
  return null;
}

export default async function OpportunityPage({ params, searchParams }: PageProps<"/venue/[locationId]/opportunities/[invitationId]">) {
  const { locationId, invitationId } = await params;
  const query = await searchParams;
  const base = `/venue/${locationId}`;
  const here = `${base}/opportunities/${invitationId}`;
  await requireLocation(locationId, `/opportunities/${invitationId}`);

  const data = await load<VenueOpportunity>("venue_opportunity", { p_invitation_id: invitationId });
  if (!data || data.location.id !== locationId) notFound();
  if (data.thread && data.thread.unread > 0) await rpc("mark_thread_read", { p_thread_id: data.thread.thread_id });

  const { invitation, brief, offers, selection, booking, location, slots } = data;
  const tz = brief.time_zone;
  const liveOffers = offers.filter((o) => o.status === "submitted");
  const reviseId = typeof query.revise === "string" ? query.revise : undefined;
  const revising = liveOffers.find((o) => o.proposal_id === reviseId);
  const canRevise = brief.status === "open" && location.can.propose && !["venue_not_live", "no_permission"].includes(data.blocked_reason ?? "");
  const canAddNew = data.can_propose && liveOffers.length < MAX_PACKAGES;
  const showComposer = revising ? canRevise : canAddNew;
  const selectedOffer = selection ? offers.find((o) => o.proposal_id === selection.proposal_id) : undefined;
  const canMessage = location.can.propose && ["open", "selected", "booked"].includes(brief.status);
  const undecided = ["invited", "viewed", "snoozed"].includes(invitation.status) && brief.status === "open" && offers.length === 0;

  const baseDraft = defaultOfferDraft(data);
  const initial = revising ? draftFromOffer(revising, baseDraft, brief) : baseDraft;

  return (
    <>
      <PageHeader
        back={{ href: base, label: "All requests" }}
        title={brief.occasion}
        description={
          <span>
            {headcount(brief.headcount_min, brief.headcount_max)} · {brief.area_label}
            {brief.status === "open" ? ` · respond ${relative(brief.response_deadline_at)}` : ""}
          </span>
        }
      />

      {query.sent === "new" ? (
        <Notice tone="good" role="status" title="Offer sent" className="mb-4">
          The organizer has been emailed. You can attach a menu or floor plan to the offer below.
        </Notice>
      ) : null}
      {query.sent === "revised" ? (
        <Notice tone="good" role="status" title="Updated offer sent" className="mb-4">
          The organizer now sees the new version.
        </Notice>
      ) : null}

      {selection?.status === "pending" && selectedOffer ? (
        <div className="mb-6">
          <SelectionPanel
            canConfirm={location.can.confirm}
            redirectTo={`${here}#booking`}
            selection={{
              selection_id: selection.id,
              label: selectedOffer.label,
              confirm_by: selection.confirm_by,
              contact_name: selection.contact_name ?? null,
              contact_phone: selection.contact_phone ?? null,
              contact_email: selection.contact_email ?? null,
              starts_at: selectedOffer.version.starts_at,
              time_zone: tz,
              headcount: selectedOffer.version.headcount_basis,
              space_name: selectedOffer.version.space_name,
              total_cents: selectedOffer.version.total_cents,
              due_now_cents: selectedOffer.version.due_now_cents,
              price_type: selectedOffer.version.price_type,
            }}
          />
        </div>
      ) : null}

      {booking ? (
        <Section title="Booking" id="booking">
          {selection?.contact_name || selection?.contact_email ? (
            <p className="mb-3 text-sm">
              Organizer: {[selection.contact_name, selection.contact_phone, selection.contact_email].filter(Boolean).join(" · ")}
            </p>
          ) : null}
          <BookingPanel booking={booking} viewerRole="venue" canAct={location.can.propose} />
        </Section>
      ) : null}

      <Section title="What they're looking for" id="brief" description="The organizer's name and contact details stay private until they choose your offer.">
        <Card>
          <BriefFacts brief={brief} />
          {invitation.reasons.length > 0 ? (
            <div className="mt-4 border-t border-line pt-4">
              <p className="text-sm font-semibold">Why we sent you this</p>
              <ul className="mt-1 flex flex-wrap gap-2">
                {invitation.reasons.map((reason) => (
                  <li key={reason}>
                    <Badge tone="info">{matchReasonLabel(reason)}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {invitation.needs_verification.length > 0 ? (
            <p className="mt-3 text-sm text-muted">
              You&apos;ll need to confirm you can provide: {invitation.needs_verification.map((k) => requirementLabel(k).toLowerCase()).join(", ")}.
            </p>
          ) : null}
        </Card>
      </Section>

      <Section
        title={offers.length === 0 ? "Your offer" : "Your offers"}
        id="offers"
        description={
          brief.status === "open"
            ? `${slots.taken} of ${slots.max} venue offers are in${slots.mine ? ", including yours" : ""}. You can send up to ${MAX_PACKAGES} packages.`
            : undefined
        }
      >
        {offers.length === 0 ? <p className="text-sm text-muted">You haven&apos;t sent an offer for this request.</p> : null}
        <ul className="space-y-4">
          {offers.map((offer) => {
            const status = PROPOSAL_STATUS[offer.status] ?? { label: offer.status, tone: "neutral" as const };
            const note = venueOfferNote(offer);
            const editable = offer.status === "submitted" && canRevise;
            return (
              <li key={offer.proposal_id}>
                <Card>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold">{offer.label}</h3>
                      <p className="text-sm text-muted">
                        {whenText(offer.version)} · version {offer.version.version_no}
                      </p>
                    </div>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </div>
                  <div className="mt-3">
                    <PriceHeadline version={offer.version} />
                  </div>
                  {note ? (
                    <Notice tone={note.tone} className="mt-3">
                      {note.text}
                    </Notice>
                  ) : null}
                  {offer.status_reason && offer.status !== "submitted" ? <p className="mt-2 text-sm text-muted">Reason: {offer.status_reason.replaceAll("_", " ")}</p> : null}

                  <div className="mt-4 flex flex-wrap gap-2">
                    {editable && offer.needs_reconfirmation ? (
                      <ActionForm action={runCommand} hidden={{ _command: "reconfirm_proposal", proposal_id: offer.proposal_id }}>
                        <SubmitButton pendingLabel="Reconfirming…">Reconfirm as is</SubmitButton>
                      </ActionForm>
                    ) : null}
                    {editable ? (
                      <LinkButton href={`${here}?revise=${offer.proposal_id}#compose`} variant="secondary">
                        Revise offer
                      </LinkButton>
                    ) : null}
                  </div>

                  <Details summary="Full offer as the organizer sees it" className="mt-4">
                    <QuoteBreakdown quote={offer.version.quote} />
                    <div className="mt-4">
                      <OfferTerms version={offer.version} showHandoff />
                    </div>
                    <div className="mt-4">
                      <p className="mb-1 text-sm font-semibold">How it fits their request</p>
                      <FitList fit={offer.fit} viewer="venue" />
                    </div>
                  </Details>

                  <div className="mt-4">
                    <p className="mb-2 text-sm font-semibold">Menus and floor plans</p>
                    <AttachmentList
                      attachments={offer.attachments}
                      actions={
                        location.can.propose
                          ? (attachment) => (
                              <ActionForm action={runCommand} confirm="Remove this file?" hidden={{ _command: "remove_attachment", attachment_id: attachment.id }}>
                                <SubmitButton variant="ghost" pendingLabel="Removing…">
                                  Remove
                                </SubmitButton>
                              </ActionForm>
                            )
                          : undefined
                      }
                    />
                    {offer.status === "submitted" && location.can.propose && offer.attachments.length < 5 ? (
                      <ActionForm
                        action={uploadAttachment}
                        encType="multipart/form-data"
                        resetOnSuccess
                        className="mt-2"
                        hidden={{ location_id: locationId, proposal_id: offer.proposal_id }}
                      >
                        <Field label="Attach a file" htmlFor={`file-${offer.proposal_id}`} hint="PDF, PNG, JPEG or WebP, up to 10 MB.">
                          <Input id={`file-${offer.proposal_id}`} name="file" type="file" required accept="application/pdf,image/png,image/jpeg,image/webp" />
                        </Field>
                        <SubmitButton variant="secondary" className="mt-2" pendingLabel="Uploading…">
                          Upload
                        </SubmitButton>
                      </ActionForm>
                    ) : null}
                  </div>

                  {offer.status === "submitted" && location.can.propose ? (
                    <Details summary="Withdraw this offer" className="mt-4">
                      <ActionForm
                        action={runCommand}
                        confirm="Withdraw this offer? The organizer will no longer be able to choose it."
                        hidden={{ _command: "withdraw_proposal", proposal_id: offer.proposal_id }}
                      >
                        <Field label="Reason" htmlFor={`withdraw-${offer.proposal_id}`} optional hint="Shared with the organizer.">
                          <Input id={`withdraw-${offer.proposal_id}`} name="reason" maxLength={300} />
                        </Field>
                        <SubmitButton variant="danger" className="mt-2" pendingLabel="Withdrawing…">
                          Withdraw offer
                        </SubmitButton>
                      </ActionForm>
                    </Details>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section
        title={revising ? `Revise "${revising.label}"` : offers.length > 0 ? "Send another package" : "Write your offer"}
        id="compose"
        description={
          revising
            ? "Sending creates a new version. The organizer is told what changed."
            : showComposer
              ? "Give the organizer everything they need to say yes: a clear price, what's included and your terms."
              : undefined
        }
      >
        {showComposer ? (
          <>
            {revising ? (
              <p className="mb-3">
                <LinkButton href={`${here}#offers`} variant="ghost">
                  Cancel revising
                </LinkButton>
              </p>
            ) : null}
            <OfferComposer
              key={`${revising?.proposal_id ?? "new"}:${revising?.version.version_no ?? offers.length}`}
              locationId={locationId}
              invitationId={invitationId}
              proposalId={revising?.proposal_id}
              brief={brief}
              spaces={data.spaces}
              templates={data.templates}
              needsVerification={invitation.needs_verification}
              initial={initial}
            />
          </>
        ) : (
          <Notice tone="neutral">
            {data.blocked_reason
              ? (BLOCKED_REASONS[data.blocked_reason] ?? "You can't send an offer for this request right now.")
              : `You've sent the maximum of ${MAX_PACKAGES} packages for this request. Revise or withdraw one to change what you're offering.`}
          </Notice>
        )}

        {undecided && location.can.propose ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <Card>
              <h3 className="text-base font-semibold">Not a fit?</h3>
              <p className="mt-1 text-sm text-muted">Passing frees the spot for another venue. The organizer isn&apos;t told who passed.</p>
              <ActionForm action={runCommand} className="mt-3" hidden={{ _command: "pass_invitation", invitation_id: invitationId, _redirect: base }}>
                <Field label="Reason" htmlFor="pass-reason" optional hint="Helps us send you better matches.">
                  <Input id="pass-reason" name="reason" maxLength={300} placeholder="Fully booked that night" />
                </Field>
                <SubmitButton variant="secondary" className="mt-2" pendingLabel="Passing…">
                  Pass on this request
                </SubmitButton>
              </ActionForm>
            </Card>
            <Card>
              <h3 className="text-base font-semibold">Need to check first?</h3>
              <p className="mt-1 text-sm text-muted">
                Snooze it and we&apos;ll remind you. The deadline ({instant(brief.response_deadline_at, tz)}) doesn&apos;t move.
              </p>
              <ActionForm action={runCommand} className="mt-3" hidden={{ _command: "snooze_invitation", invitation_id: invitationId }}>
                <Field label="Remind me in" htmlFor="snooze-hours">
                  <Select id="snooze-hours" name="hours" defaultValue="24">
                    <option value="4">4 hours</option>
                    <option value="24">1 day</option>
                    <option value="48">2 days</option>
                  </Select>
                </Field>
                <SubmitButton variant="secondary" className="mt-2" pendingLabel="Snoozing…">
                  Snooze
                </SubmitButton>
              </ActionForm>
            </Card>
          </div>
        ) : null}
      </Section>

      <Section title="Messages with the organizer" id="messages" description="Ask a question before you quote, or answer theirs.">
        <Card>
          <MessageThread
            thread={data.thread}
            viewerRole="venue"
            requestId={brief.request_id}
            locationId={locationId}
            timeZone={tz}
            canReply={canMessage}
            otherName="the organizer"
            idPrefix="venue-thread"
          />
        </Card>
      </Section>
    </>
  );
}
