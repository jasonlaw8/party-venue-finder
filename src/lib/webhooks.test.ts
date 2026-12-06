import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { bearerMatches, billingUpdateFromStripe, suppressionsFromEmailEvent, verifyStripeSignature, verifySvixSignature } from "./webhooks";

const NOW = 1_800_000_000;

describe("webhook signatures", () => {
  it("accepts a correctly signed Stripe event and rejects anything else", () => {
    const secret = "whsec_test_secret";
    const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
    const sign = (t: number, payload = body, key = secret) => `t=${t},v1=${createHmac("sha256", key).update(`${t}.${payload}`).digest("hex")}`;

    expect(verifyStripeSignature(body, sign(NOW), secret, NOW)).toBe(true);
    expect(verifyStripeSignature(body, `${sign(NOW)},v0=ignored`, secret, NOW)).toBe(true);
    expect(verifyStripeSignature(body.replace("evt_1", "evt_2"), sign(NOW), secret, NOW)).toBe(false); // body changed
    expect(verifyStripeSignature(body, sign(NOW, body, "another-secret"), secret, NOW)).toBe(false);
    expect(verifyStripeSignature(body, sign(NOW - 3600), secret, NOW)).toBe(false); // replayed an hour later
    expect(verifyStripeSignature(body, null, secret, NOW)).toBe(false);
    expect(verifyStripeSignature(body, "garbage", secret, NOW)).toBe(false);
    expect(verifyStripeSignature(body, sign(NOW), "", NOW)).toBe(false); // not configured
  });

  it("accepts a correctly signed Svix (Resend) event and rejects anything else", () => {
    const key = Buffer.from("super-secret-signing-key");
    const secret = `whsec_${key.toString("base64")}`;
    const body = JSON.stringify({ type: "email.bounced" });
    const signature = (id: string, t: number, payload = body) => `v1,${createHmac("sha256", key).update(`${id}.${t}.${payload}`).digest("base64")}`;
    const headers = (id: string, t: number, sig: string) => ({ id, timestamp: String(t), signature: sig });

    expect(verifySvixSignature(body, headers("msg_1", NOW, signature("msg_1", NOW)), secret, NOW)).toBe(true);
    expect(verifySvixSignature(body, headers("msg_1", NOW, `v1,AAAA ${signature("msg_1", NOW)}`), secret, NOW)).toBe(true); // key rotation
    expect(verifySvixSignature(body, headers("msg_2", NOW, signature("msg_1", NOW)), secret, NOW)).toBe(false);
    expect(verifySvixSignature(`${body} `, headers("msg_1", NOW, signature("msg_1", NOW)), secret, NOW)).toBe(false);
    expect(verifySvixSignature(body, headers("msg_1", NOW - 3600, signature("msg_1", NOW - 3600)), secret, NOW)).toBe(false);
    expect(verifySvixSignature(body, { id: null, timestamp: null, signature: null }, secret, NOW)).toBe(false);
    expect(verifySvixSignature(body, headers("msg_1", NOW, signature("msg_1", NOW)), "not-a-svix-secret", NOW)).toBe(false);
  });

  it("checks bearer secrets and never accepts an empty one", () => {
    expect(bearerMatches("Bearer abc123", "abc123")).toBe(true);
    expect(bearerMatches("Bearer abc124", "abc123")).toBe(false);
    expect(bearerMatches("abc123", "abc123")).toBe(false);
    expect(bearerMatches("Bearer ", "")).toBe(false);
    expect(bearerMatches(null, "abc123")).toBe(false);
  });
});

describe("billing events", () => {
  const location = "11111111-1111-4111-8111-111111111111";

  it("reads a completed subscription checkout", () => {
    expect(
      billingUpdateFromStripe({
        type: "checkout.session.completed",
        data: { object: { mode: "subscription", client_reference_id: location, subscription: "sub_1", customer: { id: "cus_1" }, metadata: {} } },
      }),
    ).toEqual({ location_id: location, status: "active", subscription_id: "sub_1", customer_id: "cus_1", current_period_end: null });
    // A one-off payment is not a subscription.
    expect(billingUpdateFromStripe({ type: "checkout.session.completed", data: { object: { mode: "payment", client_reference_id: location } } })).toBeNull();
  });

  it("maps subscription states, wherever Stripe reports the period end", () => {
    const base = { id: "sub_1", customer: "cus_1", metadata: { location_id: location } };
    expect(billingUpdateFromStripe({ type: "customer.subscription.updated", data: { object: { ...base, status: "active", current_period_end: 1_800_000_000 } } })).toMatchObject({
      status: "active",
      current_period_end: "2027-01-15T08:00:00.000Z",
    });
    expect(
      billingUpdateFromStripe({ type: "customer.subscription.updated", data: { object: { ...base, status: "past_due", items: { data: [{ current_period_end: 1_800_000_000 }] } } } }),
    ).toMatchObject({ status: "past_due", current_period_end: "2027-01-15T08:00:00.000Z" });
    expect(billingUpdateFromStripe({ type: "customer.subscription.updated", data: { object: { ...base, status: "unpaid" } } })).toMatchObject({ status: "past_due" });
    expect(billingUpdateFromStripe({ type: "customer.subscription.deleted", data: { object: { ...base, status: "active" } } })).toMatchObject({ status: "canceled" });
    // Not paid yet: nothing to record.
    expect(billingUpdateFromStripe({ type: "customer.subscription.created", data: { object: { ...base, status: "incomplete" } } })).toBeNull();
    // A subscription that is not ours (no venue attached).
    expect(billingUpdateFromStripe({ type: "customer.subscription.updated", data: { object: { id: "sub_2", status: "active", metadata: {} } } })).toBeNull();
    expect(billingUpdateFromStripe({ type: "invoice.paid", data: { object: base } })).toBeNull();
  });
});

describe("email bounce and complaint events", () => {
  it("suppresses hard bounces and complaints only", () => {
    expect(suppressionsFromEmailEvent({ type: "email.bounced", data: { to: ["a@example.com"], bounce: { type: "Permanent", message: "No such user" }, email_id: "e1" } })).toEqual([
      { email: "a@example.com", reason: "bounce", detail: "email.bounced · No such user · e1" },
    ]);
    expect(suppressionsFromEmailEvent({ type: "email.complained", data: { to: "b@example.com" } })).toMatchObject([{ email: "b@example.com", reason: "complaint" }]);
    expect(suppressionsFromEmailEvent({ type: "email.bounced", data: { to: ["a@example.com"], bounce: { type: "Transient" } } })).toEqual([]);
    expect(suppressionsFromEmailEvent({ type: "email.delivered", data: { to: ["a@example.com"] } })).toEqual([]);
    expect(suppressionsFromEmailEvent({ type: "email.bounced", data: { to: [42, "not-an-address"] } })).toEqual([]);
    expect(suppressionsFromEmailEvent({})).toEqual([]);
  });
});
