const FREE_EMAIL = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "ymail.com",
  "yahoo.co.uk",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "gmx.com",
  "mail.com",
  "zoho.com",
  "hey.com",
  "fastmail.com",
  "comcast.net",
  "sbcglobal.net",
  "att.net",
  "verizon.net",
]);

export function emailDomainMatchesSite(email, website) {
  if (!email || !website || !String(email).includes("@")) return false;
  const domain = String(email).split("@")[1].toLowerCase().replace(/^www\./, "");
  if (!domain || FREE_EMAIL.has(domain)) return false;
  let host = "";
  try {
    host = new URL(website).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return false;
  }
  if (!host) return false;
  return host === domain || host.endsWith(`.${domain}`) || domain.endsWith(`.${host}`);
}
