import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateSettings } from "@/app/actions/admin";
import { runCommand } from "@/app/actions/command";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, Input, Notice, Section, Select } from "@/components/ui";
import { centsToDollars } from "@/lib/offer-draft";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

type Settings = {
  billing_mode: string; free_proposals_per_period: number; subscription_price_cents: number; wave_size: number; max_offers: number;
  response_window_hours: number; wave_interval_hours: number; selection_confirm_hours: number; support_email: string; alert_email: string | null;
};
type Area = { id: string; slug: string; name: string; accepting_requests: boolean };

export default async function AdminSettingsPage() {
  const supabase = await createClient();
  const [settingsResult, areasResult, liveResult] = await Promise.all([
    supabase.from("platform_settings").select("*").maybeSingle(),
    supabase.from("service_areas").select("id, slug, name, accepting_requests").order("name"),
    supabase.from("locations").select("service_area_id").eq("status", "verified").eq("opted_in", true).is("duplicate_of", null),
  ]);
  const settings = settingsResult.data as Settings | null;
  if (!settings) notFound();
  const areas = (areasResult.data ?? []) as Area[];
  const liveByArea = new Map<string, number>();
  for (const row of (liveResult.data ?? []) as { service_area_id: string }[]) liveByArea.set(row.service_area_id, (liveByArea.get(row.service_area_id) ?? 0) + 1);
  const stripeReady = Boolean(env.stripe.secretKey && env.stripe.priceId && env.stripe.webhookSecret);

  return (
    <>
      <h1 className="sr-only">Settings</h1>
      <Section title="Areas" id="areas" description="Organizers can only post requests in areas that are switched on. Everyone else can join the waitlist.">
        <ul className="space-y-2">
          {areas.map((area) => {
            const live = liveByArea.get(area.id) ?? 0;
            return (
              <li key={area.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {area.name} <Badge tone={area.accepting_requests ? "good" : "neutral"}>{area.accepting_requests ? "Taking requests" : "Waitlist only"}</Badge>
                    </p>
                    <p className="text-sm text-muted">
                      {live} verified, opted-in {live === 1 ? "venue" : "venues"}
                    </p>
                  </div>
                  <ActionForm
                    action={runCommand}
                    confirm={
                      area.accepting_requests
                        ? `Stop taking new requests in ${area.name}? Open requests are not affected.`
                        : live < 3
                          ? `${area.name} has only ${live} live ${live === 1 ? "venue" : "venues"}. Organizers may get no offers. Switch on anyway?`
                          : undefined
                    }
                    hidden={{ _command: "admin_set_area", area_id: area.id, accepting: area.accepting_requests ? "no" : "yes" }}
                  >
                    <SubmitButton variant="secondary" pendingLabel="Saving…">
                      {area.accepting_requests ? "Switch to waitlist only" : "Start taking requests"}
                    </SubmitButton>
                  </ActionForm>
                </Card>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Marketplace rules" id="rules">
        <Card>
          <ActionForm action={updateSettings} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Venues invited per wave" htmlFor="wave_size" hint="1 to 20">
                <Input id="wave_size" name="wave_size" inputMode="numeric" required defaultValue={settings.wave_size} />
              </Field>
              <Field label="Hours between waves" htmlFor="wave_interval_hours" hint="1 to 72">
                <Input id="wave_interval_hours" name="wave_interval_hours" inputMode="numeric" required defaultValue={settings.wave_interval_hours} />
              </Field>
              <Field label="Most venues that can offer" htmlFor="max_offers" hint="1 to 10">
                <Input id="max_offers" name="max_offers" inputMode="numeric" required defaultValue={settings.max_offers} />
              </Field>
              <Field label="Hours venues have to respond" htmlFor="response_window_hours" hint="2 to 336">
                <Input id="response_window_hours" name="response_window_hours" inputMode="numeric" required defaultValue={settings.response_window_hours} />
              </Field>
              <Field label="Hours a venue has to confirm" htmlFor="selection_confirm_hours" hint="1 to 168">
                <Input id="selection_confirm_hours" name="selection_confirm_hours" inputMode="numeric" required defaultValue={settings.selection_confirm_hours} />
              </Field>
            </div>

            <fieldset className="space-y-4 rounded-lg border border-line p-4">
              <legend className="px-1 text-sm font-semibold">Venue pricing</legend>
              {!stripeReady ? (
                <Notice tone="warn">
                  Stripe is not fully configured on this deployment (secret key, price ID and webhook secret). In paid mode, venues over the free
                  allowance could not subscribe. Keep the free pilot on until that is set up and tested.
                </Notice>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Mode" htmlFor="billing_mode">
                  <Select id="billing_mode" name="billing_mode" defaultValue={settings.billing_mode}>
                    <option value="free_pilot">Free pilot (count usage, never block)</option>
                    <option value="paid">Paid (subscription after the free allowance)</option>
                  </Select>
                </Field>
                <Field label="Free requests answered per month" htmlFor="free_proposals_per_period">
                  <Input id="free_proposals_per_period" name="free_proposals_per_period" inputMode="numeric" required defaultValue={settings.free_proposals_per_period} />
                </Field>
                <Field label="Subscription price shown ($ per month)" htmlFor="subscription_price" hint="Must match the Stripe price.">
                  <Input id="subscription_price" name="subscription_price" inputMode="decimal" required defaultValue={centsToDollars(settings.subscription_price_cents)} />
                </Field>
              </div>
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Support email shown to customers" htmlFor="support_email">
                <Input id="support_email" name="support_email" type="email" required defaultValue={settings.support_email} />
              </Field>
              <Field label="Where operational alerts go" htmlFor="alert_email" optional hint="New venue claims, late confirmations, failures.">
                <Input id="alert_email" name="alert_email" type="email" defaultValue={settings.alert_email ?? ""} />
              </Field>
            </div>
            <SubmitButton pendingLabel="Saving…">Save settings</SubmitButton>
          </ActionForm>
        </Card>
      </Section>
    </>
  );
}
