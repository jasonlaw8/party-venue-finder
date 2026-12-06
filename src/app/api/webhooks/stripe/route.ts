import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { createAnonClient } from "@/lib/supabase/server";
import { billingUpdateFromStripe, verifyStripeSignature } from "@/lib/webhooks";

/**
 * Receives subscription events from Stripe (paid mode only). The event is
 * verified here, then stored and applied by the database exactly once; a
 * repeated or out-of-order event never overwrites newer state.
 */
export async function POST(request: NextRequest) {
  if (!env.stripe.webhookSecret || !env.jobSecret) return NextResponse.json({ error: "not_configured" }, { status: 503 });

  const rawBody = await request.text();
  if (!verifyStripeSignature(rawBody, request.headers.get("stripe-signature"), env.stripe.webhookSecret)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  let event: { id?: unknown; type?: unknown; created?: unknown; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (typeof event.id !== "string" || typeof event.type !== "string" || typeof event.created !== "number") {
    return NextResponse.json({ error: "invalid_event" }, { status: 400 });
  }

  const update = billingUpdateFromStripe({ type: event.type, data: event.data });
  if (!update) return NextResponse.json({ received: true, result: "not_relevant" });

  const { data, error } = await createAnonClient().rpc("apply_billing_event", {
    p_secret: env.jobSecret,
    p_provider_event_id: event.id,
    p_type: event.type,
    p_occurred_at: new Date(event.created * 1000).toISOString(),
    p_payload: update,
  });
  if (error) {
    console.error("[webhook:stripe] apply_billing_event failed", error.message);
    return NextResponse.json({ error: "temporary_failure" }, { status: 500 });
  }
  return NextResponse.json({ received: true, result: data });
}
