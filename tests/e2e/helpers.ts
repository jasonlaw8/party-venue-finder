import { expect, test as base, type Browser, type Page } from "@playwright/test";

/** Mailpit is the local inbox that the Supabase CLI runs (http://127.0.0.1:54324). */
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
export const CRON_SECRET = process.env.CRON_SECRET ?? "local-dev-cron-secret";

type MailSummary = { ID: string; Subject: string; Created: string; To: { Address: string }[] };

async function inbox(address: string): Promise<MailSummary[]> {
  const response = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}&limit=50`);
  if (!response.ok) throw new Error(`Mailpit search failed: ${response.status}`);
  const body = (await response.json()) as { messages?: MailSummary[] };
  return body.messages ?? [];
}

/** Waits for an email to `address` whose subject matches, sent after `since`. */
export async function waitForEmail(address: string, subject: RegExp, since: Date, timeoutMs = 30_000): Promise<MailSummary> {
  const deadline = Date.now() + timeoutMs;
  let seen: string[] = [];
  while (Date.now() < deadline) {
    const messages = await inbox(address);
    seen = messages.map((m) => m.Subject);
    const match = messages.find((m) => subject.test(m.Subject) && new Date(m.Created).getTime() >= since.getTime() - 2000);
    if (match) return match;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No email to ${address} matching ${subject} arrived. Subjects seen: ${JSON.stringify(seen)}`);
}

/**
 * Opens a page and waits until it has finished loading its scripts, so typing
 * into a form can't race with the page becoming interactive.
 */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
}

/** Signs in the way a person does: ask for a code, read it from the inbox, type it in. */
export async function signIn(page: Page, email: string, next: string): Promise<void> {
  const since = new Date();
  await open(page, `/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByLabel("6-digit code")).toBeVisible();
  const mail = await waitForEmail(email, /sign-in code: \d{6}/, since);
  const code = mail.Subject.match(/(\d{6})/)![1];
  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.waitForURL((url) => url.pathname === next.split("?")[0].split("#")[0], { timeout: 30_000 });
}

/** Runs the background jobs now (matching and email) instead of waiting for the schedule. */
export async function runJobs(page: Page): Promise<void> {
  const response = await page.request.get("/api/jobs/tick", { headers: { Authorization: `Bearer ${CRON_SECRET}` } });
  expect(response.status(), await response.text()).toBe(200);
}

/** A date `days` from today as YYYY-MM-DD. */
export function dateIn(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export function unique(prefix: string): string {
  return `${prefix} ${Math.random().toString(36).slice(2, 8)}`;
}

/** A second (or third) person: a separate browser window with its own sign-in. */
export async function newPerson(browser: Browser, like: Page): Promise<Page> {
  const viewport = like.viewportSize();
  const context = await browser.newContext({
    baseURL: new URL(like.url() === "about:blank" ? (process.env.E2E_BASE_URL ?? `http://127.0.0.1:${process.env.PORT ?? 3000}`) : like.url()).origin,
    viewport: viewport ?? undefined,
    isMobile: (viewport?.width ?? 1280) < 600,
    hasTouch: (viewport?.width ?? 1280) < 600,
  });
  return context.newPage();
}

/** Prints where each browser window was and what it showed. */
export async function describePages(pages: Record<string, Page>): Promise<void> {
  for (const [who, page] of Object.entries(pages)) {
    const text = await page
      .locator("body")
      .innerText({ timeout: 2000 })
      .catch(() => "(could not read the page)");
    console.log(`\n--- ${who} was at ${page.url()}\n${text.slice(0, 2500)}\n---`);
  }
}

/**
 * On failure, print where the browser was and what it showed. CI has no
 * screenshots to look at, so this is what makes a failure readable.
 */
export const test = base.extend<{ diagnostics: void }>({
  diagnostics: [
    async ({ page }, use, testInfo) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(`console error: ${message.text()}`);
      });
      await use();
      if (testInfo.status !== testInfo.expectedStatus) {
        const text = await page
          .locator("body")
          .innerText({ timeout: 2000 })
          .catch(() => "(could not read the page)");
        console.log(`\n--- ${testInfo.title} failed at ${page.url()}\n${text.slice(0, 3000)}\n${problems.slice(-10).join("\n")}\n---`);
      }
    },
    { auto: true },
  ],
});

export { expect };
