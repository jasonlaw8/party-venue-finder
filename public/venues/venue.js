const listing = document.querySelector("[data-listing]");
const id = listing?.dataset.listing || "";
const form = document.querySelector("#listing-request");
const status = document.querySelector("#request-status");
const claim = document.querySelector("#claim-form");
const claimStatus = document.querySelector("#claim-status");
let claimStarted = false;

for (const link of document.querySelectorAll("#claim a, #claim-banner a")) {
  link.addEventListener("click", () => {
    const kind = link.dataset.kind;
    if (kind && form?.kind) form.kind.value = kind;
    if (link.getAttribute("href") === "#claim" && !claimStarted) {
      claimStarted = true;
      if (typeof window.pvfEvent === "function") window.pvfEvent("claim_started");
    }
  });
}

claim?.addEventListener("focusin", () => {
  if (claimStarted) return;
  claimStarted = true;
  if (typeof window.pvfEvent === "function") window.pvfEvent("claim_started");
});

claim?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(claim);
  claimStatus.textContent = "Sending…";
  claim.querySelector("button").disabled = true;
  try {
    const response = await fetch(`/api/v1/listings/${encodeURIComponent(id)}/claim`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: data.get("name"),
        role: data.get("role"),
        email: data.get("email"),
        phone: data.get("phone"),
      }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "The claim could not be sent.");
    if (typeof window.pvfEvent === "function") window.pvfEvent("claim_submitted", { venue_id: id });
    claimStatus.textContent =
      body.review_status === "domain_matched"
        ? "Claim request received. The email domain matches the venue website, so it is marked for an ownership check. This does not hide the listing, send event briefs, or charge a fee."
        : "Claim request received and flagged for manual review. This does not hide the listing, send event briefs, or charge a fee.";
    claim.reset();
  } catch (error) {
    claimStatus.textContent = error.message;
  } finally {
    claim.querySelector("button").disabled = false;
  }
});

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  status.textContent = "Sending…";
  try {
    const response = await fetch(`/api/v1/listings/${encodeURIComponent(id)}/request`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: data.get("kind"),
        contact: data.get("contact"),
        message: data.get("message"),
      }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "The request could not be sent.");
    status.textContent =
      "Request received. Party Venue Finder will review it. This does not hide the listing or send the venue event briefs.";
    form.reset();
  } catch (error) {
    status.textContent = error.message;
  }
});

if (id) {
  fetch(`/api/v1/listings/${encodeURIComponent(id)}`)
    .then(async (response) => {
      if (response.status === 404) {
        const body = await response.json().catch(() => ({}));
        if (body.error !== "Listing unavailable") return;
        const probe = await fetch("/api/v1/listings?limit=1")
          .then((probeResponse) => (probeResponse.ok ? probeResponse.json() : null))
          .catch(() => null);
        if (!probe || !probe.total) return;
        document.querySelector("#main").innerHTML =
          '<div class="wrap directory-page"><h1>This listing is unavailable</h1><p><a href="/venues">Back to venues</a></p></div>';
        document.title = "Listing unavailable | Party Venue Finder";
        return;
      }
      if (!response.ok) return;
      const row = await response.json();
      const banner = document.querySelector("#claim-banner");
      if (banner && row?.claim_status === "claimed") {
        banner.innerHTML =
          "<strong>Claimed listing.</strong> Event briefs still go only to verified venues.";
      }
    })
    .catch(() => {});
}
