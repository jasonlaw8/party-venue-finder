(() => {
const form = document.querySelector("#party-post");
const status = document.querySelector("#party-status");
if (form) {
  let started = false;
  form.addEventListener("focusin", () => {
    if (started) return;
    started = true;
    if (typeof window.pvfEvent === "function") window.pvfEvent("post_party_started");
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const guests = Number(data.get("guests"));
    if (!Number.isInteger(guests) || guests < 1) {
      status.textContent = "Enter a whole guest count.";
      return;
    }
    status.textContent = "Sending…";
    form.querySelector("button").disabled = true;
    try {
      const response = await fetch("/api/v1/party-posts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          occasion: data.get("occasion"),
          city: data.get("city"),
          date: data.get("date") || "",
          guests,
          budget: data.get("budget") || "",
          email: data.get("email"),
          listing_id: data.get("listing_id") || "",
          source_path: location.pathname,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The party could not be posted.");
      if (typeof window.pvfEvent === "function") {
        window.pvfEvent("post_party_submitted", {
          city: String(data.get("city") || ""),
          occasion: String(data.get("occasion") || ""),
          guest_count: guests,
        });
      }
      status.textContent =
        "Party posted. Verified venues that match can respond. Free for venues and organizers during launch.";
      form.reset();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      form.querySelector("button").disabled = false;
    }
  });
}
})();
(() => {
  // Hide the mobile "Get offers" bar while the party form itself is on screen.
  const bar = document.querySelector("#sticky-cta");
  const box = document.querySelector("#post-party");
  if (!bar || !box || !("IntersectionObserver" in window)) return;
  new IntersectionObserver(([entry]) => bar.classList.toggle("off", entry.isIntersecting), {
    rootMargin: "0px 0px -20% 0px",
  }).observe(box);
  bar.querySelector("a")?.addEventListener("click", () => {
    if (typeof window.pvfEvent === "function") window.pvfEvent("sticky_cta_clicked");
  });
})();
