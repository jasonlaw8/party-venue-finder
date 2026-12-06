import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { createAnonClient } from "@/lib/supabase/server";
import { bearerMatches, suppressionsFromEmailEvent, verifySvixSignature } from "@/lib/webhooks";

/**
 * Receives bounce and spam-complaint notices from the email provider, so we
 * stop emailing addresses that do not exist or do not want our mail.
 *
 * With Resend, set EMAIL_WEBHOOK_SECRET to the endpoint's signing secret
 * (starts with `whsec_`). Any other provider can send the same JSON shape with
 * `Authorization: Bearer <EMAIL_WEBHOOK_SECRET>`.
 */
export async function POST(request: NextRequest) {
  const secret = env.email.webhookSecret;
  if (!secret || !env.jobSecret) return NextResponse.json({ error: "not_configured" }, { status: 503 });

  const rawBody = await request.text();
  const signed = secret.startsWith("whsec_")
    ? verifySvixSignature(
        rawBody,
        { id: request.headers.get("svix-id"), timestamp: request.headers.get("svix-timestamp"), signature: request.headers.get("svix-signature") },
        secret,
      )
    : bearerMatches(request.headers.get("authorization"), secret);
  if (!signed) return NextResponse.json({ error: "invalid_signature" }, { status: 401 });

  let event: { type?: unknown; data?: Record<string, unknown> };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const supabase = createAnonClient();
  const suppressions = suppressionsFromEmailEvent(event);
  for (const item of suppressions) {
    const { error } = await supabase.rpc("record_email_event", { p_secret: env.jobSecret, p_email: item.email, p_reason: item.reason, p_detail: item.detail });
    if (error) {
      console.error("[webhook:email] record_email_event failed", error.message);
      // A 5xx asks the provider to send the event again later.
      return NextResponse.json({ error: "temporary_failure" }, { status: 500 });
    }
  }
  return NextResponse.json({ received: true, suppressed: suppressions.length });
}
