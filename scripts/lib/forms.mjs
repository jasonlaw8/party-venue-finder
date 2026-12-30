import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "./contact.mjs";
import { esc } from "./format.mjs";
import { PARTY_OPTIONS } from "./landings.mjs";
import { icon } from "./ui.mjs";

export const PARTY_CTA_SUBTEXT = "No account needed. Tell us your group size and occasion.";

export function partyCtaLabel({ venueName = "", city = "" } = {}) {
  if (venueName) return `Post a party at ${venueName} — free`;
  if (city) return `Post a party in ${city} — free`;
  return "Post your party — free";
}

export function renderPostPartyCta({ href = "#post-party", venueName = "", city = "" } = {}) {
  const label = partyCtaLabel({ venueName, city });
  return `<div class="cta-bar"><a class="btn" href="${esc(href)}">${esc(label)} ${icon("arrow")}</a><span>${esc(PARTY_CTA_SUBTEXT)}</span></div>`;
}

export function renderPostPartyAgain({ href = "#post-party", venueName = "", city = "" } = {}) {
  const label = partyCtaLabel({ venueName, city });
  return `<p class="post-party-again"><a href="${esc(href)}">${esc(label)}</a>. ${esc(PARTY_CTA_SUBTEXT)}</p>`;
}

export function renderClaimLink() {
  return `<p class="claim-link">Manage this venue? <a href="#claim-form">Claim this listing — free</a></p>`;
}

export function renderPartyForm({ occasion = "", city = "", listingId = "", venueName = "" } = {}) {
  const options = PARTY_OPTIONS.map(([label]) => {
    const selected = label === occasion ? " selected" : "";
    return `<option value="${esc(label)}"${selected}>${esc(label)}</option>`;
  }).join("");
  const placeholder = occasion
    ? ""
    : `<option value="" selected>Select an occasion</option>`;
  const listing = listingId
    ? `<input type="hidden" name="listing_id" value="${esc(listingId)}">`
    : "";
  const heading = partyCtaLabel({ venueName, city });
  const guestButtons = [10, 20, 30, 50]
    .map(
      (count) =>
        `<button type="button" class="guest-chip" data-guest-count="${count}">${count}</button>`,
    )
    .join("");
  return `<section id="post-party" class="party-box" aria-labelledby="post-party-title">
<p class="badge">Free during launch</p>
<h2 id="post-party-title">${esc(heading)}</h2>
<p>No account needed. Share the occasion, city, guest count, and email. A venue reply is not guaranteed.</p>
<form id="party-post">
${listing}
<label class="full">Occasion<select name="occasion" required>${placeholder}${options}</select></label>
<label>City<input name="city" required maxlength="120" autocomplete="address-level2" value="${esc(city)}" placeholder="City"></label>
<label>Guest count<input name="guests" type="number" required min="1" max="100000" step="1" inputmode="numeric" placeholder="24"></label>
<div class="guest-quick full" role="group" aria-label="Quick guest counts">${guestButtons}</div>
<label class="full">Email<input name="email" type="email" required maxlength="200" autocomplete="email" placeholder="you@company.com"></label>
<details class="party-optional full">
<summary>Add date or budget (optional)</summary>
<label class="full">Date<input name="date" maxlength="120" placeholder="June 12, or a Thursday in July"></label>
<label class="full">Budget<input name="budget" maxlength="200" placeholder="$1,500 total, or ask venues to quote"></label>
</details>
<button class="btn full" type="submit">Post your party — free ${icon("arrow")}</button>
<p id="party-status" class="full" role="status"></p>
</form>
<p class="fine">${icon("shield")}Your email is not shown to venues until you choose one.</p>
</section>`;
}

export function renderClaimSection() {
  return `<section id="claim" class="owner" aria-label="For the venue">
<p class="own-venue"><a class="btn" href="#claim-form">Claim this listing — free</a></p>
<ol class="claim-steps">
<li>Send your name, role, work email, and phone.</li>
<li>We review the request before any listing changes.</li>
<li>Email <a href="${SUPPORT_MAILTO}">${SUPPORT_EMAIL}</a> for listing help.</li>
</ol>
<p class="note">Claiming is free during launch. Email <a href="${SUPPORT_MAILTO}">${SUPPORT_EMAIL}</a> for listing help.</p>
<details class="drawer" id="claim-drawer"><summary>Claim this venue</summary>
<form id="claim-form" class="quiet-form">
<label>Your name<input name="name" required maxlength="80" autocomplete="name"></label>
<label>Role<select name="role" required><option value="">Select a role</option><option>Owner</option><option>General manager</option><option>Events manager</option><option>Marketing</option><option>Other</option></select></label>
<label>Work email<input name="email" type="email" required maxlength="200" autocomplete="email"></label>
<label>Phone<input name="phone" type="tel" required maxlength="40" autocomplete="tel"></label>
<button class="btn" type="submit">Submit claim</button>
<p id="claim-status" role="status"></p>
</form>
<div id="claim-confirm" class="claim-confirm" hidden></div>
</details>
<details class="drawer" id="request-drawer"><summary>Request removal or report a problem</summary>
<p class="small"><a href="#listing-request" data-kind="remove">Request removal</a> or <a href="#listing-request" data-kind="report">report a problem</a>.</p>
<form id="listing-request" class="quiet-form">
<label>Request<select name="kind"><option value="remove">Remove this listing</option><option value="report">Report a problem</option></select></label>
<label>Email or phone<input name="contact" required maxlength="200" autocomplete="email"></label>
<label>Message<textarea name="message" required maxlength="2000" rows="4"></textarea></label>
<button class="btn btn-line" type="submit">Send request</button>
<p id="request-status" role="status"></p>
</form>
</details>
</section>`;
}
