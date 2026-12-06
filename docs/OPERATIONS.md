# Operations runbook

How to keep Party Venue Finder healthy once it is live, and what to do when something goes wrong. Everything here is done from the admin tools at `/admin` unless it says otherwise.

## Daily check (two minutes)

Open **Admin → Overview**. The top of the page lists anything that needs attention. Each line has an owner (during the pilot: the operator on duty, which is you) and a fix:

| Alert | What it means | What to do |
| --- | --- | --- |
| Requests waiting to be matched / jobs overdue | The every-minute job runner is behind or stopped. | See "Background jobs stopped" below. |
| Requests with no offers past their deadline | Venues didn't reply. | Open the request (**Admin → Requests**), look at **Matching** to see who was invited and why others weren't. Phone a suitable venue, or email the organizer with alternatives. |
| Selections awaiting venue confirmation | An organizer chose an offer and the venue hasn't confirmed. | Call the venue. If they don't confirm by the deadline the system reopens the request automatically and tells the organizer. |
| Emails failing | An email was rejected several times. | **Admin → Operations → Emails failing.** Read the error. Fix the cause (usually sender configuration), then press retry. |
| Rejected provider events | A webhook arrived with a bad signature or unknown content. | Check `EMAIL_WEBHOOK_SECRET` / `STRIPE_WEBHOOK_SECRET` match the provider's dashboard. |
| Items to reconcile | Something the system refused to decide alone (for example, a billing event for an unknown venue). | **Admin → Operations → To reconcile.** Investigate, act, then record what you did and mark it resolved. |
| Venue claims to review | A new venue is waiting for approval. | **Admin → Venues → Claims to review.** Approve only if you're confident this person can commit the venue to a booking. Then set its map coordinates. |

## Common problems

### Nobody is receiving sign-in codes

Sign-in codes are sent by Supabase, not by the website. In the Supabase dashboard check **Authentication → Emails → SMTP Settings** (custom SMTP must be on) and **Logs → Auth**. Check your email provider's dashboard for rejected messages and that the sender domain is still verified.

### Notification emails aren't arriving

1. **Admin → Operations → Emails failing** shows the provider's error for each failed email.
2. If nothing is failing but nothing is sent, the job runner is not running: see the next section.
3. If one person isn't getting email, look for them under **Addresses we no longer email**. They were added after a bounce or spam complaint. Remove them only if they ask.

Failed emails retry on their own with a growing delay. After the last attempt they stop and wait for you; pressing retry starts them again. An email is never sent twice for the same event, so retrying is always safe.

### Background jobs stopped

Two things run every minute:

- `private.tick()` inside the database: invites venues, expires offers and selections, queues reminders.
- `private.call_web_tick()`: asks the website (`/api/jobs/tick`) to send queued email.

To check them, run in the Supabase SQL editor:

```sql
select jobname, schedule, active from cron.job where jobname like 'pvf-%';
select jobname, status, return_message, start_time
  from cron.job_run_details d join cron.job j using (jobid)
  where j.jobname like 'pvf-%' order by start_time desc limit 10;
select private.call_web_tick();
```

- `call_web_tick` returns `skipped: …` → the Vault secrets `pvf_tick_url` / `pvf_cron_secret` are missing (see the deployment guide, step 4).
- It returns `called` but email still doesn't move → open `https://<your-domain>/api/jobs/tick` with the header `Authorization: Bearer <CRON_SECRET>`. A `401` means `CRON_SECRET` in Vercel doesn't match the Vault secret. A reply containing `"ran": false` tells you why (most often `JOB_SECRET` in Vercel doesn't match the hash stored in `private.app_secrets`).
- Individual stuck jobs can be retried from **Admin → Operations → Jobs needing attention**.

### A venue or organizer reports a wrong booking

Open the request in **Admin → Requests**. **History** shows every event with who did it and when. A confirmed booking keeps an exact copy of the offer as it was accepted, so later edits can't change what was agreed. Changes after confirmation need both sides to accept a new version.

### A spam or test request

**Admin → Requests → the request → Flags.** Marking as spam closes the request. Test and spam requests are left out of the pilot numbers.

### A misbehaving venue

**Admin → Venues**: set the venue to paused (it stops receiving requests), or suspend the whole organization. You can also remove a single offer from a request's admin page; the organizer is told.

## Changing who is an admin

Admins are rows in `public.platform_admins`. Add or remove them in the Supabase SQL editor:

```sql
insert into public.platform_admins (user_id) select id from auth.users where email = '<email>';
delete from public.platform_admins where user_id = (select id from auth.users where email = '<email>');
```

## Rotating secrets

- **`JOB_SECRET`:** make a new value, update it in Vercel, redeploy, then update the hash (deployment guide, step 4.1). Jobs pause between those two steps and catch up afterwards.
- **`CRON_SECRET`:** update it in Vercel and redeploy, then in SQL: `select vault.update_secret((select id from vault.secrets where name = 'pvf_cron_secret'), '<new value>');`
- **Email / Stripe keys:** replace in the provider's dashboard and in Vercel, redeploy.

## Rolling back a bad release

**Website.** In Vercel, open **Deployments**, find the last good one and choose **Promote to Production** (instant rollback). This doesn't touch data.

**Database.** Migrations only go forward. If a migration causes trouble:

1. Roll the website back first if the new code is the problem.
2. Write a new migration that undoes the change, test it locally (`npm run db:reset`, `npm run test:db`), then `npx supabase db push`.
3. Restoring a database backup is the last resort, because it discards everything that happened after the backup, including confirmed bookings. Before restoring, export what would be lost:

   ```sql
   select * from public.bookings where confirmed_at > '<backup time>';
   select * from public.selections where created_at > '<backup time>';
   ```

   After restoring, re-enter those bookings with the venues and organizers by hand and tell them what happened. Note that Supabase's free plan keeps no downloadable backups; use a paid plan (daily backups, optional point-in-time recovery) before you rely on real bookings.

**Replays are safe.** Publishing, selecting, confirming, billing events and email delivery all carry an idempotency key, so a retried or replayed action never creates a second booking or a second email. A confirmed booking stays confirmed through a website rollback or a job replay.

## Pilot numbers

**Admin → Overview → Pilot results** reports, for genuine requests in the enabled area (tests and spam excluded, zero-match requests included): how many received two offers within 24 hours, how many became confirmed bookings within 14 days, and time to first and second offer, split by group meals, private dining and activities. The first-50-requests targets from the product brief are 70% with two offers in 24 hours and 20% booked within 14 days.

## Privacy requests

When someone asks for their account to be deleted, use **Admin → Operations → Erase a person's data** and enter the email address they sign in with. This removes their name, email address, phone number, free-text notes and messages, signs them out for good, and stops all email to them. Past bookings and offers stay as anonymous records, because the other side (the venue or the organizer) relies on them.

The tool refuses while the person still has an open request, a selection waiting, or an upcoming booking, and tells you which. Close or cancel those with them first. If the person is the only owner of a venue team that has other members, another member must be made an owner first. If they are the only member, the venue is suspended so it stops receiving requests.

Record the request and the date you completed it. To give someone a copy of their data, export their rows from the Supabase dashboard (tables `profiles`, `requests`, `selections`, `bookings`, `messages`).
