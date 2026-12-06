import type { ReactNode } from "react";
import { Badge, Facts, cx } from "@/components/ui";
import { fileSize, headcount, instant, localDate, localTime, money, relative } from "@/lib/format";
import { AVAILABILITY, PRICE_TYPES, SPACE_KINDS, requirementLabel, type Tone } from "@/lib/labels";
import { assessBudget, type QuoteResult } from "@/lib/quote/engine";
import type { Attachment, Brief, Offer, OfferFit, OfferVersion } from "@/lib/types";

/** Pieces used wherever an offer is shown: organizer, venue and shared shortlist. */

type BudgetBrief = Pick<Brief, "budget_type" | "budget_cents" | "budget_strict">;

export function budgetVerdict(quote: QuoteResult, brief: BudgetBrief): { tone: Tone; label: string } | null {
  const verdict = assessBudget(quote, { type: brief.budget_type, cents: brief.budget_cents });
  if (verdict === "within_budget") return { tone: "good", label: "Within your budget" };
  if (verdict === "over_budget") return { tone: "bad", label: "Over your budget" };
  if (verdict === "not_guaranteed") return { tone: "warn", label: "Could exceed your budget" };
  return null;
}

export function PriceHeadline({ version, brief }: { version: OfferVersion; brief?: BudgetBrief }) {
  const quote = version.quote;
  const type = PRICE_TYPES[version.price_type];
  const verdict = brief ? budgetVerdict(quote, brief) : null;
  const guestPay = version.price_type === "guest_pay";
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={version.price_type === "fixed_total" ? "good" : version.price_type === "guest_pay" ? "neutral" : "warn"}>{type.label}</Badge>
        {verdict ? <Badge tone={verdict.tone}>{verdict.label}</Badge> : null}
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight">
        {guestPay ? (
          quote.guest_per_person_cents > 0 ? (
            <>
              About {money(quote.guest_per_person_cents)} <span className="text-base font-medium text-muted">per guest, paid by each guest</span>
            </>
          ) : (
            "Guests pay for what they order"
          )
        ) : quote.range && quote.range.low.total_cents !== quote.range.high.total_cents ? (
          <>
            {money(quote.range.low.total_cents)} – {money(quote.range.high.total_cents)}
          </>
        ) : (
          money(version.total_cents)
        )}
      </p>
      {!guestPay ? (
        <p className="text-sm text-muted">
          {quote.range && quote.range.low.headcount !== quote.range.high.headcount
            ? `For ${quote.range.low.headcount} to ${quote.range.high.headcount} guests · ${money(quote.per_person_cents)} per person at ${quote.headcount_basis}`
            : `${money(quote.per_person_cents)} per person for ${quote.headcount_basis} guests`}
        </p>
      ) : null}
      <p className="mt-1 text-sm text-muted">{type.help}</p>
    </div>
  );
}

export function MoneyDue({ version }: { version: OfferVersion }) {
  const quote = version.quote;
  if (version.price_type === "guest_pay" && version.due_now_cents === 0) {
    return <p className="text-sm">Nothing is due from the host.</p>;
  }
  return (
    <dl className="grid grid-cols-2 gap-3 text-sm">
      <div className="rounded-lg bg-surface p-3">
        <dt className="text-muted">Due to hold the date</dt>
        <dd className="text-lg font-semibold">{version.due_now_cents > 0 ? money(version.due_now_cents) : "Nothing"}</dd>
        {quote.deposit && quote.deposit.cents > 0 ? (
          <dd className="text-muted">{quote.deposit.credited ? "Comes off your final bill" : "Charged in addition to the total"}</dd>
        ) : null}
      </div>
      <div className="rounded-lg bg-surface p-3">
        <dt className="text-muted">{quote.deposit?.credited ? "Remaining after that" : "Balance"}</dt>
        <dd className="text-lg font-semibold">{money(quote.balance_cents)}</dd>
        <dd className="text-muted">Paid to the venue</dd>
      </div>
    </dl>
  );
}

const GRATUITY: Record<string, string> = {
  included_in_prices: "included in the prices",
  charged: "listed above",
  not_included: "not included, so tip as you normally would",
};

export function QuoteBreakdown({ quote }: { quote: QuoteResult }) {
  const hostLines = quote.lines.filter((line) => line.payer === "organizer");
  const guestLines = quote.lines.filter((line) => line.payer === "guests");
  return (
    <div className="text-sm">
      {hostLines.length > 0 ? (
        <table className="w-full">
          <caption className="sr-only">Price breakdown for the host</caption>
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th scope="col" className="py-1.5 font-medium">Item</th>
              <th scope="col" className="py-1.5 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {hostLines.map((line, index) => (
              <tr key={index} className="border-b border-line align-top">
                <td className="py-1.5 pr-3">
                  {line.label}
                  {line.quantity && line.unit_cents !== null && line.quantity !== 1 ? (
                    <span className="text-muted">
                      {" "}
                      · {line.quantity} × {money(line.unit_cents)}
                    </span>
                  ) : null}
                  {line.variable ? <span className="text-muted"> · estimate, billed on what&apos;s ordered</span> : null}
                </td>
                <td className="py-1.5 text-right tabular-nums">{money(line.amount_cents, { whole: false })}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <th scope="row" className="py-2 text-left">
                Total for {quote.headcount_basis} guests
              </th>
              <td className="py-2 text-right tabular-nums">{money(quote.total_cents, { whole: false })}</td>
            </tr>
          </tfoot>
        </table>
      ) : null}
      {guestLines.length > 0 ? (
        <div className="mt-3">
          <p className="font-medium">Paid by guests themselves</p>
          <ul className="mt-1 space-y-1 text-muted">
            {guestLines.map((line, index) => (
              <li key={index} className="flex justify-between gap-3">
                <span>
                  {line.label}
                  {line.variable ? " (estimate)" : ""}
                </span>
                <span className="tabular-nums">{money(line.amount_cents, { whole: false })}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {quote.minimum ? (
        <p className="mt-3 text-muted">
          Food and drink minimum: {money(quote.minimum.required_cents)}.{" "}
          {quote.minimum.shortfall_cents > 0
            ? `The menu above comes to ${money(quote.minimum.eligible_cents)}, so ${money(quote.minimum.shortfall_cents)} is added to reach the minimum.`
            : "The menu above already meets it."}
        </p>
      ) : null}
      <p className="mt-2 text-muted">
        {quote.flags.taxes_unresolved
          ? "Tax is not included in this total."
          : quote.lines.some((line) => line.kind === "tax")
            ? "Tax is listed above."
            : "Tax is included in the prices."}{" "}
        Gratuity is {GRATUITY[quote.flags.gratuity]}.
      </p>
    </div>
  );
}

export function fitIssues(fit: OfferFit): string[] {
  const issues: string[] = [];
  for (const item of fit.must_haves) if (!item.confirmed) issues.push(`${requirementLabel(item.key)} not confirmed`);
  if (fit.privacy_required && !fit.privacy_met) issues.push("Not the private space you required");
  if (!fit.minors_confirmed) issues.push("Under-21 guests not confirmed");
  if (!fit.covers_headcount) issues.push("Doesn't cover your full guest range");
  return issues;
}

export function FitList({ fit, viewer = "organizer" }: { fit: OfferFit; viewer?: "organizer" | "venue" | "guest" }) {
  const your = viewer === "venue" ? "their" : "your";
  const rows: { ok: boolean; soft?: boolean; label: string }[] = [
    ...fit.must_haves.map((m) => ({ ok: m.confirmed, label: `${requirementLabel(m.key)} (must-have)${m.confirmed ? "" : ": not confirmed"}` })),
    ...(fit.privacy_required || !fit.privacy_met
      ? [{ ok: fit.privacy_met, soft: !fit.privacy_required, label: fit.privacy_met ? `Meets ${your} privacy request` : `Not the kind of space ${viewer === "venue" ? "they" : "you"} asked for` }]
      : []),
    { ok: fit.covers_headcount, label: fit.covers_headcount ? `Covers ${your} guest count` : `Doesn't cover ${your} full guest range` },
    ...(fit.minors_confirmed ? [] : [{ ok: false, label: "Under-21 guests at this time: not confirmed" }]),
    ...(fit.is_alternative_date ? [{ ok: false, soft: true, label: `A different date from the ones ${viewer === "venue" ? "they" : "you"} listed` }] : []),
    ...fit.preferences.map((p) => ({ ok: p.met, soft: true, label: `${requirementLabel(p.key)} (nice to have)${p.met ? "" : ": not offered"}` })),
  ];
  return (
    <ul className="space-y-1.5 text-sm">
      {rows.map((row) => (
        <li key={row.label} className="flex gap-2">
          <span aria-hidden="true" className={cx("font-bold", row.ok ? "text-emerald-700" : row.soft ? "text-amber-700" : "text-red-700")}>
            {row.ok ? "✓" : row.soft ? "•" : "✕"}
          </span>
          <span>
            <span className="sr-only">{row.ok ? "Yes: " : row.soft ? "Note: " : "No: "}</span>
            {row.label}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function whenText(version: Pick<OfferVersion, "local_date" | "start_time" | "end_time">): string {
  return `${localDate(version.local_date)}, ${localTime(version.start_time.slice(0, 5))} – ${localTime(version.end_time.slice(0, 5))}`;
}

export function AvailabilityNote({ version }: { version: OfferVersion }) {
  return (
    <span>
      {AVAILABILITY[version.availability_status]}
      {version.availability_status === "hold" && version.hold_until ? ` until ${instant(version.hold_until, version.time_zone)}` : ""}
      <span className="text-muted"> · checked {relative(version.availability_as_of)}</span>
    </span>
  );
}

export function OfferTerms({ version, showHandoff }: { version: OfferVersion; showHandoff?: boolean }) {
  return (
    <Facts
      items={[
        { label: "When", value: whenText(version) },
        { label: "Space", value: `${version.space_name} (${SPACE_KINDS[version.space_kind] ?? version.space_kind})` },
        { label: "Guests covered", value: headcount(version.headcount_min, version.headcount_max) },
        { label: "Availability", value: <AvailabilityNote version={version} /> },
        { label: "Seating", value: version.seating },
        { label: "What's included", value: version.inclusions },
        { label: "Drinks", value: version.bar_rules },
        { label: "Checks and payment", value: version.check_rules },
        { label: "Final guest count", value: version.guarantee ?? `Due ${version.final_headcount_days} days before the event` },
        { label: "Cancellation", value: version.cancellation_terms },
        { label: "Note from the venue", value: version.venue_note },
        { label: "Offer valid until", value: instant(version.expires_at, version.time_zone) },
        ...(showHandoff
          ? [
              { label: "How to complete the booking", value: version.handoff_instructions },
              {
                label: "Booking link",
                value: version.handoff_url ? (
                  <a href={version.handoff_url} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-800 underline">
                    Open the venue&apos;s booking page<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : null,
              },
              { label: "Event contact", value: [version.event_contact_name, version.event_contact_phone].filter(Boolean).join(" · ") },
            ]
          : []),
        {
          label: "Links",
          value:
            version.links.length > 0 ? (
              <ul>
                {version.links.map((link) => (
                  <li key={link.url}>
                    <a href={link.url} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-brand-800 underline">
                      {link.label}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : null,
        },
      ]}
    />
  );
}

export function AttachmentList({ attachments, actions }: { attachments: Attachment[]; actions?: (attachment: Attachment) => ReactNode }) {
  if (attachments.length === 0) return null;
  return (
    <ul className="divide-y divide-line rounded-lg border border-line text-sm">
      {attachments.map((attachment) => (
        <li key={attachment.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <a href={`/files/${attachment.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center font-medium text-brand-800 underline">
            {attachment.file_name}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <span className="flex items-center gap-3 text-muted">
            {fileSize(attachment.size_bytes)}
            {actions ? actions(attachment) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function offerStateNote(offer: Offer): { tone: Tone; text: string } | null {
  if (offer.status === "submitted" && offer.needs_reconfirmation) {
    return { tone: "warn", text: "Waiting for the venue to reconfirm after your changes. You can't accept it until they do." };
  }
  if (offer.status === "submitted" && offer.is_expired) return { tone: "neutral", text: "This offer has expired." };
  if (offer.status === "submitted" && !offer.fit.written_for_current_brief) {
    return { tone: "warn", text: "This offer was written before your latest changes." };
  }
  return null;
}
