import { expect, test } from "./helpers";

test.describe("public site", () => {
  test("the home page says what the product does and where to start", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Post your party, group dinner, or company outing once");
    await expect(page.getByText("Restaurants and venues send you offers").first()).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: "Find my venue" }).first()).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: "Get event requests" }).first()).toBeVisible();

    // Nothing should make a phone scroll sideways.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("the main public pages load", async ({ page }) => {
    for (const path of ["/how-it-works", "/venues", "/portland", "/support", "/privacy", "/terms", "/sign-in"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
    await page.goto("/this-page-does-not-exist");
    await expect(page.getByRole("heading", { level: 1, name: "We couldn't find that page" })).toBeVisible();
  });

  test("private pages ask visitors to sign in, and protected endpoints refuse strangers", async ({ page }) => {
    await page.goto("/requests");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Frequests/);
    await page.goto("/venue");
    await expect(page).toHaveURL(/\/sign-in/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/sign-in/);

    expect((await page.request.get("/api/jobs/tick")).status()).toBe(401);
    expect((await page.request.get("/api/jobs/tick", { headers: { Authorization: "Bearer wrong" } })).status()).toBe(401);
    expect((await page.request.post("/api/webhooks/stripe", { data: "{}" })).status()).toBeGreaterThanOrEqual(400);
    expect((await page.request.post("/api/webhooks/email", { data: "{}" })).status()).toBeGreaterThanOrEqual(400);

    const health = await page.request.get("/api/health");
    expect(health.status()).toBe(200);
    expect(await health.json()).toMatchObject({ ok: true, database: "up" });
  });
});
