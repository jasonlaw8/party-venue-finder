import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Sitemap lastmod dates use the America/Los_Angeles calendar day of a content change.
// lastmod moves only when a URL is new or its meaningful content hash changed.
export const LASTMOD_TIME_ZONE = "America/Los_Angeles";
export const LASTMOD_REVISION = "2026-12-30";

export function pacificCalendarDate(instant = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: LASTMOD_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const value = (type) => parts.find((part) => part.type === type)?.value || "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function meaningfulPageContent(html) {
  const source = String(html || "");
  const title = source.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "";
  const description = source.match(/<meta name="description" content="([^"]*)"/i)?.[1] || "";
  const canonical = source.match(/<link rel="canonical" href="([^"]*)"/i)?.[1] || "";
  const robots = source.match(/<meta name="robots" content="([^"]*)"/i)?.[1] || "";
  const jsonLd = [...source.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1])
    .join("\n");
  let main = source.match(/<main id="main">([\s\S]*?)<\/main>/i)?.[1] || source;
  main = main
    .replace(/<header class="mast">[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ");
  return [title, description, canonical, robots, jsonLd, main]
    .join("\n")
    .replace(/\s+/g, " ")
    .trim();
}

export function pageContentHash(html) {
  return crypto.createHash("sha256").update(meaningfulPageContent(html)).digest("hex");
}

export function publicFileForPath(publicDir, urlPath) {
  if (urlPath === "/") return path.join(publicDir, "index.html");
  const trimmed = urlPath.replace(/\/$/, "");
  const candidates = [
    path.join(publicDir, trimmed, "index.html"),
    path.join(publicDir, `${trimmed}.html`),
    path.join(publicDir, trimmed),
  ];
  return candidates.find((file) => fs.existsSync(file) && fs.statSync(file).isFile()) || "";
}

export function loadLastmodState(file) {
  if (!fs.existsSync(file)) return { revision: LASTMOD_REVISION, pages: {} };
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  return {
    revision: parsed.revision || LASTMOD_REVISION,
    pages: parsed.pages || {},
  };
}

export function serializeLastmodState(state) {
  return `${JSON.stringify({ revision: state.revision, pages: state.pages }, null, 2)}\n`;
}

export function lastmodForHash(urlPath, hash, state) {
  const stored = state.pages[urlPath];
  if (stored && stored.hash === hash && stored.date) return stored.date;
  return state.revision || LASTMOD_REVISION;
}

export function collectPageHashes(publicDir, urlPaths) {
  const hashes = new Map();
  for (const urlPath of urlPaths) {
    const file = publicFileForPath(publicDir, urlPath);
    if (!file) throw new Error(`Missing public file for ${urlPath}`);
    hashes.set(urlPath, pageContentHash(fs.readFileSync(file, "utf8")));
  }
  return hashes;
}

export function collectExistingPageHashes(publicDir, urlPaths) {
  const hashes = new Map();
  for (const urlPath of urlPaths) {
    const file = publicFileForPath(publicDir, urlPath);
    if (!file) continue;
    hashes.set(urlPath, pageContentHash(fs.readFileSync(file, "utf8")));
  }
  return hashes;
}

export function refreshLastmodState(state, hashes, date = pacificCalendarDate()) {
  const pages = {};
  let changed = false;
  const seen = new Set();
  for (const urlPath of Object.keys(state.pages || {})) {
    const stored = state.pages[urlPath];
    const hash = hashes.get(urlPath);
    seen.add(urlPath);
    if (!hash) {
      pages[urlPath] = stored;
      continue;
    }
    if (stored?.hash === hash && stored.date) {
      pages[urlPath] = { hash, date: stored.date };
      continue;
    }
    pages[urlPath] = { hash, date };
    changed = true;
  }
  for (const [urlPath, hash] of hashes) {
    if (seen.has(urlPath)) continue;
    pages[urlPath] = { hash, date };
    changed = true;
  }
  return {
    revision: changed ? date : state.revision || LASTMOD_REVISION,
    pages,
    changed,
  };
}

export function pathFromLoc(loc) {
  try {
    const parsed = new URL(loc);
    return parsed.pathname === "" ? "/" : parsed.pathname;
  } catch {
    return loc;
  }
}

export function applyStoredLastmods({ publicDir, staticEntries, metroEntries, state }) {
  const apply = (entry) => {
    const urlPath = pathFromLoc(entry.loc);
    const file = publicFileForPath(publicDir, urlPath);
    if (!file) return entry;
    const hash = pageContentHash(fs.readFileSync(file, "utf8"));
    return { ...entry, lastmod: lastmodForHash(urlPath, hash, state) };
  };
  const nextStatic = staticEntries.map(apply);
  const nextMetro = new Map();
  for (const [metro, entries] of metroEntries) nextMetro.set(metro, entries.map(apply));
  return { staticEntries: nextStatic, metroEntries: nextMetro };
}
