"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/forms";
import { cents, flag, integer, optional, text } from "@/lib/forms";
import { kickJobs } from "@/lib/jobs";
import { REQUIREMENTS } from "@/lib/labels";
import { offerDraftSchema, toQuoteInput } from "@/lib/offer-draft";
import { calculateQuote, validateQuoteInput } from "@/lib/quote/engine";
import { rpc } from "@/lib/rpc";
import { createClient, getViewer } from "@/lib/supabase/server";
import type { VenueHome } from "@/lib/types";

/**
 * Venue staff actions. Permission checks live in the database: row-level
 * security for the simple settings tables, and the command functions for
 * everything that changes an offer or a booking.
 */

const SAVE_FAILED = "We couldn't save that. Check the details and try again. If it keeps happening, your role may not allow this change.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function blank(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

/** Reads the yes / no / not sure answers for each feature. Unknown answers are left out. */
function readFeatures(form: FormData): Record<string, "yes" | "no"> {
  const features: Record<string, "yes" | "no"> = {};
  for (const { key } of REQUIREMENTS) {
    const value = text(form, `feature_${key}`);
    if (value === "yes" || value === "no") features[key] = value;
  }
  return features;
}

function httpsOrNull(value: string | null): string | null | undefined {
  if (value === null) return null;
  return /^https:\/\/[^\s]+$/i.test(value) && value.length <= 500 ? value : undefined;
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

export async function createVenue(_state: ActionState, form: FormData): Promise<ActionState> {
  const website = httpsOrNull(optional(form, "website_url"));
  const booking = httpsOrNull(optional(form, "booking_url"));
  if (website === undefined || booking === undefined) return { error: "Web addresses need to start with https://" };
  if (!flag(form, "authorized")) return { error: "Please confirm that you're authorized to represent this venue." };

  const result = await rpc<{ org_id: string; location_id: string }>("create_venue", {
    p_payload: {
      name: text(form, "name"),
      venue_type: text(form, "venue_type") || "restaurant",
      place_id: text(form, "place_id"),
      org_id: optional(form, "org_id"),
      role_at_venue: text(form, "role_at_venue"),
      evidence: text(form, "evidence"),
      phone: optional(form, "phone"),
      description: optional(form, "description"),
      address_line: optional(form, "address_line"),
      city: optional(form, "city"),
      postal_code: optional(form, "postal_code"),
      website_url: website,
      booking_url: booking,
      booking_system: optional(form, "booking_system"),
    },
  });
  if (!result.ok) return { error: result.error.message };

  kickJobs();
  revalidatePath("/", "layout");
  redirect(`/venue/${result.data.location_id}/settings?created=1`);
}

// ---------------------------------------------------------------------------
// Location settings
// ---------------------------------------------------------------------------

export async function updateLocation(_state: ActionState, form: FormData): Promise<ActionState> {
  const locationId = text(form, "location_id");
  const name = text(form, "name");
  const website = httpsOrNull(optional(form, "website_url"));
  const booking = httpsOrNull(optional(form, "booking_url"));
  const notice = integer(form, "min_notice_hours");
  const agePolicy = text(form, "age_policy");
  if (name.length < 2) return { error: "Enter the venue's name." };
  if (website === undefined || booking === undefined) return { error: "Web addresses need to start with https://" };
  if (notice === null || notice < 0 || notice > 2160) return { error: "Minimum notice needs to be between 0 and 90 days." };
  if (!["all_ages", "minors_until_evening", "adults_only"].includes(agePolicy)) return { error: "Choose an age policy." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("locations")
    .update({
      name,
      description: optional(form, "description"),
      address_line: optional(form, "address_line"),
      city: optional(form, "city"),
      region: optional(form, "region"),
      postal_code: optional(form, "postal_code"),
      phone: optional(form, "phone"),
      website_url: website,
      booking_url: booking,
      booking_system: optional(form, "booking_system"),
      min_notice_hours: notice,
      age_policy: agePolicy,
      features: readFeatures(form),
      default_cancellation_terms: optional(form, "default_cancellation_terms"),
    })
    .eq("id", locationId)
    .select("id");
  if (error || !data?.length) return { error: SAVE_FAILED };
  revalidatePath("/", "layout");
  return { ok: true, message: "Venue details saved." };
}

/** Start or stop receiving event requests. */
export async function setOptIn(_state: ActionState, form: FormData): Promise<ActionState> {
  const on = text(form, "opted_in") === "yes";
  const supabase = await createClient();
  const { data, error } = await supabase.from("locations").update({ opted_in: on }).eq("id", text(form, "location_id")).select("id");
  if (error || !data?.length) return { error: SAVE_FAILED };
  kickJobs();
  revalidatePath("/", "layout");
  return { ok: true, message: on ? "You're opted in to event requests." : "Paused. You won't receive new event requests." };
}

/** Turn "new event request" emails on or off for the signed-in staff member. */
export async function setNotify(_state: ActionState, form: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Please sign in to continue." };
  const on = text(form, "notify") === "yes";
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .update({ notify_opportunities: on })
    .eq("id", text(form, "membership_id"))
    .eq("user_id", viewer.id)
    .select("id");
  if (error || !data?.length) return { error: SAVE_FAILED };
  revalidatePath("/", "layout");
  return { ok: true, message: on ? "You'll get an email for each new event request." : "New-request emails are off for you." };
}

// ---------------------------------------------------------------------------
// Spaces
// ---------------------------------------------------------------------------

export async function saveSpace(_state: ActionState, form: FormData): Promise<ActionState> {
  const locationId = text(form, "location_id");
  const spaceId = optional(form, "space_id");
  const name = text(form, "name");
  const kind = text(form, "kind");
  const offersMeal = flag(form, "offers_meal");
  const offersActivity = flag(form, "offers_activity");
  const capacity = (field: string) => {
    const value = integer(form, field);
    return value !== null && value >= 1 && value <= 5000 ? value : null;
  };
  if (name.length < 1) return { error: "Give the space a name." };
  if (!["shared_dining", "semi_private", "private_room", "full_venue", "activity_area"].includes(kind)) return { error: "Choose what kind of space this is." };
  if (!offersMeal && !offersActivity) return { error: "Tick at least one of meals or activities." };
  const seated = capacity("seated_capacity");
  const standing = capacity("standing_capacity");
  const active = capacity("active_capacity");
  if (seated === null && standing === null && active === null) {
    return { error: "Enter at least one capacity. Without it we can't match this space to a group size." };
  }

  const row = {
    name,
    kind,
    description: optional(form, "description"),
    seated_capacity: seated,
    standing_capacity: standing,
    active_capacity: active,
    min_guests: Math.max(1, integer(form, "min_guests") ?? 1),
    offers_meal: offersMeal,
    offers_activity: offersActivity,
    fb_minimum_cents: cents(form, "fb_minimum"),
    room_fee_cents: cents(form, "room_fee"),
    features: readFeatures(form),
  };

  const supabase = await createClient();
  const { data, error } = spaceId
    ? await supabase.from("spaces").update(row).eq("id", spaceId).eq("location_id", locationId).select("id")
    : await supabase.from("spaces").insert({ ...row, location_id: locationId }).select("id");
  if (error || !data?.length) return { error: SAVE_FAILED };
  kickJobs();
  revalidatePath("/", "layout");
  return { ok: true, message: spaceId ? "Space saved." : "Space added." };
}

/** Spaces are archived, not deleted: past offers still refer to them. */
export async function setSpaceActive(_state: ActionState, form: FormData): Promise<ActionState> {
  const active = text(form, "active") === "yes";
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("spaces")
    .update({ active })
    .eq("id", text(form, "space_id"))
    .eq("location_id", text(form, "location_id"))
    .select("id");
  if (error || !data?.length) return { error: SAVE_FAILED };
  revalidatePath("/", "layout");
  return { ok: true, message: active ? "Space restored." : "Space archived. It won't be matched to new requests." };
}

// ---------------------------------------------------------------------------
// Hours and closed dates
// ---------------------------------------------------------------------------

/** Replaces the venue-wide weekly hours for group events. */
export async function saveHours(_state: ActionState, form: FormData): Promise<ActionState> {
  const locationId = text(form, "location_id");
  if (!UUID.test(locationId)) return { error: SAVE_FAILED };
  const rows: { location_id: string; weekday: number; start_time: string; end_time: string }[] = [];
  for (let day = 0; day < 7; day += 1) {
    if (!flag(form, `open_${day}`)) continue;
    const start = text(form, `start_${day}`);
    const end = text(form, `end_${day}`);
    if (!TIME.test(start) || !TIME.test(end)) return { error: "Enter a start and end time for each day you host groups." };
    if (start === end) return { error: "Start and end times can't be the same." };
    rows.push({ location_id: locationId, weekday: day, start_time: start, end_time: end });
  }

  const supabase = await createClient();
  const home = await rpc<VenueHome>("venue_home");
  if (!home.ok || !home.data.locations.some((l) => l.id === locationId && l.can.manage)) return { error: SAVE_FAILED };

  // Add the new hours before removing the old ones, so a failure half-way
  // never leaves the venue with no hours at all.
  const existing = await supabase.from("service_windows").select("id").eq("location_id", locationId).is("space_id", null);
  if (existing.error) return { error: SAVE_FAILED };
  if (rows.length > 0) {
    const { data, error } = await supabase.from("service_windows").insert(rows).select("id");
    if (error || !data?.length) return { error: SAVE_FAILED };
  }
  const oldIds = (existing.data ?? []).map((row) => row.id as string);
  if (oldIds.length > 0) {
    const removed = await supabase.from("service_windows").delete().in("id", oldIds);
    if (removed.error) return { error: SAVE_FAILED };
  }
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: rows.length > 0 ? "Hours saved." : "Hours cleared. With no hours set, we'll assume you can host groups at any time.",
  };
}

export async function addBlackout(_state: ActionState, form: FormData): Promise<ActionState> {
  const start = text(form, "start_date");
  const end = text(form, "end_date") || start;
  if (!DATE.test(start) || !DATE.test(end)) return { error: "Choose the first and last closed date." };
  if (end < start) return { error: "The last date can't be before the first." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("blackouts")
    .insert({ location_id: text(form, "location_id"), space_id: optional(form, "space_id"), start_date: start, end_date: end, reason: optional(form, "reason") })
    .select("id");
  if (error || !data?.length) return { error: SAVE_FAILED };
  revalidatePath("/", "layout");
  return { ok: true, message: "Closed dates added." };
}

export async function deleteBlackout(_state: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("blackouts")
    .delete()
    .eq("id", text(form, "blackout_id"))
    .eq("location_id", text(form, "location_id"))
    .select("id");
  if (error || !data?.length) return { error: SAVE_FAILED };
  revalidatePath("/", "layout");
  return { ok: true, message: "Closed dates removed." };
}

// ---------------------------------------------------------------------------
// Offers
// ---------------------------------------------------------------------------

function readDraft(form: FormData) {
  try {
    return offerDraftSchema.safeParse(JSON.parse(text(form, "draft")));
  } catch {
    return null;
  }
}

/**
 * Sends a new offer, or a new version of an existing one. The price is
 * calculated again here from what was typed; numbers sent by the browser are
 * never trusted.
 */
export async function submitProposal(_state: ActionState, form: FormData): Promise<ActionState> {
  const parsed = readDraft(form);
  if (!parsed?.success) return { error: "Some offer details are missing or not valid. Check each section and try again." };
  const draft = parsed.data;
  const locationId = text(form, "location_id");
  const invitationId = text(form, "invitation_id");

  const input = toQuoteInput(draft);
  const problems = validateQuoteInput(input);
  if (problems.length > 0) return { error: problems.join(" ") };
  const quote = calculateQuote(input);

  const terms = draft.cancellation_terms.trim();
  if (terms.length < 3) return { error: "Add your cancellation terms. Organizers must see them before they select an offer." };
  const finalDays = /^\d{1,2}$/.test(draft.final_headcount_days.trim()) ? Number(draft.final_headcount_days.trim()) : 3;
  const links = draft.links.map((l) => ({ label: l.label.trim(), url: l.url.trim() })).filter((l) => l.label !== "" || l.url !== "");
  if (links.some((l) => l.label === "" || !/^https:\/\/[^\s]+$/i.test(l.url))) {
    return { error: "Each link needs a short label and an address starting with https://" };
  }
  const handoff = httpsOrNull(blank(draft.handoff_url));
  if (handoff === undefined) return { error: "The booking link needs to start with https://" };

  const alternative = draft.date_choice === "other";
  if (alternative && (!DATE.test(draft.alt_date) || !TIME.test(draft.alt_start))) return { error: "Choose the alternative date and start time." };
  if (!alternative && !UUID.test(draft.date_choice)) return { error: "Choose which date this offer is for." };

  const payer = quote.total_cents > 0 && quote.guest_total_cents > 0 ? "split" : quote.price_type === "guest_pay" ? "guests" : "organizer";

  const result = await rpc<{ proposal_id: string; version_no: number; duplicate: boolean }>("submit_proposal", {
    p_invitation_id: invitationId,
    p_proposal_id: optional(form, "proposal_id"),
    p_idempotency_key: text(form, "idempotency_key"),
    p_payload: {
      label: blank(draft.label),
      space_id: draft.space_id,
      date_option_id: alternative ? null : draft.date_choice,
      local_date: alternative ? draft.alt_date : null,
      start_time: alternative ? draft.alt_start : null,
      end_time: draft.end_time,
      headcount_min: input.headcount.min,
      headcount_max: input.headcount.max,
      headcount_basis: input.headcount.basis,
      price_type: quote.price_type,
      total_cents: quote.total_cents,
      due_now_cents: quote.due_now_cents,
      payer,
      seating: blank(draft.seating),
      inclusions: blank(draft.inclusions),
      bar_rules: blank(draft.bar_rules),
      check_rules: blank(draft.check_rules),
      guarantee: blank(draft.guarantee),
      cancellation_terms: terms,
      venue_note: blank(draft.venue_note),
      final_headcount_days: finalDays,
      availability_status: draft.availability_status,
      valid_hours: draft.valid_hours,
      hold_hours: draft.hold_hours,
      verified_requirements: Object.fromEntries(Object.entries(draft.verified).filter(([, yes]) => yes)),
      handoff_url: handoff,
      handoff_instructions: blank(draft.handoff_instructions),
      event_contact_name: blank(draft.event_contact_name),
      event_contact_phone: blank(draft.event_contact_phone),
      links,
      quote_input: input,
      quote,
    },
  });
  if (!result.ok) return { error: result.error.message };

  kickJobs();
  revalidatePath("/", "layout");
  redirect(`/venue/${locationId}/opportunities/${invitationId}?sent=${result.data.version_no > 1 ? "revised" : "new"}#offers`);
}

// ---------------------------------------------------------------------------
// Saved packages
// ---------------------------------------------------------------------------

export async function saveTemplate(_state: ActionState, form: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Please sign in to continue." };
  const name = text(form, "name");
  if (name.length < 1 || name.length > 120) return { error: "Give the package a name." };
  let payload: unknown;
  try {
    payload = JSON.parse(text(form, "payload"));
  } catch {
    return { error: "We couldn't read that package. Try again." };
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload) || JSON.stringify(payload).length > 20000) {
    return { error: "We couldn't read that package. Try again." };
  }
  const spaceId = (payload as { space_id?: unknown }).space_id;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("offer_templates")
    .insert({
      location_id: text(form, "location_id"),
      space_id: typeof spaceId === "string" && UUID.test(spaceId) ? spaceId : null,
      name,
      payload,
      created_by: viewer.id,
    })
    .select("id");
  if (error || !data?.length) return { error: SAVE_FAILED };
  revalidatePath("/", "layout");
  return { ok: true, message: `Saved "${name}". You can load it into any future offer.` };
}

export async function archiveTemplate(_state: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("offer_templates")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", text(form, "template_id"))
    .eq("location_id", text(form, "location_id"))
    .select("id");
  if (error || !data?.length) return { error: SAVE_FAILED };
  revalidatePath("/", "layout");
  return { ok: true, message: "Package removed." };
}

// ---------------------------------------------------------------------------
// Attachments (menus, floor plans)
// ---------------------------------------------------------------------------

const FILE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
const MAX_FILE_BYTES = 10 * 1024 * 1024;

export async function uploadAttachment(_state: ActionState, form: FormData): Promise<ActionState> {
  const locationId = text(form, "location_id");
  const proposalId = text(form, "proposal_id");
  const file = form.get("file");
  if (!UUID.test(locationId) || !UUID.test(proposalId)) return { error: SAVE_FAILED };
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload." };
  const extension = FILE_TYPES[file.type];
  if (!extension) return { error: "Upload a PDF, PNG, JPEG or WebP file." };
  if (file.size > MAX_FILE_BYTES) return { error: "That file is larger than 10 MB. Try a smaller version." };

  // The stored name is generated here; the original name is kept only as a label.
  const path = `${locationId}/${randomUUID()}.${extension}`;
  const label = file.name.replace(/[^\w.\- ()]+/g, "_").slice(0, 120) || `attachment.${extension}`;

  const supabase = await createClient();
  const upload = await supabase.storage.from("attachments").upload(path, file, { contentType: file.type, upsert: false });
  if (upload.error) return { error: "The upload didn't go through. Please try again." };

  const result = await rpc("add_attachment", {
    p_location_id: locationId,
    p_proposal_id: proposalId,
    p_storage_path: path,
    p_file_name: label,
    p_mime_type: file.type,
    p_size_bytes: file.size,
  });
  if (!result.ok) {
    await supabase.storage.from("attachments").remove([path]);
    return { error: result.error.message };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "File attached to the offer." };
}
