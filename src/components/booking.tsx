import { runCommand } from "@/app/actions/command";
import { ActionForm, Details, SubmitButton } from "@/components/forms";
import { OfferTerms, QuoteBreakdown } from "@/components/offer";
import { Badge, Facts, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { instant, localDate, localTime, money, serverNow } from "@/lib/format";
import { DEPOSIT_STATUS, REFUND_STATUS } from "@/lib/labels";
import type { Booking, BookingChange } from "@/lib/types";

const BOOKING_STATUS: Record<string, { label: string; tone: "good" | "bad" | "neutral" }> = {
  confirmed: { label: "Confirmed", tone: "good" },
  cancelled: { label: "Cancelled", tone: "bad" },
  completed: { label: "Completed", tone: "neutral" },
  no_show: { label: "No-show", tone: "bad" },
};

const VERIFICATION: Record<string, string> = {
  card_processor_record: "Card payment record",
  reservation_system_record: "Reservation system record",
  cash_or_check_received: "Cash or check received",
  signed_agreement: "Signed agreement",
};

function changeSummary(change: BookingChange): string {
  const parts: string[] = [];
  if (change.new_headcount !== null) parts.push(`${change.new_headcount} guests`);
  if (change.new_local_date) parts.push(localDate(change.new_local_date));
  if (change.new_start_time) parts.push(`${localTime(change.new_start_time)}${change.new_end_time ? ` – ${localTime(change.new_end_time)}` : ""}`);
  if (change.new_total_cents !== null) parts.push(`new total ${money(change.new_total_cents)}`);
  return parts.join(" · ") || "See note";
}

/** The booking record, shared by the organizer's and the venue's pages. */
export function BookingPanel({ booking, viewerRole, canAct = true }: { booking: Booking; viewerRole: "organizer" | "venue"; canAct?: boolean }) {
  const status = BOOKING_STATUS[booking.status] ?? { label: booking.status, tone: "neutral" as const };
  const tz = booking.time_zone || booking.terms.time_zone;
  const active = booking.status === "confirmed";
  const pending = booking.changes.find((c) => c.status === "proposed");
  const started = new Date(booking.starts_at).getTime() <= serverNow();
  const other = viewerRole === "organizer" ? "the venue" : "the organizer";

  return (
    <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-muted">Booking reference</p>
          <p className="text-2xl font-bold tracking-tight">{booking.reference}</p>
        </div>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>

      <Facts
        className="mt-4"
        items={[
          { label: "Venue", value: booking.terms.venue_name },
          { label: "Address", value: booking.terms.venue_address },
          { label: "When", value: `${instant(booking.starts_at, tz)} until ${instant(booking.ends_at, tz, { zone: false }).split(", ").at(-1)}` },
          { label: "Guests", value: String(booking.headcount) },
          { label: "Total", value: money(booking.total_cents) },
          { label: "Deposit", value: DEPOSIT_STATUS[booking.deposit_status] ?? booking.deposit_status },
          ...(viewerRole === "venue"
            ? [
                { label: "Payment verified by", value: booking.payment_verification ? VERIFICATION[booking.payment_verification] : null },
                { label: "Payment note", value: booking.payment_note },
                { label: "Your reference", value: booking.venue_reference },
                { label: "Organizer", value: [booking.contact_name, booking.contact_email, booking.contact_phone].filter(Boolean).join(" · ") },
              ]
            : [{ label: "Venue's reference", value: booking.venue_reference }]),
          { label: "Final guest count due", value: booking.final_headcount_due_at ? instant(booking.final_headcount_due_at, tz, { zone: false }) : null },
          { label: "Confirmed", value: instant(booking.confirmed_at, tz, { zone: false }) },
        ]}
      />

      {booking.status === "cancelled" ? (
        <Notice tone="bad" className="mt-4" title={`Cancelled by ${booking.cancelled_by_role === viewerRole ? "you" : booking.cancelled_by_role === "admin" ? "our support team" : other}`}>
          <p>{booking.cancel_reason}</p>
          <p className="mt-1">
            <strong>Refund status:</strong> {REFUND_STATUS[booking.refund_status] ?? booking.refund_status}
            {booking.refund_note ? ` — ${booking.refund_note}` : ""}
          </p>
          <p className="mt-1">Refunds are handled by the venue under the cancellation terms below.</p>
        </Notice>
      ) : null}

      <div className="mt-4 space-y-3">
        <Details summary="Agreed terms and price">
          <p className="mb-3 text-sm text-muted">This is the offer exactly as it was when the booking was confirmed{booking.change_seq > 0 ? ", plus the accepted changes listed below" : ""}.</p>
          <OfferTerms version={booking.terms} showHandoff />
          <div className="mt-4">
            <QuoteBreakdown quote={booking.terms.quote} />
          </div>
        </Details>

        {booking.changes.length > 0 ? (
          <Details summary={`Changes (${booking.changes.length})`} open={Boolean(pending)}>
            <ol className="space-y-3 text-sm">
              {booking.changes.map((change) => {
                const mine = change.proposed_by_role === viewerRole;
                return (
                  <li key={change.id} className="rounded-lg border border-line p-3">
                    <p className="font-medium">
                      {mine ? "You" : other.replace(/^t/, "T")} asked: {changeSummary(change)}
                    </p>
                    {change.note ? <p className="mt-1 whitespace-pre-line text-muted">{change.note}</p> : null}
                    <p className="mt-1 text-muted">
                      {change.status === "proposed"
                        ? mine
                          ? `Waiting for ${other} to reply. The booking is unchanged until then.`
                          : "Waiting for your reply. The booking is unchanged until you accept."
                        : change.status === "accepted"
                          ? "Accepted"
                          : change.status === "rejected"
                            ? "Declined. The booking stayed as it was."
                            : "Withdrawn"}
                    </p>
                    {change.status === "proposed" && !mine && active && canAct ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <ActionForm action={runCommand} hidden={{ _command: "respond_booking_change", change_id: change.id, accept: "yes" }}>
                          <SubmitButton pendingLabel="Accepting…">Accept change</SubmitButton>
                        </ActionForm>
                        <ActionForm action={runCommand} hidden={{ _command: "respond_booking_change", change_id: change.id, accept: "no" }}>
                          <SubmitButton variant="secondary" pendingLabel="Declining…">
                            Decline
                          </SubmitButton>
                        </ActionForm>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </Details>
        ) : null}

        {active && canAct && !pending && !started ? (
          <Details summary="Request a change">
            <ActionForm action={runCommand} hidden={{ _command: "propose_booking_change", booking_id: booking.id }} className="space-y-4" resetOnSuccess>
              <p className="text-sm text-muted">Fill in only what should change. Nothing changes until {other} accepts.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="New guest count" htmlFor={`${booking.id}-headcount`} optional>
                  <Input id={`${booking.id}-headcount`} name="new_headcount" inputMode="numeric" />
                </Field>
                <Field label="New date" htmlFor={`${booking.id}-date`} optional>
                  <Input id={`${booking.id}-date`} name="new_local_date" type="date" />
                </Field>
                <Field label="New start time" htmlFor={`${booking.id}-start`} optional>
                  <Input id={`${booking.id}-start`} name="new_start_time" type="time" />
                </Field>
                <Field label="New end time" htmlFor={`${booking.id}-end`} optional>
                  <Input id={`${booking.id}-end`} name="new_end_time" type="time" />
                </Field>
                {viewerRole === "venue" ? (
                  <Field label="New total" htmlFor={`${booking.id}-total`} optional hint="In dollars, if the price changes.">
                    <Input id={`${booking.id}-total`} name="new_total" inputMode="decimal" />
                  </Field>
                ) : null}
              </div>
              <Field label="Note" htmlFor={`${booking.id}-note`} optional>
                <Textarea id={`${booking.id}-note`} name="note" rows={2} maxLength={1000} />
              </Field>
              <SubmitButton variant="secondary" pendingLabel="Sending…">
                Send change request
              </SubmitButton>
            </ActionForm>
          </Details>
        ) : null}

        {active && canAct ? (
          <Details summary="Cancel this booking">
            <ActionForm
              action={runCommand}
              hidden={{ _command: "cancel_booking", booking_id: booking.id }}
              confirm="Cancel this booking? This can't be undone."
              className="space-y-4"
            >
              <Notice tone="warn" title="Before you cancel">
                <p className="whitespace-pre-line">
                  <strong>Cancellation terms:</strong> {booking.terms.cancellation_terms || "No cancellation terms were stated on the offer."}
                </p>
                <p className="mt-1">
                  {viewerRole === "organizer"
                    ? "Any refund is handled by the venue. They'll record the refund status here."
                    : "The organizer is told straight away. You'll be asked to record the refund status."}
                </p>
              </Notice>
              <Field label="Reason" htmlFor={`${booking.id}-cancel-reason`} hint={`Shared with ${other}.`}>
                <Textarea id={`${booking.id}-cancel-reason`} name="reason" rows={2} required minLength={3} maxLength={1000} />
              </Field>
              <SubmitButton variant="danger" pendingLabel="Cancelling…">
                Cancel booking
              </SubmitButton>
            </ActionForm>
          </Details>
        ) : null}

        {viewerRole === "venue" && booking.status === "cancelled" && canAct ? (
          <Details summary="Record the refund status" open={booking.refund_status === "venue_managed_pending"}>
            <ActionForm action={runCommand} hidden={{ _command: "record_refund", booking_id: booking.id }} className="space-y-4">
              <Field label="Refund status" htmlFor={`${booking.id}-refund`}>
                <Select id={`${booking.id}-refund`} name="refund_status" defaultValue={booking.refund_status}>
                  {Object.entries(REFUND_STATUS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Note for the organizer" htmlFor={`${booking.id}-refund-note`} optional>
                <Input id={`${booking.id}-refund-note`} name="note" maxLength={500} defaultValue={booking.refund_note ?? ""} />
              </Field>
              <SubmitButton variant="secondary" pendingLabel="Saving…">
                Save refund status
              </SubmitButton>
            </ActionForm>
          </Details>
        ) : null}

        {viewerRole === "venue" && active && started && canAct ? (
          <Details summary="Record how it went" open>
            <div className="flex flex-wrap gap-2">
              <ActionForm action={runCommand} hidden={{ _command: "record_outcome", booking_id: booking.id, outcome: "completed" }}>
                <SubmitButton pendingLabel="Saving…">The event took place</SubmitButton>
              </ActionForm>
              <ActionForm action={runCommand} hidden={{ _command: "record_outcome", booking_id: booking.id, outcome: "no_show" }} confirm="Record this booking as a no-show?">
                <SubmitButton variant="secondary" pendingLabel="Saving…">
                  The group didn&apos;t show up
                </SubmitButton>
              </ActionForm>
            </div>
          </Details>
        ) : null}
      </div>
    </div>
  );
}
