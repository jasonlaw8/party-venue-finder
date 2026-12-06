"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/forms";
import { cents, integer, optional, text } from "@/lib/forms";
import { rpc } from "@/lib/rpc";

/** Saves the platform settings. The database checks the caller is an admin. */
export async function updateSettings(_state: ActionState, form: FormData): Promise<ActionState> {
  const billingMode = text(form, "billing_mode");
  if (!["free_pilot", "paid"].includes(billingMode)) return { error: "Choose a billing mode." };
  const numbers = {
    free_proposals_per_period: integer(form, "free_proposals_per_period"),
    subscription_price_cents: cents(form, "subscription_price"),
    wave_size: integer(form, "wave_size"),
    max_offers: integer(form, "max_offers"),
    response_window_hours: integer(form, "response_window_hours"),
    wave_interval_hours: integer(form, "wave_interval_hours"),
    selection_confirm_hours: integer(form, "selection_confirm_hours"),
  };
  if (Object.values(numbers).some((value) => value === null)) return { error: "Every number needs a value." };

  const result = await rpc("admin_update_settings", {
    p_payload: { billing_mode: billingMode, ...numbers, support_email: text(form, "support_email"), alert_email: optional(form, "alert_email") ?? "" },
  });
  if (!result.ok) {
    return { error: result.error.code === "unexpected" ? "One of those values is outside the allowed range." : result.error.message };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Settings saved." };
}
