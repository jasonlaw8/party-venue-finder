/**
 * Environment variables, read in one place. Server-only values must never be
 * imported into client components.
 */

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing environment variable ${name}. Copy .env.example to .env.local and fill it in.`);
  }
  return value;
}

export const env = {
  get supabaseUrl() {
    return required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
  },
  get supabaseKey() {
    return required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  },
  /** Public address of the site, without a trailing slash. */
  get siteUrl() {
    const explicit = process.env.NEXT_PUBLIC_SITE_URL;
    if (explicit) return explicit.replace(/\/+$/, "");
    if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
    if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
    return "http://127.0.0.1:3000";
  },
  get jobSecret() {
    return process.env.JOB_SECRET ?? "";
  },
  get cronSecret() {
    return process.env.CRON_SECRET ?? "";
  },
  email: {
    get provider(): "console" | "smtp" | "resend" {
      const value = process.env.EMAIL_PROVIDER;
      if (value === "smtp" || value === "resend" || value === "console") return value;
      return process.env.RESEND_API_KEY ? "resend" : "console";
    },
    get from() {
      return process.env.EMAIL_FROM ?? "Party Venue Finder <hello@partyvenuefinder.test>";
    },
    get webhookSecret() {
      return process.env.EMAIL_WEBHOOK_SECRET ?? "";
    },
  },
  stripe: {
    get secretKey() {
      return process.env.STRIPE_SECRET_KEY ?? "";
    },
    get webhookSecret() {
      return process.env.STRIPE_WEBHOOK_SECRET ?? "";
    },
    get priceId() {
      return process.env.STRIPE_PRICE_ID ?? "";
    },
  },
};
