const listing = document.querySelector("[data-listing]");
const id = listing?.dataset.listing || "";
const form = document.querySelector("#listing-request");
const status = document.querySelector("#request-status");

for (const link of document.querySelectorAll("#claim a, #claim-banner a")) {
  link.addEventListener("click", () => {
    const kind = link.dataset.kind;
    if (kind && form?.kind) form.kind.value = kind;
  });
}

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  status.textContent = "Sending…";
  try {
    const response = await fetch(
      `/api/v1/listings/${encodeURIComponent(id)}/request`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: data.get("kind"),
          contact: data.get("contact"),
          message: data.get("message"),
        }),
      },
    );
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
