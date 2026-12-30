(() => {
const listing = document.querySelector("[data-listing]");
const id = listing?.dataset.listing || "";
const form = document.querySelector("#listing-request");
const status = document.querySelector("#request-status");
const claim = document.querySelector("#claim-form");
const claimStatus = document.querySelector("#claim-status");
const claimConfirm = document.querySelector("#claim-confirm");
let claimStarted = false;
let claimSubmitting = false;
let claimDone = false;

function openClaimDrawer() {
  const drawer = document.querySelector("#claim-drawer");
  if (drawer) drawer.open = true;
}

function openRequestDrawer() {
  const drawer = document.querySelector("#request-drawer");
  if (drawer) drawer.open = true;
}

function handleHash() {
  const hash = (location.hash || "").replace(/^#/, "");
  if (hash === "claim" || hash === "claim-form" || hash === "claim-drawer") {
    openClaimDrawer();
    const target = document.querySelector(`#${hash}`) || document.querySelector("#claim");
    target?.scrollIntoView({ block: "start", inline: "nearest" });
    if (!claimStarted) {
      claimStarted = true;
      if (typeof window.pvfEvent === "function") window.pvfEvent("claim_started");
    }
    return;
  }
  if (hash === "listing-request" || hash === "request-drawer") {
    openRequestDrawer();
  }
}

for (const link of document.querySelectorAll(".own-venue a, #claim a, .claim-link a")) {
  link.addEventListener("click", () => {
    const href = link.getAttribute("href") || "";
    const target = document.querySelector(href);
    const drawer = target?.closest("details") || (href === "#claim" || href === "#claim-form" || href === "#claim-drawer"
      ? document.querySelector("#claim-drawer")
      : null);
    if (drawer) drawer.open = true;
    const kind = link.dataset.kind;
    if (kind && form?.kind) form.kind.value = kind;
    if ((href === "#claim-form" || href === "#claim" || href === "#claim-drawer") && !claimStarted) {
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
  if (claimSubmitting || claimDone) return;
  const data = new FormData(claim);
  claimStatus.textContent = "Sending…";
  claimSubmitting = true;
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
    claimDone = true;
    claim.hidden = true;
    claim.querySelectorAll("input, select, button").forEach((field) => {
      field.disabled = true;
    });
    showClaimConfirmation(body.review_status);
  } catch (error) {
    claimStatus.textContent = claimErrorMessage(error);
    claim.querySelector("button").disabled = false;
  } finally {
    claimSubmitting = false;
  }
});

function claimErrorMessage(error) {
  const message = String(error?.message || "");
  if (!message || /failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    return "We could not reach the server. Check your connection and try again. Your details are still in the form.";
  }
  return message;
}

function showClaimConfirmation(reviewStatus) {
  if (!claimConfirm) {
    claimStatus.textContent =
      reviewStatus === "domain_matched"
        ? "Claim request received. The email domain matches the venue website, so it is marked for an ownership check. This request is pending review. Changes or questions can go to hello@partyvenuefinder.com. This does not hide the listing, send event briefs, or charge a fee."
        : "Claim request received and flagged for manual review. This request is pending review. Changes or questions can go to hello@partyvenuefinder.com. This does not hide the listing, send event briefs, or charge a fee.";
    return;
  }
  claimConfirm.hidden = false;
  claimConfirm.replaceChildren();
  const title = document.createElement("h3");
  title.textContent = "Claim request received";
  const pending = document.createElement("p");
  pending.textContent =
    reviewStatus === "domain_matched"
      ? "This request is pending review. The email domain matches the venue website, so it is marked for an ownership check."
      : "This request is pending review and flagged for a manual check.";
  const next = document.createElement("p");
  next.append(
    document.createTextNode("Changes or questions can go to "),
    claimSupportLink(),
    document.createTextNode(". This does not hide the listing, send event briefs, or charge a fee."),
  );
  claimConfirm.append(title, pending, next);
  claimStatus.replaceChildren();
  claimConfirm.setAttribute("role", "status");
  claimConfirm.tabIndex = -1;
  claimConfirm.focus();
}

function claimSupportLink() {
  const a = document.createElement("a");
  a.href = "mailto:hello@partyvenuefinder.com";
  a.textContent = "hello@partyvenuefinder.com";
  return a;
}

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
    const message = String(error?.message || "");
    status.textContent =
      !message || /failed to fetch|networkerror|load failed|network request failed/i.test(message)
        ? "We could not reach the server. Check your connection and try again. Your details are still in the form."
        : message;
  }
});

handleHash();
window.addEventListener("hashchange", handleHash);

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
    })
    .catch(() => {});
}
})();
