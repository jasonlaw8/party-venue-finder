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

  function normalizeCityQuery(input) {
    let text = collapse(input);
    if (!text) return "";
    const comma = text.lastIndexOf(",");
    if (comma > 0) {
      const tail = collapse(text.slice(comma + 1));
      const code = tail.toUpperCase();
      const named = STATE_NAMES[tail.toLowerCase()];
      if (STATE_CODES.has(code) || named) text = collapse(text.slice(0, comma));
    } else {
      const parts = text.split(" ");
      if (parts.length > 1) {
        const last = parts.at(-1);
        const lastTwo = parts.slice(-2).join(" ").toLowerCase();
        if (STATE_CODES.has(last.toUpperCase()) && last.length === 2) {
          text = parts.slice(0, -1).join(" ");
        } else if (STATE_NAMES[lastTwo]) {
          text = parts.slice(0, -2).join(" ");
        } else if (STATE_NAMES[last.toLowerCase()] && parts.length > 1) {
          text = parts.slice(0, -1).join(" ");
        }
      }
    }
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
