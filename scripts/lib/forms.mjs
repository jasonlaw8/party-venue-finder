import { esc } from "./format.mjs";
import { PARTY_OPTIONS } from "./landings.mjs";

export function renderPartyForm({ occasion = "", city = "", listingId = "" } = {}) {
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
  return `<section id="post-party" class="claim-box party-box">
<h2>Post your party in 60 seconds</h2>
<p>Free for venues and organizers during launch. Share the occasion, city, date, guest count, and budget once. Verified venues can send a proposal. Unclaimed listings are not contacted.</p>
<form id="party-post">
${listing}
<label>Occasion<select name="occasion" required>${placeholder}${options}</select></label>
<label>City<input name="city" required maxlength="120" autocomplete="address-level2" value="${esc(city)}" placeholder="City"></label>
<label>Date<input name="date" maxlength="120" placeholder="June 12, or a Thursday in July"></label>
<label>Guest count<input name="guests" type="number" required min="1" max="100000" step="1" inputmode="numeric" placeholder="24"></label>
<label>Budget<input name="budget" maxlength="200" placeholder="$1,500 total, or ask venues to quote"></label>
<label>Email<input name="email" type="email" required maxlength="200" autocomplete="email" placeholder="you@company.com"></label>
<button class="primary" type="submit">Post your party</button>
<p id="party-status" role="status"></p>
</form>
</section>`;
}

export function renderClaimSection(listing) {
  const removal = `<h3>Removal or a problem</h3>
<p><a href="#listing-request" data-kind="remove">Request removal</a> or <a href="#listing-request" data-kind="report">report a problem</a>.</p>
<form id="listing-request">
<label>Request<select name="kind"><option value="remove">Remove this listing</option><option value="report">Report a problem</option></select></label>
<label>Email or phone<input name="contact" required maxlength="200" autocomplete="email"></label>
<label>Message<textarea name="message" required maxlength="2000" rows="4"></textarea></label>
<button class="primary" type="submit">Send request</button>
<p id="request-status" role="status"></p>
</form>`;
  if (listing.claim_status === "claimed") {
    return `<section id="claim" class="claim-box"><h2>This listing is claimed</h2><p>Event briefs still go only to verified venues. Free for venues and organizers during launch.</p>${removal}</section>`;
  }
  return `<section id="claim" class="claim-box">
<h2>Claim this free profile</h2>
<p>Free for venues and organizers during launch. No payment. Use a work email at the venue’s website when you can. If the domain matches, the request is marked for an ownership check. Otherwise it is flagged for manual review. Sending a request does not hide the listing or send event briefs.</p>
<form id="claim-form">
<label>Your name<input name="name" required maxlength="80" autocomplete="name"></label>
<label>Role<select name="role" required><option value="">Select a role</option><option>Owner</option><option>General manager</option><option>Events manager</option><option>Marketing</option><option>Other</option></select></label>
<label>Work email<input name="email" type="email" required maxlength="200" autocomplete="email"></label>
<label>Phone<input name="phone" type="tel" required maxlength="40" autocomplete="tel"></label>
<button class="primary" type="submit">Claim this free profile</button>
<p id="claim-status" role="status"></p>
</form>
${removal}
</section>`;
}
