# Deployment guide

This takes the app from this repository to a live website. Do the steps in order. Anything in `<angle brackets>` is a value you choose or copy.

You will create three things: a **Supabase project** (database, sign-in, file storage), an **email sender** (so sign-in codes and notifications arrive), and a **Vercel project** (the website).

> **Keep environments separate.** Use a brand-new Supabase project for Party Venue Finder. Do not reuse a project that belongs to another product: the data, sign-in settings and keys must be this product's own. Never put real keys in the repository.

## 1. Create the Supabase project

1. At <https://supabase.com/dashboard>, create a new project named `party-venue-finder` in the **West US (Oregon)** region. Save the database password in a password manager.
2. Install the Supabase command-line tool's login (the tool itself is already in this project):

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   ```

   The project ref is the short code in your project's dashboard address.
3. Create the database from the migrations:

   ```bash
   npx supabase db push
   ```

   This runs every file in `supabase/migrations` in order. It does **not** run `supabase/seed.sql`, and you must never run that file in production: it creates demo accounts anyone could sign in to.
4. In the dashboard under **Database → Extensions**, confirm `pg_cron`, `pg_net` and `supabase_vault` are enabled. If you had to enable `pg_cron` or `pg_net` after step 3, run this once in the SQL editor so the every-minute schedules exist:

   ```sql
   select cron.schedule('pvf-tick', '* * * * *', 'select private.tick()');
   select cron.schedule('pvf-web-tick', '* * * * *', 'select private.call_web_tick()');
   ```

## 2. Set up email

The app sends two kinds of email, and both need a real sender:

- **Sign-in codes** are sent by Supabase.
- **Notifications** (new request, new offer, booking confirmed) are sent by the website.

1. Create an account with an email provider. The app has built-in support for [Resend](https://resend.com); any SMTP provider also works.
2. Verify a sending domain you own (for example `mail.<your-domain>`). The provider shows you DNS records to add.
3. **Supabase sign-in email:** in the dashboard go to **Authentication → Emails → SMTP Settings**, enable custom SMTP and enter your provider's SMTP details and sender address. Without this, Supabase only delivers a handful of emails per hour and only to your team.
4. **Sign-in email template:** under **Authentication → Emails → Templates**, set both **Magic Link** and **Confirm signup** to:
   - Subject: `Your Party Venue Finder sign-in code: {{ .Token }}`
   - Body: paste the contents of `supabase/templates/sign_in.html`.
5. Under **Authentication → Sign In / Providers → Email**, keep email sign-in on, set the code length to **6**, and code expiry to **3600** seconds.

## 3. Create the website on Vercel

1. At <https://vercel.com/new>, import the GitHub repository. Vercel detects Next.js; keep the defaults.
2. Make two long random secrets. On a Mac or Linux terminal:

   ```bash
   openssl rand -hex 32   # run twice: one for JOB_SECRET, one for CRON_SECRET
   ```

3. Add these **environment variables** in Vercel (Production):

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SITE_URL` | `https://<your-domain>` (no trailing slash) |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase dashboard → **Project Settings → API** → Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Same page → publishable key (starts `sb_publishable_`) |
   | `JOB_SECRET` | First random secret |
   | `CRON_SECRET` | Second random secret |
   | `EMAIL_PROVIDER` | `resend` (or `smtp`) |
   | `EMAIL_FROM` | `Party Venue Finder <hello@mail.<your-domain>>` |
   | `RESEND_API_KEY` | From Resend (if using Resend) |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | From your provider (if using SMTP) |
   | `EMAIL_WEBHOOK_SECRET` | The signing secret from step 5 below |

   The app never needs the Supabase *secret* (service-role) key. Do not add it.
4. Deploy, then add your domain under **Settings → Domains**.

## 4. Connect the website and the database

Run these in the Supabase **SQL editor**. Replace the placeholders first.

1. **Let the website run background jobs.** The database stores only a fingerprint (hash) of `JOB_SECRET`:

   ```sql
   insert into private.app_secrets (name, secret_hash)
   values ('job_runner', private.sha256_hex('<your JOB_SECRET>'))
   on conflict (name) do update set secret_hash = excluded.secret_hash;
   ```

2. **Have the database ask the website to send email every minute.** (Vercel's free plan only allows one scheduled run per day, so the database does the every-minute nudge.)

   ```sql
   select vault.create_secret('https://<your-domain>/api/jobs/tick', 'pvf_tick_url');
   select vault.create_secret('<your CRON_SECRET>', 'pvf_cron_secret');
   select private.call_web_tick();  -- should return 'called'
   ```

3. **Tell Supabase where the site lives.** In **Authentication → URL Configuration**, set **Site URL** to `https://<your-domain>` and add `https://<your-domain>/**` to **Redirect URLs**.

4. **Make yourself an admin.** Sign in on the live site once with your own email, then:

   ```sql
   insert into public.platform_admins (user_id)
   select id from auth.users where email = '<your email>';
   ```

   Now `https://<your-domain>/admin` works for you.

## 5. Bounce and complaint handling

In Resend, add a webhook to `https://<your-domain>/api/webhooks/email` for the events `email.bounced` and `email.complained`. Copy its signing secret (starts `whsec_`) into the `EMAIL_WEBHOOK_SECRET` variable in Vercel and redeploy. Addresses that bounce or complain are then never emailed again (you can undo this in **Admin → Operations**).

## 6. First-day settings (in the admin tools)

1. **Admin → Settings:** set the support email customers see and the address operational alerts go to.
2. **Admin → Venues:** as real venues sign up, review their claims, and set each venue's map coordinates (matching uses distance).
3. **Admin → Settings → Areas:** switch **Portland** on only when enough real, verified venues have opted in. Until then, visitors can join the waitlist.

## 7. Check the live site

1. `https://<your-domain>/api/health` shows `"ok": true`.
2. Sign in with one email as an organizer and another as a venue. Create a venue, approve it as admin, post a request, send an offer, choose it, confirm it. Do this once on a phone.
3. **Admin → Overview** shows no failed email and no overdue jobs. Mark your test request as a test (**Admin → Requests → the request → Flags**) so it stays out of the pilot numbers.

## Turning on paid mode (optional, later)

The pilot is free and needs none of this.

1. In Stripe, create a recurring **Price** for the venue subscription.
2. Add a webhook to `https://<your-domain>/api/webhooks/stripe` for `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`.
3. Add `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `STRIPE_PRICE_ID` in Vercel and redeploy.
4. In **Admin → Settings**, set the price shown to venues and switch the mode to **paid**.

## Later updates

- **Code:** merging to `main` deploys automatically on Vercel.
- **Database:** add a new numbered file to `supabase/migrations` (never edit one that has already run in production), then run `npx supabase db push`. Push the database change **before** the code that needs it.
