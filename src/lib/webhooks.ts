import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signature checks for incoming webhooks. A webhook is a message another
 * service sends us; the signature proves it really came from that service
 * and was not changed on the way.
 */

/** Compares two strings without leaking, through timing, how much of them matched. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const FIVE_MINUTES = 5 * 60;

/**
 * Stripe: the `Stripe-Signature` header looks like `t=1700000000,v1=<hex>`.
 * The signature is an HMAC-SHA256 of `<t>.<raw body>` using the endpoint secret.
 */
export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (!header || !secret) return false;
  let timestamp = "";
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const [key, value] = part.trim().split("=", 2);
    if (key === "t") timestamp = value ?? "";
    if (key === "v1" && value) signatures.push(value);
  }
  if (!/^\d+$/.test(timestamp) || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > FIVE_MINUTES) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  return signatures.some((signature) => safeEqual(signature, expected));
}

/**
 * Svix (used by Resend): headers `svix-id`, `svix-timestamp` and
 * `svix-signature` (`v1,<base64>` entries separated by spaces). The secret is
 * `whsec_<base64 key>` and signs `<id>.<timestamp>.<raw body>`.
 */
export function verifySvixSignature(
  rawBody: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature || !secret.startsWith("whsec_")) return false;
  if (!/^\d+$/.test(timestamp) || Math.abs(nowSeconds - Number(timestamp)) > FIVE_MINUTES) return false;
  const key = Buffer.from(secret.slice("whsec_".length), "base64");
  if (key.length === 0) return false;
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${rawBody}`).digest("base64");
  return signature
    .split(" ")
    .map((entry) => entry.split(",", 2))
    .some(([version, value]) => version === "v1" && Boolean(value) && safeEqual(value, expected));
}

/** `Authorization: Bearer <secret>` */
export function bearerMatches(header: string | null, secret: string): boolean {
  if (!secret || !header?.startsWith("Bearer ")) return false;
  return safeEqual(header.slice("Bearer ".length), secret);
}

export type BillingUpdate = {
  location_id: string;
  status: "active" | "past_due" | "canceled";
  subscription_id: string | null;
  customer_id: string | null;
  current_period_end: string | null;
};

type StripeObject = Record<string, unknown>;

function idOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string") return (value as { id: string }).id;
  return null;
}

function metadataLocation(object: StripeObject): string | null {
  const metadata = object.metadata as Record<string, unknown> | null | undefined;
  const value = metadata?.location_id;
  return typeof value === "string" && value !== "" ? value : null;
}

/**
 * Turns a Stripe event into the subscription state we store, or null for
 * events we do not act on.
 */
export function billingUpdateFromStripe(event: { type: string; data?: { object?: StripeObject } }): BillingUpdate | null {
  const object = event.data?.object;
  if (!object) return null;

  if (event.type === "checkout.session.completed") {
    if (object.mode !== "subscription") return null;
    const location = metadataLocation(object) ?? (typeof object.client_reference_id === "string" ? object.client_reference_id : null);
    if (!location) return null;
    return { location_id: location, status: "active", subscription_id: idOf(object.subscription), customer_id: idOf(object.customer), current_period_end: null };
  }

  if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
    const location = metadataLocation(object);
    if (!location) return null;
    const raw = event.type === "customer.subscription.deleted" ? "canceled" : String(object.status ?? "");
    const status = raw === "active" || raw === "trialing" ? "active" : raw === "past_due" || raw === "unpaid" ? "past_due" : raw === "canceled" || raw === "incomplete_expired" ? "canceled" : null;
    if (!status) return null; // "incomplete": the first payment has not gone through yet
    // Newer Stripe API versions report the period on the subscription item.
    const items = (object.items as { data?: StripeObject[] } | undefined)?.data ?? [];
    const end = typeof object.current_period_end === "number" ? object.current_period_end : typeof items[0]?.current_period_end === "number" ? (items[0].current_period_end as number) : null;
    return {
      location_id: location,
      status,
      subscription_id: idOf(object.id),
      customer_id: idOf(object.customer),
      current_period_end: end ? new Date(end * 1000).toISOString() : null,
    };
  }
  return null;
}

/** The addresses to stop emailing, from a Resend-style bounce or complaint event. */
export function suppressionsFromEmailEvent(event: { type?: unknown; data?: Record<string, unknown> }): { email: string; reason: "bounce" | "complaint"; detail: string }[] {
  const type = typeof event.type === "string" ? event.type : "";
  const reason = type === "email.complained" ? "complaint" : type === "email.bounced" ? "bounce" : null;
  if (!reason) return [];
  const data = event.data ?? {};
  // A temporary bounce (full mailbox, server busy) is not a reason to stop for good.
  const bounce = data.bounce as { type?: unknown; message?: unknown } | undefined;
  if (reason === "bounce" && typeof bounce?.type === "string" && !/^(permanent|hard)$/i.test(bounce.type)) return [];
  const to = Array.isArray(data.to) ? data.to : typeof data.to === "string" ? [data.to] : [];
  const detail = [type, typeof bounce?.message === "string" ? bounce.message : null, typeof data.email_id === "string" ? data.email_id : null].filter(Boolean).join(" · ");
  return to.filter((address): address is string => typeof address === "string" && address.includes("@")).map((email) => ({ email, reason, detail }));
}
