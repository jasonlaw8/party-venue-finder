"use server";

import { redirect } from "next/navigation";
import type { ActionState } from "@/components/forms";
import { env } from "@/lib/env";
import { text } from "@/lib/forms";
import { rpc } from "@/lib/rpc";
import type { VenueUsage } from "@/lib/types";

/**
 * Starts a Stripe Checkout session for a venue subscription.
 *
 * Only used when the platform is in "paid" mode and the Stripe keys are set.
 * Stripe hosts the payment page; this app never sees card details. The
 * subscription becomes active when Stripe calls /api/webhooks/stripe.
 */
export async function startCheckout(_state: ActionState, form: FormData): Promise<ActionState> {
  const locationId = text(form, "location_id");
  const usage = await rpc<VenueUsage>("venue_usage", { p_location_id: locationId });
  if (!usage.ok) return { error: usage.error.message };
  if (usage.data.billing_mode !== "paid") return { error: "Sending offers is free right now. There is nothing to pay." };
  if (!usage.data.can_manage_billing) return { error: "Your role can't manage billing for this venue." };
  if (["active", "past_due"].includes(usage.data.subscription_status)) return { error: "This venue already has a subscription." };
  if (!env.stripe.secretKey || !env.stripe.priceId) {
    return { error: "Online billing isn't switched on yet. Please contact support and we'll set up your subscription." };
  }

  const back = `${env.siteUrl}/venue/${locationId}/billing`;
  const body = new URLSearchParams({
    mode: "subscription",
    "line_items[0][price]": env.stripe.priceId,
    "line_items[0][quantity]": "1",
    success_url: `${back}?checkout=success`,
    cancel_url: `${back}?checkout=cancelled`,
    client_reference_id: locationId,
    "metadata[location_id]": locationId,
    "subscription_data[metadata][location_id]": locationId,
  });

  let url: string | undefined;
  try {
    const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.stripe.secretKey}`, "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(15000),
    });
    const data = (await response.json()) as { url?: string; error?: { message?: string } };
    if (!response.ok || !data.url) {
      console.error("[billing] checkout session failed", response.status, data.error?.message);
      return { error: "We couldn't open the payment page. Please try again in a moment." };
    }
    url = data.url;
  } catch (error) {
    console.error("[billing] checkout session failed", error);
    return { error: "We couldn't reach the payment provider. Please try again in a moment." };
  }
  redirect(url);
}
