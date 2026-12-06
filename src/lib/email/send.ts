import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/lib/env";
import type { EmailContent } from "@/lib/email/templates";

/**
 * The small interface the rest of the app uses to send email. Swap providers
 * with the EMAIL_PROVIDER environment variable; nothing else changes.
 */
export type SendResult = { ok: true; provider: string; messageId: string | null } | { ok: false; provider: string; error: string };

export type OutgoingEmail = EmailContent & {
  to: string;
  /** The same key is never delivered twice by providers that support it. */
  idempotencyKey: string;
};

export async function sendEmail(message: OutgoingEmail): Promise<SendResult> {
  const provider = env.email.provider;
  try {
    if (provider === "resend") return await sendWithResend(message);
    if (provider === "smtp") return await sendWithSmtp(message);
    console.info(`[email:console] to=${message.to} subject=${JSON.stringify(message.subject)}\n${message.text}\n`);
    return { ok: true, provider: "console", messageId: null };
  } catch (error) {
    return { ok: false, provider, error: error instanceof Error ? error.message : String(error) };
  }
}

async function sendWithResend(message: OutgoingEmail): Promise<SendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, provider: "resend", error: "RESEND_API_KEY is not set" };
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": message.idempotencyKey.slice(0, 256),
    },
    body: JSON.stringify({ from: env.email.from, to: [message.to], subject: message.subject, text: message.text, html: message.html }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    return { ok: false, provider: "resend", error: `HTTP ${response.status}: ${detail}` };
  }
  const data = (await response.json()) as { id?: string };
  return { ok: true, provider: "resend", messageId: data.id ?? null };
}

let transport: Transporter | null = null;

async function sendWithSmtp(message: OutgoingEmail): Promise<SendResult> {
  const host = process.env.SMTP_HOST;
  if (!host) return { ok: false, provider: "smtp", error: "SMTP_HOST is not set" };
  const port = Number(process.env.SMTP_PORT ?? 587);
  transport ??= nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD ?? "" } : undefined,
    connectionTimeout: 10000,
    socketTimeout: 15000,
  });
  const info = await transport.sendMail({
    from: env.email.from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
    headers: { "X-Entity-Ref-ID": message.idempotencyKey.slice(0, 200) },
  });
  return { ok: true, provider: "smtp", messageId: info.messageId ?? null };
}
