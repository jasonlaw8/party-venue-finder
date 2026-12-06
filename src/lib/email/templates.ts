import { headcount, instant, money } from "@/lib/format";
import { DECLINE_REASONS, REFUND_STATUS, ROLES } from "@/lib/labels";

/**
 * Every notification email the product sends. Emails never contain allergy
 * notes, payment details or another party's private contact details: they
 * say what happened and link back to the signed-in page.
 */

export type EmailContent = { subject: string; text: string; html: string };

type Payload = Record<string, unknown>;

type Draft = {
  subject: string;
  /** Paragraphs of plain text. */
  body: string[];
  /** The one thing to do next. */
  action?: { label: string; path: string };
};

const str = (value: unknown): string => (typeof value === "string" ? value : value === null || value === undefined ? "" : String(value));

function organizerPath(p: Payload, hash = ""): string {
  return `/requests/${str(p.request_id)}${hash}`;
}

function venuePath(p: Payload): string {
  if (p.invitation_id) return `/venue/${str(p.location_id)}/opportunities/${str(p.invitation_id)}`;
  return `/venue/${str(p.location_id)}/r/${str(p.request_id)}`;
}

const SELECTION_RELEASE_REASONS: Record<string, string> = {
  confirmation_deadline_passed: "the venue did not confirm in time",
  organizer_withdrew: "the organizer withdrew their selection",
  ...Object.fromEntries(Object.entries(DECLINE_REASONS).map(([key, label]) => [key, label.toLowerCase()])),
};

const CLOSE_REASONS: Record<string, string> = {
  another_venue_booked: "The organizer booked another venue.",
  withdrawn: "The organizer withdrew the request.",
  closed_elsewhere: "The organizer booked somewhere else.",
  cancelled: "The request was cancelled.",
  expired: "The response deadline passed.",
};

const CHANGE_GROUPS: Record<string, string> = {
  kind: "type of event",
  location: "area",
  guests: "guest count",
  dates: "dates",
  budget: "budget",
  setup: "seating or privacy",
  requirements: "must-haves",
};

function draft(kind: string, p: Payload): Draft {
  const occasion = str(p.occasion) || "your event";
  const venue = str(p.venue_name) || "A venue";
  const tz = str(p.time_zone) || "America/Los_Angeles";
  const toVenue = p.to === "venue";

  switch (kind) {
    case "request_published":
      return {
        subject: `Your request is live: ${occasion}`,
        body: [
          `We're inviting venues that fit “${occasion}”. You don't need to do anything yet.`,
          `Venues can reply until ${instant(str(p.deadline), tz)}. We'll email you when an offer arrives.`,
        ],
        action: { label: "View your request", path: organizerPath(p) },
      };
    case "request_no_match":
      return {
        subject: `No matching venues yet for ${occasion}`,
        body: [
          `We couldn't find a venue that meets every requirement for “${occasion}”.`,
          "Your request page shows which requirements ruled venues out, and what you could relax to widen the search.",
        ],
        action: { label: "See what to change", path: organizerPath(p) },
      };
    case "request_expired":
      return {
        subject: `The deadline passed for ${occasion}`,
        body: [`The response deadline for “${occasion}” passed without an offer you could accept.`, "You can reopen the request to invite venues again."],
        action: { label: "Reopen your request", path: organizerPath(p) },
      };
    case "opportunity_new":
      return {
        subject: p.reopened ? `Reopened: ${occasion}` : `New event request: ${occasion}`,
        body: [
          p.headcount_max
            ? `${headcount(Number(p.headcount_min), Number(p.headcount_max))}${p.area_label ? ` near ${str(p.area_label)}` : ""}.`
            : "An organizer's request matches your venue.",
          `Reply by ${instant(str(p.deadline), tz)}. Only a few venues can make an offer, so earlier replies have the best chance.`,
        ],
        action: { label: "View the request", path: venuePath(p) },
      };
    case "request_edited": {
      const changed = Array.isArray(p.changed) ? p.changed.map((c) => CHANGE_GROUPS[str(c)] ?? str(c)).join(", ") : "";
      return {
        subject: `Please reconfirm your offer: ${occasion}`,
        body: [
          `The organizer changed their request${changed ? ` (${changed})` : ""}.`,
          "Your offer is paused until you reconfirm it or send an updated one.",
        ],
        action: { label: "Review the changes", path: venuePath(p) },
      };
    }
    case "proposal_closed":
      return {
        subject: `Request closed: ${occasion}`,
        body: [CLOSE_REASONS[str(p.reason)] ?? "This request is no longer open.", "Thanks for responding. No action is needed."],
        action: { label: "View the request", path: venuePath(p) },
      };
    case "offer_expired":
      return {
        subject: `Your offer expired: ${occasion}`,
        body: ["The expiry time you set on this offer has passed, so the organizer can no longer accept it.", "If the date is still available you can send it again."],
        action: { label: "Renew your offer", path: venuePath(p) },
      };
    case "proposal_received":
      return {
        subject: `New offer from ${venue}`,
        body: [`${venue} sent an offer for “${occasion}”.`, "Compare the total, what's included and the terms side by side."],
        action: { label: "View the offer", path: organizerPath(p, "#offers") },
      };
    case "proposal_revised":
      return {
        subject: p.reconfirmed ? `${venue} reconfirmed their offer` : `${venue} updated their offer`,
        body: [
          p.reconfirmed
            ? `${venue} confirmed their offer still stands after your changes to “${occasion}”.`
            : `${venue} changed their offer for “${occasion}”. Please review the new version before accepting.`,
        ],
        action: { label: "View the offer", path: organizerPath(p, "#offers") },
      };
    case "proposal_withdrawn":
      return {
        subject: `${venue} withdrew their offer`,
        body: [`${venue} is no longer able to offer “${occasion}”. Your other offers are not affected.`],
        action: { label: "View your offers", path: organizerPath(p, "#offers") },
      };
    case "message_new":
      return toVenue
        ? {
            subject: `New message about ${occasion}`,
            body: ["The organizer sent you a message."],
            action: { label: "Read and reply", path: venuePath(p) },
          }
        : {
            subject: `${venue} sent you a message`,
            body: [`${venue} has a question or note about “${occasion}”.`],
            action: { label: "Read and reply", path: organizerPath(p, "#messages") },
          };
    case "selection_made":
      return {
        subject: `You were selected: ${occasion} — please confirm`,
        body: [
          `The organizer chose your offer for “${occasion}”. Their contact details are now on the request page.`,
          Number(p.due_now_cents) > 0
            ? `Collect the ${money(Number(p.due_now_cents))} due now through your own booking system, then confirm.`
            : "Complete the booking in your own system, then confirm.",
          `Confirm by ${instant(str(p.confirm_by), tz)} or the request goes back to other venues.`,
        ],
        action: { label: "Confirm the booking", path: venuePath(p) },
      };
    case "selection_released": {
      const reason = SELECTION_RELEASE_REASONS[str(p.reason)] ?? "the selection was released";
      return toVenue || p.to !== "organizer"
        ? {
            subject: `Selection released: ${occasion}`,
            body: [`This booking was not completed because ${reason}.`],
            action: { label: "View the request", path: venuePath(p) },
          }
        : {
            subject: `Your selection wasn't confirmed: ${occasion}`,
            body: [
              `${str(p.venue_name) || "The venue"} could not confirm your booking because ${reason}.`,
              "Your request is open again, so you can choose another offer.",
            ],
            action: { label: "Choose another offer", path: organizerPath(p, "#offers") },
          };
    }
    case "booking_confirmed":
      return {
        subject: `Booked: ${occasion} at ${venue} (${str(p.reference)})`,
        body: [
          `${venue} confirmed your booking for ${instant(str(p.starts_at), tz)}.`,
          `Your reference is ${str(p.reference)}. The booking page has the full terms, the venue's contact details and what happens next.`,
        ],
        action: { label: "View your booking", path: organizerPath(p, "#booking") },
      };
    case "booking_cancelled":
      return {
        subject: `Booking cancelled: ${occasion} (${str(p.reference)})`,
        body: [
          `This booking was cancelled by ${p.by === "venue" ? "the venue" : p.by === "organizer" ? "the organizer" : "our support team"}.`,
          toVenue ? "Please record the refund status on the booking page." : "The booking page shows the cancellation terms and the refund status.",
        ],
        action: { label: "View the booking", path: toVenue ? venuePath(p) : organizerPath(p, "#booking") },
      };
    case "refund_updated":
      return {
        subject: `Refund update for booking ${str(p.reference)}`,
        body: [`The venue updated the refund status: ${REFUND_STATUS[str(p.refund_status)] ?? str(p.refund_status)}.`],
        action: { label: "View the booking", path: organizerPath(p, "#booking") },
      };
    case "booking_change_proposed":
      return {
        subject: `Change requested for booking ${str(p.reference)}`,
        body: [
          `${toVenue ? "The organizer" : "The venue"} asked to change this booking.`,
          "Nothing changes until you accept. The current terms stay in force until then.",
        ],
        action: { label: "Review the change", path: toVenue ? venuePath(p) : organizerPath(p, "#booking") },
      };
    case "booking_change_resolved":
      return {
        subject: `Change ${p.accepted ? "accepted" : "declined"} for booking ${str(p.reference)}`,
        body: [p.accepted ? "The change was accepted and the booking has been updated." : "The change was declined. The booking stays as it was."],
        action: { label: "View the booking", path: toVenue ? venuePath(p) : organizerPath(p, "#booking") },
      };
    case "org_invite":
      return {
        subject: `You're invited to join ${str(p.org_name)} on Party Venue Finder`,
        body: [
          `You've been invited to help manage event requests for ${str(p.org_name)} as ${ROLES[str(p.role)] ?? str(p.role)}.`,
          "Sign in with this email address to accept.",
        ],
        action: { label: "Accept the invitation", path: "/venue" },
      };
    case "venue_reviewed":
      return p.approved
        ? {
            subject: `${venue} is verified`,
            body: [`${venue} is verified. Add your spaces and switch on requests to start receiving event requests.`],
            action: { label: "Finish setting up", path: `/venue/${str(p.location_id)}/settings` },
          }
        : {
            subject: `We need more information about ${venue}`,
            body: ["We couldn't verify your connection to this venue yet.", str(p.note) ? `Note from our team: ${str(p.note)}` : "", "You can reply with more details from the venue page."].filter(Boolean),
            action: { label: "Update your details", path: `/venue/${str(p.location_id)}/settings` },
          };
    case "ops_alert":
      return {
        subject: `[Ops] ${str(p.subject)}`,
        body: [str(p.subject), JSON.stringify(p.detail ?? {}, null, 2)],
        action: { label: "Open the operations page", path: "/admin/ops" },
      };
    default:
      return {
        subject: "An update from Party Venue Finder",
        body: ["There's an update waiting for you."],
        action: { label: "Open Party Venue Finder", path: "/" },
      };
  }
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function renderEmail(kind: string, payload: Payload, siteUrl: string): EmailContent {
  const d = draft(kind, payload ?? {});
  const url = d.action ? `${siteUrl}${d.action.path}` : null;
  const footer = `Party Venue Finder · You're receiving this because of activity on your account. Manage notifications: ${siteUrl}/account`;

  const text = [...d.body, url ? `${d.action!.label}: ${url}` : "", "", footer].filter((line, i, all) => line !== "" || all[i - 1] !== "").join("\n\n");

  const paragraphs = d.body
    .map((line) => `<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:#0f172a;white-space:pre-wrap;">${escapeHtml(line)}</p>`)
    .join("");
  const button = url
    ? `<p style="margin:24px 0;"><a href="${escapeHtml(url)}" style="display:inline-block;background:#0f766e;color:#ffffff;font-weight:600;font-size:16px;text-decoration:none;padding:12px 20px;border-radius:8px;">${escapeHtml(d.action!.label)}</a></p>
<p style="margin:0 0 16px;font-size:13px;line-height:20px;color:#475569;">Or copy this link: ${escapeHtml(url)}</p>`
    : "";
  const html = `<!doctype html><html lang="en"><body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px;">
<p style="margin:0 0 20px;font-size:14px;font-weight:700;color:#0f766e;">Party Venue Finder</p>
<h1 style="margin:0 0 16px;font-size:20px;line-height:28px;color:#0f172a;">${escapeHtml(d.subject)}</h1>
${paragraphs}${button}
<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 16px;">
<p style="margin:0;font-size:12px;line-height:18px;color:#475569;">You're receiving this because of activity on your Party Venue Finder account. <a href="${escapeHtml(siteUrl)}/account" style="color:#0f766e;">Manage notifications</a>.</p>
</div></body></html>`;

  return { subject: d.subject, text, html };
}

export const EMAIL_KINDS = [
  "request_published", "request_no_match", "request_expired", "opportunity_new", "request_edited", "proposal_closed",
  "offer_expired", "proposal_received", "proposal_revised", "proposal_withdrawn", "message_new", "selection_made",
  "selection_released", "booking_confirmed", "booking_cancelled", "refund_updated", "booking_change_proposed",
  "booking_change_resolved", "org_invite", "venue_reviewed", "ops_alert",
] as const;
