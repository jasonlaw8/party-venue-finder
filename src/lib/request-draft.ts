import { z } from "zod";
import { REQUIREMENTS } from "@/lib/labels";
import type { Brief } from "@/lib/types";

/**
 * The request form's working copy ("draft"), its validation, and the payload
 * sent to the database. Shared by the browser form and the server action.
 */

export type RequirementLevel = "" | "prefer" | "must";

export type RequestDraft = {
  /** Also the idempotency key: publishing the same draft twice creates one request. */
  id: string;
  kind: "meal" | "activity" | "either" | "";
  occasion: string;
  place_id: string;
  radius_km: number;
  guests: string;
  guests_up_to: string;
  includes_minors: boolean;
  participants: string;
  date_options: { local_date: string; start_time: string }[];
  dates_flexible: boolean;
  flexibility_note: string;
  duration_minutes: number;
  budget_type: "none" | "per_person" | "total";
  budget_amount: string;
  budget_strict: boolean;
  payer: "organizer" | "guests" | "split";
  seating: string;
  privacy: string;
  privacy_required: boolean;
  service_style: string;
  separate_checks: boolean;
  requirements: Record<string, RequirementLevel>;
  dietary_notes: string;
  activity_notes: string;
  notes: string;
  source: string;
  referral_code: string;
};

export function newDraftId(): string {
  return `draft-${crypto.randomUUID()}`;
}

export function emptyDraft(defaults: Partial<RequestDraft> = {}): RequestDraft {
  return {
    id: newDraftId(),
    kind: "",
    occasion: "",
    place_id: "",
    radius_km: 16,
    guests: "",
    guests_up_to: "",
    includes_minors: false,
    participants: "",
    date_options: [{ local_date: "", start_time: "18:00" }],
    dates_flexible: false,
    flexibility_note: "",
    duration_minutes: 120,
    budget_type: "per_person",
    budget_amount: "",
    budget_strict: false,
    payer: "organizer",
    seating: "any",
    privacy: "shared_ok",
    privacy_required: false,
    service_style: "any",
    separate_checks: false,
    requirements: {},
    dietary_notes: "",
    activity_notes: "",
    notes: "",
    source: "",
    referral_code: "",
    ...defaults,
  };
}

export function draftFromBrief(brief: Brief): RequestDraft {
  return emptyDraft({
    id: `edit-${brief.request_id}`,
    kind: brief.kind,
    occasion: brief.occasion,
    place_id: brief.place_id,
    radius_km: brief.radius_km,
    guests: String(brief.headcount_min),
    guests_up_to: brief.headcount_max === brief.headcount_min ? "" : String(brief.headcount_max),
    includes_minors: brief.includes_minors,
    participants: brief.participants ? String(brief.participants) : "",
    date_options: brief.date_options.map((d) => ({ local_date: d.local_date, start_time: d.start_time })),
    dates_flexible: brief.dates_flexible,
    flexibility_note: brief.flexibility_note ?? "",
    duration_minutes: brief.duration_minutes,
    budget_type: brief.budget_type,
    budget_amount: brief.budget_cents === null ? "" : String(brief.budget_cents / 100),
    budget_strict: brief.budget_strict,
    payer: brief.payer,
    seating: brief.seating,
    privacy: brief.privacy,
    privacy_required: brief.privacy_required,
    service_style: brief.service_style,
    separate_checks: brief.separate_checks,
    requirements: Object.fromEntries(brief.requirements.map((r) => [r.key, r.level])),
    dietary_notes: brief.dietary_notes ?? "",
    activity_notes: brief.activity_notes ?? "",
    notes: brief.notes ?? "",
  });
}

export const STEPS = ["basics", "guests", "budget", "details", "review"] as const;
export type Step = (typeof STEPS)[number];

export const STEP_TITLES: Record<Step, string> = {
  basics: "What are you planning?",
  guests: "Guests and dates",
  budget: "Budget",
  details: "Details that matter",
  review: "Review and publish",
};

const wholeNumber = (value: string): number | null => (/^\d{1,4}$/.test(value.trim()) ? Number(value.trim()) : null);

export function parseAmount(value: string): number | null {
  const cleaned = value.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

/** Problems with one step, keyed by field id. Empty means the step is fine. */
export function validateStep(draft: RequestDraft, step: Step, today: string): Record<string, string> {
  const errors: Record<string, string> = {};
  const wantsMeal = draft.kind === "meal" || draft.kind === "either";

  if (step === "basics") {
    if (!draft.kind) errors.kind = "Choose what kind of event this is.";
    if (draft.occasion.trim().length < 2) errors.occasion = "Tell venues what the occasion is, for example “40th birthday dinner”.";
    if (draft.occasion.trim().length > 120) errors.occasion = "Keep the occasion under 120 characters.";
    if (!draft.place_id) errors.place_id = "Choose the area you'd like to be in or near.";
  }

  if (step === "guests") {
    const guests = wholeNumber(draft.guests);
    const upTo = draft.guests_up_to.trim() === "" ? guests : wholeNumber(draft.guests_up_to);
    if (guests === null || guests < 2) errors.guests = "Enter how many guests you expect (at least 2).";
    else if (guests > 2000) errors.guests = "For groups over 2,000 please contact support.";
    if (guests !== null && (upTo === null || upTo < guests)) errors.guests_up_to = "This should be the same as or more than the number of guests.";
    if (draft.participants.trim() !== "") {
      const participants = wholeNumber(draft.participants);
      if (participants === null || participants < 1 || (upTo !== null && participants > upTo)) {
        errors.participants = "Enter how many will take part in the activity (no more than your guest count).";
      }
    }
    if (draft.date_options.length < 1) errors["date-0"] = "Add at least one date.";
    const seen = new Set<string>();
    draft.date_options.forEach((option, index) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(option.local_date)) errors[`date-${index}`] = "Choose a date.";
      else if (option.local_date <= today) errors[`date-${index}`] = "Choose a date from tomorrow onwards.";
      if (!/^\d{2}:\d{2}$/.test(option.start_time)) errors[`time-${index}`] = "Choose a start time.";
      const key = `${option.local_date} ${option.start_time}`;
      if (seen.has(key)) errors[`date-${index}`] = "This date and time is listed twice.";
      seen.add(key);
    });
    if (draft.flexibility_note.length > 300) errors.flexibility_note = "Keep this under 300 characters.";
  }

  if (step === "budget") {
    if (draft.budget_type !== "none") {
      const amount = parseAmount(draft.budget_amount);
      if (amount === null || amount <= 0) errors.budget_amount = "Enter an amount in dollars, for example 60.";
      else if (amount > 100000000) errors.budget_amount = "That amount is too large.";
    }
  }

  if (step === "details") {
    if (wantsMeal && draft.dietary_notes.length > 600) errors.dietary_notes = "Keep this under 600 characters.";
    if (draft.activity_notes.length > 600) errors.activity_notes = "Keep this under 600 characters.";
    if (draft.notes.length > 1500) errors.notes = "Keep this under 1,500 characters.";
  }

  return errors;
}

export function validateAll(draft: RequestDraft, today: string): { step: Step; errors: Record<string, string> } | null {
  for (const step of STEPS) {
    const errors = validateStep(draft, step, today);
    if (Object.keys(errors).length > 0) return { step, errors };
  }
  return null;
}

/** The JSON sent to publish_request / edit_request. */
export function toPayload(draft: RequestDraft): Record<string, unknown> {
  const guests = wholeNumber(draft.guests) ?? 0;
  const upTo = draft.guests_up_to.trim() === "" ? guests : (wholeNumber(draft.guests_up_to) ?? guests);
  const wantsMeal = draft.kind === "meal" || draft.kind === "either";
  const wantsActivity = draft.kind === "activity" || draft.kind === "either";
  return {
    kind: draft.kind,
    occasion: draft.occasion.trim(),
    place_id: draft.place_id,
    radius_km: draft.radius_km,
    headcount_min: guests,
    headcount_max: upTo,
    includes_minors: draft.includes_minors,
    participants: wantsActivity && draft.participants.trim() !== "" ? wholeNumber(draft.participants) : null,
    duration_minutes: draft.duration_minutes,
    dates_flexible: draft.dates_flexible,
    flexibility_note: draft.dates_flexible ? draft.flexibility_note.trim() || null : null,
    budget_type: draft.budget_type,
    budget_cents: draft.budget_type === "none" ? null : parseAmount(draft.budget_amount),
    budget_strict: draft.budget_type === "none" ? false : draft.budget_strict,
    payer: draft.payer,
    seating: wantsMeal ? draft.seating : "any",
    privacy: draft.privacy,
    privacy_required: draft.privacy === "shared_ok" ? false : draft.privacy_required,
    service_style: wantsMeal ? draft.service_style : "any",
    separate_checks: wantsMeal && draft.payer !== "organizer" ? draft.separate_checks : false,
    requirements: REQUIREMENTS.filter((r) => draft.requirements[r.key] === "must" || draft.requirements[r.key] === "prefer").map((r) => ({
      key: r.key,
      level: draft.requirements[r.key],
    })),
    dietary_notes: wantsMeal ? draft.dietary_notes.trim() || null : null,
    activity_notes: wantsActivity ? draft.activity_notes.trim() || null : null,
    notes: draft.notes.trim() || null,
    date_options: draft.date_options.map((d) => ({ local_date: d.local_date, start_time: d.start_time })),
    source: draft.source || null,
    referral_code: draft.referral_code || null,
  };
}

/** Server-side check of the payload's shape. The database validates the rules. */
export const requestPayloadSchema = z.object({
  kind: z.enum(["meal", "activity", "either"]),
  occasion: z.string().min(2).max(120),
  place_id: z.uuid(),
  radius_km: z.number().min(1).max(100),
  headcount_min: z.number().int().min(1).max(2000),
  headcount_max: z.number().int().min(1).max(2000),
  includes_minors: z.boolean(),
  participants: z.number().int().min(1).max(2000).nullable(),
  duration_minutes: z.number().int().min(30).max(720),
  dates_flexible: z.boolean(),
  flexibility_note: z.string().max(300).nullable(),
  budget_type: z.enum(["none", "per_person", "total"]),
  budget_cents: z.number().int().min(0).max(100000000).nullable(),
  budget_strict: z.boolean(),
  payer: z.enum(["organizer", "guests", "split"]),
  seating: z.enum(["any", "one_table", "adjacent_tables", "standing"]),
  privacy: z.enum(["shared_ok", "semi_private", "private_room"]),
  privacy_required: z.boolean(),
  service_style: z.enum(["any", "order_from_menu", "family_style", "plated", "buffet", "appetizers"]),
  separate_checks: z.boolean(),
  requirements: z.array(z.object({ key: z.string().max(40), level: z.enum(["must", "prefer"]) })).max(10),
  dietary_notes: z.string().max(600).nullable(),
  activity_notes: z.string().max(600).nullable(),
  notes: z.string().max(1500).nullable(),
  date_options: z
    .array(z.object({ local_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), start_time: z.string().regex(/^\d{2}:\d{2}$/) }))
    .min(1)
    .max(5),
  source: z.string().max(80).nullable(),
  referral_code: z.string().max(40).nullable(),
});
