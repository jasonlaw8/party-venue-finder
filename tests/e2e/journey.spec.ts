import { dateIn, describePages, expect, newPerson, open, runJobs, signIn, test, unique, waitForEmail } from "./helpers";

/**
 * The whole product in one story, using the demo venues from supabase/seed.sql:
 * an organizer posts an event, a venue sends an offer, the organizer picks it,
 * the venue confirms, and both end up with the same booking reference.
 */
const VENUE = "Cedar & Salt Kitchen";
const VENUE_EMAIL = "cedar@example.com";
const ADMIN_EMAIL = "admin@example.com";

test("an organizer posts an event, a venue makes an offer, and the booking is confirmed", async ({ page, browser }, testInfo) => {
  test.setTimeout(240_000);
  const started = new Date();
  const occasion = unique("Team dinner");
  const organizerEmail = `organizer-${testInfo.project.name}-${Date.now()}@example.com`;

  const organizer = page;
  const venue = await newPerson(browser, page);
  const admin = await newPerson(browser, page);

  try {
    // --- The organizer signs in and posts the event -------------------------
    await signIn(organizer, organizerEmail, "/request/new");
    await expect(organizer.getByRole("heading", { level: 1, name: "Find my venue" })).toBeVisible();

    await organizer.getByText("A group meal", { exact: true }).click();
    await organizer.locator("#occasion").fill(occasion);
    await organizer.locator("#place_id").selectOption({ label: "Beaverton" });
    await organizer.getByRole("button", { name: "Continue", exact: true }).click();

    await organizer.locator("#guests").fill("14");
    await organizer.locator("#date-0").fill(dateIn(30));
    await organizer.locator("#time-0").fill("18:00");
    await organizer.getByRole("button", { name: "Continue", exact: true }).click();

    await organizer.locator("#budget_amount").fill("60");
    await organizer.getByRole("button", { name: "Continue", exact: true }).click();

    await organizer.locator("#notes").fill("A relaxed dinner for the whole team.");
    await organizer.getByRole("button", { name: "Continue", exact: true }).click();

    await organizer.getByRole("button", { name: "Publish my request" }).click();
    await organizer.waitForURL(/\/requests\/[0-9a-f-]{36}\?published=1/);
    await expect(organizer.getByText("Your request is live")).toBeVisible();
    await expect(organizer.getByRole("heading", { level: 1, name: occasion })).toBeVisible();
    const requestPath = new URL(organizer.url()).pathname;

    // Matching and email run in the background; run them now rather than wait.
    await runJobs(organizer);
    await waitForEmail(organizerEmail, /Your request is live/, started);
    await waitForEmail(VENUE_EMAIL, new RegExp(`New event request: ${occasion}`), started);

    // --- The venue opens the request and sends an offer ---------------------
    await signIn(venue, VENUE_EMAIL, "/venue");
    await venue.getByRole("link", { name: VENUE, exact: true }).click();
    await venue.waitForURL(/\/venue\/[0-9a-f-]{36}$/);
    const venueBase = new URL(venue.url()).pathname;
    await venue.getByRole("link", { name: occasion, exact: true }).click();
    await venue.waitForURL(/\/opportunities\/[0-9a-f-]{36}/);
    await venue.waitForLoadState("networkidle").catch(() => undefined);

    // The organizer's contact details stay private until they choose a venue.
    await expect(venue.getByText(organizerEmail)).toHaveCount(0);

    await venue.locator("#oc-item-0-label").fill("Family-style dinner");
    await venue.locator("#oc-item-0-amount").fill("55");
    await venue.locator("#oc-fbmin").fill("");
    await venue.locator("#oc-ppmin").fill("");
    const preview = venue.locator("aside").filter({ hasText: "What the organizer will see" });
    await expect(preview.getByText("$770", { exact: true }).first()).toBeVisible(); // 14 guests x $55
    await expect(preview.getByText("Before you can send")).toHaveCount(0);
    await venue.getByRole("button", { name: "Send offer", exact: true }).click();
    await venue.waitForURL(/sent=new/);
    await expect(venue.getByText("Offer sent", { exact: true }).first()).toBeVisible();

    await runJobs(organizer);
    await waitForEmail(organizerEmail, new RegExp(`New offer from ${VENUE.replace("&", ".+")}`), started);

    // --- The organizer compares and chooses the offer -----------------------
    await open(organizer, requestPath);
    await organizer.getByRole("link", { name: `View offer from ${VENUE}` }).first().click();
    await organizer.waitForURL(/\/offers\/[0-9a-f-]{36}/);
    await organizer.waitForLoadState("networkidle").catch(() => undefined);
    await expect(organizer.getByText("$770").first()).toBeVisible();
    await organizer.locator("#contact_name").fill("Jordan Organizer");
    await organizer.getByLabel("I accept this offer's price, terms and cancellation policy").check();
    await organizer.getByRole("button", { name: `Choose ${VENUE}` }).click();
    await expect(organizer.getByRole("heading", { name: `Waiting for ${VENUE} to confirm` })).toBeVisible();

    await runJobs(organizer);
    await waitForEmail(VENUE_EMAIL, new RegExp(`You were selected: ${occasion}`), started);

    // --- The venue confirms the booking --------------------------------------
    await open(venue, `${venueBase}/bookings`);
    // The venue may have other bookings on this page; find the one for this organizer.
    const selection = venue
      .locator("div", { has: venue.getByRole("heading", { name: /The organizer chose your offer/ }) })
      .filter({ hasText: organizerEmail })
      .last();
    await expect(selection.getByText("Jordan Organizer")).toBeVisible();
    await selection.getByRole("button", { name: "Confirm this booking" }).click();
    await expect(selection).toHaveCount(0);

    // --- Both sides see the same booking reference --------------------------
    await open(organizer, requestPath);
    await expect(organizer.getByText("Booking reference")).toBeVisible();
    const reference = (await organizer.getByText("Booking reference").locator("xpath=following-sibling::p[1]").innerText()).trim();
    expect(reference).toMatch(/^[A-Z0-9-]{6,}$/);
    await open(venue, `${venueBase}/bookings`);
    await expect(venue.getByText(reference).first()).toBeVisible();

    await runJobs(organizer);
    await waitForEmail(organizerEmail, new RegExp(`Booked: ${occasion}.*${reference}`), started);

    // --- An ordinary user can't see the admin tools; an admin can -----------
    await organizer.goto("/admin");
    await expect(organizer.getByRole("heading", { level: 1, name: "We couldn't find that page" })).toBeVisible();

    await signIn(admin, ADMIN_EMAIL, "/admin");
    await expect(admin.getByRole("heading", { name: "Health" })).toBeVisible();
    await open(admin, "/admin/requests");
    await expect(admin.getByText(occasion).first()).toBeVisible();
  } catch (error) {
    await describePages({ organizer, venue, admin });
    throw error;
  } finally {
    await venue.context().close();
    await admin.context().close();
  }
});
