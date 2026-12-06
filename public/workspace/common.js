export const EVENTS = [
  "Group dinner",
  "Birthday or celebration",
  "Company outing",
  "Wedding-related event",
  "Meeting or workshop",
  "Other gathering",
];
export const storageKey = "pvf-event-brief-v1";
export const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const money = (c) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    c / 100,
  );
export const when = (s) =>
  s
    ? new Date(s).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";
export const tag = (s) => '<span class="state">' + esc(s) + "</span>";
export const heading = (title, sub = "") =>
  "<h1>" +
  esc(title) +
  "</h1>" +
  (sub ? '<p class="sub">' + esc(sub) + "</p>" : "");
export const link = (path, label, primary = false) =>
  '<a class="' +
  (primary ? "primary" : "secondary") +
  '" href="' +
  esc(path) +
  '">' +
  esc(label) +
  "</a>";
export const button = (op, label, id = "", primary = false) =>
  '<button type="button" class="' +
  (primary ? "primary" : "secondary") +
  '" data-op="' +
  esc(op) +
  '" data-id="' +
  esc(id) +
  '">' +
  esc(label) +
  "</button>";
export const facts = (pairs) =>
  "<dl>" +
  pairs
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => "<dt>" + esc(k) + "</dt><dd>" + esc(v) + "</dd>")
    .join("") +
  "</dl>";
export const field = (name, label, value = "", type = "text", extra = "") =>
  "<label>" +
  esc(label) +
  '<input name="' +
  name +
  '" type="' +
  type +
  '" value="' +
  esc(value) +
  '" ' +
  extra +
  "></label>";
export const area = (name, label, value = "", extra = "") =>
  "<label>" +
  esc(label) +
  '<textarea rows="3" name="' +
  name +
  '" ' +
  extra +
  ">" +
  esc(value) +
  "</textarea></label>";
export const select = (name, label, options, value) =>
  "<label>" +
  esc(label) +
  '<select name="' +
  name +
  '" aria-label="' +
  esc(label) +
  '">' +
  options
    .map(
      (x) =>
        "<option" +
        (x === value ? " selected" : "") +
        ">" +
        esc(x) +
        "</option>",
    )
    .join("") +
  "</select></label>";
export async function api(path, body, raw = false) {
  const opts = { credentials: "same-origin", cache: "no-store", headers: {} };
  if (body !== undefined) {
    opts.method = "POST";
    opts.headers["Content-Type"] = raw ? body.type : "application/json";
    opts.body = raw ? body : JSON.stringify(body);
  }
  const r = await fetch("/api/v1/" + path, opts);
  let data;
  try {
    data = await r.json();
  } catch {
    throw Error("The service could not be reached. Try again.");
  }
  if (!r.ok) {
    const e = new Error(data.error || "Request failed");
    e.status = r.status;
    throw e;
  }
  return data;
}
export function route(path) {
  location.assign(path);
}
export function readLocal() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || {};
  } catch {
    return {};
  }
}
export function localWrite(d) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}
export function clearLocal() {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    /* storage unavailable */
  }
}
export function safeNext() {
  const n =
    new URLSearchParams(location.search).get("next") || "/workspace/briefs";
  return /^\/workspace\/(?:briefs|new|venues|directory|inbox|import|profile|offer|brief|quote|review)(?:[/?][a-zA-Z0-9_?&=/-]*)?$/.test(
    n,
  )
    ? n
    : "/workspace/briefs";
}
export function notify(s) {
  const el = document.querySelector("#feedback");
  el.textContent = s;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => {
    el.textContent = "";
  }, 7000);
}
