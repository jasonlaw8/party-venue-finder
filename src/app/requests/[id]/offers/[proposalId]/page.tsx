import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { runCommand } from "@/app/actions/command";
import { ActionForm, SubmitButton } from "@/components/forms";
import { AttachmentList, FitList, MoneyDue, OfferTerms, PriceHeadline, QuoteBreakdown, offerStateNote } from "@/components/offer";
import { MessageThread } from "@/components/thread";
import { Badge, Card, Checkbox, Container, Field, Input, Notice, PageHeader, Section } from "@/components/ui";
import { instant, money } from "@/lib/format";
import { PROPOSAL_STATUS, VENUE_TYPES } from "@/lib/labels";
import { load, rpc } from "@/lib/rpc";
import { requireViewer } from "@/lib/supabase/server";
import type { OrganizerRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Offer", robots: { index: false } };

export default async function OfferPage({ params }: PageProps<"/requests/[id]/offers/[proposalId]">) {
  const { id, proposalId } = await params;
  const viewer = await requireViewer(`/requests/${id}/offers/${proposalId}`);
  const data = await load<OrganizerRequest>("organizer_request", { p_request_id: id });
  const offer = data?.offers.find((o) => o.proposal_id === proposalId);
  if (!data || !offer) notFound();

  const { request, selection } = data;
  const version = offer.version;
  const tz = request.time_zone;
  if (offer.thread && offer.thread.unread > 0) await rpc("mark_thread_read", { p_thread_id: offer.thread.thread_id });

  const note = offerStateNote(offer);
  const chosen = offer.status === "selected" || offer.status === "booked";
  const canAccept = request.status === "open" && offer.status === "submitted" && !offer.needs_reconfirmation && !offer.is_expired;
  const statusLabel = offer.status === "selected" ? "Selected — waiting for the venue" : offer.status === "declined" ? "Venue couldn't confirm" : PROPOSAL_STATUS[offer.status]?.label;

  return (
    <Container>
      <PageHeader
        back={{ href: `/requests/${id}#offers`, label: `All offers for ${request.occasion}` }}
        title={offer.location.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {offer.status !== "submitted" ? <Badge tone={PROPOSAL_STATUS[offer.status]?.tone}>{statusLabel}</Badge> : null}
            <span>
              {offer.label} · {VENUE_TYPES[offer.location.venue_type] ?? "Venue"}
              {offer.location.area ? ` in ${offer.location.area}` : ""}
            </span>
          </span>
        }
      />

      {note ? (
        <Notice tone={note.tone} className="mb-4" role="status">
          {note.text}
        </Notice>
      ) : null}

      {chosen ? (
        <Notice tone={offer.status === "booked" ? "good" : "info"} className="mb-4" title={offer.status === "booked" ? "This is your booking" : "You selected this offer"}>
          {offer.status === "selected" && selection ? (
            <p>
              The venue has until {instant(selection.confirm_by, tz)} to confirm.{" "}
              {version.due_now_cents > 0 ? `They'll ask you for ${money(version.due_now_cents)} to hold the date. Pay the venue directly.` : ""}
            </p>
          ) : null}
          {offer.location.address || offer.location.phone ? (
            <p className="mt-1">
              {offer.location.address}
              {offer.location.phone ? ` · ${offer.location.phone}` : ""}
            </p>
          ) : null}
        </Notice>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <PriceHeadline version={version} brief={request} />
            <div className="mt-4">
              <MoneyDue version={version} />
            </div>
            <h2 className="mt-6 font-semibold">Price breakdown</h2>
            <div className="mt-2">
              <QuoteBreakdown quote={version.quote} />
            </div>
          </Card>

          <Card>
            <h2 className="mb-3 font-semibold">What you&apos;d be booking</h2>
            <OfferTerms version={version} showHandoff={chosen} />
          </Card>

          {offer.attachments.length > 0 ? (
            <Card>
              <h2 className="mb-3 font-semibold">Menus and files</h2>
              <AttachmentList attachments={offer.attachments} />
            </Card>
          ) : null}
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <h2 className="mb-3 font-semibold">How it fits your request</h2>
            <FitList fit={offer.fit} />
          </Card>

          {offer.location.description ? (
            <Card>
              <h2 className="font-semibold">About {offer.location.name}</h2>
              <p className="mt-2 whitespace-pre-line text-sm text-muted">{offer.location.description}</p>
              {offer.location.website_url ? (
                <a href={offer.location.website_url} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-flex min-h-9 items-center text-sm font-medium text-brand-800 underline">
                  Visit their website<span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : null}
            </Card>
          ) : null}

          {canAccept ? (
            <Card className="border-brand-600">
              <h2 className="text-lg font-semibold">Choose this offer</h2>
              <p className="mt-1 text-sm text-muted">
                Choosing tells {offer.location.name} you want to book on these terms. They then complete the booking and confirm. Other venues are put on
                hold, not turned away, until it&apos;s confirmed.
              </p>
              <ActionForm
                action={runCommand}
                className="mt-4 space-y-4"
                hidden={{ _command: "select_proposal", proposal_id: offer.proposal_id, version_id: version.id, _redirect: `/requests/${id}` }}
              >
                <Field label="Your name" htmlFor="contact_name" hint="Shared with this venue so they can complete your booking.">
                  <Input id="contact_name" name="contact_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={viewer.full_name ?? ""} aria-describedby="contact_name-hint" />
                </Field>
                <Field label="Phone number" htmlFor="contact_phone" optional hint="Helps the venue reach you about deposits or changes.">
                  <Input id="contact_phone" name="contact_phone" type="tel" autoComplete="tel" maxLength={40} defaultValue={viewer.phone ?? ""} aria-describedby="contact_phone-hint" />
                </Field>
                <Checkbox
                  name="accept_terms"
                  required
                  label="I accept this offer's price, terms and cancellation policy"
                  hint={`My name, email (${viewer.email}) and phone number will be shared with ${offer.location.name}.`}
                />
                <SubmitButton pendingLabel="Sending to the venue…" className="w-full">
                  Choose {offer.location.name}
                </SubmitButton>
                <p className="text-sm text-muted">
                  {version.due_now_cents > 0
                    ? `The venue will collect ${money(version.due_now_cents)} from you directly to hold the date.`
                    : "Nothing is due now."}{" "}
                  You pay the venue, never Party Venue Finder.
                </p>
              </ActionForm>
            </Card>
          ) : null}
        </div>
      </div>

      <Section title={`Messages with ${offer.location.name}`} id="messages">
        <Card>
          <MessageThread
            thread={offer.thread}
            viewerRole="organizer"
            requestId={id}
            locationId={offer.location.id}
            timeZone={tz}
            canReply={["open", "selected", "booked"].includes(request.status) && ["submitted", "selected", "booked"].includes(offer.status)}
            otherName={offer.location.name}
            idPrefix="offer"
          />
        </Card>
      </Section>
    </Container>
  );
}
