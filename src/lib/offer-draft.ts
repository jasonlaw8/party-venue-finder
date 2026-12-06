import { z } from "zod";
import type { ChargeBase, ChargeKind, ItemKind, Payer, QuoteInput } from "@/lib/quote/engine";
import type { Brief, Offer, Space, VenueOpportunity } from "@/lib/types";

/**
 * The offer composer's working copy and its conversion to the quote engine's
 * input. Shared by the browser (live preview) and the server (the real quote).
 */

export type DraftItem = { label: string; kind: ItemKind; unit: "per_person" | "flat"; amount: string; payer: Payer; variable: boolean };
export type DraftCharge = { label: string; kind: ChargeKind; base: ChargeBase; mode: "percent" | "flat"; value: string };
export type DraftLine = { label: string; amount: string; payer: Payer };

export type OfferDraft = {
  label: string;
  space_id: string;
  /** A date option id, or "other" for an alternative date. */
  date_choice: string;
  alt_date: string;
  alt_start: string;
  end_time: string;
  headcount_min: string;
  headcount_max: string;
  headcount_basis: string;
  mode: "calculated" | "itemized";
  items: DraftItem[];
  itemized_lines: DraftLine[];
  fb_minimum: string;
  per_person_minimum: string;
  minimum_overlap: "overlap" | "separate";
  charges: DraftCharge[];
  gratuity: QuoteInput["gratuity"];
  taxes: QuoteInput["taxes"];
  deposit: string;
  deposit_credited: boolean;
  seating: string;
  inclusions: string;
  bar_rules: string;
  check_rules: string;
  guarantee: string;
  cancellation_terms: string;
  venue_note: string;
  final_headcount_days: string;
  availability_status: "confirmed" | "hold" | "pending_recheck";
  hold_hours: number;
  valid_hours: number;
  verified: Record<string, boolean>;
  handoff_url: string;
  handoff_instructions: string;
  event_contact_name: string;
  event_contact_phone: string;
  links: { label: string; url: string }[];
};

export function dollarsToCents(value: string): number | null {
  const cleaned = value.replace(/[$,\s]/g, "");
  if (cleaned === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return Number.NaN;
  return Math.round(Number(cleaned) * 100);
}

export function centsToDollars(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

function percentToBps(value: string): number {
  const cleaned = value.replace(/[%\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return Number.NaN;
  return Math.round(Number(cleaned) * 100);
}

function addMinutes(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** A sensible first draft for this request and space. */
export function defaultOfferDraft(opportunity: VenueOpportunity): OfferDraft {
  const { brief, location, spaces, invitation } = opportunity;
  const space: Space | undefined = spaces.find((s) => s.id === invitation.matched_space_id) ?? spaces[0];
  const option = brief.date_options[0];
  const activity = brief.kind === "activity";
  const perPerson = brief.budget_type === "per_person" && brief.budget_cents ? centsToDollars(brief.budget_cents) : "";
  return {
    label: "",
    space_id: space?.id ?? "",
    date_choice: option?.id ?? "other",
    alt_date: "",
    alt_start: option?.start_time ?? "18:00",
    end_time: addMinutes(option?.start_time ?? "18:00", brief.duration_minutes),
    headcount_min: String(brief.headcount_min),
    headcount_max: String(brief.headcount_max),
    headcount_basis: String(brief.headcount_max),
    mode: "calculated",
    items: [
      {
        label: activity ? "Activity package" : "Food and drinks",
        kind: activity ? "activity" : "food",
        unit: "per_person",
        amount: perPerson,
        payer: brief.payer === "guests" ? "guests" : "organizer",
        variable: brief.payer === "guests",
      },
    ],
    itemized_lines: [{ label: "", amount: "", payer: "organizer" }],
    fb_minimum: space?.fb_minimum_cents ? centsToDollars(space.fb_minimum_cents) : "",
    per_person_minimum: "",
    minimum_overlap: "overlap",
    charges: [],
    gratuity: "not_included",
    taxes: "included_in_prices",
    deposit: "",
    deposit_credited: true,
    seating: "",
    inclusions: "",
    bar_rules: "",
    check_rules: "",
    guarantee: "",
    cancellation_terms: location.default_cancellation_terms ?? "",
    venue_note: "",
    final_headcount_days: "3",
    availability_status: "confirmed",
    hold_hours: 48,
    valid_hours: 120,
    verified: {},
    handoff_url: location.booking_url ?? "",
    handoff_instructions: "",
    event_contact_name: "",
    event_contact_phone: location.phone ?? "",
    links: [],
  };
}

/** Start a revision from the offer's current version. */
export function draftFromOffer(offer: Offer, base: OfferDraft, brief: Brief): OfferDraft {
  const v = offer.version;
  const input = offer.quote_input;
  const matchesOption = v.date_option_id && brief.date_options.some((o) => o.id === v.date_option_id);
  return {
    ...base,
    ...(input ? fromQuoteInput(input) : {}),
    label: offer.label,
    space_id: v.space_id,
    date_choice: matchesOption ? v.date_option_id! : brief.dates_flexible ? "other" : (brief.date_options[0]?.id ?? "other"),
    alt_date: matchesOption ? "" : v.local_date,
    alt_start: v.start_time,
    end_time: v.end_time,
    headcount_min: String(Math.min(v.headcount_min, brief.headcount_min)),
    headcount_max: String(Math.max(v.headcount_max, brief.headcount_max)),
    headcount_basis: String(Math.min(Math.max(v.headcount_basis, brief.headcount_min), Math.max(v.headcount_max, brief.headcount_max))),
    seating: v.seating ?? "",
    inclusions: v.inclusions ?? "",
    bar_rules: v.bar_rules ?? "",
    check_rules: v.check_rules ?? "",
    guarantee: v.guarantee ?? "",
    cancellation_terms: v.cancellation_terms ?? "",
    venue_note: v.venue_note ?? "",
    final_headcount_days: String(v.final_headcount_days),
    availability_status: v.availability_status,
    verified: { ...v.verified_requirements },
    handoff_url: v.handoff_url ?? base.handoff_url,
    handoff_instructions: v.handoff_instructions ?? "",
    event_contact_name: v.event_contact_name ?? "",
    event_contact_phone: v.event_contact_phone ?? base.event_contact_phone,
    links: v.links ?? [],
  };
}

function fromQuoteInput(input: QuoteInput): Partial<OfferDraft> {
  return {
    mode: input.mode,
    items: (input.items ?? []).map((item) => ({
      label: item.label,
      kind: item.kind,
      unit: item.unit,
      amount: centsToDollars(item.unit_cents),
      payer: item.payer,
      variable: Boolean(item.variable),
    })),
    itemized_lines: (input.itemized_lines ?? []).map((line) => ({ label: line.label, amount: centsToDollars(line.amount_cents), payer: line.payer })),
    fb_minimum: centsToDollars(input.fb_minimum_cents),
    per_person_minimum: centsToDollars(input.per_person_minimum_cents),
    minimum_overlap: input.minimum_overlap ?? "overlap",
    charges: (input.charges ?? []).map((charge) => ({
      label: charge.label,
      kind: charge.kind,
      base: charge.base,
      mode: charge.rate_bps != null ? "percent" : "flat",
      value: charge.rate_bps != null ? String(charge.rate_bps / 100) : centsToDollars(charge.flat_cents),
    })),
    gratuity: input.gratuity,
    taxes: input.taxes,
    deposit: centsToDollars(input.deposit?.cents),
    deposit_credited: input.deposit?.credited ?? true,
  };
}

/** The parts of a draft worth saving as a reusable package. */
export const TEMPLATE_FIELDS = [
  "label", "space_id", "mode", "items", "itemized_lines", "fb_minimum", "per_person_minimum", "minimum_overlap", "charges",
  "gratuity", "taxes", "deposit", "deposit_credited", "seating", "inclusions", "bar_rules", "check_rules", "guarantee",
  "cancellation_terms", "final_headcount_days", "handoff_url", "handoff_instructions", "event_contact_name", "event_contact_phone", "links",
] as const satisfies readonly (keyof OfferDraft)[];

export function templatePayload(draft: OfferDraft): Record<string, unknown> {
  return Object.fromEntries(TEMPLATE_FIELDS.map((key) => [key, draft[key]]));
}

export function applyTemplate(draft: OfferDraft, payload: Record<string, unknown>, spaces: Space[]): OfferDraft {
  const next: Record<string, unknown> = { ...draft };
  for (const key of TEMPLATE_FIELDS) {
    if (payload[key] !== undefined && payload[key] !== null) next[key] = payload[key];
  }
  if (!spaces.some((s) => s.id === next.space_id)) next.space_id = draft.space_id;
  return next as OfferDraft;
}

/** Converts what was typed into the quote engine's input. Bad numbers become NaN so validation reports them. */
export function toQuoteInput(draft: OfferDraft): QuoteInput {
  const int = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : Number.NaN);
  const cents = (value: string) => dollarsToCents(value);
  const depositCents = cents(draft.deposit);
  return {
    mode: draft.mode,
    headcount: { min: int(draft.headcount_min), max: int(draft.headcount_max), basis: int(draft.headcount_basis) },
    items:
      draft.mode === "calculated"
        ? draft.items.map((item) => ({
            label: item.label.trim(),
            kind: item.kind,
            unit: item.unit,
            unit_cents: cents(item.amount) ?? Number.NaN,
            payer: item.payer,
            variable: item.variable,
          }))
        : [],
    fb_minimum_cents: draft.mode === "calculated" ? cents(draft.fb_minimum) : null,
    per_person_minimum_cents: draft.mode === "calculated" ? cents(draft.per_person_minimum) : null,
    minimum_overlap: draft.mode === "calculated" && cents(draft.fb_minimum) !== null && cents(draft.per_person_minimum) !== null ? draft.minimum_overlap : null,
    charges:
      draft.mode === "calculated"
        ? draft.charges.map((charge) => ({
            label: charge.label.trim(),
            kind: charge.kind,
            base: charge.base,
            rate_bps: charge.mode === "percent" ? percentToBps(charge.value) : null,
            flat_cents: charge.mode === "flat" ? (cents(charge.value) ?? Number.NaN) : null,
          }))
        : [],
    gratuity: draft.gratuity,
    taxes: draft.taxes,
    deposit: depositCents === null || depositCents === 0 ? null : { cents: depositCents, credited: draft.deposit_credited },
    itemized_lines:
      draft.mode === "itemized"
        ? draft.itemized_lines.map((line) => ({ label: line.label.trim(), amount_cents: cents(line.amount) ?? Number.NaN, payer: line.payer }))
        : undefined,
  };
}

const short = (max: number) => z.string().max(max);

/** Shape check for a draft arriving at the server. */
export const offerDraftSchema = z.object({
  label: short(120),
  space_id: z.uuid(),
  date_choice: short(40),
  alt_date: short(10),
  alt_start: short(5),
  end_time: z.string().regex(/^\d{2}:\d{2}$/),
  headcount_min: short(5),
  headcount_max: short(5),
  headcount_basis: short(5),
  mode: z.enum(["calculated", "itemized"]),
  items: z
    .array(
      z.object({
        label: short(120),
        kind: z.enum(["food", "beverage", "activity", "room_fee", "other"]),
        unit: z.enum(["per_person", "flat"]),
        amount: short(12),
        payer: z.enum(["organizer", "guests"]),
        variable: z.boolean(),
      }),
    )
    .max(20),
  itemized_lines: z.array(z.object({ label: short(120), amount: short(12), payer: z.enum(["organizer", "guests"]) })).max(20),
  fb_minimum: short(12),
  per_person_minimum: short(12),
  minimum_overlap: z.enum(["overlap", "separate"]),
  charges: z
    .array(
      z.object({
        label: short(120),
        kind: z.enum(["service_charge", "gratuity", "admin_fee", "tax", "other"]),
        base: z.enum(["food", "beverage", "food_and_beverage", "fb_or_minimum", "room_fee", "activity", "subtotal"]),
        mode: z.enum(["percent", "flat"]),
        value: short(12),
      }),
    )
    .max(10),
  gratuity: z.enum(["included_in_prices", "charged", "not_included"]),
  taxes: z.enum(["included_in_prices", "charged", "not_included"]),
  deposit: short(12),
  deposit_credited: z.boolean(),
  seating: short(300),
  inclusions: short(2000),
  bar_rules: short(1000),
  check_rules: short(1000),
  guarantee: short(1000),
  cancellation_terms: short(4000),
  venue_note: short(2000),
  final_headcount_days: short(3),
  availability_status: z.enum(["confirmed", "hold", "pending_recheck"]),
  hold_hours: z.number().int().min(1).max(336),
  valid_hours: z.number().int().min(1).max(720),
  verified: z.record(z.string().max(40), z.boolean()),
  handoff_url: short(500),
  handoff_instructions: short(1000),
  event_contact_name: short(120),
  event_contact_phone: short(40),
  links: z.array(z.object({ label: short(80), url: short(500) })).max(5),
});
