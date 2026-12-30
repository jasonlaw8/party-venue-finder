import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { renderClaimSection, renderPartyForm, renderPostPartyCta } from "./lib/forms.mjs";
import { renderCityHub, renderFactHub, renderForVenuesPage, renderLandingPage } from "./lib/growth-html.mjs";
import { renderMetroPage, renderVenuePage } from "./lib/html.mjs";
import { loadSeed } from "./lib/model.mjs";
import { cityHubs, indexLandings, selectLandings } from "./lib/landings.mjs";
import { selectCapacityHubs, selectCategoryHubs } from "./lib/seo.mjs";

const root = path.resolve(import.meta.dirname, "..");
const seed = loadSeed(path.join(root, "data/seed"));
const pages = selectLandings(seed.listings);
const landingIndex = indexLandings(pages);
const hubs = cityHubs(pages);
const capacityHubs = selectCapacityHubs(seed.listings);
const categoryHubs = selectCategoryHubs(seed.listings);

const formHtml = renderPartyForm({ occasion: "Birthday party", city: "Seattle", listingId: "sea-0001", venueName: "Sample Hall" });
assert.match(formHtml, /<h2 id="post-party-title">Post a party at Sample Hall — free<\/h2>/);
assert.match(formHtml, /name="occasion"/);
assert.match(formHtml, /name="city"/);
assert.match(formHtml, /name="guests"/);
assert.match(formHtml, /name="email"/);
assert.match(formHtml, /name="date"/);
assert.match(formHtml, /name="budget"/);
assert.match(formHtml, /name="listing_id"/);
assert.match(formHtml, /Add date or budget \(optional\)/);
assert.match(formHtml, /<details class="party-optional/);
assert.equal(formHtml.includes("<details class=\"party-optional full\" open"), false);
const occasionIndex = formHtml.indexOf('name="occasion"');
const cityIndex = formHtml.indexOf('name="city"');
const guestsIndex = formHtml.indexOf('name="guests"');
const emailIndex = formHtml.indexOf('name="email"');
const dateIndex = formHtml.indexOf('name="date"');
const budgetIndex = formHtml.indexOf('name="budget"');
assert.ok(occasionIndex < cityIndex && cityIndex < guestsIndex && guestsIndex < emailIndex);
assert.ok(emailIndex < dateIndex && dateIndex < budgetIndex);
assert.match(formHtml, /data-guest-count="10"/);
assert.match(formHtml, /data-guest-count="20"/);
assert.match(formHtml, /data-guest-count="30"/);
assert.match(formHtml, /data-guest-count="50"/);
assert.match(formHtml, /type="button" class="guest-chip"/);
assert.match(formHtml, /value="Seattle"/);
assert.match(formHtml, /selected>Birthday party/);
assert.match(formHtml, /No account needed/);
assert.equal(/venues are joining/i.test(formHtml), false);

const cityForm = renderPartyForm({ city: "Seattle" });
assert.match(cityForm, /Post a party in Seattle — free/);
assert.match(cityForm, /value="Seattle"/);
assert.equal(cityForm.includes('name="listing_id"'), false);

const emptyForm = renderPartyForm();
assert.match(emptyForm, /Post your party — free/);
assert.match(emptyForm, /Select an occasion/);
assert.match(emptyForm, /name="city"[^>]*value=""/);

const cta = renderPostPartyCta({ city: "Seattle" });
assert.match(cta, /href="#post-party"/);
assert.match(cta, /Post a party in Seattle — free/);
assert.match(cta, /No account needed. Tell us your group size and occasion./);
assert.equal(cta.includes("Venues are joining"), false);

const claimHtml = renderClaimSection();
assert.match(claimHtml, /id="claim-drawer"/);
assert.match(claimHtml, /id="claim-form"/);
assert.match(claimHtml, /name="phone"[^>]*required/);
assert.match(claimHtml, /Claim this listing — free/);
assert.match(claimHtml, /pending|review/i);
assert.match(claimHtml, /Request removal/);
assert.match(claimHtml, /report a problem/);
assert.equal(/unclaimed/i.test(claimHtml), false);

const seattleHub = hubs.find((hub) => hub.slug === "seattle");
assert.ok(seattleHub, "seattle city hub");
const seattleHubHtml = renderCityHub(seattleHub, seed.listings, {
  pages,
  capacityHubs,
  categoryHubs,
});
assert.match(seattleHubHtml, /Post a party in Seattle — free/);
assert.match(seattleHubHtml, /href="#post-party"/);
assert.match(seattleHubHtml, /id="post-party"/);
assert.match(seattleHubHtml, /value="Seattle"/);
assert.ok(seattleHubHtml.split('href="#post-party"').length >= 3, "seattle hub needs a second post-party link");
assert.match(seattleHubHtml, /No account needed/);

const seattleMetroHtml = renderMetroPage(
  "seattle",
  seed.listings.filter((row) => row.metro === "seattle"),
  [],
  { pages, capacityHubs, categoryHubs, listings: seed.listings },
);
assert.match(seattleMetroHtml, /Post a party in Seattle — free/);
assert.match(seattleMetroHtml, /value="Seattle"/);
assert.ok(seattleMetroHtml.split('href="#post-party"').length >= 3, "seattle metro needs a second post-party link");

const bayMetroHtml = renderMetroPage(
  "bay_area",
  seed.listings.filter((row) => row.metro === "bay_area"),
  [],
  { pages, capacityHubs, categoryHubs, listings: seed.listings },
);
assert.match(bayMetroHtml, /id="party-post"/);
assert.match(bayMetroHtml, /name="city"[^>]*value=""/);
assert.equal(bayMetroHtml.includes('name="city" required maxlength="120" autocomplete="address-level2" value="Bay Area"'), false);

const seattleDining = [...pages, ...capacityHubs, ...categoryHubs].find(
  (page) => page.path === "/private-dining-venues/seattle",
);
assert.ok(seattleDining, "seattle private dining hub");
const diningHtml = seattleDining.occasion
  ? renderLandingPage(seattleDining, landingIndex, { pages, capacityHubs, categoryHubs })
  : renderFactHub(seattleDining, { pages, capacityHubs, categoryHubs, factHubs: [...capacityHubs, ...categoryHubs] });
assert.match(diningHtml, /Post a party in Seattle — free/);
assert.match(diningHtml, /value="Seattle"/);
assert.ok(diningHtml.split('href="#post-party"').length >= 3, "seattle dining hub needs a second post-party link");
if (seattleDining.spec?.formValue) {
  assert.match(diningHtml, new RegExp(`selected>${seattleDining.spec.formValue}`));
}

const venue = seed.listings.find((row) => row.city === "Seattle") || seed.listings[0];
const venueHtml = renderVenuePage(venue, [], [], []);
assert.match(venueHtml, new RegExp(`Post a party at ${venue.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} — free`));
assert.match(venueHtml, /Claim this listing — free/);
assert.match(venueHtml, /href="#claim-form"/);
assert.match(venueHtml, /id="claim-form"/);
assert.match(venueHtml, /id="claim-drawer"/);
assert.match(venueHtml, /Manage this venue\?/);
assert.equal(/unclaimed/i.test(venueHtml), false);
assert.match(venueHtml, new RegExp(`value="${venue.city}"`));

const forVenues = renderForVenuesPage();
assert.match(forVenues, /After you submit a claim/);
assert.match(forVenues, /pending/);
assert.match(forVenues, /hello@partyvenuefinder.com/);

const partyJs = fs.readFileSync(path.join(root, "public/party.js"), "utf8");
const venueJs = fs.readFileSync(path.join(root, "public/venues/venue.js"), "utf8");
assert.equal(partyJs.includes("innerHTML"), false);
assert.equal(venueJs.includes("innerHTML") && venueJs.includes("This listing is unavailable"), true);
assert.match(partyJs, /post_party_submitted/);
assert.match(partyJs, /Your request was saved/);
assert.match(partyJs, /could not be posted/);
assert.match(venueJs, /claim_submitted/);
assert.match(venueJs, /hashchange/);
assert.match(venueJs, /claim-drawer/);

class FakeNode {
  constructor(tag = "div") {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.hidden = false;
    this.disabled = false;
    this.value = "";
    this.name = "";
    this.type = "";
    this.checked = false;
    this.open = false;
    this.textContent = "";
    this.className = "";
    this.id = "";
    this.dataset = {};
    this.parentElement = null;
    this.tabIndex = 0;
    this.readOnly = false;
    this.rows = 0;
  }
  getAttribute(name) {
    if (name === "href") return this.href || this.attributes.href || "";
    if (name === "data-guest-count") return this.attributes["data-guest-count"] || "";
    return this.attributes[name] ?? null;
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === "id") this.id = String(value);
  }
  append(...nodes) {
    for (const node of nodes) {
      if (typeof node === "string") {
        const text = new FakeNode("#text");
        text.textContent = node;
        node = text;
      }
      node.parentElement = this;
      this.children.push(node);
    }
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.textContent = "";
    this.append(...nodes);
  }
  addEventListener(type, handler) {
    (this.listeners[type] ||= []).push(handler);
  }
  dispatch(type, event = {}) {
    for (const handler of this.listeners[type] || []) handler({ preventDefault() {}, ...event });
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
  querySelectorAll(selector) {
    const out = [];
    const visit = (node) => {
      if (matches(node, selector)) out.push(node);
      for (const child of node.children) visit(child);
    };
    for (const child of this.children) visit(child);
    return out;
  }
  closest(selector) {
    let node = this;
    while (node) {
      if (matches(node, selector)) return node;
      node = node.parentElement;
    }
    return null;
  }
  focus() {}
  scrollIntoView() {}
  reset() {
    for (const field of this.querySelectorAll("input, select, textarea")) field.value = field.defaultValue || "";
  }
}

function matches(node, selector) {
  if (!node || node.tagName === "#TEXT") return false;
  if (selector.includes(",")) return selector.split(",").some((part) => matches(node, part.trim()));
  if (selector.includes(" ")) {
    const [parentSel, childSel] = selector.split(/\s+/);
    return matches(node, childSel) && Boolean(node.closest(parentSel));
  }
  if (selector.startsWith("#")) return node.id === selector.slice(1);
  if (selector.startsWith(".")) return String(node.className).split(/\s+/).includes(selector.slice(1));
  if (selector === "[data-listing]") return Boolean(node.dataset.listing);
  if (selector === "[data-guest-count]") return Boolean(node.attributes["data-guest-count"]);
  if (selector === '[name="guests"]') return node.name === "guests";
  if (selector === "button[type='submit']") return node.tagName === "BUTTON" && node.type === "submit";
  if (selector === "button") return node.tagName === "BUTTON";
  if (selector === "input, select, button") return ["INPUT", "SELECT", "BUTTON"].includes(node.tagName);
  if (selector === "input, select, textarea") return ["INPUT", "SELECT", "TEXTAREA"].includes(node.tagName);
  return node.tagName === selector.toUpperCase();
}

function makeField(name, value = "", extra = {}) {
  const field = new FakeNode(extra.tag || "input");
  field.name = name;
  field.value = value;
  field.defaultValue = value;
  field.type = extra.type || "text";
  Object.assign(field, extra);
  return field;
}

function partyDom() {
  const document = new FakeNode("document");
  document.body = document;
  const box = new FakeNode("section");
  box.id = "post-party";
  const form = new FakeNode("form");
  form.id = "party-post";
  const occasion = makeField("occasion", "Birthday party", { tag: "select" });
  const city = makeField("city", "Seattle");
  const guests = makeField("guests", "", { type: "number" });
  const email = makeField("email", "host@example.com", { type: "email" });
  const date = makeField("date", "");
  const budget = makeField("budget", "");
  const listing = makeField("listing_id", "sea-0001");
  listing.type = "hidden";
  const submit = new FakeNode("button");
  submit.type = "submit";
  const chip = new FakeNode("button");
  chip.type = "button";
  chip.attributes["data-guest-count"] = "20";
  const status = new FakeNode("p");
  status.id = "party-status";
  form.append(occasion, city, guests, email, date, budget, listing, chip, submit, status);
  box.append(form);
  const bar = new FakeNode("div");
  bar.id = "sticky-cta";
  bar.classList = {
    add(name) {
      bar.className = `${bar.className} ${name}`.trim();
    },
    toggle() {},
  };
  const barLink = new FakeNode("a");
  bar.append(barLink);
  document.append(box, bar);
  document.querySelector = (selector) => document.querySelectorAll(selector)[0] || (matches(document, selector) ? document : null);
  document.querySelectorAll = (selector) => FakeNode.prototype.querySelectorAll.call(document, selector);
  document.createElement = (tag) => new FakeNode(tag);
  document.createTextNode = (text) => {
    const node = new FakeNode("#text");
    node.textContent = text;
    return node;
  };
  return { document, form, guests, chip, status, bar, submit };
}

function claimDom() {
  const document = new FakeNode("document");
  const article = new FakeNode("article");
  article.dataset.listing = "sea-0001";
  const claimSection = new FakeNode("section");
  claimSection.id = "claim";
  const own = new FakeNode("p");
  own.className = "own-venue";
  const ownLink = new FakeNode("a");
  ownLink.href = "#claim-form";
  own.append(ownLink);
  const top = new FakeNode("p");
  top.className = "claim-link";
  const topLink = new FakeNode("a");
  topLink.href = "#claim-form";
  top.append(topLink);
  const drawer = new FakeNode("details");
  drawer.id = "claim-drawer";
  const form = new FakeNode("form");
  form.id = "claim-form";
  form.append(
    makeField("name", "Alex"),
    makeField("role", "Owner", { tag: "select" }),
    makeField("email", "alex@venue.example", { type: "email" }),
    makeField("phone", "2065550100", { type: "tel" }),
  );
  const button = new FakeNode("button");
  button.type = "submit";
  form.append(button);
  const status = new FakeNode("p");
  status.id = "claim-status";
  form.append(status);
  const confirm = new FakeNode("div");
  confirm.id = "claim-confirm";
  confirm.hidden = true;
  drawer.append(form, confirm);
  const requestDrawer = new FakeNode("details");
  requestDrawer.id = "request-drawer";
  const request = new FakeNode("form");
  request.id = "listing-request";
  request.kind = makeField("kind", "remove", { tag: "select" });
  request.append(request.kind, makeField("contact", "a@example.com"), makeField("message", "Please update hours", { tag: "textarea" }));
  const requestStatus = new FakeNode("p");
  requestStatus.id = "request-status";
  request.append(requestStatus);
  const remove = new FakeNode("a");
  remove.href = "#listing-request";
  remove.dataset.kind = "remove";
  const report = new FakeNode("a");
  report.href = "#listing-request";
  report.dataset.kind = "report";
  requestDrawer.append(remove, report, request);
  claimSection.append(own, drawer, requestDrawer);
  article.append(top, claimSection);
  document.append(article);
  document.querySelector = (selector) => {
    if (selector === "[data-listing]") return article;
    return FakeNode.prototype.querySelector.call(document, selector);
  };
  document.querySelectorAll = (selector) => FakeNode.prototype.querySelectorAll.call(document, selector);
  document.createElement = (tag) => new FakeNode(tag);
  document.createTextNode = (text) => {
    const node = new FakeNode("#text");
    node.textContent = text;
    return node;
  };
  return { document, form, drawer, status, confirm, button, request, requestDrawer, remove, report, topLink };
}

async function runPartySubmit({ fetchImpl }) {
  const env = partyDom();
  const events = [];
  const context = {
    window: {
      PVFPartyMatch: {
        buildBriefText: (brief) => `Occasion: ${brief.occasion}\nGuests: ${brief.guests}\nCity: ${brief.city}`,
        normalizeCityQuery: (city) => city,
        rankCityListings: () => [],
      },
      pvfEvent: (name, payload) => events.push({ name, payload }),
    },
    document: env.document,
    location: { pathname: "/cities/seattle", hash: "" },
    fetch: fetchImpl,
    FormData: class {
      constructor(form) {
        this.form = form;
      }
      get(name) {
        return env.form.querySelectorAll("input, select, textarea").find((field) => field.name === name)?.value ?? "";
      }
    },
    navigator: {},
    IntersectionObserver: class {
      observe() {}
    },
  };
  context.globalThis = context;
  vm.runInNewContext(partyJs, context);
  env.chip.dispatch("click");
  assert.equal(env.guests.value, "20");
  env.form.dispatch("submit");
  await new Promise((resolve) => setTimeout(resolve, 20));
  return { ...env, events };
}

{
  let calls = 0;
  let payload;
  const result = await runPartySubmit({
    fetchImpl: async (url, options) => {
      calls += 1;
      if (String(url).includes("/party-posts")) {
        payload = JSON.parse(options.body);
        await new Promise((resolve) => setTimeout(resolve, 30));
        return { ok: true, json: async () => ({}) };
      }
      return { ok: true, json: async () => ({ listings: [], total: 0 }) };
    },
  });
  result.form.dispatch("submit");
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(calls, 1);
  assert.equal(payload.occasion, "Birthday party");
  assert.equal(payload.city, "Seattle");
  assert.equal(payload.guests, 20);
  assert.equal(payload.email, "host@example.com");
  assert.equal(payload.date, "");
  assert.equal(payload.budget, "");
  assert.equal(payload.listing_id, "sea-0001");
  assert.equal(payload.source_path, "/cities/seattle");
  const confirm = result.document.querySelector("#party-confirm");
  assert.ok(confirm, "party confirmation panel");
  const text = collectText(confirm);
  assert.match(text, /Your request was saved/);
  assert.match(text, /Birthday party in Seattle for 20 guests/);
  assert.equal(text.includes("host@example.com"), false);
  assert.equal(result.bar.hidden, true);
  assert.equal(result.events.some((event) => event.name === "post_party_submitted"), true);
  assert.equal(JSON.stringify(result.events).includes("host@example.com"), false);
}

{
  const result = await runPartySubmit({
    fetchImpl: async () => {
      throw new Error("Failed to fetch");
    },
  });
  assert.match(result.status.textContent, /could not be posted/);
  assert.equal(/Failed to fetch/.test(result.status.textContent), false);
  assert.equal(result.form.hidden, false);
  assert.equal(result.guests.value, "20");
}

async function runClaim({ hash = "", fetchImpl, clickTop = false }) {
  const env = claimDom();
  const events = [];
  const listeners = {};
  const context = {
    window: {
      pvfEvent: (name, payload) => events.push({ name, payload }),
      addEventListener(type, handler) {
        (listeners[type] ||= []).push(handler);
      },
    },
    document: env.document,
    location: { hash, pathname: "/venues/sea-0001" },
    fetch: fetchImpl,
    FormData: class {
      constructor(form) {
        this.form = form;
      }
      get(name) {
        return env.form.querySelectorAll("input, select, textarea").find((field) => field.name === name)?.value
          ?? env.request.querySelectorAll("input, select, textarea").find((field) => field.name === name)?.value
          ?? "";
      }
    },
    encodeURIComponent,
  };
  context.window.location = context.location;
  context.globalThis = context;
  vm.runInNewContext(venueJs, context);
  if (clickTop) env.topLink.dispatch("click");
  return { ...env, events, listeners, context };
}

{
  const env = await runClaim({
    hash: "#claim-form",
    fetchImpl: async () => ({ ok: true, json: async () => ({}) }),
  });
  assert.equal(env.drawer.open, true);
}

{
  const env = await runClaim({
    hash: "#claim",
    fetchImpl: async () => ({ ok: true, json: async () => ({}) }),
  });
  assert.equal(env.drawer.open, true);
  env.context.location.hash = "#claim-drawer";
  for (const handler of env.listeners.hashchange || []) handler();
  assert.equal(env.drawer.open, true);
}

{
  let payload;
  const env = await runClaim({
    clickTop: true,
    fetchImpl: async (url, options) => {
      if (String(url).includes("/claim")) {
        payload = JSON.parse(options.body);
        return { ok: true, json: async () => ({ review_status: "pending" }) };
      }
      return { ok: true, json: async () => ({ total: 1 }) };
    },
  });
  assert.equal(env.drawer.open, true);
  env.form.dispatch("submit");
  await new Promise((resolve) => setTimeout(resolve, 20));
  env.form.dispatch("submit");
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(payload.name, "Alex");
  assert.equal(payload.role, "Owner");
  assert.equal(payload.email, "alex@venue.example");
  assert.equal(payload.phone, "2065550100");
  assert.equal(env.form.hidden, true);
  assert.equal(env.confirm.hidden, false);
  const text = collectText(env.confirm);
  assert.match(text, /pending review/);
  assert.match(text, /hello@partyvenuefinder.com/);
  assert.equal(env.events.filter((event) => event.name === "claim_submitted").length, 1);
}

{
  const env = await runClaim({
    fetchImpl: async (url) => {
      if (String(url).includes("/claim")) throw new Error("Failed to fetch");
      return { ok: true, json: async () => ({ total: 1 }) };
    },
  });
  env.form.dispatch("submit");
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.match(env.status.textContent, /still in the form/);
  assert.equal(/Failed to fetch/.test(env.status.textContent), false);
  assert.equal(env.form.querySelectorAll("input, select, textarea").find((field) => field.name === "name").value, "Alex");
  assert.equal(env.form.hidden, false);
}

{
  const env = await runClaim({
    fetchImpl: async () => ({ ok: true, json: async () => ({ total: 1 }) }),
  });
  env.report.dispatch("click");
  assert.equal(env.request.kind.value, "report");
  env.remove.dispatch("click");
  assert.equal(env.request.kind.value, "remove");
}

function collectText(node) {
  return [node.textContent, ...node.children.map(collectText)].join(" ");
}

console.log("conversion funnel tests passed");
