import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
html, body { margin: 0; width: 1200px; height: 630px; background: #124632; color: #f4f7f2; font-family: Inter, Arial, sans-serif; }
.wrap { box-sizing: border-box; height: 630px; padding: 78px 84px; display: flex; flex-direction: column; justify-content: center; }
.mark { width: 88px; height: 88px; border-radius: 22px; background: #d8f897; margin-bottom: 32px; }
h1 { margin: 0; font-size: 78px; line-height: 0.95; letter-spacing: -2px; font-weight: 720; }
p { margin: 28px 0 0; color: #d8f897; font-size: 32px; }
</style>
</head>
<body>
<div class="wrap"><div class="mark"></div><h1>Party Venue Finder</h1><p>Post your party once.</p></div>
</body>
</html>
`;
const file = path.join(os.tmpdir(), "pvf-og-default.html");
fs.writeFileSync(file, html);
const out = path.join(root, "public/og-default.png");
const result = spawnSync(
  "google-chrome",
  [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--force-device-scale-factor=1",
    "--window-size=1200,630",
    `--screenshot=${out}`,
    file,
  ],
  { stdio: "inherit" },
);
if (result.status !== 0) process.exit(result.status || 1);
console.log(`Wrote ${out}`);
