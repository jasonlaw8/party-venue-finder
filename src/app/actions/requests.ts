"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/forms";
import { env } from "@/lib/env";
import { integer, optional, text } from "@/lib/forms";
import { kickJobs } from "@/lib/jobs";
import { requestPayloadSchema } from "@/lib/request-draft";
import { rpc } from "@/lib/rpc";

function readPayload(form: FormData) {
  try {
    return requestPayloadSchema.safeParse(JSON.parse(text(form, "payload")));
  } catch {
    return null;
  }
}

/** Publishes a new request. Safe to submit twice: the draft id makes it one request. */
export async function publishRequest(_state: ActionState, form: FormData): Promise<ActionState> {
  const parsed = readPayload(form);
  if (!parsed?.success) return { error: "Some details are missing or not valid. Go back through the steps and check them." };

  const result = await rpc<{ request_id: string; duplicate: boolean }>("publish_request", {
    p_payload: parsed.data,
    p_idempotency_key: text(form, "draft_id"),
  });
  if (!result.ok) return { error: result.error.message };

  kickJobs();
  revalidatePath("/", "layout");
  redirect(`/requests/${result.data.request_id}?published=1`);
}

export async function editRequest(_state: ActionState, form: FormData): Promise<ActionState> {
  const parsed = readPayload(form);
  if (!parsed?.success) return { error: "Some details are missing or not valid. Go back through the steps and check them." };
  const requestId = text(form, "request_id");

  const result = await rpc<{ revision_no: number; material: boolean }>("edit_request", {
    p_request_id: requestId,
    p_payload: parsed.data,
    p_expected_revision: integer(form, "expected_revision"),
  });
  if (!result.ok) return { error: result.error.message };

  kickJobs();
  revalidatePath("/", "layout");
  redirect(`/requests/${requestId}?edited=${result.data.material ? "material" : "minor"}`);
}

export type ShareState = { error?: string; url?: string } | null;

/** Creates a read-only share link. The link is shown once; only its hash is stored. */
export async function createShareLink(_state: ShareState, form: FormData): Promise<ShareState> {
  const result = await rpc<{ share_id: string; token: string }>("create_share", {
    p_request_id: text(form, "request_id"),
    p_label: optional(form, "label"),
    p_days: integer(form, "days") ?? 14,
  });
  if (!result.ok) return { error: result.error.message };
  revalidatePath("/", "layout");
  return { url: `${env.siteUrl}/s/${result.data.token}` };
}
