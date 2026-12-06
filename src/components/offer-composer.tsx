"use client";

import { useMemo, useState, type ReactNode } from "react";
import { saveTemplate, submitProposal } from "@/app/actions/venue";
import { ActionForm, SubmitButton } from "@/components/forms";
import { QuoteBreakdown } from "@/components/offer";
import { Badge, Button, Checkbox, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { localDate, localTime, money } from "@/lib/format";
import { PRICE_TYPES, SPACE_KINDS, requirementLabel, type Tone } from "@/lib/labels";
import { applyTemplate, templatePayload, toQuoteInput, type DraftCharge, type DraftItem, type OfferDraft } from "@/lib/offer-draft";
import { assessBudget, calculateQuote, validateQuoteInput, type QuoteResult } from "@/lib/quote/engine";
import type { Brief, OfferTemplate, Space } from "@/lib/types";

/**
 * The form venue staff use to write an offer. Everything typed here feeds a
 * live price preview, so staff see exactly what the organizer will see before
 * sending. The server calculates the price again when the offer is sent.
 */

type Props = {
  locationId: string;
  invitationId: string;
  /** Set when revising an existing offer. */
  proposalId?: string;
  brief: Brief;
  spaces: Space[];
  templates: OfferTemplate[];
  needsVerification: string[];
  initial: OfferDraft;
};

const ITEM_KINDS: Record<DraftItem["kind"], string> = {
  food: "Food",
  beverage: "Drinks",
  activity: "Activity",
  room_fee: "Room fee",
  other: "Other",
};

const CHARGE_KINDS: Record<DraftCharge["kind"], string> = {
  service_charge: "Service charge",
  gratuity: "Gratuity",
  admin_fee: "Admin fee",
  tax: "Tax",
  other: "Other fee",
};

const CHARGE_BASES: Record<DraftCharge["base"], string> = {
  food_and_beverage: "food and drinks",
  fb_or_minimum: "food and drinks, or the minimum if higher",
  food: "food only",
  beverage: "drinks only",
  room_fee: "the room fee",
  activity: "the activity",
  subtotal: "everything before fees",
};

const VALID_FOR = [
  { hours: 24, label: "24 hours" },
  { hours: 48, label: "2 days" },
  { hours: 72, label: "3 days" },
  { hours: 120, label: "5 days" },
  { hours: 168, label: "7 days" },
  { hours: 336, label: "14 days" },
];

const HOLD_FOR = [
  { hours: 24, label: "24 hours" },
  { hours: 48, label: "2 days" },
  { hours: 72, label: "3 days" },
  { hours: 168, label: "7 days" },
];

function budgetNote(quote: QuoteResult, brief: Brief): { tone: Tone; label: string } | null {
  const verdict = assessBudget(quote, { type: brief.budget_type, cents: brief.budget_cents });
  if (verdict === "within_budget") return { tone: "good", label: "Within the organizer's budget" };
  if (verdict === "over_budget") return { tone: "bad", label: "Over the organizer's budget" };
  if (verdict === "not_guaranteed") return { tone: "warn", label: "Could exceed the organizer's budget" };
  return null;
}

function Group({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="rounded-xl border border-line bg-white p-4 sm:p-5">
      <legend className="px-1 text-base font-semibold">{title}</legend>
      {hint ? <p className="mb-3 text-sm text-muted">{hint}</p> : null}
      <div className="space-y-4">{children}</div>
    </fieldset>
  );
}

export function OfferComposer({ locationId, invitationId, proposalId, brief, spaces, templates, needsVerification, initial }: Props) {
  const [draft, setDraft] = useState<OfferDraft>(initial);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [templateId, setTemplateId] = useState("");
  const [templateName, setTemplateName] = useState("");

  const set = <K extends keyof OfferDraft>(key: K, value: OfferDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setItem = (index: number, patch: Partial<DraftItem>) =>
    setDraft((d) => ({ ...d, items: d.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) }));
  const setCharge = (index: number, patch: Partial<DraftCharge>) =>
    setDraft((d) => ({ ...d, charges: d.charges.map((charge, i) => (i === index ? { ...charge, ...patch } : charge)) }));

  const { quote, problems } = useMemo(() => {
    const input = toQuoteInput(draft);
    const found = validateQuoteInput(input);
    if (found.length > 0) return { quote: null, problems: found };
    try {
      return { quote: calculateQuote(input), problems: [] as string[] };
    } catch {
      return { quote: null, problems: ["We couldn't work out a price from these numbers. Check each amount."] };
    }
  }, [draft]);

  const missing: string[] = [...new Set(problems)];
  if (!draft.space_id) missing.push("Choose a space.");
  if (draft.date_choice === "other" && (!draft.alt_date || !draft.alt_start)) missing.push("Choose the alternative date and start time.");
  if (!draft.end_time) missing.push("Enter an end time.");
  if (draft.cancellation_terms.trim().length < 3) missing.push("Add your cancellation terms.");
  for (const key of needsVerification) {
    if (!draft.verified[key]) missing.push(`Confirm: ${requirementLabel(key).toLowerCase()}.`);
  }

  const space = spaces.find((s) => s.id === draft.space_id);
  const verdict = quote ? budgetNote(quote, brief) : null;
  const bothMinimums = draft.fb_minimum.trim() !== "" && draft.per_person_minimum.trim() !== "";
  const priceType = quote ? PRICE_TYPES[quote.price_type] : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-5">
        {templates.length > 0 ? (
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface p-4">
            <div className="min-w-48 flex-1">
              <Field label="Start from a saved package" htmlFor="oc-template">
                <Select id="oc-template" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                  <option value="">Choose a package…</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={!templateId}
              onClick={() => {
                const template = templates.find((t) => t.id === templateId);
                if (template) setDraft((d) => applyTemplate(d, template.payload, spaces));
              }}
            >
              Load package
            </Button>
          </div>
        ) : null}

        <Group title="1. Space, date and guests">
          <Field label="Offer name" htmlFor="oc-label" optional hint='Shown to the organizer, for example "Private room dinner". Leave blank to use the space name.'>
            <Input id="oc-label" value={draft.label} maxLength={120} onChange={(e) => set("label", e.target.value)} />
          </Field>
          <Field label="Space" htmlFor="oc-space">
            <Select id="oc-space" value={draft.space_id} onChange={(e) => set("space_id", e.target.value)}>
              {spaces.length === 0 ? <option value="">Add a space in your venue settings first</option> : null}
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({SPACE_KINDS[s.kind] ?? s.kind})
                </option>
              ))}
            </Select>
          </Field>
          {space ? (
            <p className="text-sm text-muted">
              {[
                space.seated_capacity ? `Seats ${space.seated_capacity}` : null,
                space.standing_capacity ? `${space.standing_capacity} standing` : null,
                space.fb_minimum_cents ? `usual minimum ${money(space.fb_minimum_cents)}` : null,
                space.room_fee_cents ? `usual room fee ${money(space.room_fee_cents)}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}

          <fieldset>
            <legend className="text-sm font-semibold">Date</legend>
            <div className="mt-1 space-y-1">
              {brief.date_options.map((option) => (
                <label key={option.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                  <input
                    type="radio"
                    name="oc-date"
                    className="size-5 accent-brand-700"
                    checked={draft.date_choice === option.id}
                    onChange={() => set("date_choice", option.id)}
                  />
                  {localDate(option.local_date, { weekday: true })} at {localTime(option.start_time)}
                </label>
              ))}
              {brief.dates_flexible ? (
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                  <input
                    type="radio"
                    name="oc-date"
                    className="size-5 accent-brand-700"
                    checked={draft.date_choice === "other"}
                    onChange={() => set("date_choice", "other")}
                  />
                  Suggest another date (the organizer said dates are flexible)
                </label>
              ) : null}
            </div>
          </fieldset>
          {draft.date_choice === "other" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Alternative date" htmlFor="oc-alt-date">
                <Input id="oc-alt-date" type="date" value={draft.alt_date} onChange={(e) => set("alt_date", e.target.value)} />
              </Field>
              <Field label="Start time" htmlFor="oc-alt-start">
                <Input id="oc-alt-start" type="time" value={draft.alt_start} onChange={(e) => set("alt_start", e.target.value)} />
              </Field>
            </div>
          ) : null}
          <Field label="End time" htmlFor="oc-end" hint="When the group needs to wrap up.">
            <Input id="oc-end" type="time" value={draft.end_time} onChange={(e) => set("end_time", e.target.value)} className="sm:max-w-48" />
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Fewest guests" htmlFor="oc-hmin">
              <Input id="oc-hmin" inputMode="numeric" value={draft.headcount_min} onChange={(e) => set("headcount_min", e.target.value)} />
            </Field>
            <Field label="Most guests" htmlFor="oc-hmax">
              <Input id="oc-hmax" inputMode="numeric" value={draft.headcount_max} onChange={(e) => set("headcount_max", e.target.value)} />
            </Field>
            <Field label="Price it for" htmlFor="oc-hbasis" hint="Guests">
              <Input id="oc-hbasis" inputMode="numeric" value={draft.headcount_basis} onChange={(e) => set("headcount_basis", e.target.value)} />
            </Field>
          </div>
          <p className="text-sm text-muted">
            The organizer expects {brief.headcount_min === brief.headcount_max ? brief.headcount_max : `${brief.headcount_min} to ${brief.headcount_max}`} guests.
            The headline price and the deposit use the &quot;price it for&quot; number.
          </p>
        </Group>

        <Group
          title="2. Price"
          hint="Enter amounts in dollars. We add everything up and show the organizer one clear total, so include every fee they will pay."
        >
          <fieldset>
            <legend className="text-sm font-semibold">How do you want to price this?</legend>
            <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input type="radio" name="oc-mode" className="size-5 accent-brand-700" checked={draft.mode === "calculated"} onChange={() => set("mode", "calculated")} />
              Build it from prices, minimums and fees (recommended)
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input type="radio" name="oc-mode" className="size-5 accent-brand-700" checked={draft.mode === "itemized"} onChange={() => set("mode", "itemized")} />
              I&apos;ll type the final line totals myself
            </label>
          </fieldset>

          {draft.mode === "calculated" ? (
            <>
              <div className="space-y-3">
                {draft.items.map((item, index) => (
                  <div key={index} className="rounded-lg border border-line p-3">
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                      <Field label={`Item ${index + 1}`} htmlFor={`oc-item-${index}-label`}>
                        <Input id={`oc-item-${index}-label`} value={item.label} maxLength={120} placeholder="Three-course dinner" onChange={(e) => setItem(index, { label: e.target.value })} />
                      </Field>
                      <Field label="Type" htmlFor={`oc-item-${index}-kind`}>
                        <Select id={`oc-item-${index}-kind`} value={item.kind} onChange={(e) => setItem(index, { kind: e.target.value as DraftItem["kind"] })}>
                          {Object.entries(ITEM_KINDS).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <Field label="Price ($)" htmlFor={`oc-item-${index}-amount`}>
                        <Input id={`oc-item-${index}-amount`} inputMode="decimal" value={item.amount} onChange={(e) => setItem(index, { amount: e.target.value })} />
                      </Field>
                      <Field label="Charged" htmlFor={`oc-item-${index}-unit`}>
                        <Select id={`oc-item-${index}-unit`} value={item.unit} onChange={(e) => setItem(index, { unit: e.target.value as DraftItem["unit"] })}>
                          <option value="per_person">Per person</option>
                          <option value="flat">Once (flat)</option>
                        </Select>
                      </Field>
                      <Field label="Who pays" htmlFor={`oc-item-${index}-payer`}>
                        <Select id={`oc-item-${index}-payer`} value={item.payer} onChange={(e) => setItem(index, { payer: e.target.value as DraftItem["payer"] })}>
                          <option value="organizer">The host</option>
                          <option value="guests">Each guest</option>
                        </Select>
                      </Field>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <Checkbox
                        checked={item.variable}
                        onChange={(e) => setItem(index, { variable: e.target.checked })}
                        label="Billed on what's actually ordered"
                        hint="The price above is an estimate, not a fixed amount."
                      />
                      {draft.items.length > 1 ? (
                        <Button type="button" variant="ghost" onClick={() => setDraft((d) => ({ ...d, items: d.items.filter((_, i) => i !== index) }))}>
                          Remove item
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
                {draft.items.length < 20 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      setDraft((d) => ({ ...d, items: [...d.items, { label: "", kind: "beverage", unit: "per_person", amount: "", payer: "organizer", variable: false }] }))
                    }
                  >
                    Add another item
                  </Button>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Food and drink minimum ($)" htmlFor="oc-fbmin" optional hint="The total the group must spend on food and drinks.">
                  <Input id="oc-fbmin" inputMode="decimal" value={draft.fb_minimum} onChange={(e) => set("fb_minimum", e.target.value)} />
                </Field>
                <Field label="Per-person minimum ($)" htmlFor="oc-ppmin" optional hint="Minimum food and drink spend per guest.">
                  <Input id="oc-ppmin" inputMode="decimal" value={draft.per_person_minimum} onChange={(e) => set("per_person_minimum", e.target.value)} />
                </Field>
              </div>
              {bothMinimums ? (
                <Field label="You set two minimums. How do they work together?" htmlFor="oc-overlap">
                  <Select id="oc-overlap" value={draft.minimum_overlap} onChange={(e) => set("minimum_overlap", e.target.value as OfferDraft["minimum_overlap"])}>
                    <option value="overlap">They overlap: only the larger shortfall is charged</option>
                    <option value="separate">They apply separately: both shortfalls are charged</option>
                  </Select>
                </Field>
              ) : null}

              <div className="space-y-3">
                <p className="text-sm font-semibold">Fees added to the bill</p>
                {draft.charges.length === 0 ? <p className="text-sm text-muted">None yet. Add service charges, automatic gratuity or tax here.</p> : null}
                {draft.charges.map((charge, index) => (
                  <div key={index} className="rounded-lg border border-line p-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Fee" htmlFor={`oc-charge-${index}-kind`}>
                        <Select
                          id={`oc-charge-${index}-kind`}
                          value={charge.kind}
                          onChange={(e) => {
                            const kind = e.target.value as DraftCharge["kind"];
                            setCharge(index, { kind, label: charge.label === "" || charge.label === CHARGE_KINDS[charge.kind] ? CHARGE_KINDS[kind] : charge.label });
                          }}
                        >
                          {Object.entries(CHARGE_KINDS).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Shown as" htmlFor={`oc-charge-${index}-label`}>
                        <Input id={`oc-charge-${index}-label`} value={charge.label} maxLength={120} onChange={(e) => setCharge(index, { label: e.target.value })} />
                      </Field>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <Field label="Amount" htmlFor={`oc-charge-${index}-value`}>
                        <Input id={`oc-charge-${index}-value`} inputMode="decimal" value={charge.value} onChange={(e) => setCharge(index, { value: e.target.value })} />
                      </Field>
                      <Field label="As" htmlFor={`oc-charge-${index}-mode`}>
                        <Select id={`oc-charge-${index}-mode`} value={charge.mode} onChange={(e) => setCharge(index, { mode: e.target.value as DraftCharge["mode"] })}>
                          <option value="percent">Percent (%)</option>
                          <option value="flat">Dollars ($)</option>
                        </Select>
                      </Field>
                      {charge.mode === "percent" ? (
                        <Field label="Of" htmlFor={`oc-charge-${index}-base`}>
                          <Select id={`oc-charge-${index}-base`} value={charge.base} onChange={(e) => setCharge(index, { base: e.target.value as DraftCharge["base"] })}>
                            {Object.entries(CHARGE_BASES).map(([value, label]) => (
                              <option key={value} value={value}>
                                {label}
                              </option>
                            ))}
                          </Select>
                        </Field>
                      ) : null}
                    </div>
                    <Button type="button" variant="ghost" onClick={() => setDraft((d) => ({ ...d, charges: d.charges.filter((_, i) => i !== index) }))}>
                      Remove fee
                    </Button>
                  </div>
                ))}
                {draft.charges.length < 10 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        charges: [...d.charges, { label: CHARGE_KINDS.service_charge, kind: "service_charge", base: "food_and_beverage", mode: "percent", value: "" }],
                      }))
                    }
                  >
                    Add a fee
                  </Button>
                ) : null}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted">Use this when your pricing doesn&apos;t fit the calculator. Type each confirmed line and its total for the guest count above.</p>
              {draft.itemized_lines.map((line, index) => (
                <div key={index} className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                  <Field label={`Line ${index + 1}`} htmlFor={`oc-line-${index}-label`}>
                    <Input
                      id={`oc-line-${index}-label`}
                      value={line.label}
                      maxLength={120}
                      onChange={(e) => setDraft((d) => ({ ...d, itemized_lines: d.itemized_lines.map((l, i) => (i === index ? { ...l, label: e.target.value } : l)) }))}
                    />
                  </Field>
                  <Field label="Total ($)" htmlFor={`oc-line-${index}-amount`}>
                    <Input
                      id={`oc-line-${index}-amount`}
                      inputMode="decimal"
                      value={line.amount}
                      onChange={(e) => setDraft((d) => ({ ...d, itemized_lines: d.itemized_lines.map((l, i) => (i === index ? { ...l, amount: e.target.value } : l)) }))}
                    />
                  </Field>
                  <Field label="Who pays" htmlFor={`oc-line-${index}-payer`}>
                    <Select
                      id={`oc-line-${index}-payer`}
                      value={line.payer}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, itemized_lines: d.itemized_lines.map((l, i) => (i === index ? { ...l, payer: e.target.value as "organizer" | "guests" } : l)) }))
                      }
                    >
                      <option value="organizer">The host</option>
                      <option value="guests">Each guest</option>
                    </Select>
                  </Field>
                  {draft.itemized_lines.length > 1 ? (
                    <Button type="button" variant="ghost" className="justify-self-start" onClick={() => setDraft((d) => ({ ...d, itemized_lines: d.itemized_lines.filter((_, i) => i !== index) }))}>
                      Remove line
                    </Button>
                  ) : null}
                </div>
              ))}
              {draft.itemized_lines.length < 20 ? (
                <Button type="button" variant="secondary" onClick={() => setDraft((d) => ({ ...d, itemized_lines: [...d.itemized_lines, { label: "", amount: "", payer: "organizer" }] }))}>
                  Add another line
                </Button>
              ) : null}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Gratuity" htmlFor="oc-gratuity">
              <Select id="oc-gratuity" value={draft.gratuity} onChange={(e) => set("gratuity", e.target.value as OfferDraft["gratuity"])}>
                <option value="not_included">Not included (guests tip as usual)</option>
                <option value="charged">Added as a fee above</option>
                <option value="included_in_prices">Already included in the prices</option>
              </Select>
            </Field>
            <Field label="Tax" htmlFor="oc-taxes">
              <Select id="oc-taxes" value={draft.taxes} onChange={(e) => set("taxes", e.target.value as OfferDraft["taxes"])}>
                <option value="included_in_prices">Included in the prices, or none applies</option>
                <option value="charged">Added as a fee above</option>
                <option value="not_included">Extra, and not shown in this total</option>
              </Select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Deposit due at booking ($)" htmlFor="oc-deposit" optional hint="You collect this yourself. Leave blank if none.">
              <Input id="oc-deposit" inputMode="decimal" value={draft.deposit} onChange={(e) => set("deposit", e.target.value)} />
            </Field>
            {draft.deposit.trim() !== "" ? (
              <div className="self-end">
                <Checkbox checked={draft.deposit_credited} onChange={(e) => set("deposit_credited", e.target.checked)} label="The deposit comes off the final bill" />
              </div>
            ) : null}
          </div>
        </Group>

        <Group title="3. What's included and your terms">
          <Field label="What's included" htmlFor="oc-inclusions" optional hint="Menu, drinks, equipment, staff, set-up time.">
            <Textarea id="oc-inclusions" value={draft.inclusions} maxLength={2000} onChange={(e) => set("inclusions", e.target.value)} />
          </Field>
          <Field label="Seating" htmlFor="oc-seating" optional>
            <Input id="oc-seating" value={draft.seating} maxLength={300} placeholder="One long table for 20" onChange={(e) => set("seating", e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Bar and drinks rules" htmlFor="oc-bar" optional>
              <Textarea id="oc-bar" rows={3} value={draft.bar_rules} maxLength={1000} onChange={(e) => set("bar_rules", e.target.value)} />
            </Field>
            <Field label="Checks and payment" htmlFor="oc-checks" optional hint={brief.separate_checks ? "The organizer asked about separate checks." : undefined}>
              <Textarea id="oc-checks" rows={3} value={draft.check_rules} maxLength={1000} onChange={(e) => set("check_rules", e.target.value)} />
            </Field>
          </div>
          <Field label="Guest count guarantee" htmlFor="oc-guarantee" optional hint="What happens if fewer guests come than confirmed.">
            <Textarea id="oc-guarantee" rows={3} value={draft.guarantee} maxLength={1000} onChange={(e) => set("guarantee", e.target.value)} />
          </Field>
          <Field label="Final guest count due (days before the event)" htmlFor="oc-final-days">
            <Input id="oc-final-days" inputMode="numeric" value={draft.final_headcount_days} onChange={(e) => set("final_headcount_days", e.target.value)} className="sm:max-w-32" />
          </Field>
          <Field label="Cancellation terms" htmlFor="oc-cancel" hint="Required. The organizer must agree to these before selecting your offer.">
            <Textarea id="oc-cancel" value={draft.cancellation_terms} maxLength={4000} onChange={(e) => set("cancellation_terms", e.target.value)} />
          </Field>
          <Field label="Note to the organizer" htmlFor="oc-note" optional>
            <Textarea id="oc-note" rows={3} value={draft.venue_note} maxLength={2000} onChange={(e) => set("venue_note", e.target.value)} />
          </Field>
        </Group>

        <Group title="4. Availability and how long this offer stands">
          <fieldset>
            <legend className="text-sm font-semibold">Is the space available?</legend>
            {(
              [
                ["confirmed", "Yes, it's available right now"],
                ["hold", "Yes, and we're holding it for this group"],
                ["pending_recheck", "Probably. We'll recheck before confirming"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="radio"
                  name="oc-availability"
                  className="size-5 accent-brand-700"
                  checked={draft.availability_status === value}
                  onChange={() => set("availability_status", value)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            {draft.availability_status === "hold" ? (
              <Field label="Hold the space for" htmlFor="oc-hold">
                <Select id="oc-hold" value={draft.hold_hours} onChange={(e) => set("hold_hours", Number(e.target.value))}>
                  {HOLD_FOR.map((option) => (
                    <option key={option.hours} value={option.hours}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
            <Field label="This offer is good for" htmlFor="oc-valid" hint="After that it expires and you can send a fresh one.">
              <Select id="oc-valid" value={draft.valid_hours} onChange={(e) => set("valid_hours", Number(e.target.value))}>
                {VALID_FOR.map((option) => (
                  <option key={option.hours} value={option.hours}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </Group>

        {needsVerification.length > 0 ? (
          <Group title="5. Confirm the organizer's must-haves" hint="We couldn't tell these from your venue settings. Tick each one only if you can truly provide it for this event.">
            {needsVerification.map((key) => (
              <Checkbox
                key={key}
                checked={Boolean(draft.verified[key])}
                onChange={(e) => set("verified", { ...draft.verified, [key]: e.target.checked })}
                label={`Yes: ${requirementLabel(key).toLowerCase()}`}
              />
            ))}
          </Group>
        ) : null}

        <Group title={`${needsVerification.length > 0 ? 6 : 5}. After the organizer picks you`} hint="Shown only once they select this offer.">
          <Field label="Booking or deposit link" htmlFor="oc-handoff" optional hint="Starts with https://">
            <Input id="oc-handoff" type="url" value={draft.handoff_url} maxLength={500} onChange={(e) => set("handoff_url", e.target.value)} />
          </Field>
          <Field label="What they should do next" htmlFor="oc-handoff-notes" optional>
            <Textarea id="oc-handoff-notes" rows={3} value={draft.handoff_instructions} maxLength={1000} onChange={(e) => set("handoff_instructions", e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Event contact name" htmlFor="oc-contact-name" optional>
              <Input id="oc-contact-name" value={draft.event_contact_name} maxLength={120} onChange={(e) => set("event_contact_name", e.target.value)} />
            </Field>
            <Field label="Event contact phone" htmlFor="oc-contact-phone" optional>
              <Input id="oc-contact-phone" type="tel" value={draft.event_contact_phone} maxLength={40} onChange={(e) => set("event_contact_phone", e.target.value)} />
            </Field>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold">Links for the organizer (menus, photos)</p>
            {draft.links.map((link, index) => (
              <div key={index} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-end">
                <Field label="Label" htmlFor={`oc-link-${index}-label`}>
                  <Input
                    id={`oc-link-${index}-label`}
                    value={link.label}
                    maxLength={80}
                    onChange={(e) => set("links", draft.links.map((l, i) => (i === index ? { ...l, label: e.target.value } : l)))}
                  />
                </Field>
                <Field label="Address (https://)" htmlFor={`oc-link-${index}-url`}>
                  <Input
                    id={`oc-link-${index}-url`}
                    type="url"
                    value={link.url}
                    maxLength={500}
                    onChange={(e) => set("links", draft.links.map((l, i) => (i === index ? { ...l, url: e.target.value } : l)))}
                  />
                </Field>
                <Button type="button" variant="ghost" onClick={() => set("links", draft.links.filter((_, i) => i !== index))}>
                  Remove
                </Button>
              </div>
            ))}
            {draft.links.length < 5 ? (
              <Button type="button" variant="secondary" onClick={() => set("links", [...draft.links, { label: "", url: "" }])}>
                Add a link
              </Button>
            ) : null}
            <p className="text-sm text-muted">You can attach PDF menus and floor plans after the offer is sent.</p>
          </div>
        </Group>
      </div>

      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-xl border border-line bg-white p-4 shadow-sm" aria-live="polite">
          <h3 className="text-base font-semibold">What the organizer will see</h3>
          {quote && priceType ? (
            <>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge tone={quote.price_type === "fixed_total" ? "good" : quote.price_type === "guest_pay" ? "neutral" : "warn"}>{priceType.label}</Badge>
                {verdict ? <Badge tone={verdict.tone}>{verdict.label}</Badge> : null}
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight">
                {quote.price_type === "guest_pay"
                  ? quote.guest_per_person_cents > 0
                    ? `About ${money(quote.guest_per_person_cents)} per guest`
                    : "Guests pay for what they order"
                  : quote.range && quote.range.low.total_cents !== quote.range.high.total_cents
                    ? `${money(quote.range.low.total_cents)} – ${money(quote.range.high.total_cents)}`
                    : money(quote.total_cents)}
              </p>
              {quote.price_type !== "guest_pay" ? (
                <p className="text-sm text-muted">
                  {money(quote.per_person_cents)} per person for {quote.headcount_basis} guests
                </p>
              ) : null}
              <div className="mt-3">
                <QuoteBreakdown quote={quote} />
              </div>
              <p className="mt-2 text-sm text-muted">
                {quote.due_now_cents > 0
                  ? `Due at booking: ${money(quote.due_now_cents)}${quote.deposit?.credited ? `, then ${money(quote.balance_cents)} later` : " (not credited to the bill)"}.`
                  : "Nothing is due at booking."}
              </p>
              {verdict?.tone === "bad" && brief.budget_strict ? (
                <Notice tone="warn" className="mt-3">
                  The organizer said their budget is firm. You can still send this, and it will be labelled as over budget.
                </Notice>
              ) : null}
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">The price preview appears here once the numbers add up.</p>
          )}

          {missing.length > 0 ? (
            <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              <p className="font-semibold">Before you can send</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {missing.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <ActionForm
            action={submitProposal}
            className="mt-4"
            hidden={{ location_id: locationId, invitation_id: invitationId, proposal_id: proposalId, idempotency_key: idempotencyKey, draft: JSON.stringify(draft) }}
          >
            <SubmitButton className="w-full" pendingLabel="Sending…" disabled={missing.length > 0}>
              {proposalId ? "Send updated offer" : "Send offer"}
            </SubmitButton>
            <p className="mt-2 text-xs text-muted">
              {proposalId
                ? "The organizer is told the offer changed and sees the new version."
                : "The organizer is emailed straight away. You can revise or withdraw the offer later."}
            </p>
          </ActionForm>
        </div>

        <div className="mt-4 rounded-xl border border-line bg-surface p-4">
          <ActionForm action={saveTemplate} hidden={{ location_id: locationId, payload: JSON.stringify(templatePayload(draft)) }}>
            <Field label="Save as a reusable package" htmlFor="oc-template-name" hint="Keeps the prices, fees and terms for next time.">
              <Input id="oc-template-name" name="name" value={templateName} maxLength={120} placeholder="Private room dinner" onChange={(e) => setTemplateName(e.target.value)} />
            </Field>
            <SubmitButton variant="secondary" className="mt-2" pendingLabel="Saving…" disabled={templateName.trim() === ""}>
              Save package
            </SubmitButton>
          </ActionForm>
        </div>
      </aside>
    </div>
  );
}
