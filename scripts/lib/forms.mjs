import { esc } from "./format.mjs";
import { PARTY_OPTIONS } from "./landings.mjs";

export function renderPostPartyCta({ href = "#post-party" } = {}) {
  return `<p class="cta-bar"><a class="primary" href="${esc(href)}">Post your party (free)</a><span>Compare quotes from local venues for groups of 8–40. Free for organizers during launch.</span></p>`;
}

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
<h2>Post your party (free)</h2>
<p>Share the occasion, city, date, guest count, and budget once. Verified venues can send a proposal. Compare quotes from local venues — free. Free for venues and organizers during launch. A brief goes only to verified venues.</p>
<form id="party-post">
${listing}
<label>Occasion<select name="occasion" required>${placeholder}${options}</select></label>
<label>City<input name="city" required maxlength="120" autocomplete="address-level2" value="${esc(city)}" placeholder="City"></label>
<label>Date<input name="date" maxlength="120" placeholder="June 12, or a Thursday in July"></label>
<label>Guest count<input name="guests" type="number" required min="1" max="100000" step="1" inputmode="numeric" placeholder="24"></label>
<label>Budget<input name="budget" maxlength="200" placeholder="$1,500 total, or ask venues to quote"></label>
<label>Email<input name="email" type="email" required maxlength="200" autocomplete="email" placeholder="you@company.com"></label>
<button class="primary" type="submit">Post your party (free)</button>
<p id="party-status" role="status"></p>
</form>
</section>`;
}

export function renderClaimSection() {
  return `<section class="claim-cta">
<p class="own-venue"><a href="#claim-form">Own this venue? Claim &amp; reply to party requests</a></p>
<p class="note">Claiming is free during launch. After verification, the venue can reply to matching party requests.</p>
</section>
<form id="claim-form" class="quiet-form">
<label>Your name<input name="name" required maxlength="80" autocomplete="name"></label>
<label>Role<select name="role" required><option value="">Select a role</option><option>Owner</option><option>General manager</option><option>Events manager</option><option>Marketing</option><option>Other</option></select></label>
<label>Work email<input name="email" type="email" required maxlength="200" autocomplete="email"></label>
<label>Phone<input name="phone" type="tel" required maxlength="40" autocomplete="tel"></label>
<button class="primary" type="submit">Submit claim</button>
<p id="claim-status" role="status"></p>
</form>
<section id="claim">
<h2>Removal or a problem</h2>
<p><a href="#listing-request" data-kind="remove">Request removal</a> or <a href="#listing-request" data-kind="report">report a problem</a>.</p>
<form id="listing-request" class="quiet-form">
<label>Request<select name="kind"><option value="remove">Remove this listing</option><option value="report">Report a problem</option></select></label>
<label>Email or phone<input name="contact" required maxlength="200" autocomplete="email"></label>
<label>Message<textarea name="message" required maxlength="2000" rows="4"></textarea></label>
<button type="submit">Send request</button>
<p id="request-status" role="status"></p>
</form>
</section>`;
}
