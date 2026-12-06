/** Formatting helpers shared by pages, emails and tests. */

export function money(cents: number | null | undefined, options: { whole?: boolean } = {}): string {
  if (cents === null || cents === undefined) return "—";
  const whole = options.whole ?? cents % 100 === 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100);
}

/** "$1,200" -> 120000. Returns null when the text is not an amount. */
export function parseMoney(text: string | null | undefined): number | null {
  if (text === null || text === undefined) return null;
  const cleaned = String(text).replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

export function headcount(min: number, max: number): string {
  return min === max ? `${max} guests` : `${min}–${max} guests`;
}

/** A calendar date such as "2027-01-15" -> "Fri, Jan 15, 2027". No time zone maths. */
export function localDate(isoDate: string, options: { weekday?: boolean; year?: boolean } = {}): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    weekday: options.weekday === false ? undefined : "short",
    month: "short",
    day: "numeric",
    year: options.year === false ? undefined : "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** "18:30" -> "6:30 PM" */
export function localTime(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** An instant shown in the event's own time zone: "Fri, Jan 15, 2027, 6:30 PM PST". */
export function instant(iso: string | null | undefined, timeZone = "America/Los_Angeles", options: { zone?: boolean } = {}): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: options.zone === false ? undefined : "short",
  }).format(new Date(iso));
}

export function shortInstant(iso: string | null | undefined, timeZone = "America/Los_Angeles"): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

/** "in 5 hours", "2 days ago" */
export function relative(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return "";
  const diff = new Date(iso).getTime() - now.getTime();
  const abs = Math.abs(diff);
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [86400000, "day"],
    [3600000, "hour"],
    [60000, "minute"],
  ];
  const formatter = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });
  for (const [size, unit] of units) {
    if (abs >= size) return formatter.format(Math.round(diff / size), unit);
  }
  return "just now";
}

export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Today's date in a time zone, as YYYY-MM-DD. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * The current time in milliseconds, for server-rendered pages. A server
 * component renders once per request, so reading the clock there is safe.
 */
export function serverNow(): number {
  return Date.now();
}
