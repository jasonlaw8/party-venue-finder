import { runCommand } from "@/app/actions/command";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Textarea, cx } from "@/components/ui";
import { shortInstant } from "@/lib/format";
import type { Thread } from "@/lib/types";

/** A message thread between the organizer and one venue, with a reply box. */
export function MessageThread({
  thread,
  viewerRole,
  requestId,
  locationId,
  timeZone,
  canReply,
  otherName,
  idPrefix,
}: {
  thread: Thread | null | undefined;
  viewerRole: "organizer" | "venue";
  requestId: string;
  locationId: string;
  timeZone: string;
  canReply: boolean;
  otherName: string;
  idPrefix: string;
}) {
  const messages = thread?.messages ?? [];
  const fieldId = `${idPrefix}-message`;
  return (
    <div>
      {messages.length === 0 ? (
        <p className="text-sm text-muted">No messages yet.</p>
      ) : (
        <ol className="space-y-3">
          {messages.map((message) => {
            const mine = message.sender_role === viewerRole;
            return (
              <li key={message.id} className={cx("max-w-[85%] rounded-xl px-4 py-2.5 text-sm", mine ? "ml-auto bg-brand-50" : "bg-slate-100")}>
                <p className="text-xs font-semibold text-muted">
                  {mine ? "You" : otherName.charAt(0).toUpperCase() + otherName.slice(1)} · {shortInstant(message.created_at, timeZone)}
                </p>
                <p className="mt-0.5 whitespace-pre-line break-words">{message.body}</p>
              </li>
            );
          })}
        </ol>
      )}
      {canReply ? (
        <ActionForm
          action={runCommand}
          resetOnSuccess
          className="mt-4"
          hidden={{ _command: "send_message", request_id: requestId, location_id: locationId, message_id: crypto.randomUUID() }}
        >
          <label htmlFor={fieldId} className="block text-sm font-semibold">
            {messages.length === 0 ? `Message ${otherName}` : "Reply"}
          </label>
          <p id={`${fieldId}-hint`} className="text-sm text-muted">
            {viewerRole === "organizer"
              ? "The venue can't see your name or contact details unless you choose to include them."
              : "Keep questions about this event here so the organizer has everything in one place."}
          </p>
          <Textarea id={fieldId} name="body" rows={3} required maxLength={2000} className="mt-1.5" aria-describedby={`${fieldId}-hint`} />
          <SubmitButton variant="secondary" className="mt-2" pendingLabel="Sending…">
            Send message
          </SubmitButton>
        </ActionForm>
      ) : null}
    </div>
  );
}
