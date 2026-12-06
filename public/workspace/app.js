import {
  EVENTS,
  esc,
  money,
  when,
  tag,
  heading,
  link,
  button,
  facts,
  field,
  area,
  select,
  api,
  route,
  readLocal,
  localWrite,
  clearLocal,
  safeNext,
  notify,
} from "./common.js";
import { importView, bindImport } from "./import.js";
const main = document.querySelector("#content");
const [page = "briefs", id = ""] = location.pathname
  .replace(/^\/workspace\/?/, "")
  .split("/");
const screen = page || "briefs";
const params = new URLSearchParams(location.search);
const path = location.pathname + location.search;
let home = null,
  photos = [];
const removedUploads = new Set();
const authPath = (mode) =>
  "/workspace/" + mode + "?next=" + encodeURIComponent(path);
const briefPath = (id) => "/workspace/brief/" + id;
const profilePath = (id) => "/workspace/profile/" + id;
const offerPath = (id) => "/workspace/offer/" + id;
const empty = (text, action = "") =>
  '<div class="empty"><p>' + esc(text) + "</p>" + action + "</div>";
const submit = (text) =>
  '<button type="submit" class="primary">' + esc(text) + "</button>";
const inputs = (form) => Object.fromEntries(new FormData(form));
const list = (items, render, missing) =>
  items.length ? items.map(render).join("") : empty(missing);
function item(title, description, status, action) {
  return (
    '<article class="item"><div class="topline"><h3>' +
    esc(title) +
    "</h3>" +
    tag(status) +
    "</div><p>" +
    esc(description) +
    "</p>" +
    action +
    "</article>"
  );
}
function stateLabel(s) {
  return (
    {
      open: "Open for proposals",
      selected: "Awaiting venue confirmation",
      booked: "Confirmed",
      review: "Pending verification",
      draft: "Draft",
      submitted: "Submitted",
      approved: "Verified",
      declined: "Changes needed",
      closed: "Closed",
    }[s] || s
  );
}
function signGate(title, description) {
  return (
    heading(title, description) +
    '<div class="row">' +
    link(authPath("signup"), "Create an account", true) +
    link(authPath("login"), "Log in") +
    "</div>"
  );
}
function authView() {
  const signup = screen === "signup",
    recovery = screen === "recover",
    title = signup
      ? "Create an account"
      : recovery
        ? "Recover your account"
        : "Welcome back";
  return (
    heading(
      title,
      signup
        ? "One account lets you plan events and manage venues."
        : recovery
          ? "Enter your saved recovery code and choose a new password."
          : "Log in to open your briefs, venue inbox, and proposals.",
    ) +
    '<div class="authbox"><form id="auth-form">' +
    field(
      "handle",
      "Username",
      "",
      "text",
      'required pattern="[a-zA-Z][a-zA-Z0-9_\\-]{2,31}" minlength="3" maxlength="32" autocomplete="username" autocapitalize="none" spellcheck="false"',
    ) +
    (signup
      ? '<p class="hint">Use 3–32 letters, numbers, underscores, or hyphens. Start with a letter.</p>'
      : "") +
    (recovery
      ? field(
          "recovery",
          "Recovery code",
          "",
          "password",
          'required autocomplete="off"',
        )
      : "") +
    field(
      "password",
      signup || recovery ? "Choose a password" : "Password",
      "",
      "password",
      'required minlength="12" maxlength="72" autocomplete="' +
        (signup || recovery ? "new-password" : "current-password") +
        '"',
    ) +
    (signup || recovery
      ? '<p class="hint">Use at least 12 characters. Save the recovery code shown after you continue.</p>'
      : "") +
    submit(signup ? "Create account" : recovery ? "Reset password" : "Log in") +
    '</form></div><div class="row">' +
    link(
      "/workspace/" +
        (signup || recovery ? "login" : "signup") +
        "?next=" +
        encodeURIComponent(safeNext()),
      signup || recovery ? "Log in" : "Create account",
    ) +
    (!recovery
      ? link(
          "/workspace/recover?next=" + encodeURIComponent(safeNext()),
          "Forgot password?",
        )
      : "") +
    "</div>"
  );
}
function recoveryScreen(data) {
  main.innerHTML =
    heading(
      "Save your recovery code",
      "Keep this code in your password manager. It can reset the password for " +
        data.handle +
        ".",
    ) +
    '<div class="box"><p class="code" id="recovery-code">' +
    esc(data.recovery) +
    "</p></div>" +
    link(
      screen === "recover"
        ? "/workspace/login?next=" + encodeURIComponent(safeNext())
        : safeNext(),
      "I saved my code. Continue",
      true,
    );
}
function briefEditor(b) {
  const d = b?.details || readLocal();
  return (
    heading(
      b ? "Edit draft" : "Create an event brief",
      "Tell venues where, when, and what they should quote. Leave out personal contact information.",
    ) +
    '<form class="editor box" id="brief-form" data-record="' +
    esc(b?.id || d.draft_id || crypto.randomUUID()) +
    '"><div class="grid2">' +
    select("event", "Event type", EVENTS, d.event) +
    field(
      "guests",
      "Guest count",
      d.guests,
      "number",
      'required min="1" max="100000" step="1"',
    ) +
    field(
      "city",
      "City",
      d.city,
      "text",
      'required maxlength="120" placeholder="Portland"',
    ) +
    field(
      "date",
      "Date or flexible dates",
      d.date,
      "text",
      'maxlength="120" placeholder="June 12, 6–9 PM"',
    ) +
    "</div>" +
    field(
      "budget",
      "Budget and who pays",
      d.budget,
      "text",
      'maxlength="200" placeholder="$1,500 total, company pays"',
    ) +
    area(
      "notes",
      "Requirements and preferences",
      d.notes,
      'maxlength="2500" placeholder="Private room, dietary needs, accessibility, equipment…"',
    ) +
    '<div class="row">' +
    submit(home ? "Save draft" : "Save draft and create account") +
    (home ? "" : link(authPath("login"), "Already have an account? Log in")) +
    "</div></form>"
  );
}
function briefList() {
  const local = readLocal(),
    hasLocal = Object.values(local).some(Boolean);
  return (
    heading(
      "Your event briefs",
      "Open a saved request, compare proposals, or start another event.",
    ) +
    '<div class="row">' +
    link(
      "/workspace/new",
      hasLocal ? "Continue browser draft" : "Create a brief",
      true,
    ) +
    (home ? "" : link(authPath("login"), "Log in to see saved briefs")) +
    "</div>" +
    (home
      ? list(
          home.briefs,
          (b) =>
            item(
              b.details.event,
              b.details.guests +
                " guests · " +
                b.details.city +
                " · " +
                (b.details.date || "Flexible dates"),
              stateLabel(b.state),
              link(briefPath(b.id), "Open brief"),
            ),
          "Your account has no saved briefs yet.",
        )
      : empty(
          hasLocal
            ? "A draft is saved on this device. Open it above to continue."
            : "Start drafting now, or log in to find briefs saved on another device.",
        ))
  );
}
function offerCard(o) {
  return item(
    o.venue_name + " · " + o.quote.space,
    o.quote.basis +
      " " +
      money(o.quote.total) +
      " · " +
      money(o.quote.deposit) +
      " due now · " +
      o.quote.date,
    stateLabel(o.state),
    link(offerPath(o.id), "Proposal & messages"),
  );
}
function comparison(offers) {
  if (offers.length < 2) return "";
  const rows = [
    ["Price basis", (q) => q.basis],
    ["Quoted amount", (q) => money(q.total)],
    ["Due now", (q) => money(q.deposit)],
    ["Offered date", (q) => q.date],
    ["Includes", (q) => q.includes],
    ["Cancellation terms", (q) => q.terms],
    ["Expires", (q) => when(q.expiry)],
  ];
  return (
    '<details class="box"><summary>Compare proposals side by side</summary><div class="table-scroll" tabindex="0" aria-label="Proposal comparison"><table><thead><tr><th scope="col">Terms</th>' +
    offers
      .map((o) => '<th scope="col">' + esc(o.venue_name) + "</th>")
      .join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        ([title, format]) =>
          '<tr><th scope="row">' +
          esc(title) +
          "</th>" +
          offers.map((o) => "<td>" + esc(format(o.quote)) + "</td>").join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div></details>"
  );
}
function briefDetail(b) {
  if (!b)
    return empty(
      "This brief is unavailable.",
      link("/workspace/briefs", "Your briefs"),
    );
  const d = b.details,
    offers = home.offers.filter((o) => o.brief_id === b.id);
  const qs =
    b.state === "draft"
      ? link(briefPath(b.id) + "?edit=1", "Edit draft") +
        button("publish", "Publish to matching venues", b.id, true)
      : "";
  return (
    heading(d.event, d.guests + " guests · " + d.city) +
    '<div class="box"><div class="topline"><h3>Request details</h3>' +
    tag(stateLabel(b.state)) +
    "</div>" +
    facts([
      ["Date", d.date || "Flexible"],
      ["Budget", d.budget || "Please quote"],
      ["Must-haves", d.notes],
      ["Response deadline", when(b.deadline)],
      ["Booking reference", b.booking_ref],
    ]) +
    '<div class="row">' +
    qs +
    button("download", "Download brief", b.id) +
    (["draft", "open", "selected"].includes(b.state)
      ? button("close", "Close request", b.id)
      : "") +
    "</div></div><h2>Venue proposals</h2>" +
    comparison(offers) +
    (offers.length
      ? '<label class="filter">Sort proposals<select id="sort"><option value="latest">Newest first</option><option value="price">Lowest fixed total first</option></select></label>'
      : "") +
    '<div id="offers">' +
    list(
      offers,
      offerCard,
      b.state === "draft"
        ? "Publish the brief when you’re ready for verified venues to respond. Unclaimed directory listings are not contacted."
        : "No proposals yet. Only verified venues are matched, and only when their city, event type, and capacity fit. Unclaimed listings are not contacted.",
    ) +
    "</div>"
  );
}
function venueList() {
  return (
    heading(
      "Venue profiles",
      "Manage your locations, photos, capacity, and the requests each venue can receive. Free for venues and organizers during launch.",
    ) +
    '<div class="row">' +
    link(profilePath("new"), "Add a venue", true) +
    link("/workspace/import", "Import from Grok or JSON") +
    "</div>" +
    list(
      home.venues,
      (v) =>
        item(
          v.profile.name,
          v.profile.city + " · Up to " + v.profile.capacity + " guests",
          stateLabel(v.state),
          link(profilePath(v.id), "Manage venue"),
        ),
      "Create your first venue or import draft profiles.",
    )
  );
}
function gallery(list, editable = false) {
  return (
    '<div class="gallery">' +
    list
      .map(
        (p, i) =>
          "<figure><img " +
          (p.path
            ? 'data-photo="' + esc(p.path) + '"'
            : 'src="' + esc(p.url) + '"') +
          ' loading="lazy" alt="' +
          esc(p.caption) +
          '" referrerpolicy="no-referrer"><figcaption>' +
          esc(p.caption) +
          (p.credit ? " · " + esc(p.credit) : "") +
          "</figcaption>" +
          (editable ? button("remove-photo", "Remove", String(i)) : "") +
          "</figure>",
      )
      .join("") +
    "</div>"
  );
}
function profile(v) {
  const d = v?.profile || {};
  photos = [...(d.photos || [])];
  return (
    heading(
      v ? d.name : "New venue",
      "Save your profile, then submit it for operator verification to receive matching requests.",
    ) +
    (v
      ? '<div class="row">' +
        tag(stateLabel(v.state)) +
        (["draft", "declined"].includes(v.state)
          ? button("venue-submit", "Submit for verification", v.id, true)
          : "") +
        "</div>"
      : "") +
    (v?.state === "approved"
      ? '<p class="warning">Changing this verified profile returns it to draft for review.</p>'
      : "") +
    '<form id="venue-form" class="box editor" data-external="' +
    esc(d.external_id || crypto.randomUUID()) +
    '">' +
    field("name", "Venue name", d.name, "text", 'required maxlength="160"') +
    '<div class="grid2">' +
    field("city", "City", d.city, "text", 'required maxlength="120"') +
    field(
      "capacity",
      "Maximum guests",
      d.capacity,
      "number",
      'required min="1" max="100000"',
    ) +
    "</div>" +
    field(
      "website",
      "Official website",
      d.website,
      "url",
      'required placeholder="https://"',
    ) +
    area(
      "description",
      "Venue description",
      d.description,
      'maxlength="1600"',
    ) +
    field(
      "amenities",
      "Amenities, separated by commas",
      (d.amenities || []).join(", "),
    ) +
    '<fieldset><legend>Supported occasions</legend><p class="hint">Leave unchecked to receive all event types.</p>' +
    EVENTS.map(
      (e) =>
        '<label class="check"><input type="checkbox" name="events" value="' +
        esc(e) +
        '" ' +
        (d.events?.includes(e) ? "checked" : "") +
        ">" +
        esc(e) +
        "</label>",
    ).join("") +
    "</fieldset>" +
    '<fieldset><legend>Venue photos</legend><div id="gallery">' +
    gallery(photos, true) +
    "</div>" +
    field("caption", "Caption for next photo", "", "text", 'maxlength="180"') +
    '<label>Photo file (JPEG, PNG, WebP up to 3 MB)<input type="file" name="file" accept="image/jpeg,image/png,image/webp"></label>' +
    button("upload-photo", "Add photo to draft") +
    '<p class="hint">Upload images you own or have permission to use. Save the profile to keep your changes.</p></fieldset>' +
    submit("Save venue profile") +
    "</form>"
  );
}
function inbox() {
  return (
    heading(
      "Venue inbox",
      "Matching requests, submitted proposals, and bookings for your venues.",
    ) +
    '<label class="filter">Filter by venue, occasion, or city<input id="inbox-filter" type="search" placeholder="Filter requests and proposals"></label><div id="inbox-items"></div>'
  );
}
function inboxItems(s = "") {
  const filter = (x) => x.toLowerCase().includes(s.toLowerCase());
  const leads = home.leads.filter((l) =>
    filter(l.venue_name + " " + l.details.event + " " + l.details.city),
  );
  const offers = home.offers.filter(
    (o) =>
      home.venues.some((v) => v.id === o.venue_id) &&
      filter(o.venue_name + " " + o.event + " " + o.quote.space),
  );
  return (
    "<h2>Requests to quote</h2>" +
    list(
      leads,
      (l) =>
        item(
          l.details.event,
          l.venue_name +
            " · " +
            l.details.guests +
            " guests · " +
            l.details.city +
            " · " +
            (l.details.date || "Flexible dates"),
          "Open",
          link(
            "/workspace/quote?brief=" + l.id + "&venue=" + l.venue_id,
            "View request & quote",
          ),
        ),
      "No matching requests. Only verified venues receive open requests for their city, capacity, and occasions. Unclaimed listings are not included.",
    ) +
    "<h2>Proposals and bookings</h2>" +
    list(offers, offerCard, "Your submitted proposals will appear here.")
  );
}
function quoteView() {
  const l = home.leads.find(
    (l) => l.id === params.get("brief") && l.venue_id === params.get("venue"),
  );
  if (!l)
    return empty(
      "This request is no longer available to quote.",
      link("/workspace/inbox", "Return to inbox"),
    );
  const d = l.details;
  return (
    heading("Quote this request", l.venue_name + " · " + d.event) +
    '<div class="box">' +
    facts([
      ["Guests", d.guests],
      ["City", d.city],
      ["Dates", d.date || "Flexible"],
      ["Budget", d.budget || "Please quote"],
      ["Requirements", d.notes],
      ["Respond by", when(l.deadline)],
    ]) +
    "</div>" +
    '<form class="box editor" id="quote-form">' +
    field("space", "Room or package", "", "text", 'required maxlength="160"') +
    field(
      "date",
      "Offered date and time",
      d.date,
      "text",
      'required maxlength="160"',
    ) +
    select(
      "basis",
      "Pricing basis",
      ["Fixed total", "Estimate", "Minimum spend"],
      "Fixed total",
    ) +
    '<div class="grid2">' +
    field(
      "total",
      "All-in quoted amount (USD)",
      "",
      "number",
      'required min="0.01" max="10000000" step="0.01"',
    ) +
    field(
      "deposit",
      "Deposit due now (USD)",
      "0",
      "number",
      'required min="0" step="0.01"',
    ) +
    "</div>" +
    area(
      "includes",
      "Inclusions, taxes, fees, and any variable spend",
      "",
      'required maxlength="1800"',
    ) +
    area(
      "terms",
      "Cancellation and booking terms",
      "",
      'required maxlength="1800"',
    ) +
    field(
      "expiry",
      "Offer expires (your local time)",
      "",
      "datetime-local",
      "required",
    ) +
    submit("Review proposal") +
    '<div id="quote-review"></div></form>'
  );
}
function quoteFacts(q) {
  return facts([
    ["Price", q.basis + " · " + money(q.total)],
    ["Deposit", money(q.deposit)],
    ["Space or package", q.space],
    ["Offered date", q.date],
    ["Included and variable charges", q.includes],
    ["Terms", q.terms],
    ["Expires", when(q.expiry)],
  ]);
}
function offerView() {
  const o = home.offers.find((x) => x.id === id);
  if (!o) return empty("Proposal unavailable.");
  const own = home.briefs.find((b) => b.id === o.brief_id),
    venue = home.venues.find((v) => v.id === o.venue_id);
  return (
    heading(o.venue_name, o.event + " · " + o.quote.space) +
    link("/workspace/directory/" + o.venue_id, "Venue profile & photos") +
    '<div class="box">' +
    tag(stateLabel(o.state)) +
    quoteFacts(o.quote) +
    (o.booking_ref ? facts([["Booking reference", o.booking_ref]]) : "") +
    '<div class="row">' +
    (own?.state === "open" && Date.parse(o.quote.expiry) > Date.now()
      ? button("select", "Accept terms & select venue", o.id, true)
      : "") +
    (o.state === "selected"
      ? button("release", "Release selection", o.id)
      : "") +
    "</div>" +
    (venue && o.state === "selected"
      ? '<form id="confirm-form" class="editor">' +
        field(
          "reference",
          "Venue confirmation reference",
          "",
          "text",
          'required maxlength="120"',
        ) +
        submit("Confirm booking") +
        "</form>"
      : "") +
    '</div><h2>Private conversation</h2><div id="thread" aria-live="polite">Loading messages…</div><form id="message-form" class="editor">' +
    area("body", "Your message", "", 'required maxlength="3000"') +
    submit("Send message") +
    "</form>"
  );
}
async function loadThread() {
  const thread = document.querySelector("#thread");
  if (!thread) return;
  const messages = await api("thread?id=" + encodeURIComponent(id));
  thread.innerHTML = messages.length
    ? messages
        .map(
          (m) =>
            '<div class="bubble"><strong>' +
            esc(m.mine ? "You" : "Other party") +
            " · " +
            esc(when(m.created_at)) +
            "</strong>" +
            esc(m.body) +
            "</div>",
        )
        .join("")
    : empty("Ask a question about this proposal.");
}
function reviewView() {
  if (!home.admin) return empty("Review access required.");
  return (
    heading(
      "Venue review queue",
      "Verify operator access and photo rights before approving a venue.",
    ) +
    list(
      home.review,
      (v) =>
        '<article class="box"><h2>' +
        esc(v.profile.name) +
        "</h2>" +
        facts([
          ["Submitted by", v.handle],
          ["City", v.profile.city],
          ["Website", v.profile.website],
          ["Capacity", v.profile.capacity],
          ["Description", v.profile.description],
        ]) +
        gallery(v.profile.photos) +
        '<div class="row">' +
        button("approve", "Approve verified operator", v.id) +
        button("decline", "Return for changes", v.id) +
        "</div></article>",
      "No profiles are awaiting review.",
    )
  );
}
async function loadDirectory() {
  const offset = Math.max(
    0,
    Math.min(100000, Number(params.get("offset")) || 0),
  );
  const venues = await api(
    "directory?" + (id ? "id=" + encodeURIComponent(id) : "offset=" + offset),
  );
  const el = document.querySelector("#directory");
  if (!el) return;
  if (id && venues[0]) {
    const v = venues[0],
      p = v.profile;
    el.innerHTML =
      '<article class="box"><h2>' +
      esc(p.name) +
      "</h2>" +
      facts([
        ["City", p.city],
        ["Capacity", p.capacity],
        ["About the venue", p.description],
        ["Amenities", p.amenities.join(", ")],
        ["Occasions", p.events.join(", ")],
      ]) +
      gallery(p.photos) +
      '<div class="row">' +
      link(p.website, "Official website") +
      link("/workspace/new", "Create an event brief", true) +
      "</div></article>";
    return;
  }
  el.innerHTML =
    list(
      venues,
      (v) =>
        item(
          v.profile.name,
          v.profile.city + " · Up to " + v.profile.capacity + " guests",
          "Verified venue",
          link("/workspace/directory/" + v.id, "View venue & photos"),
        ),
      id
        ? "This venue is unavailable."
        : "No verified venues can receive briefs yet. The public directory lists unclaimed venues for reference.",
    ) +
    '<div class="row">' +
    (offset
      ? link(
          "/workspace/directory?offset=" + Math.max(0, offset - 24),
          "Previous venues",
        )
      : "") +
    (venues.length === 24
      ? link("/workspace/directory?offset=" + (offset + 24), "More venues")
      : "") +
    link("/workspace/venues", "For venue operators") +
    "</div>";
}
async function showPhotos() {
  await Promise.allSettled(
    [...document.querySelectorAll("img[data-photo]")].map(async (img) => {
      const result = await api("photo-link", { path: img.dataset.photo });
      img.src = result.url;
    }),
  );
}
function render() {
  document.querySelector("#identity").innerHTML = home
    ? '<span class="user">' +
      esc(home.handle) +
      "</span>" +
      button("logout", "Log out")
    : link(
        "/workspace/login?next=" +
          encodeURIComponent(
            safeNext() === "/workspace/briefs" &&
              !["login", "signup", "recover"].includes(screen)
              ? path
              : safeNext(),
          ),
        "Log in",
      );
  document.querySelector("#admin-link").hidden = !home?.admin;
  for (const a of document.querySelectorAll(".rail a"))
    if (a.pathname === location.pathname)
      a.setAttribute("aria-current", "page");
  if (["login", "signup", "recover"].includes(screen)) {
    if (home && screen !== "recover") {
      route(safeNext());
      return;
    }
    main.innerHTML = authView();
  } else if (screen === "briefs") main.innerHTML = briefList();
  else if (screen === "new") main.innerHTML = briefEditor();
  else if (screen === "directory") {
    main.innerHTML =
      heading(
        "Verified venues",
        "These operators are verified and can receive event briefs. The public directory also lists unclaimed venues in six West Coast metros.",
      ) +
      '<p class="row">' +
      link("/venues", "Public directory") +
      "</p>" +
      '<div id="directory">Loading venues…</div>';
    loadDirectory().catch((e) => {
      document.querySelector("#directory").textContent = e.message;
    });
  } else if (!home && screen === "import")
    main.innerHTML =
      signGate(
        "Import venues and photos",
        "Log in to save Grok’s research as private venue profiles, or connect Grok with a scoped import key.",
      ) +
      '<div class="box"><h2>Prepare a batch</h2><p>Include a stable ID, venue name, website, city, capacity, and any photo captions, sources, and usage rights.</p><div class="row">' +
      link("/venue-import-example.json", "Example JSON") +
      link("/venue-import.openapi.json", "API schema") +
      "</div></div>";
  else if (!home)
    main.innerHTML = signGate(
      screen === "venues"
        ? "For restaurants & venues"
        : screen === "import"
          ? "Import venues"
          : "Your workspace",
      "Log in or create an account to continue.",
    );
  else if (screen === "brief") {
    const b = home.briefs.find((x) => x.id === id);
    main.innerHTML =
      b?.state === "draft" && params.has("edit")
        ? briefEditor(b)
        : briefDetail(b);
  } else if (screen === "venues") main.innerHTML = venueList();
  else if (screen === "profile") {
    const v = home.venues.find((x) => x.id === id);
    main.innerHTML =
      v || id === "new" ? profile(v) : empty("Venue unavailable.");
  } else if (screen === "inbox") main.innerHTML = inbox();
  else if (screen === "quote") main.innerHTML = quoteView();
  else if (screen === "offer") main.innerHTML = offerView();
  else if (screen === "import") main.innerHTML = importView(home);
  else if (screen === "review") main.innerHTML = reviewView();
  else
    main.innerHTML = empty(
      "Screen unavailable.",
      link("/workspace/briefs", "Your briefs"),
    );
  document.title =
    (main.querySelector("h1")?.textContent || "Workspace") +
    " | Party Venue Finder";
  if (screen === "import" && home)
    bindImport((n) => {
      sessionStorage.setItem("pvf-flash", n + " venue draft(s) saved.");
      route("/workspace/venues");
    });
  if (document.querySelector("#inbox-filter")) {
    const filter = document.querySelector("#inbox-filter");
    const draw = () =>
      (document.querySelector("#inbox-items").innerHTML = inboxItems(
        filter.value,
      ));
    filter.oninput = draw;
    draw();
  }
  if (document.querySelector("#sort"))
    document.querySelector("#sort").onchange = (e) => {
      const a = home.offers.filter((o) => o.brief_id === id);
      if (e.target.value === "price")
        a.sort(
          (x, y) =>
            Number(y.quote.basis === "Fixed total") -
              Number(x.quote.basis === "Fixed total") ||
            (x.quote.basis === y.quote.basis
              ? x.quote.total - y.quote.total
              : x.quote.basis.localeCompare(y.quote.basis)),
        );
      document.querySelector("#offers").innerHTML = a.map(offerCard).join("");
    };
  showPhotos();
  if (document.querySelector("#thread"))
    loadThread().catch((e) => notify(e.message));
}
function briefData(f) {
  const d = inputs(f);
  return { ...d, guests: Number(d.guests) };
}
function downloadBrief(b) {
  const d = b.details;
  const blob = new Blob(
    [
      [d.event, d.city, d.guests + " guests", d.date, d.budget, d.notes]
        .filter(Boolean)
        .join("\n\n"),
    ],
    { type: "text/plain" },
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "event-brief.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function reload() {
  home = await api("home");
  render();
}
let pendingQuote = null;
main.addEventListener("input", (e) => {
  const f = e.target.form;
  if (f?.id === "brief-form" && screen === "new" && !home)
    localWrite({ ...briefData(f), draft_id: f.dataset.record });
  if (f?.id === "quote-form") {
    pendingQuote = null;
    document.querySelector("#quote-review").replaceChildren();
  }
});
main.addEventListener("submit", async (e) => {
  const f = e.target;
  if (f.id === "import-form") return;
  e.preventDefault();
  const btn = e.submitter;
  if (btn) btn.disabled = true;
  try {
    const d = inputs(f);
    if (f.id === "auth-form") {
      const result = await api(screen, d);
      if (result.recovery) recoveryScreen(result);
      else route(safeNext());
    }
    if (f.id === "brief-form") {
      const details = briefData(f);
      if (!home) {
        if (!localWrite({ ...details, draft_id: f.dataset.record }))
          throw Error("Enable browser storage or log in before drafting.");
        route("/workspace/signup?next=/workspace/new");
        return;
      }
      const record = await api("brief-save", { id: f.dataset.record, details });
      if (screen === "new") clearLocal();
      route(briefPath(record));
    }
    if (f.id === "venue-form") {
      const r = await api("venue-save", {
        venues: [
          {
            external_id: f.dataset.external,
            name: d.name,
            city: d.city,
            website: d.website,
            capacity: Number(d.capacity),
            description: d.description,
            amenities: d.amenities
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            events: new FormData(f).getAll("events"),
            photos,
          },
        ],
      });
      for (const path of removedUploads) {
        await api("photos/remove", { path }).catch(() => {});
      }
      route(profilePath(r.venues[0].id));
    }
    if (f.id === "quote-form") {
      const q = {
        ...d,
        total: Math.round(Number(d.total) * 100),
        deposit: Math.round(Number(d.deposit) * 100),
        expiry: new Date(d.expiry).toISOString(),
      };
      if (q.deposit > q.total || Date.parse(q.expiry) <= Date.now())
        throw Error("Check the deposit amount and expiration.");
      pendingQuote = q;
      document.querySelector("#quote-review").innerHTML =
        "<h2>Review proposal</h2>" +
        quoteFacts(q) +
        button("send-offer", "Send proposal", "", true);
    }
    if (f.id === "message-form") {
      await api("message", { id, body: d.body });
      f.reset();
      await loadThread();
    }
    if (f.id === "confirm-form") {
      await api("confirm", { id, reference: d.reference });
      await reload();
    }
  } catch (err) {
    notify(err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-op]");
  if (!b || b.dataset.op === "commit-import") return;
  const op = b.dataset.op,
    rec = b.dataset.id;
  b.disabled = true;
  try {
    if (op === "logout") {
      await api("logout", {});
      clearLocal();
      route("/workspace/login");
      return;
    }
    if (op === "download") {
      downloadBrief(home.briefs.find((x) => x.id === rec));
      return;
    }
    if (op === "remove-photo") {
      const [removed] = photos.splice(Number(rec), 1);
      if (removed?.path) removedUploads.add(removed.path);
      document.querySelector("#gallery").innerHTML = gallery(photos, true);
      await showPhotos();
      return;
    }
    if (op === "upload-photo") {
      const f = document.querySelector("#venue-form"),
        file = f.file.files[0],
        caption = f.caption.value.trim();
      if (!file || !caption)
        throw Error("Choose a photo and enter its caption.");
      if (file.size > 3145728 || photos.length >= 12)
        throw Error("Use up to 12 photos, each under 3 MB.");
      const result = await api("photos", file, true);
      photos.push({ path: result.path, caption, credit: "" });
      document.querySelector("#gallery").innerHTML = gallery(photos, true);
      f.file.value = "";
      f.caption.value = "";
      await showPhotos();
      return;
    }
    if (op === "send-offer" && pendingQuote) {
      await api("offer", {
        brief_id: params.get("brief"),
        venue_id: params.get("venue"),
        quote: pendingQuote,
      });
      route("/workspace/inbox");
      return;
    }
    if (op === "make-key") {
      const r = await api("keys/new", {});
      await reload();
      document.querySelector("#new-secret").innerHTML =
        '<p>Copy this key now. It is shown once.</p><p class="code">' +
        esc(r.key) +
        "</p>";
      return;
    }
    const prompts = {
      publish: "Share this brief with matching verified venues for 14 days?",
      close: "Close this request and stop new proposals?",
      select:
        "Accept this proposal’s terms and request confirmation from this venue?",
      release: "Release this selection and reopen the request?",
      "venue-submit":
        "Do you manage this venue and consent to receiving event requests? Submit for verification?",
      approve:
        "Have you independently verified the operator, venue details, and media rights?",
      decline: "Return this venue for changes?",
      "revoke-key": "Revoke this import key immediately?",
    };
    if (!prompts[op] || !confirm(prompts[op])) return;
    if (op === "approve" || op === "decline")
      await api("venue-review", {
        id: rec,
        decision: op === "approve" ? "approved" : "declined",
      });
    else await api(op === "revoke-key" ? "keys/revoke" : op, { id: rec });
    await reload();
    notify("Saved.");
  } catch (err) {
    notify(err.message);
  } finally {
    b.disabled = false;
  }
});
try {
  home = await api("home");
} catch (e) {
  if (e.status !== 401) {
    main.innerHTML = empty(
      "The workspace could not be loaded. Please retry.",
      link(path, "Retry"),
    );
    throw e;
  }
}
render();
try {
  const m = sessionStorage.getItem("pvf-flash");
  if (m) {
    sessionStorage.removeItem("pvf-flash");
    notify(m);
  }
} catch {
  /* Storage disabled. */
}
