"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/forms";
import { flag, optional } from "@/lib/forms";
import { createClient, getViewer } from "@/lib/supabase/server";

export async function updateProfile(_state: ActionState, form: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Please sign in to continue." };
  const fullName = optional(form, "full_name");
  const phone = optional(form, "phone");
  if ((fullName?.length ?? 0) > 120 || (phone?.length ?? 0) > 40) return { error: "That name or phone number is too long." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      phone,
      notification_prefs: {
        opportunities: flag(form, "notify_opportunities") ? "instant" : "off",
        messages: flag(form, "notify_messages") ? "instant" : "off",
        updates: flag(form, "notify_updates") ? "instant" : "off",
      },
    })
    .eq("id", viewer.id);
  if (error) return { error: "We couldn't save your details. Please try again." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}
