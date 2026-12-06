"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { safePath, text } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

export type SignInState = {
  step: "email" | "code";
  email?: string;
  error?: string;
  message?: string;
} | null;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Step 1: email a 6-digit code (and a link) to the address. */
export async function requestSignInCode(_state: SignInState, form: FormData): Promise<SignInState> {
  const email = text(form, "email").toLowerCase();
  const next = safePath(text(form, "next"), "/");
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return { step: "email", email, error: "Enter a valid email address, like name@example.com." };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: `${env.siteUrl}${next}` },
  });
  if (error) {
    const rateLimited = error.status === 429 || /rate limit|security purposes/i.test(error.message);
    return {
      step: rateLimited ? "code" : "email",
      email,
      error: rateLimited
        ? "We just sent a code to this address. Check your inbox, or wait a minute before asking for another."
        : "We couldn't send the email. Please check the address and try again.",
    };
  }
  return { step: "code", email, message: `We sent a 6-digit code to ${email}. It can take a minute to arrive.` };
}

/** Step 2: check the code, start the session and continue where they left off. */
export async function verifySignInCode(_state: SignInState, form: FormData): Promise<SignInState> {
  const email = text(form, "email").toLowerCase();
  const code = text(form, "code").replace(/\D/g, "");
  const next = safePath(text(form, "next"), "/");
  if (code.length !== 6) {
    return { step: "code", email, error: "Enter the 6-digit code from the email." };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) {
    return { step: "code", email, error: "That code isn't right or has expired. Check the latest email, or ask for a new code." };
  }
  revalidatePath("/", "layout");
  if (text(form, "stay") === "1") return { step: "code", email, message: "signed-in" };
  redirect(next);
}

/** The link in the email lands on /auth/confirm, which posts here. */
export async function confirmEmailLink(form: FormData): Promise<void> {
  const tokenHash = text(form, "token_hash");
  const next = safePath(text(form, "next"), "/");
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
  if (error) redirect(`/sign-in?expired=1&next=${encodeURIComponent(next)}`);
  revalidatePath("/", "layout");
  redirect(next);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}
