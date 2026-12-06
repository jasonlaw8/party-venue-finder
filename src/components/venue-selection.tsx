import { runCommand } from "@/app/actions/command";
import { ActionForm, Details, SubmitButton } from "@/components/forms";
import { Facts, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { instant, money, relative } from "@/lib/format";
import { DECLINE_REASONS } from "@/lib/labels";

/** What the venue needs to confirm (or decline) an offer the organizer selected. */
export type PendingSelection = {
  selection_id: string;
  label: string;
  confirm_by: string;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  starts_at: string;
  time_zone: string;
  headcount: number;
  space_name: string;
  total_cents: number;
  due_now_cents: number;
  price_type: string;
};

export function SelectionPanel({ selection, canConfirm, redirectTo }: { selection: PendingSelection; canConfirm: boolean; redirectTo: string }) {
  const id = selection.selection_id;
  const depositDue = selection.due_now_cents > 0;
  return (
    <div className="rounded-xl border-2 border-brand-700 bg-white p-5 shadow-sm">
      <h3 className="text-lg font-semibold">The organizer chose your offer: {selection.label}</h3>
      <p className="mt-1 text-sm">
        Confirm by <strong>{instant(selection.confirm_by, selection.time_zone)}</strong> ({relative(selection.confirm_by)}). After that the request goes
        back to other venues.
      </p>
      <Facts
        className="mt-4"
        items={[
          { label: "When", value: instant(selection.starts_at, selection.time_zone) },
          { label: "Guests", value: String(selection.headcount) },
          { label: "Space", value: selection.space_name },
          { label: "Total", value: selection.price_type === "guest_pay" ? "Guests pay their own way" : money(selection.total_cents) },
          { label: "Due at booking", value: depositDue ? money(selection.due_now_cents) : "Nothing" },
          { label: "Organizer", value: selection.contact_name },
          { label: "Phone", value: selection.contact_phone },
          { label: "Email", value: selection.contact_email },
        ]}
      />
      <p className="mt-3 text-sm text-muted">
        Contact the organizer directly to take any deposit or signed agreement. We don&apos;t process payments. Confirm here only once the space is
        truly theirs.
      </p>

      {canConfirm ? (
        <ActionForm action={runCommand} className="mt-4 space-y-4" hidden={{ _command: "confirm_selection", selection_id: id, _redirect: redirectTo }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Deposit" htmlFor={`deposit-${id}`}>
              <Select id={`deposit-${id}`} name="deposit_status" defaultValue={depositDue ? "collected_by_venue" : "not_required"} required>
                {depositDue ? null : <option value="not_required">No deposit required</option>}
                <option value="collected_by_venue">We collected it</option>
                <option value="waived">We&apos;re waiving it</option>
              </Select>
            </Field>
            <Field label="How did you verify payment?" htmlFor={`verification-${id}`} hint="Needed if you collected a deposit.">
              <Select id={`verification-${id}`} name="payment_verification" defaultValue="">
                <option value="">Not applicable</option>
                <option value="card_processor_record">Card payment record</option>
                <option value="reservation_system_record">Reservation system record</option>
                <option value="cash_or_check_received">Cash or check received</option>
                <option value="signed_agreement">Signed agreement</option>
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your reservation number" htmlFor={`reference-${id}`} optional>
              <Input id={`reference-${id}`} name="venue_reference" maxLength={120} />
            </Field>
            <Field label="Payment note" htmlFor={`payment-note-${id}`} optional>
              <Input id={`payment-note-${id}`} name="payment_note" maxLength={300} />
            </Field>
          </div>
          <SubmitButton pendingLabel="Confirming…">Confirm this booking</SubmitButton>
        </ActionForm>
      ) : (
        <Notice tone="warn" className="mt-4">
          Your role can&apos;t confirm bookings. Ask an owner or a manager with confirmation rights to confirm this one.
        </Notice>
      )}

      <Details summary="We can't take this booking" className="mt-4">
        <ActionForm
          action={runCommand}
          className="space-y-4"
          confirm="Decline this booking? The organizer is told and the request goes back to other venues."
          hidden={{ _command: "decline_selection", selection_id: id, _redirect: redirectTo }}
        >
          <Field label="Reason" htmlFor={`decline-${id}`}>
            <Select id={`decline-${id}`} name="reason_code" required defaultValue="unavailable">
              {Object.entries(DECLINE_REASONS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Note for the organizer" htmlFor={`decline-note-${id}`} optional>
            <Textarea id={`decline-note-${id}`} name="note" rows={2} maxLength={300} />
          </Field>
          <SubmitButton variant="danger" pendingLabel="Declining…">
            Decline booking
          </SubmitButton>
        </ActionForm>
      </Details>
    </div>
  );
}
