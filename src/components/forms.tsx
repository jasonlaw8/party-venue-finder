"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass, cx, Notice, type ButtonVariant } from "@/components/ui";

export type ActionState = { error?: string; message?: string; ok?: boolean } | null;
export type FormAction = (state: ActionState, formData: FormData) => Promise<ActionState>;

/** A submit button that shows progress and cannot be pressed twice. */
export function SubmitButton({
  children,
  pendingLabel = "Working…",
  variant = "primary",
  className,
  name,
  value,
  disabled,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  className?: string;
  name?: string;
  value?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending || disabled} aria-disabled={pending || disabled} className={buttonClass(variant, className)}>
      {pending ? pendingLabel : children}
    </button>
  );
}

/**
 * A form wired to a server action. Shows the action's error or success
 * message and moves focus to it so screen-reader users hear the result.
 */
export function ActionForm({
  action,
  children,
  className,
  hidden,
  confirm,
  resetOnSuccess,
  encType,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  /** Extra values sent with the form. */
  hidden?: Record<string, string | number | boolean | null | undefined>;
  /** Ask "are you sure?" before sending. */
  confirm?: string;
  resetOnSuccess?: boolean;
  encType?: "multipart/form-data";
}) {
  const [state, formAction] = useActionState(action, null);
  const messageRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.error || state?.message) messageRef.current?.focus();
    if (state?.ok && resetOnSuccess) formRef.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className={className}
      encType={encType}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      {Object.entries(hidden ?? {}).map(([name, value]) =>
        value === null || value === undefined ? null : <input key={name} type="hidden" name={name} value={String(value)} />,
      )}
      {state?.error ? (
        <div ref={messageRef} tabIndex={-1} className="mb-3 outline-none">
          <Notice tone="bad" role="alert">
            {state.error}
          </Notice>
        </div>
      ) : state?.message ? (
        <div ref={messageRef} tabIndex={-1} className="mb-3 outline-none">
          <Notice tone="good" role="status">
            {state.message}
          </Notice>
        </div>
      ) : null}
      {children}
    </form>
  );
}

/** Copies text to the clipboard and says so. */
export function CopyButton({ text, label = "Copy link" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={buttonClass("secondary")}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2500);
        } catch {
          window.prompt("Copy this link:", text);
        }
      }}
    >
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}

/** A disclosure ("show more") that needs no state. */
export function Details({ summary, children, className, open }: { summary: ReactNode; children: ReactNode; className?: string; open?: boolean }) {
  return (
    <details open={open} className={cx("group rounded-lg border border-line bg-white", className)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <span>{summary}</span>
        <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}
