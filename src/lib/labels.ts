/** Human labels for the codes stored in the database. */

export const REQUIREMENTS: { key: string; label: string; ask: string }[] = [
  { key: "wheelchair_access", label: "Wheelchair access", ask: "step-free entrance and an accessible restroom" },
  { key: "av_equipment", label: "Screen or AV equipment", ask: "a screen, projector or microphone" },
  { key: "kids_menu", label: "Kids' menu", ask: "a kids' menu or child-friendly options" },
  { key: "outside_cake", label: "Bring our own cake", ask: "outside cake or dessert allowed" },
  { key: "outside_vendors", label: "Outside vendors", ask: "outside decorators, entertainers or other vendors allowed" },
  { key: "full_bar", label: "Full bar", ask: "cocktails and spirits, not only beer and wine" },
  { key: "non_alcoholic_options", label: "Non-alcoholic options", ask: "a real choice of non-alcoholic drinks" },
  { key: "parking", label: "Parking", ask: "on-site or easy nearby parking" },
  { key: "quiet_space", label: "Quiet enough to talk", ask: "a space where a group can hear each other" },
  { key: "outdoor_space", label: "Outdoor space", ask: "a patio, garden or other outdoor area" },
];

export function requirementLabel(key: string): string {
  if (key === "minors_at_event_time") return "Under-21 guests welcome at the event time";
  return REQUIREMENTS.find((r) => r.key === key)?.label ?? key.replaceAll("_", " ");
}

export const KINDS: Record<string, string> = {
  meal: "Group meal",
  activity: "Activity or outing",
  either: "Meal or activity (open to ideas)",
};

export const VENUE_TYPES: Record<string, string> = {
  restaurant: "Restaurant",
  bar_brewery: "Bar or brewery",
  activity: "Activity venue",
  event_space: "Event space",
  other: "Other",
};

export const SPACE_KINDS: Record<string, string> = {
  shared_dining: "Tables in the main room",
  semi_private: "Semi-private area",
  private_room: "Private room",
  full_venue: "Whole venue",
  activity_area: "Activity area",
};

export const PRIVACY: Record<string, string> = {
  shared_ok: "Main room is fine",
  semi_private: "Semi-private area",
  private_room: "Private room",
};

export const SEATING: Record<string, string> = {
  any: "No preference",
  one_table: "One long table",
  adjacent_tables: "Tables next to each other",
  standing: "Standing / mingling",
};

export const SERVICE_STYLES: Record<string, string> = {
  any: "No preference",
  order_from_menu: "Order from the menu",
  family_style: "Family style (shared platters)",
  plated: "Plated set menu",
  buffet: "Buffet",
  appetizers: "Appetizers and drinks",
};

export const PAYERS: Record<string, string> = {
  organizer: "One bill, paid by the host",
  guests: "Guests pay for themselves",
  split: "Host covers part, guests cover the rest",
};

export const BUDGET_TYPES: Record<string, string> = {
  none: "No set budget",
  per_person: "Per person",
  total: "Total",
};

export const PRICE_TYPES: Record<string, { label: string; help: string }> = {
  fixed_total: { label: "Fixed total", help: "This is the full price for the event as described." },
  committed_minimum: { label: "Committed minimum", help: "You commit to spending at least this amount. Ordering more costs more." },
  estimate: { label: "Estimate", help: "The final bill depends on what's ordered or how many people come." },
  guest_pay: { label: "Guests pay their own", help: "Each guest pays for what they order. There's no host bill." },
};

export const AVAILABILITY: Record<string, string> = {
  confirmed: "Available",
  hold: "On hold for you",
  pending_recheck: "Needs an availability check",
};

export const AGE_POLICIES: Record<string, string> = {
  all_ages: "All ages welcome at all times",
  minors_until_evening: "Under-21 guests until the evening only",
  adults_only: "21 and over only",
};

export const REQUEST_STATUS: Record<string, { label: string; tone: Tone }> = {
  open: { label: "Collecting offers", tone: "info" },
  selected: { label: "Waiting for the venue to confirm", tone: "warn" },
  booked: { label: "Booked", tone: "good" },
  completed: { label: "Completed", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "bad" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
  closed_elsewhere: { label: "Booked elsewhere", tone: "neutral" },
  expired: { label: "Deadline passed", tone: "neutral" },
};

export const PROPOSAL_STATUS: Record<string, { label: string; tone: Tone }> = {
  submitted: { label: "Offer sent", tone: "info" },
  selected: { label: "Selected — confirm it", tone: "warn" },
  booked: { label: "Booked", tone: "good" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
  expired: { label: "Expired", tone: "neutral" },
  declined: { label: "Could not confirm", tone: "bad" },
  closed: { label: "Closed", tone: "neutral" },
  voided: { label: "Removed", tone: "bad" },
};

export const LOCATION_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  pending_review: { label: "Waiting for verification", tone: "warn" },
  verified: { label: "Verified", tone: "good" },
  paused: { label: "Paused", tone: "neutral" },
  suspended: { label: "Suspended", tone: "bad" },
};

export const ROLES: Record<string, string> = {
  owner: "Owner",
  manager: "Manager",
  sales: "Sales / events",
};

export type Tone = "info" | "good" | "warn" | "bad" | "neutral";

/** Why venues were not invited, in the organizer's words. */
export function exclusionLabel(reason: string): string {
  const fixed: Record<string, string> = {
    no_meal_service: "don't serve group meals",
    no_activity: "don't offer an activity",
    capacity_unknown: "haven't told us their capacity",
    over_capacity: "are too small for your group",
    below_space_minimum: "only take larger groups in their spaces",
    not_private: "don't have the private space you require",
    age_restricted: "can't host under-21 guests at that time",
    no_future_date: "can't do any of your dates",
    insufficient_notice: "need more notice than your dates allow",
    no_feasible_date: "are closed or blocked on your dates",
    minimum_over_budget: "have a minimum spend above your budget",
    outside_radius: "are outside your travel distance",
  };
  if (fixed[reason]) return fixed[reason];
  if (reason.startsWith("missing_")) return `don't offer: ${requirementLabel(reason.slice(8)).toLowerCase()}`;
  return reason.replaceAll("_", " ");
}

/** What a tighter constraint could be relaxed to. */
export function exclusionSuggestion(reason: string): string | null {
  const fixed: Record<string, string> = {
    not_private: "Make the private space a preference instead of a requirement.",
    minimum_over_budget: "Raise the budget, or mark it as flexible.",
    insufficient_notice: "Add a later date option.",
    no_feasible_date: "Add more date options or mark your dates as flexible.",
    no_future_date: "Add more date options.",
    over_capacity: "Check the guest count, or allow a standing reception.",
    age_restricted: "Try an earlier start time.",
    outside_radius: "Widen the travel distance.",
  };
  if (fixed[reason]) return fixed[reason];
  if (reason.startsWith("missing_")) return `Change “${requirementLabel(reason.slice(8))}” from must-have to nice-to-have.`;
  return null;
}

/** Why a venue was invited, in the venue's words. */
export function matchReasonLabel(reason: string): string {
  const fixed: Record<string, string> = {
    capacity_fits: "Your space fits the group",
    date_available: "You're open on a requested date",
    alternative_date_possible: "Their dates are flexible",
    minimum_within_budget: "Their budget covers your minimum",
    private_space: "You have the private room they asked for",
    semi_private_space: "You have the semi-private area they asked for",
    alternative_to_private_room: "They'd prefer a private room but will consider other spaces",
    alternative_to_semi_private: "They'd prefer a semi-private area but will consider other spaces",
    all_ages: "You welcome under-21 guests",
    newcomer: "New venue spotlight",
  };
  if (fixed[reason]) return fixed[reason];
  if (reason.startsWith("has_")) return `You offer: ${requirementLabel(reason.slice(4)).toLowerCase()}`;
  return reason.replaceAll("_", " ");
}

export const BLOCKED_REASONS: Record<string, string> = {
  no_permission: "Your role can't send offers for this location.",
  request_selected: "The organizer has selected an offer and is waiting for that venue to confirm.",
  request_booked: "The organizer has booked a venue.",
  request_completed: "This event has taken place.",
  request_cancelled: "This request was cancelled.",
  request_withdrawn: "The organizer withdrew this request.",
  request_closed_elsewhere: "The organizer booked somewhere else.",
  request_expired: "The response deadline passed.",
  venue_not_live: "Your venue needs to be verified and opted in before you can send offers.",
  passed: "You passed on this request.",
  closed: "This opportunity is closed.",
  deadline_passed: "The response deadline has passed.",
  offer_cap_reached: "This request already has the maximum number of offers. If one is withdrawn, you'll be able to respond.",
};

export const DECLINE_REASONS: Record<string, string> = {
  unavailable: "The date or space is no longer available",
  payment_failed: "The deposit payment didn't go through",
  hold_expired: "The hold expired",
  agreement_not_completed: "The agreement wasn't completed",
  other: "Another reason",
};

export const REFUND_STATUS: Record<string, string> = {
  not_applicable: "No deposit was collected",
  venue_managed_pending: "The venue is handling the refund",
  refund_confirmed: "Refund confirmed by the venue",
  no_refund_due: "No refund due under the cancellation terms",
};

export const DEPOSIT_STATUS: Record<string, string> = {
  not_required: "No deposit required",
  waived: "Deposit waived by the venue",
  collected_by_venue: "Deposit collected by the venue",
};
