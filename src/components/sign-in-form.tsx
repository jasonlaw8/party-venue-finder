"use client";

import { useActionState, useEffect, useRef } from "react";
import { requestSignInCode, verifySignInCode, type SignInState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/forms";
import { Field, Input, Notice } from "@/components/ui";

/**
 * Passwordless sign-in: enter an email, then the 6-digit code we send.
 * With `onSignedIn` the form stays on the page (used inside the request
 * wizard so nothing the visitor typed is lost).
 */
export function SignInForm({ next = "/", onSignedIn, intro }: { next?: string; onSignedIn?: () => void; intro?: string }) {
  const [emailState, requestAction] = useActionState<SignInState, FormData>(requestSignInCode, null);
  const [codeState, verifyAction] = useActionState<SignInState, FormData>(verifySignInCode, null);
  const codeRef = useRef<HTMLInputElement>(null);

  const step = emailState?.step === "code" ? "code" : "email";
  const email = emailState?.email ?? "";
  const signedIn = codeState?.message === "signed-in";

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (signedIn) onSignedIn?.();
  }, [signedIn, onSignedIn]);

  if (signedIn) {
    return (
      <Notice tone="good" role="status">
        You&apos;re signed in.
      </Notice>
    );
  }

  if (step === "email") {
    return (
      <form action={requestAction} className="space-y-4" noValidate>
        {intro ? <p className="text-sm text-muted">{intro}</p> : null}
        {emailState?.error ? (
          <Notice tone="bad" role="alert">
            {emailState.error}
          </Notice>
        ) : null}
        <input type="hidden" name="next" value={next} />
        <Field label="Email address" htmlFor="sign-in-email" hint="We'll email you a 6-digit code. No password needed.">
          <Input id="sign-in-email" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={email} aria-describedby="sign-in-email-hint" />
        </Field>
        <SubmitButton pendingLabel="Sending code…">Email me a code</SubmitButton>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      {codeState?.error ? (
        <Notice tone="bad" role="alert">
          {codeState.error}
        </Notice>
      ) : emailState?.error ? (
        <Notice tone="warn" role="alert">
          {emailState.error}
        </Notice>
      ) : (
        <Notice tone="info" role="status">
          {emailState?.message}
        </Notice>
      )}
      <form action={verifyAction} className="space-y-4" noValidate>
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        {onSignedIn ? <input type="hidden" name="stay" value="1" /> : null}
        <Field label="6-digit code" htmlFor="sign-in-code" hint="You can also click the link in the email instead.">
          <Input
            ref={codeRef}
            id="sign-in-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            required
            className="max-w-40 text-center text-xl tracking-[0.4em]"
            aria-describedby="sign-in-code-hint"
          />
        </Field>
        <SubmitButton pendingLabel="Checking…">Continue</SubmitButton>
      </form>
      <form action={requestAction}>
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <SubmitButton variant="ghost" pendingLabel="Sending…">
          Send a new code
        </SubmitButton>
      </form>
    </div>
  );
}
