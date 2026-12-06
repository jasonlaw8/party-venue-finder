/**
 * The database reports problems as short stable codes (for example
 * `offer_cap_reached`). This file turns them into sentences for people.
 */
const MESSAGES: Record<string, string> = {
  not_signed_in: "Please sign in to continue.",
  email_not_verified: "Please verify your email address first.",
  not_found: "We couldn't find that, or you don't have access to it.",
  not_allowed: "You don't have permission to do that.",
  erase_admin: "This person is an admin. Remove them from the admins first.",
  erase_active_events: "This person (or their venue) still has an open request, a selection waiting or an upcoming booking. Close or cancel those first.",
  erase_sole_owner: "This person is the only owner of a venue team that has other members. Make another member an owner first.",
  invalid_request: "Some of the details are missing or not valid. Please check the form and try again.",
  invalid_proposal: "Some of the offer details are missing or not valid. Please check the form and try again.",
  area_not_open: "We're not accepting requests in that area yet. You can join the waitlist.",
  date_too_soon: "Dates need to be at least 12 hours from now so venues have time to reply.",
  date_too_far: "Dates can be at most 18 months away.",
  too_many_open_requests: "You already have five open requests. Close one before posting another.",
  request_not_open: "This request is no longer open.",
  request_not_editable: "This request can no longer be edited.",
  request_not_reopenable: "This request can't be reopened.",
  stale_revision: "This request changed while you were editing. Reload the page and try again.",
  cannot_extend: "The deadline can't be extended any further for this event date.",
  deadline_passed: "The response deadline for this request has passed.",
  invitation_not_open: "This opportunity is closed.",
  venue_not_live: "Your venue isn't live yet. It needs to be verified and opted in to requests.",
  offer_cap_reached: "This request already has the maximum number of offers. If one is withdrawn you may be able to respond.",
  too_many_packages: "You can have up to three live packages per request.",
  quota_exceeded: "You've used your free proposals for this period. Subscribe to keep responding.",
  alternative_date_not_allowed: "The organizer needs one of the listed dates. Choose one of those.",
  requirement_unverified: "Please confirm every must-have listed before sending your offer.",
  proposal_not_editable: "This offer can no longer be changed.",
  proposal_not_available: "This offer is no longer available.",
  proposal_expired: "This offer has expired. Ask the venue to renew it.",
  needs_reconfirmation: "The venue needs to reconfirm this offer because the request changed.",
  version_superseded: "The venue updated this offer while you were reading. Review the latest version before accepting.",
  date_no_longer_requested: "This offer is for a date that is no longer on the request.",
  already_selected: "You've already selected an offer for this request.",
  terms_not_accepted: "Please tick the box to accept the offer's terms.",
  selection_not_pending: "This selection has already been resolved.",
  confirm_permission_required: "Only team members with permission to confirm bookings can do that.",
  deposit_decision_required: "Say whether the deposit was collected by you or waived.",
  payment_verification_required: "Describe how the deposit payment was verified.",
  decline_selection_instead: "Use “Can't confirm” to decline this selection.",
  booking_not_active: "This booking is no longer active.",
  booking_not_cancelled: "Refund status can only be recorded for a cancelled booking.",
  event_not_started: "You can record the outcome once the event has started.",
  change_already_pending: "There is already a change waiting for a reply.",
  change_not_pending: "That change has already been answered.",
  own_change: "The other party needs to reply to this change.",
  headcount_changed: "The headcount changed. Propose the new headcount as a change first.",
  thread_not_open: "Messages are closed for this request.",
  too_many_shares: "You've reached the limit of ten active share links.",
  too_many_organizations: "You've reached the limit of venue organizations for one account.",
  too_many_locations: "You've reached the limit of locations for this organization. Contact support to add more.",
  last_owner: "An organization needs at least one owner.",
  already_member: "That person is already on the team.",
  claim_already_reviewed: "This claim has already been reviewed.",
  not_retryable: "That item isn't in a state that can be retried.",
};

const DETAIL_MESSAGES: Record<string, string> = {
  "invalid_request:date_options": "Add between one and five date options.",
  "invalid_request:place": "Choose an area from the list.",
  "invalid_request:requirements": "One of the must-haves isn't recognised.",
  "invalid_proposal:space": "Choose one of your active spaces.",
  "invalid_proposal:date_option": "Choose one of the organizer's dates.",
  "invalid_proposal:date": "Enter the date and start time you're offering.",
  "invalid_proposal:end_time": "Enter an end time.",
  "invalid_proposal:date_in_past": "That date has already passed.",
  "invalid_proposal:expires_at": "The offer must stay valid for at least ten minutes and expire before the event starts.",
  "invalid_proposal:hold_until": "Enter when the hold ends.",
  "invalid_proposal:links": "Links must start with https:// and have a short label.",
  "invalid_proposal:quote_mismatch": "The price lines don't add up. Please re-check the quote.",
};

export type AppError = { code: string; detail: string; message: string };

type PostgrestLikeError = { code?: string; message?: string; details?: string | null };

export function toAppError(error: PostgrestLikeError | null | undefined): AppError {
  const raw = error?.message ?? "";
  const known = error?.code === "P0001" && /^[a-z_]+$/.test(raw);
  const code = known ? raw : error?.code === "42501" ? "not_allowed" : "unexpected";
  const detail = known ? (error?.details ?? "") : "";
  return { code, detail, message: friendlyMessage(code, detail) };
}

export function friendlyMessage(code: string, detail = ""): string {
  return (
    DETAIL_MESSAGES[`${code}:${detail}`] ??
    MESSAGES[code] ??
    "Something went wrong on our side. Please try again in a moment."
  );
}
