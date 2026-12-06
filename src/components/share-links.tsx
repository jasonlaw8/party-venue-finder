"use client";

import { useActionState } from "react";
import { createShareLink, type ShareState } from "@/app/actions/requests";
import { CopyButton, SubmitButton } from "@/components/forms";
import { Field, Input, Notice } from "@/components/ui";

/** Creates a read-only link. The full link is shown once, right after creating it. */
export function CreateShareLink({ requestId }: { requestId: string }) {
  const [state, action] = useActionState<ShareState, FormData>(createShareLink, null);
  return (
    <div>
      {state?.url ? (
        <Notice tone="good" role="status" title="Your link is ready" className="mb-4">
          <p className="break-all font-mono text-sm">{state.url}</p>
          <p className="mt-1">Copy it now. For safety we don&apos;t show the full link again, but you can always make a new one.</p>
          <div className="mt-2">
            <CopyButton text={state.url} />
          </div>
        </Notice>
      ) : null}
      {state?.error ? (
        <Notice tone="bad" role="alert" className="mb-4">
          {state.error}
        </Notice>
      ) : null}
      <form action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="request_id" value={requestId} />
        <input type="hidden" name="days" value="14" />
        <div className="min-w-56 flex-1">
          <Field label="Who is it for?" htmlFor="share-label" optional hint="Only you see this label.">
            <Input id="share-label" name="label" maxLength={80} placeholder="For example: co-host, my manager" />
          </Field>
        </div>
        <SubmitButton variant="secondary" pendingLabel="Creating…">
          Create a share link
        </SubmitButton>
      </form>
    </div>
  );
}
