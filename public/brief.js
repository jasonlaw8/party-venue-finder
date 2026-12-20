"use strict";
const form = document.querySelector("#draft");
const preview = document.querySelector("#preview");
const notice = document.querySelector("#notice");
const output = document.querySelector("#output");
const storageKey = "pvf-event-brief-v1";
const start = document.querySelector("#start");
const startFields = ["event", "city", "guests"];
const fields = ["event", "guests", "city", "date", "budget", "notes"];

function values() {
  return Object.fromEntries(
    fields.map((name) => [name, form.elements[name].value.trim()]),
  );
}
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved) {
    for (const name of fields) {
      if (typeof saved[name] === "string")
        form.elements[name].value = saved[name];
    }
    syncStart();
  }
} catch {
  /* The form works when browser storage is unavailable. */
}
function syncStart() {
  for (const name of startFields)
    start.elements[name].value = form.elements[name].value;
}

start.addEventListener("input", (event) => {
  const name = event.target.name;
  if (!startFields.includes(name)) return;
  form.elements[name].value =
    start.elements[name].value || (name === "event" ? "Group dinner" : "");
  saveDraft();
});
start.addEventListener("submit", (event) => {
  event.preventDefault();
  saveDraft();
  document.querySelector("#brief")?.scrollIntoView({ behavior: "smooth", block: "start" });
  form.elements.city.focus();
});
for (const card of document.querySelectorAll("[data-occasion]")) {
  card.addEventListener("click", (event) => {
    event.preventDefault();
    form.elements.event.value = card.dataset.occasion;
    syncStart();
    saveDraft();
    document.querySelector("#brief")?.scrollIntoView({ behavior: "smooth", block: "start" });
    form.elements.guests.focus();
  });
}

function saveDraft() {
  form.elements.city.setCustomValidity("");
  try {
    localStorage.setItem(storageKey, JSON.stringify(values()));
  } catch {
    notice.textContent =
      "Browser storage is unavailable. Download your brief before leaving.";
  }
}
form.addEventListener("input", () => {
  syncStart();
  saveDraft();
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const draft = values();
  if (!draft.city) {
    form.elements.city.setCustomValidity("Enter a city or neighborhood.");
    form.elements.city.reportValidity();
    return;
  }
  output.textContent = [
    "Event: " + draft.event,
    "Guests: " + draft.guests,
    "Location: " + draft.city,
    "Dates: " + (draft.date || "Flexible"),
    "Budget: " + (draft.budget || "Please quote"),
    "Requirements: " + (draft.notes || "None specified"),
    "Please quote availability, total cost including mandatory fees, deposit, and cancellation terms.",
  ].join("\n\n");
  notice.textContent = "";
  form.hidden = true;
  preview.hidden = false;
  document.querySelector("#preview-title").focus();
});
document.querySelector("#download").addEventListener("click", () => {
  const url = URL.createObjectURL(
    new Blob([output.textContent + "\n"], { type: "text/plain;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "event-brief.txt";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
document.querySelector("#edit").addEventListener("click", () => {
  preview.hidden = true;
  form.hidden = false;
  form.elements.event.focus();
});
document.querySelector("#clear").addEventListener("click", () => {
  if (
    fields.slice(1).some((name) => form.elements[name].value) &&
    !window.confirm("Clear this event draft from this browser?")
  )
    return;
  form.reset();
  start.reset();
  form.elements.city.setCustomValidity("");
  try {
    localStorage.removeItem(storageKey);
  } catch {
    /* Storage may be disabled. */
  }
  notice.textContent = "Draft cleared.";
  form.elements.event.focus();
});

fetch("/api/v1/session", { credentials: "same-origin", cache: "no-store" })
  .then(async (r) => {
    if (r.ok) {
      const a = document.querySelector("#home-login");
      if (!a) return;
      a.textContent = "Account";
      a.href = "/for-venues";
    }
  })
  .catch(() => {});
