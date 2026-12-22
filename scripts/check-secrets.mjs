// Fails if a credential-looking string appears in tracked repo files or in build output.
// Run after the build: node scripts/check-secrets.mjs
// Public client keys (PostHog phc_..., Supabase anon JWT) are allowed on purpose.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const SELF = "scripts/check-secrets.mjs";

const PATTERNS = [
  ["Google API key", /AIza[0-9A-Za-z_-]{35}/g],
  ["Mapbox access token", /\b(?:pk|sk)\.eyJ[A-Za-z0-9._-]{20,}/g],
  ["Google OAuth client secret", /GOCSPX-[0-9A-Za-z_-]{20,}/g],
  ["AWS access key id", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g],
  ["GitHub token", /\b(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{30,}\b/g],
  ["GitHub fine-grained token", /\bgithub_pat_[0-9A-Za-z_]{40,}\b/g],
  ["Slack token", /\bxox[abprs]-[0-9A-Za-z-]{10,}/g],
  ["Stripe secret or restricted key", /\b[sr]k_(?:live|test)_[0-9A-Za-z]{16,}\b/g],
  ["OpenAI-style secret key", /\bsk-(?:proj-|ant-)?[0-9A-Za-z_-]{32,}/g],
  ["Supabase secret key", /\bsb_secret_[0-9A-Za-z_-]{20,}/g],
  ["Vercel token", /\bvercel_[a-z]+_[0-9A-Za-z]{20,}/g],
  ["Private key block", /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/g],
  ["Postgres URL with password", /postgres(?:ql)?:\/\/[^\s:@/]+:[^\s@/]{6,}@[^\s/]+/g],
];

function jwtFindings(text) {
  const out = [];
  for (const m of text.matchAll(/\beyJ[0-9A-Za-z_-]{10,}\.eyJ[0-9A-Za-z_-]{10,}\.[0-9A-Za-z_-]{10,}/g)) {
    try {
      const payload = JSON.parse(Buffer.from(m[0].split(".")[1], "base64url").toString("utf8"));
      if (payload.role === "service_role") out.push(["Supabase service_role JWT", m[0]]);
    } catch {
      // not a JWT
    }
  }
  return out;
}

function trackedFiles() {
  try {
    return execFileSync("git", ["ls-files", "-z"], { cwd: root, maxBuffer: 1 << 28 })
      .toString("utf8")
      .split("\0")
      .filter(Boolean);
  } catch {
    return [];
  }
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(path.relative(root, full));
  }
  return out;
}

const files = [...new Set([...trackedFiles(), ...walk(path.join(root, "public"))])].filter(
  (file) => file !== SELF && fs.existsSync(path.join(root, file)),
);

const BINARY = /\.(png|jpe?g|gif|webp|ico|woff2?|pdf|zip|gz)$/i;
const findings = [];
let scanned = 0;
for (const file of files) {
  if (BINARY.test(file)) continue;
  let text;
  try {
    text = fs.readFileSync(path.join(root, file), "utf8");
  } catch {
    continue;
  }
  scanned += 1;
  for (const [name, re] of PATTERNS) {
    re.lastIndex = 0;
    const m = re.exec(text);
    if (m) findings.push({ file, name, hint: m[0].slice(0, 6) });
  }
  for (const [name, value] of jwtFindings(text)) findings.push({ file, name, hint: value.slice(0, 6) });
}

if (findings.length) {
  console.error(`check-secrets: ${findings.length} possible credential(s) found (values hidden):`);
  for (const f of findings) console.error(`  ${f.file}: ${f.name} (starts ${f.hint}...)`);
  process.exit(1);
}
console.log(`check-secrets: ok, ${scanned} files scanned, no credential patterns found`);
