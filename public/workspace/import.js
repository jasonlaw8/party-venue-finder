import { esc, heading, link, button, api, when, notify } from "./common.js";
export function importView(home) {
  return (
    heading(
      "Import venues",
      "Give Grok the import schema or paste its JSON here. Each venue is saved as a private draft in your workspace.",
    ) +
    '<div class="box"><h2>Import a file or paste JSON</h2><form id="import-form" class="editor"><label>JSON file<input name="file" type="file" accept=".json,application/json"></label><label>Venue data<textarea name="json" rows="8" required placeholder=\'{"venues":[…]}\'></textarea></label><div class="row"><button class="primary">Review import</button>' +
    link("/venue-import.openapi.json", "Grok API schema") +
    link("/venue-import-example.json", "Example JSON") +
    '</div></form><div id="import-preview"></div></div>' +
    '<div class="box"><h2>Grok API access</h2><p class="sub">Connect a remote-MCP-capable Grok client to <code>https://partyvenuefinder.com/api/v1/grok</code> using a Bearer import key. Store the key in the client’s secret field. Keys expire after 30 days and can only import venue drafts.</p>' +
    '<details><summary>Example prompt for Grok</summary><p>Find private dining venues in [city] for [guest count] guests. For each location, include the official website, documented capacity, amenities, and supported event types. Include photos only when you can identify the usage rights, source, caption, and credit. Omit uncertain details. Reuse the same external ID for each location on future imports. Call import_venue_drafts if connected, or return JSON matching the linked schema for me to review.</p></details>' +
    button("make-key", "Create import key") +
    '<div id="new-secret"></div>' +
    home.keys
      .map(
        (k) =>
          '<div class="row"><span>Expires ' +
          esc(when(k.expires_at)) +
          "</span>" +
          button("revoke-key", "Revoke key", k.id) +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}
export function bindImport(complete) {
  const form = document.querySelector("#import-form");
  if (!form) return;
  const box = document.querySelector("#import-preview");
  let reviewed = null;
  const reset = () => {
    reviewed = null;
    box.replaceChildren();
  };
  form.json.addEventListener("input", reset);
  form.file.onchange = async () => {
    reset();
    const f = form.file.files[0];
    if (!f) return;
    if (f.size > 510000) {
      notify("Use a JSON file smaller than 510 KB.");
      return;
    }
    form.json.value = await f.text();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    try {
      const data = JSON.parse(form.json.value);
      if (
        !Array.isArray(data.venues) ||
        !data.venues.length ||
        data.venues.length > 25
      )
        throw Error("Include 1–25 venues per batch.");
      reviewed = data;
      box.innerHTML =
        "<h3>Review " +
        data.venues.length +
        " venue(s)</h3><ul>" +
        data.venues
          .map(
            (v) =>
              "<li>" +
              esc(v.name) +
              " · " +
              esc(v.city) +
              " · " +
              esc(v.photos?.length || 0) +
              " photos</li>",
          )
          .join("") +
        "</ul>" +
        button("commit-import", "Save private drafts", "", "primary");
    } catch (err) {
      reset();
      notify(err.message);
    }
  };
  box.onclick = async (e) => {
    if (e.target.dataset.op !== "commit-import" || !reviewed) return;
    e.target.disabled = true;
    try {
      const r = await api("venues/import", reviewed);
      complete(r.venues.length);
    } catch (err) {
      e.target.disabled = false;
      notify(err.message);
    }
  };
}
