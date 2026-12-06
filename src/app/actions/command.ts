"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { COMMANDS } from "@/lib/commands";
import { friendlyMessage } from "@/lib/errors";
import { safePath, text } from "@/lib/forms";
import { kickJobs } from "@/lib/jobs";
import { rpc } from "@/lib/rpc";
import type { ActionState } from "@/components/forms";

/**
 * Runs one of the simple commands in src/lib/commands.ts.
 *
 * The form names the command in a hidden `_command` field. On success the
 * page data is refreshed; with a `_redirect` field the visitor is sent there.
 */
export async function runCommand(_state: ActionState, form: FormData): Promise<ActionState> {
  const name = text(form, "_command");
  const spec = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (!spec) return { error: "That action isn't available." };

  const result = await rpc<unknown>(name, spec.args(form));
  if (!result.ok) return { error: result.error.message };

  // A few commands report a soft failure in their result instead of raising.
  const data = result.data;
  if (data && typeof data === "object" && "error" in data && typeof data.error === "string") {
    revalidatePath("/", "layout");
    return { error: SOFT_ERRORS[data.error] ?? friendlyMessage(data.error) };
  }

  kickJobs();
  revalidatePath("/", "layout");
  const target = text(form, "_redirect");
  if (target) redirect(safePath(target));
  return { ok: true, message: spec.success };
}

const SOFT_ERRORS: Record<string, string> = {
  selection_expired:
    "The confirmation deadline had already passed, so this request went back to other venues. We've flagged it for our team to review with you.",
};
