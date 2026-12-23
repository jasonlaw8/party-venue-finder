(function (root) {
  const STATE_NAMES = {
    alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA",
    colorado: "CO", connecticut: "CT", delaware: "DE", florida: "FL", georgia: "GA",
    hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA",
    kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD",
    massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS",
    missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV",
    "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY",
    "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK",
    oregon: "OR", pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC",
    "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT",
    virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI",
    wyoming: "WY", "district of columbia": "DC",
  };
  const STATE_CODES = new Set(Object.values(STATE_NAMES));

  function collapse(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  const CITY_ALIASES = {
    "new york city": "New York",
    nyc: "New York",
    "washington dc": "Washington",
    "washington d.c.": "Washington",
    "washington d.c": "Washington",
    dc: "Washington",
    "d.c.": "Washington",
    "d.c": "Washington",
  };

  // These seed cities end with a state name, so a trailing-state strip would rename them.
  const KEEP_CITY_NAMES = new Set(["new york", "washington", "fort washington"]);

  function stateCode(value) {
    const compact = collapse(value).replace(/\./g, "").toUpperCase();
    if (compact.length === 2 && STATE_CODES.has(compact)) return compact;
    return STATE_NAMES[collapse(value).toLowerCase()] || "";
  }

  function applyCityAlias(text) {
    const key = collapse(text).toLowerCase();
    return CITY_ALIASES[key] || text;
  }

  function stripNeighborhoodHint(text) {
    return collapse(text.replace(/,\s*any neighborhood\s*$/i, ""));
  }

  function stripTrailingState(text) {
    const current = collapse(text);
    if (!current || KEEP_CITY_NAMES.has(current.toLowerCase())) return current;
    const comma = current.lastIndexOf(",");
    if (comma > 0) {
      const head = collapse(current.slice(0, comma));
      const tail = collapse(current.slice(comma + 1));
      if (head && stateCode(tail)) return head;
      return current;
    }
    const parts = current.split(" ");
    if (parts.length < 2) return current;
    const last = parts.at(-1);
    const lastTwo = parts.slice(-2).join(" ");
    if (STATE_NAMES[lastTwo.toLowerCase()]) {
      const head = parts.slice(0, -2).join(" ");
      return head || current;
    }
    if (stateCode(last)) {
      const head = parts.slice(0, -1).join(" ");
      return head || current;
    }
    return current;
  }

  function normalizeCityQuery(input) {
    let text = collapse(input);
    if (!text) return "";
    text = stripNeighborhoodHint(text);
    text = applyCityAlias(text);
    text = stripTrailingState(text);
    text = applyCityAlias(text);
    return collapse(text);
  }

  function publishedCapacity(row) {
    if (!row) return null;
    if (row.capacity_source && row.capacity_source !== "published" && row.capacity_source !== "operator")
      return null;
    const value = Number(row.capacity);
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  function rankCityListings(listings, guests, limit = 6) {
    const count = Number(guests);
    const fitting = [];
    const unknown = [];
    for (const row of listings || []) {
      if (!row || !row.id || !row.name) continue;
      const cap = publishedCapacity(row);
      if (cap == null) unknown.push(row);
      else if (Number.isFinite(count) && cap >= count) fitting.push(row);
    }
    return fitting.concat(unknown).slice(0, limit).map((row) => ({
      id: row.id,
      name: row.name,
      city: row.city || "",
      neighborhood: row.neighborhood || "",
      capacity: publishedCapacity(row),
      href: `/venues/${row.id}`,
    }));
  }

  function buildBriefText(fields) {
    const lines = [
      `Occasion: ${collapse(fields.occasion) || "Not given"}`,
      `Date: ${collapse(fields.date) || "Flexible"}`,
      `Guests: ${collapse(fields.guests) || "Not given"}`,
      `Budget: ${collapse(fields.budget) || "Not given"}`,
      `City: ${collapse(fields.city) || "Not given"}`,
    ];
    return lines.join("\n");
  }

  const api = { normalizeCityQuery, publishedCapacity, rankCityListings, buildBriefText };
  root.PVFPartyMatch = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
