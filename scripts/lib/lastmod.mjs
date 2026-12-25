import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Committed revision date used only when a URL is new or its meaningful content hash changed.
// Do not derive this from the build clock.
export const LASTMOD_REVISION = "2026-12-25";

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
