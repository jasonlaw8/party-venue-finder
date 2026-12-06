import fs from "node:fs";
import path from "node:path";

const COMPETITOR_HOST =
  /(?:eventective|honeybook|partyslate|peerspace|tagvenue|yelp|tripadvisor|theknot|weddingwire|giggster|splacer)\.com/i;
const EVENTICTIVE = /eventective/i;

export function publicCopyViolation(text) {
  if (EVENTICTIVE.test(text)) return "eventective";
  const host = text.match(COMPETITOR_HOST);
  return host ? host[0] : "";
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
