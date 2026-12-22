// All database administration stays inside this project. Public clients receive no server keys.
const base = Deno.env.get("SUPABASE_URL")!;
const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
const events = [
  "Group dinner",
  "Birthday or celebration",
  "Company outing",
  "Wedding-related event",
  "Meeting or workshop",
  "Other gathering",
];
const partyOccasions: Record<string, string> = {
  "Birthday party": "Birthday or celebration",
  "Team offsite": "Company outing",
  "Holiday party": "Other gathering",
  "Rehearsal dinner": "Wedding-related event",
  "Baby or bridal shower": "Birthday or celebration",
  "Graduation": "Birthday or celebration",
  "Anniversary": "Birthday or celebration",
  "Private dining": "Group dinner",
  "Group dinner": "Group dinner",
  "Other gathering": "Other gathering",
};
const claimRoles = ["Owner", "General manager", "Events manager", "Marketing", "Other"];
const publicSite = "https://partyvenuefinder.com";
class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const reject = (message: string, status = 400): never => {
  throw new Problem(status, message);
};
const headers = (extra: Record<string, string> = {}) => ({
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  ...extra,
});
function str(x: unknown, max: number, label: string, required = true) {
  if (x == null && !required) return "";
  if (typeof x !== "string" || x.trim().length > max || (required && !x.trim()))
    reject("Check " + label);
  return (x as string).trim();
}
function num(x: unknown, max: number, label: string, min = 0) {
  if (typeof x !== "number" || !Number.isInteger(x) || x < min || x > max)
    reject("Check " + label);
  return x as number;
}
function url(x: unknown, required = false) {
  const s = str(x, 1500, "URL", required);
  if (!s) return "";
  let parsed;
  try {
    parsed = new URL(s);
  } catch {
    reject("Enter a complete HTTPS URL");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password)
    reject("Use a public HTTPS URL");
  if (
    !parsed.hostname.includes(".") ||
    parsed.hostname.endsWith(".localhost") ||
    parsed.hostname.endsWith(".local") ||
    parsed.hostname.endsWith(".internal") ||
    /^[\d.]+$/.test(parsed.hostname) ||
    parsed.hostname.includes(":")
  )
    reject("Use a public website hostname");
  return parsed.href;
}
const competitorHost =
  /(?:eventective|honeybook|partyslate|peerspace|tagvenue|yelp|tripadvisor|theknot|weddingwire|giggster|splacer)\.com/i;
function scrubText(value: unknown) {
  if (typeof value !== "string" || !/eventective/i.test(value)) return value;
  return value
    .replace(/Eventective listing:\s*/gi, "")
    .replace(/Eventective listing shows/gi, "A published listing shows")
    .replace(/\bEventective\b/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
function scrubPublic(row: any) {
  if (!row || typeof row !== "object") return row;
  for (const key of ["summary", "published_pricing_text", "accessibility_notes"]) {
    if (key in row) row[key] = scrubText(row[key]);
  }
  for (const key of ["website_url", "inquiry_url", "events_page_url", "gallery_url", "image_url"]) {
    if (typeof row[key] === "string" && competitorHost.test(row[key])) row[key] = "";
  }
  if (Array.isArray(row.images)) {
    row.images = row.images.filter(
      (image: any) =>
        !competitorHost.test(image?.image_url || "") &&
        !competitorHost.test(image?.source_page_url || ""),
    );
  }
  if (Array.isArray(row.listings)) row.listings = row.listings.map(scrubPublic);
  return row;
}
function directoryRecordId(x: unknown) {
  const s = str(x, 36, "listing");
  if (/^(pdx|sfo|sea|lax|san|sac)-\d{4}$/.test(s)) return s;
  if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s)) return s;
  reject("Listing unavailable", 404);
}
function uuid(x: unknown) {
  const s = str(x, 36, "record ID");
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s))
    reject("Invalid record ID");
  return s;
}
function hex(bytes: Uint8Array) {
  return Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("");
}
function token(prefix: string) {
  return prefix + hex(crypto.getRandomValues(new Uint8Array(24)));
}
async function hash(s: string) {
  return hex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  );
}
async function sb(
  path: string,
  method = "GET",
  body?: unknown,
  key = secret,
  bearer = key,
) {
  const res = await fetch(base + path, {
    method,
    headers: {
      apikey: key,
      Authorization: "Bearer " + bearer,
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (path.startsWith("/rest/v1/rpc/") && data?.code === "P0001")
      throw new Problem(409, data.message);
    if (res.status === 429)
      reject("Too many attempts. Please try again later.", 429);
    throw new Problem(
      res.status >= 500 ? 503 : 400,
      "This action could not be completed. Please try again.",
    );
  }
  return data;
}
const gate = (action: string, payload: unknown) =>
  sb("/rest/v1/rpc/pvf_gate", "POST", { action, payload });
const work = (actor: string, action: string, payload: unknown = {}) =>
  sb("/rest/v1/rpc/pvf_workspace", "POST", { actor, action, payload });
async function limit(key: string, max: number, seconds: number) {
  if (!(await gate("limit", { key: await hash(key), max, seconds })))
    reject("Too many attempts. Please try again later.", 429);
}
function handleOf(x: unknown) {
  const h = str(x, 32, "username").toLowerCase();
  if (!/^[a-z][a-z0-9_-]{2,31}$/.test(h))
    reject("Choose a 3–32 character username starting with a letter.");
  return h;
}
function passwordOf(x: unknown) {
  if (
    typeof x !== "string" ||
    x.length < 12 ||
    new TextEncoder().encode(x).length > 72
  )
    reject("Use a password of at least 12 characters and at most 72 bytes.");
  return x;
}
function cookieValue(req: Request, key: string) {
  return (
    (req.headers.get("cookie") || "")
      .split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(key + "="))
      ?.slice(key.length + 1) || ""
  );
}
function sessionCookies(h: Headers, session: any) {
  for (const [name, value, age] of [
    ["pvf_access", session?.access_token, session?.expires_in || 3600],
    ["pvf_refresh", session?.refresh_token, 2592000],
  ]) {
    h.append(
      "Set-Cookie",
      name +
        "=" +
        (value || "") +
        "; Path=/api/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
        (value ? age : 0),
    );
  }
}
async function authenticate(req: Request, h: Headers) {
  let access = cookieValue(req, "pvf_access");
  if (access) {
    try {
      return await sb("/auth/v1/user", "GET", undefined, anon, access);
    } catch (e) {
      if (e.status >= 500) throw e;
    }
  }
  const refresh = cookieValue(req, "pvf_refresh");
  if (refresh) {
    try {
      const s = await sb(
        "/auth/v1/token?grant_type=refresh_token",
        "POST",
        { refresh_token: refresh },
        anon,
      );
      sessionCookies(h, s);
      return s.user;
    } catch (e) {
      if (e.status >= 500) throw e;
    }
  }
  reject("Log in to continue.", 401);
}
function cleanBrief(d: any) {
  if (!d || !events.includes(d.event)) reject("Choose an event type");
  return {
    event: d.event,
    city: str(d.city, 120, "city"),
    guests: num(d.guests, 100000, "guests", 1),
    date: str(d.date, 120, "dates", false),
    budget: str(d.budget, 200, "budget", false),
    notes: str(d.notes, 2500, "requirements", false),
  };
}
function cleanVenue(d: any, actor: string) {
  if (!d || typeof d !== "object") reject("Expected a venue object");
  const external_id = str(d.external_id, 120, "external ID");
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(external_id))
    reject(
      "Use a stable external ID with letters, numbers, dots, colons, underscores or hyphens",
    );
  function list(x: unknown, n: number) {
    if (x === undefined) return [];
    if (!Array.isArray(x) || x.length > n) reject("Invalid list");
    return x as any[];
  }
  const photos = list(d.photos, 12).map((p) => {
    if (!p || typeof p !== "object") reject("Invalid photo");
    const caption = str(p.caption, 180, "photo caption"),
      credit = str(p.credit, 160, "photo credit", false);
    if (p.path) {
      const path = str(p.path, 160, "photo path");
      if (
        !path.startsWith(actor + "/") ||
        !/^[-a-f0-9]+\/[-a-f0-9]+\.(jpeg|png|webp)$/.test(path)
      )
        reject("Photo belongs to another workspace");
      return { path, caption, credit };
    }
    const source_url = url(p.source_url, true);
    if (
      !["owned", "licensed", "permission", "public-domain"].includes(p.rights)
    )
      reject("Specify photo rights");
    return {
      url: url(p.url, true),
      source_url,
      rights: p.rights,
      caption,
      credit,
    };
  });
  const kinds = list(d.events, 6).map((k) => {
    if (!events.includes(k)) reject("Unknown event type");
    return k;
  });
  return {
    external_id,
    name: str(d.name, 160, "venue name"),
    city: str(d.city, 120, "city"),
    capacity: num(d.capacity, 100000, "capacity", 1),
    website: url(d.website, true),
    description: str(d.description, 1600, "description", false),
    amenities: list(d.amenities, 25).map((s) => str(s, 80, "amenity")),
    events: [...new Set(kinds)],
    photos,
  };
}
function cleanQuote(q: any) {
  if (!q || !["Fixed total", "Estimate", "Minimum spend"].includes(q.basis))
    reject("Choose a pricing basis");
  const total = num(q.total, 1000000000, "total in cents", 1),
    deposit = num(q.deposit, total, "deposit in cents");
  const expiry = new Date(str(q.expiry, 40, "expiration"));
  if (!Number.isFinite(expiry.getTime()) || expiry.getTime() <= Date.now())
    reject("Choose a future expiration");
  return {
    basis: q.basis,
    total,
    deposit,
    expiry: expiry.toISOString(),
    space: str(q.space, 160, "space"),
    date: str(q.date, 160, "date and time"),
    includes: str(q.includes, 1800, "inclusions and fees"),
    terms: str(q.terms, 1800, "cancellation terms"),
  };
}
async function readBody(req: Request, max: number) {
  const reader = req.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      reject("File or request is too large", 413);
    }
    chunks.push(value);
  }
  const data = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    data.set(c, offset);
    offset += c.length;
  }
  return data;
}
async function dispatch(req: Request, h: Headers) {
  const parts = new URL(req.url).pathname.split("/marketplace/");
  const path = parts.length === 2 ? parts[1] : "";
  const method = req.method;
  if (path === "health" && method === "GET") return { ready: true };
  if (path === "directory" && method === "GET") {
    const params = new URL(req.url).searchParams;
    const record = params.get("id");
    const rows = await sb("/rest/v1/rpc/pvf_directory", "POST", {
      record_id: record ? uuid(record) : null,
      page_offset: num(Number(params.get("offset") || 0), 100000, "offset"),
    });
    for (const row of rows) {
      row.profile.photos = await Promise.all(
        row.profile.photos.map(async (p: any) => {
          if (!p.path) return p;
          const signed = await sb(
            "/storage/v1/object/sign/venue-photos/" + p.path,
            "POST",
            { expiresIn: 600 },
          );
          return {
            url: base + "/storage/v1" + signed.signedURL,
            caption: p.caption,
            credit: p.credit,
          };
        }),
      );
    }
    return rows;
  }
  if (path === "listings" && method === "GET") {
    const params = new URL(req.url).searchParams;
    const metro = params.get("metro") || "";
    if (
      metro &&
      ![
        "portland",
        "bay_area",
        "seattle",
        "los_angeles",
        "san_diego",
        "sacramento",
        "new_york",
        "chicago",
        "austin",
        "miami",
        "dallas_fort_worth",
        "denver",
        "nashville",
        "boston",
        "atlanta",
        "phoenix",
        "washington_dc",
        "philadelphia",
        "houston",
        "las_vegas",
        "new_orleans",
        "minneapolis",
        "charlotte",
        "tampa",
        "orlando",
        "san_antonio",
      ].includes(metro)
    )
      reject("Unknown metro");
    const city = str(params.get("city") || "", 80, "city", false);
    const search = str(params.get("q") || "", 80, "search", false);
    return scrubPublic(await sb("/rest/v1/rpc/pvf_public_listings", "POST", {
      metro: metro || null,
      city: city || null,
      search: search || null,
      page_offset: num(Number(params.get("offset") || 0), 100000, "offset"),
      page_limit: num(Number(params.get("limit") || 24), 48, "limit", 1),
    }));
  }
  const listingDetail = path.match(/^listings\/([^/]+)$/);
  if (listingDetail && method === "GET") {
    const row = await sb("/rest/v1/rpc/pvf_public_listing", "POST", {
      listing_id: directoryRecordId(listingDetail[1]),
    });
    if (!row) reject("Listing unavailable", 404);
    if (Array.isArray(row.photos)) {
      row.photos = await Promise.all(
        row.photos.map(async (photo: any) => {
          if (!photo?.path) return photo;
          const signed = await sb(
            "/storage/v1/object/sign/venue-photos/" + photo.path,
            "POST",
            { expiresIn: 600 },
          );
          return {
            url: base + "/storage/v1" + signed.signedURL,
            caption: photo.caption || "",
            credit: photo.credit || "",
          };
        }),
      );
    }
    return scrubPublic(row);
  }
  const listingRequest = path.match(/^listings\/([^/]+)\/request$/);
  const claimRequest = path.match(/^listings\/([^/]+)\/claim$/);
  const partyPost = path === "party-posts";
  const origin = req.headers.get("origin");
  const publicPost =
    method === "POST" && Boolean(listingRequest || claimRequest || partyPost);
  if (
    !publicPost &&
    method !== "GET" &&
    origin &&
    origin !== publicSite &&
    origin !== "https://www.partyvenuefinder.com"
  )
    reject("Origin is not allowed.", 403);
  if (method !== "GET" && method !== "POST") reject("Method not allowed", 405);
  const isUpload = path === "photos" && method === "POST";
  let d: any = {};
  if (method === "POST" && !isUpload) {
    if (
      !req.headers
        .get("content-type")
        ?.toLowerCase()
        .startsWith("application/json")
    )
      reject("Send application/json", 415);
    try {
      d = JSON.parse(new TextDecoder().decode(await readBody(req, 512000)));
    } catch (e) {
      if (e instanceof Problem) throw e;
      reject("Invalid JSON");
    }
    if (!d || typeof d !== "object" || Array.isArray(d))
      reject("Expected a JSON object");
  }
  if (listingRequest && method === "POST") {
    const address = (req.headers.get("x-forwarded-for") || "unknown")
      .split(",")
      .at(-1)!
      .trim();
    await limit("listing-request:" + address, 20, 3600);
    const listing_id = directoryRecordId(listingRequest[1]);
    if (!/^(pdx|sfo|sea|lax|san|sac)-\d{4}$/.test(listing_id))
      reject("Listing unavailable", 404);
    await limit("listing-request:" + listing_id + ":" + address, 5, 3600);
    const kind = str(d.kind, 12, "request");
    if (!["claim", "remove", "report"].includes(kind))
      reject("Choose claim, remove, or report");
    const contact = str(d.contact, 200, "contact");
    if (contact.length < 3) reject("Add a way to reach you");
    const message = str(d.message, 2000, "message");
    return await sb("/rest/v1/rpc/pvf_listing_request", "POST", {
      listing_id,
      kind,
      contact,
      message,
    });
  }
  if (claimRequest && method === "POST") {
    const address = (req.headers.get("x-forwarded-for") || "unknown")
      .split(",")
      .at(-1)!
      .trim();
    await limit("claim:" + address, 20, 3600);
    const listing_id = directoryRecordId(claimRequest[1]);
    if (!/^(pdx|sfo|sea|lax|san|sac)-\d{4}$/.test(listing_id))
      reject("Listing unavailable", 404);
    await limit("claim:" + listing_id + ":" + address, 5, 3600);
    const role = str(d.role, 40, "role");
    if (!claimRoles.includes(role)) reject("Choose a role");
    const email = str(d.email, 200, "email").toLowerCase();
    if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email))
      reject("Use a work email");
    const phone = str(d.phone, 40, "phone");
    if (phone.replace(/\D/g, "").length < 7) reject("Add a phone number");
    return await sb("/rest/v1/rpc/pvf_claim_listing", "POST", {
      listing_id,
      claimant_name: str(d.name, 80, "name"),
      claimant_role: role,
      email,
      phone,
    });
  }
  if (partyPost && method === "POST") {
    const address = (req.headers.get("x-forwarded-for") || "unknown")
      .split(",")
      .at(-1)!
      .trim();
    await limit("party:" + address, 10, 3600);
    const occasion = str(d.occasion, 80, "occasion");
    const event_type = partyOccasions[occasion];
    if (!event_type) reject("Choose an occasion");
    const email = str(d.email, 200, "email").toLowerCase();
    if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email))
      reject("Add an email address");
    await limit("party-email:" + (await hash(email)), 8, 3600);
    const source_path = str(d.source_path, 200, "page", false);
    if (source_path && !/^\/[A-Za-z0-9_./-]+$/.test(source_path))
      reject("Check the page");
    let listing_id = "";
    if (d.listing_id) {
      listing_id = str(d.listing_id, 12, "listing");
      if (!/^(pdx|sfo|sea|lax|san|sac)-\d{4}$/.test(listing_id))
        reject("Listing unavailable", 404);
    }
    return await sb("/rest/v1/rpc/pvf_party_post", "POST", {
      occasion,
      event_type,
      city: str(d.city, 120, "city"),
      event_date: str(d.date, 120, "date", false),
      guests: num(d.guests, 100000, "guests", 1),
      budget: str(d.budget, 200, "budget", false),
      email,
      source_path,
      listing_id,
    });
  }
  if (["signup", "login", "recover"].includes(path) && method === "POST") {
    const handle = handleOf(d.handle);
    const address = (req.headers.get("x-forwarded-for") || "unknown")
      .split(",")
      .at(-1)!
      .trim();
    await limit(
      "ip:" + path + ":" + address,
      path === "signup" ? 40 : 150,
      3600,
    );
    await limit("handle:" + path + ":" + handle, 12, 900);
    const pw = passwordOf(d.password);
    if (path === "signup") {
      if (await gate("lookup", { handle })) reject("Username unavailable", 409);
      const alias = crypto.randomUUID() + "@account.partyvenuefinder.com";
      // The identifier is generated by the application. The account claims no real email address.
      const user = await sb("/auth/v1/admin/users", "POST", {
        email: alias,
        password: pw,
        email_confirm: true,
      });
      const recovery = token("pvfr_");
      try {
        await gate("register", {
          id: user.id,
          handle,
          digest: await hash(recovery),
        });
      } catch (e) {
        await sb("/auth/v1/admin/users/" + user.id, "DELETE");
        throw e;
      }
      const s = await sb(
        "/auth/v1/token?grant_type=password",
        "POST",
        { email: alias, password: pw },
        anon,
      );
      sessionCookies(h, s);
      return { handle, recovery };
    }
    if (path === "recover") {
      const old = await hash(str(d.recovery, 100, "recovery code")),
        recovery = token("pvfr_"),
        next = await hash(recovery);
      const id = await gate("recover", { handle, digest: old, next });
      if (!id) reject("Username or recovery code is incorrect.", 401);
      try {
        await sb("/auth/v1/admin/users/" + id, "PUT", { password: pw });
      } catch (e) {
        await gate("recover", { handle, digest: next, next: old });
        throw e;
      }
      sessionCookies(h, null);
      return { handle, recovery };
    }
    const id = await gate("lookup", { handle });
    if (!id) reject("Username or password is incorrect.", 401);
    const user = await sb("/auth/v1/admin/users/" + id);
    let session;
    try {
      session = await sb(
        "/auth/v1/token?grant_type=password",
        "POST",
        { email: user.email, password: pw },
        anon,
      );
    } catch (e) {
      if (e.status === 400) reject("Username or password is incorrect.", 401);
      throw e;
    }
    sessionCookies(h, session);
    return { handle };
  }
  if (path === "logout" && method === "POST") {
    const access = cookieValue(req, "pvf_access"),
      refresh = cookieValue(req, "pvf_refresh");
    let current = access;
    if (!current && refresh) {
      try {
        current = (
          await sb(
            "/auth/v1/token?grant_type=refresh_token",
            "POST",
            { refresh_token: refresh },
            anon,
          )
        ).access_token;
      } catch {
        /* Already expired */
      }
    }
    sessionCookies(h, null);
    if (current) {
      const res = await fetch(base + "/auth/v1/logout?scope=local", {
        method: "POST",
        headers: { apikey: anon, Authorization: "Bearer " + current },
      });
      if (res.status >= 500) reject("Session service unavailable", 503);
    }
    return { ok: true };
  }
  const bearer = req.headers.get("authorization") || "";
  const importer =
    path === "venues/import" && bearer.startsWith("Bearer pvfi_");
  let actor: string;
  if (importer) {
    actor = await gate("key-owner", { digest: await hash(bearer.slice(7)) });
    if (!actor) reject("Import key is expired or invalid.", 401);
  } else actor = (await authenticate(req, h)).id;
  if (path === "session" && method === "GET") return { authenticated: true };
  if (path === "home" && method === "GET") return await work(actor, "home");
  if (path === "thread" && method === "GET")
    return await work(actor, "thread", {
      id: uuid(new URL(req.url).searchParams.get("id")),
    });
  if (method !== "POST") reject("Screen unavailable", 404);
  if (path === "venues/import" || path === "venue-save") {
    await limit("import:" + actor, 180, 3600);
    if (!Array.isArray(d.venues) || !d.venues.length || d.venues.length > 25)
      reject("Supply between 1 and 25 venues");
    const venues = d.venues.map((x: any) => cleanVenue(x, actor));
    if (new Set(venues.map((v: any) => v.external_id)).size !== venues.length)
      reject("Duplicate external IDs in batch");
    const rows = await work(
      actor,
      path === "venue-save" ? "venue-save" : "import",
      { venues },
    );
    return { venues: rows };
  }
  if (isUpload) {
    await limit("upload:" + actor, 24, 3600);
    const bytes = await readBody(req, 3145728);
    let ext = "",
      type = "";
    if (
      bytes.length > 12 &&
      bytes[0] === 255 &&
      bytes[1] === 216 &&
      bytes[2] === 255
    ) {
      ext = "jpeg";
      type = "image/jpeg";
    }
    if (bytes.length > 24 && hex(bytes.slice(0, 8)) === "89504e470d0a1a0a") {
      ext = "png";
      type = "image/png";
    }
    if (
      bytes.length > 16 &&
      new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" &&
      new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP"
    ) {
      ext = "webp";
      type = "image/webp";
    }
    if (!ext) reject("Upload a JPEG, PNG or WebP photo");
    const key = actor + "/" + crypto.randomUUID() + "." + ext;
    const r = await fetch(base + "/storage/v1/object/venue-photos/" + key, {
      method: "POST",
      headers: {
        apikey: secret,
        Authorization: "Bearer " + secret,
        "Content-Type": type,
      },
      body: bytes,
    });
    if (!r.ok) reject("Photo could not be uploaded", 503);
    return { path: key };
  }
  if (path === "photos/remove") {
    const key = str(d.path, 160, "photo");
    if (!key.startsWith(actor + "/") ||
        !/^[-a-f0-9]+\/[-a-f0-9]+\.(jpeg|png|webp)$/.test(key))
      reject("Photo unavailable", 403);
    const home = await work(actor, "home");
    if (home.venues.some((venue: any) =>
      venue.profile.photos.some((photo: any) => photo.path === key)))
      reject("Remove this photo from each saved venue first.", 409);
    await sb("/storage/v1/object/venue-photos", "DELETE", { prefixes: [key] });
    return { removed: true };
  }
  if (path === "photo-link") {
    const key = str(d.path, 160, "photo");
    if (!/^[-a-f0-9]+\/[-a-f0-9]+\.(jpeg|png|webp)$/.test(key))
      reject("Invalid photo");
    if (!key.startsWith(actor + "/")) {
      const home = await work(actor, "home");
      if (
        !home.review.some((v: any) =>
          v.profile.photos.some((p: any) => p.path === key),
        )
      )
        reject("Photo unavailable", 403);
    }
    const signed = await sb(
      "/storage/v1/object/sign/venue-photos/" + key,
      "POST",
      { expiresIn: 600 },
    );
    return { url: base + "/storage/v1" + signed.signedURL };
  }
  if (path === "keys/new") {
    const key = token("pvfi_");
    await work(actor, "new-key", { digest: await hash(key) });
    return { key };
  }
  if (path === "keys/revoke")
    return work(actor, "revoke-key", { id: uuid(d.id) });
  if (path === "brief-save")
    return work(actor, path, {
      id: uuid(d.id),
      details: cleanBrief(d.details),
    });
  if (path === "offer")
    return work(actor, path, {
      venue_id: uuid(d.venue_id),
      brief_id: uuid(d.brief_id),
      quote: cleanQuote(d.quote),
    });
  if (path === "message")
    return work(actor, path, {
      id: uuid(d.id),
      body: str(d.body, 3000, "message"),
    });
  if (path === "confirm")
    return work(actor, path, {
      id: uuid(d.id),
      reference: str(d.reference, 120, "booking reference"),
    });
  if (path === "venue-review")
    return work(actor, path, {
      id: uuid(d.id),
      decision: str(d.decision, 12, "decision"),
    });
  if (["publish", "close", "select", "release", "venue-submit"].includes(path))
    return work(actor, path, { id: uuid(d.id) });
  reject("Unknown endpoint", 404);
}
Deno.serve(async (req: Request) => {
  const h = new Headers(headers());
  try {
    const result = await dispatch(req, h);
    return new Response(JSON.stringify(result ?? null), { headers: h });
  } catch (e) {
    const safe = e instanceof Problem;
    return new Response(
      JSON.stringify({
        error: safe ? e.message : "Service unavailable. Try again.",
      }),
      { headers: h, status: safe ? e.status : 503 },
    );
  }
});
