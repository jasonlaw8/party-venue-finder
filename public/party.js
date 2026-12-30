(() => {
const form = document.querySelector("#party-post");
const status = document.querySelector("#party-status");
const match = window.PVFPartyMatch;
if (form) {
  let started = false;
  let submitting = false;
  form.addEventListener("focusin", () => {
    if (started) return;
    started = true;
    if (typeof window.pvfEvent === "function") window.pvfEvent("post_party_started");
  });
  for (const button of form.querySelectorAll("[data-guest-count]")) {
    button.addEventListener("click", () => {
      const guests = form.querySelector('[name="guests"]');
      if (guests) guests.value = button.getAttribute("data-guest-count") || "";
    });
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitting || form.hidden) return;
    const data = new FormData(form);
    const guests = Number(data.get("guests"));
    if (!Number.isInteger(guests) || guests < 1) {
      status.textContent = "Enter a whole guest count.";
      return;
    }
    const brief = {
      occasion: String(data.get("occasion") || ""),
      city: String(data.get("city") || ""),
      date: String(data.get("date") || ""),
      guests: String(guests),
      budget: String(data.get("budget") || ""),
    };
    status.textContent = "Sending…";
    submitting = true;
    form.querySelector("button[type='submit']").disabled = true;
    try {
      const response = await fetch("/api/v1/party-posts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          occasion: brief.occasion,
          city: brief.city,
          date: brief.date,
          guests,
          budget: brief.budget,
          email: data.get("email"),
          listing_id: data.get("listing_id") || "",
          source_path: location.pathname,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The party could not be posted.");
      if (typeof window.pvfEvent === "function") {
        window.pvfEvent("post_party_submitted", {
          city: brief.city,
          occasion: brief.occasion,
          guest_count: guests,
        });
      }
      form.reset();
      form.hidden = true;
      hideStickyBar();
      await showConfirmation(brief, guests);
    } catch (error) {
      status.textContent = partyErrorMessage(error);
    } finally {
      submitting = false;
      const submit = form.querySelector("button[type='submit']");
      if (submit && !form.hidden) submit.disabled = false;
    }
  });
}

function partyErrorMessage(error) {
  const message = String(error?.message || "");
  if (!message || /failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    return "We could not reach the server. Check your connection and try again. Your details are still in the form. The party could not be posted.";
  }
  return message;
}

function hideStickyBar() {
  const bar = document.querySelector("#sticky-cta");
  if (!bar) return;
  bar.classList.add("off");
  bar.hidden = true;
}

async function showConfirmation(brief, guests) {
  const panel = document.createElement("section");
  panel.id = "party-confirm";
  panel.className = "party-confirm";
  panel.tabIndex = -1;
  panel.setAttribute("aria-labelledby", "party-confirm-title");

  const title = document.createElement("h3");
  title.id = "party-confirm-title";
  title.textContent = "Your request was saved";
  panel.append(title);

  const summary = document.createElement("p");
  summary.className = "party-summary";
  summary.textContent = `${brief.occasion} in ${brief.city} for ${guests} guests.`;
  panel.append(summary);

  const saved = document.createElement("p");
  saved.textContent =
    "Your request was saved. Venues are still joining, so a reply is not guaranteed. To hear back sooner, contact venues directly.";
  panel.append(saved);

  const listWrap = document.createElement("div");
  listWrap.className = "party-matches";
  panel.append(listWrap);

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn";
  copyBtn.textContent = "Copy your brief";
  panel.append(copyBtn);

  const fallback = document.createElement("label");
  fallback.className = "party-brief-fallback";
  fallback.hidden = true;
  const fallbackLabel = document.createElement("span");
  fallbackLabel.textContent = "Copy this brief";
  const fallbackText = document.createElement("textarea");
  fallbackText.readOnly = true;
  fallbackText.rows = 6;
  fallback.append(fallbackLabel, fallbackText);
  panel.append(fallback);

  const briefText = match.buildBriefText(brief);
  fallbackText.value = briefText;
  copyBtn.addEventListener("click", async () => {
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(briefText);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      fallback.hidden = false;
      fallbackText.focus();
      fallbackText.select();
    }
    if (typeof window.pvfEvent === "function") window.pvfEvent("party_brief_copied");
    copyBtn.textContent = copied ? "Brief copied" : "Select and copy the brief";
  });

  const box = form.closest("#post-party") || form.parentElement;
  box.append(panel);
  status.replaceChildren();
  panel.setAttribute("role", "status");
  panel.focus();
  panel.scrollIntoView({ block: "start", inline: "nearest" });

  try {
    const venues = await lookupVenues(brief.city, guests);
    renderMatches(listWrap, venues);
    if (venues.length) {
      saved.textContent =
        "Your request was saved. Venues are still joining, so a reply is not guaranteed. To hear back sooner, contact these venues directly.";
    }
  } catch {
    const note = document.createElement("p");
    note.textContent =
      "Venue suggestions could not be loaded. You can still browse cities and venues, and copy your brief.";
    const links = document.createElement("p");
    links.append(link("/cities", "Browse cities"), document.createTextNode(" · "), link("/venues", "Browse venues"));
    listWrap.append(note, links);
  }
}

function link(href, label) {
  const a = document.createElement("a");
  a.href = href;
  a.textContent = label;
  return a;
}

function renderMatches(listWrap, venues) {
  listWrap.replaceChildren();
  if (!venues.length) {
    const empty = document.createElement("p");
    empty.textContent = "No matching venues were found for that city and guest count.";
    const links = document.createElement("p");
    links.append(link("/cities", "Browse cities"), document.createTextNode(" · "), link("/venues", "Browse venues"));
    listWrap.append(empty, links);
    return;
  }
  const list = document.createElement("ul");
  list.className = "party-match-list";
  for (const venue of venues) {
    const item = document.createElement("li");
    const a = document.createElement("a");
    a.href = venue.href;
    a.textContent = venue.name;
    a.addEventListener("click", () => {
      if (typeof window.pvfEvent === "function") {
        window.pvfEvent("party_match_clicked", { venue_id: venue.id });
      }
    });
    item.append(a);
    const meta = document.createElement("span");
    const place = [venue.neighborhood, venue.city].filter(Boolean).join(", ");
    meta.textContent =
      venue.capacity == null
        ? `${place ? `${place} · ` : ""}Capacity not published`
        : `${place ? `${place} · ` : ""}Up to ${venue.capacity} guests`;
    item.append(meta);
    list.append(item);
  }
  listWrap.append(list);
}

async function lookupVenues(cityInput, guests) {
  const city = match.normalizeCityQuery(cityInput);
  if (!city) return [];
  const collected = [];
  let offset = 0;
  let total = Infinity;
  while (offset < total && offset <= 100000) {
    const params = new URLSearchParams({
      city,
      limit: "48",
      offset: String(offset),
    });
    const response = await fetch(`/api/v1/listings?${params}`);
    if (!response.ok) throw new Error("lookup failed");
    const body = await response.json();
    const rows = Array.isArray(body.listings) ? body.listings : [];
    collected.push(...rows);
    total = Number(body.total);
    if (!Number.isFinite(total)) total = collected.length;
    if (!rows.length) break;
    offset += rows.length;
  }
  return match.rankCityListings(collected, guests, 6);
}
})();
(() => {
  // Hide the mobile "Get offers" bar while the party form itself is on screen.
  const bar = document.querySelector("#sticky-cta");
  const box = document.querySelector("#post-party");
  if (!bar || !box || !("IntersectionObserver" in window)) return;
  new IntersectionObserver(([entry]) => {
    if (bar.hidden) return;
    bar.classList.toggle("off", entry.isIntersecting);
  }, {
    rootMargin: "0px 0px -20% 0px",
  }).observe(box);
  bar.querySelector("a")?.addEventListener("click", () => {
    if (typeof window.pvfEvent === "function") window.pvfEvent("sticky_cta_clicked");
  });
})();
