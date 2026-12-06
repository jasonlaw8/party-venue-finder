import fs from "node:fs";
import path from "node:path";

// Plain text, not only links. "diamondknot.com" is a venue site and must not match.
const COMPETITOR_NAME =
  /\b(?:eventective|honeybook|partyslate|peerspace|tagvenue|yelp|tripadvisor|the\s*knot|theknot|weddingwire|giggster|splacer)\b/i;

export function publicCopyViolation(text) {
  const name = String(text || "").match(COMPETITOR_NAME);
  return name ? name[0].toLowerCase().replace(/\s+/g, "") : "";
}

export function mentionsUnclaimed(text) {
  return /unclaimed/i.test(String(text || ""));
}

function walk(dir, acc) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (/\.(html|json|txt)$/.test(entry.name)) acc.push(full);
  }
}

export function assertPublicFilesClean(publicDir) {
  const files = [];
  walk(publicDir, files);
  const failures = [];
  for (const file of files) {
    const violation = publicCopyViolation(fs.readFileSync(file, "utf8"));
    if (violation) failures.push(`${path.relative(publicDir, file)}: ${violation}`);
    if (failures.length >= 12) break;
  }
  if (failures.length) {
    throw new Error("Public pages mention a competitor:\n" + failures.join("\n"));
  }
}
