#!/usr/bin/env node
// Writes .env.local for local development from the running Supabase stack.
// Usage: npm run db:start && npm run setup:env
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const force = process.argv.includes("--force");
if (existsSync(".env.local") && !force) {
  console.log(".env.local already exists. Run `npm run setup:env -- --force` to replace it.");
  process.exit(0);
}

let output;
try {
  output = execFileSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
} catch {
  console.error("Could not read the local Supabase status. Start it first with: npm run db:start");
  process.exit(1);
}

const status = {};
for (const line of output.split("\n")) {
  const match = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
  if (match) status[match[1].toUpperCase()] = match[2].replace(/^"(.*)"$/, "$1");
}
const pick = (...names) => names.map((name) => status[name]).find(Boolean);
const apiUrl = pick("API_URL", "SUPABASE_URL");
const key = pick("PUBLISHABLE_KEY", "ANON_KEY");
if (!apiUrl || !key) {
  console.error(`The Supabase status did not include an API URL and key. It listed: ${Object.keys(status).join(", ") || "nothing"}`);
  process.exit(1);
}

const env = readFileSync(".env.example", "utf8")
  .replace(/^NEXT_PUBLIC_SUPABASE_URL=.*$/m, `NEXT_PUBLIC_SUPABASE_URL=${apiUrl}`)
  .replace(/^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=.*$/m, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${key}`);
writeFileSync(".env.local", env);
console.log("Wrote .env.local for the local Supabase stack.");
