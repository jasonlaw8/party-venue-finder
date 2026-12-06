import "server-only";
import { cents, flag, integer, list, optional, text, decimal } from "@/lib/forms";

/**
 * The simple commands a form can run: which database function to call and
 * how to read its arguments from the form. Every permission check happens
 * inside the database function, so this table only shapes input.
 *
 * Larger flows (publishing a request, composing an offer, uploads) have their
 * own actions.
 */
export type CommandSpec = {
  args: (form: FormData) => Record<string, unknown>;
  /** Shown when the command succeeds and the page stays where it is. */
  success?: string;
};

const uuidList = (form: FormData, name: string): string[] | null => {
  if (flag(form, "all_locations")) return null;
  return list(form, name);
};

export const COMMANDS: Record<string, CommandSpec> = {
  // Organizer ---------------------------------------------------------------
  close_request: {
    args: (f) => ({ p_request_id: text(f, "request_id"), p_outcome: text(f, "outcome"), p_reason: optional(f, "reason") }),
  },
  extend_request: {
    args: (f) => ({ p_request_id: text(f, "request_id"), p_hours: integer(f, "hours") ?? 24 }),
    success: "Deadline extended.",
  },
  reopen_request: {
    args: (f) => ({ p_request_id: text(f, "request_id") }),
    success: "Your request is open again and venues have been notified.",
  },
  revoke_share: { args: (f) => ({ p_share_id: text(f, "share_id") }), success: "Link switched off." },
  select_proposal: {
    args: (f) => ({
      p_proposal_id: text(f, "proposal_id"),
      p_version_id: text(f, "version_id"),
      p_accept_terms: flag(f, "accept_terms"),
      p_contact_name: text(f, "contact_name"),
      p_contact_phone: optional(f, "contact_phone"),
    }),
  },
  withdraw_selection: { args: (f) => ({ p_selection_id: text(f, "selection_id") }) },
  send_message: {
    args: (f) => ({
      p_request_id: text(f, "request_id"),
      p_location_id: text(f, "location_id"),
      p_message_id: text(f, "message_id"),
      p_body: text(f, "body"),
    }),
    success: "Message sent.",
  },
  cancel_booking: { args: (f) => ({ p_booking_id: text(f, "booking_id"), p_reason: text(f, "reason") }) },
  propose_booking_change: {
    args: (f) => ({
      p_booking_id: text(f, "booking_id"),
      p_new_headcount: integer(f, "new_headcount"),
      p_new_local_date: optional(f, "new_local_date"),
      p_new_start_time: optional(f, "new_start_time"),
      p_new_end_time: optional(f, "new_end_time"),
      p_new_total_cents: cents(f, "new_total"),
      p_note: optional(f, "note"),
    }),
    success: "Change sent. Nothing changes until the other side accepts.",
  },
  respond_booking_change: { args: (f) => ({ p_change_id: text(f, "change_id"), p_accept: text(f, "accept") === "yes" }) },

  // Venue ---------------------------------------------------------------------
  pass_invitation: { args: (f) => ({ p_invitation_id: text(f, "invitation_id"), p_reason: optional(f, "reason") }) },
  snooze_invitation: {
    args: (f) => ({ p_invitation_id: text(f, "invitation_id"), p_hours: integer(f, "hours") ?? 24 }),
    success: "Snoozed. It will come back to your inbox.",
  },
  reconfirm_proposal: { args: (f) => ({ p_proposal_id: text(f, "proposal_id") }), success: "Offer reconfirmed." },
  withdraw_proposal: { args: (f) => ({ p_proposal_id: text(f, "proposal_id"), p_reason: optional(f, "reason") }) },
  confirm_selection: {
    args: (f) => ({
      p_selection_id: text(f, "selection_id"),
      p_venue_reference: optional(f, "venue_reference"),
      p_deposit_status: text(f, "deposit_status"),
      p_payment_verification: optional(f, "payment_verification"),
      p_payment_note: optional(f, "payment_note"),
    }),
  },
  decline_selection: {
    args: (f) => ({ p_selection_id: text(f, "selection_id"), p_reason_code: text(f, "reason_code"), p_note: optional(f, "note") }),
  },
  record_refund: {
    args: (f) => ({ p_booking_id: text(f, "booking_id"), p_refund_status: text(f, "refund_status"), p_note: optional(f, "note") }),
    success: "Refund status saved.",
  },
  record_outcome: {
    args: (f) => ({ p_booking_id: text(f, "booking_id"), p_outcome: text(f, "outcome") }),
    success: "Outcome saved.",
  },
  remove_attachment: { args: (f) => ({ p_attachment_id: text(f, "attachment_id") }) },
  set_location_place: { args: (f) => ({ p_location_id: text(f, "location_id"), p_place_id: text(f, "place_id") }), success: "Area saved." },
  invite_member: {
    args: (f) => ({
      p_org_id: text(f, "org_id"),
      p_email: text(f, "email"),
      p_role: text(f, "role"),
      p_can_confirm: flag(f, "can_confirm"),
      p_can_manage_billing: flag(f, "can_manage_billing"),
      p_location_ids: uuidList(f, "location_ids"),
    }),
    success: "Invitation sent.",
  },
  revoke_invite: { args: (f) => ({ p_invite_id: text(f, "invite_id") }), success: "Invitation cancelled." },
  update_member: {
    args: (f) => ({
      p_membership_id: text(f, "membership_id"),
      p_role: text(f, "role"),
      p_can_confirm: flag(f, "can_confirm"),
      p_can_manage_billing: flag(f, "can_manage_billing"),
      p_location_ids: uuidList(f, "location_ids"),
    }),
    success: "Team member updated.",
  },
  remove_member: { args: (f) => ({ p_membership_id: text(f, "membership_id") }), success: "Team member removed." },
  resubmit_claim: {
    args: (f) => ({ p_location_id: text(f, "location_id"), p_role_at_venue: text(f, "role_at_venue"), p_evidence: text(f, "evidence") }),
    success: "Thanks. We'll review your details again.",
  },

  // Admin ---------------------------------------------------------------------
  admin_review_claim: {
    args: (f) => ({ p_claim_id: text(f, "claim_id"), p_approve: text(f, "approve") === "yes", p_note: optional(f, "note") }),
    success: "Review saved.",
  },
  admin_set_location_status: {
    args: (f) => ({ p_location_id: text(f, "location_id"), p_status: text(f, "status"), p_note: optional(f, "note") }),
    success: "Venue status updated.",
  },
  admin_set_org_status: {
    args: (f) => ({ p_org_id: text(f, "org_id"), p_status: text(f, "status"), p_note: optional(f, "note") }),
    success: "Organization status updated.",
  },
  admin_mark_duplicate: {
    args: (f) => ({ p_location_id: text(f, "location_id"), p_duplicate_of: optional(f, "duplicate_of") }),
    success: "Duplicate link saved.",
  },
  admin_set_location_coordinates: {
    args: (f) => ({ p_location_id: text(f, "location_id"), p_lat: decimal(f, "lat"), p_lng: decimal(f, "lng") }),
    success: "Coordinates saved.",
  },
  admin_set_area: {
    args: (f) => ({ p_area_id: text(f, "area_id"), p_accepting_requests: text(f, "accepting") === "yes" }),
    success: "Area updated.",
  },
  admin_flag_request: {
    args: (f) => ({ p_request_id: text(f, "request_id"), p_is_spam: flag(f, "is_spam"), p_is_test: flag(f, "is_test"), p_note: optional(f, "note") }),
    success: "Request flags saved.",
  },
  admin_void_proposal: { args: (f) => ({ p_proposal_id: text(f, "proposal_id"), p_note: text(f, "note") }), success: "Offer removed and usage credited." },
  admin_retry_job: { args: (f) => ({ p_job_id: integer(f, "job_id") }), success: "Job queued again." },
  admin_retry_email: { args: (f) => ({ p_outbox_id: integer(f, "outbox_id") }), success: "Email queued again." },
  admin_remove_suppression: { args: (f) => ({ p_email: text(f, "email") }), success: "Address removed from the suppression list." },
  admin_erase_user: { args: (f) => ({ p_email: text(f, "email") }), success: "That person's account and personal details have been erased." },
  admin_resolve_item: { args: (f) => ({ p_item_id: integer(f, "item_id"), p_note: text(f, "note") }), success: "Marked as resolved." },
  admin_adjust_usage: {
    args: (f) => ({ p_location_id: text(f, "location_id"), p_quantity: integer(f, "quantity"), p_note: text(f, "note") }),
    success: "Usage adjusted.",
  },

  // Public --------------------------------------------------------------------
  join_waitlist: {
    args: (f) => ({ p_email: text(f, "email"), p_area_slug: text(f, "area_slug") }),
    success: "You're on the list. We'll email you when we open in your area.",
  },
};
