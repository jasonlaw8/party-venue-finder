import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { runCommand } from "@/app/actions/command";
import { addBlackout, archiveTemplate, deleteBlackout, saveHours, saveSpace, setNotify, setOptIn, setSpaceActive, updateLocation } from "@/app/actions/venue";
import { ActionForm, CopyButton, Details, SubmitButton } from "@/components/forms";
import { Badge, Card, Checkbox, Field, Input, Notice, Section, Select, Textarea } from "@/components/ui";
import { FeatureFields, WEEKDAYS } from "@/components/venue-settings";
import { getPublicConfig } from "@/lib/config";
import { env } from "@/lib/env";
import { localDate, money } from "@/lib/format";
import { AGE_POLICIES, SPACE_KINDS } from "@/lib/labels";
import { centsToDollars } from "@/lib/offer-draft";
import { createClient } from "@/lib/supabase/server";
import type { BlackoutRow, LocationRow, ServiceWindowRow, SpaceRow } from "@/lib/types";
import { requireLocation } from "@/lib/venue";

export const metadata: Metadata = { title: "Venue settings", robots: { index: false } };

function SpaceForm({ locationId, space }: { locationId: string; space?: SpaceRow }) {
  const id = space?.id ?? "new";
  return (
    <ActionForm action={saveSpace} className="space-y-4" resetOnSuccess={!space} hidden={{ location_id: locationId, space_id: space?.id }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor={`space-${id}-name`}>
          <Input id={`space-${id}-name`} name="name" required maxLength={120} defaultValue={space?.name ?? ""} placeholder="Back room" />
        </Field>
        <Field label="Kind of space" htmlFor={`space-${id}-kind`}>
          <Select id={`space-${id}-kind`} name="kind" defaultValue={space?.kind ?? "private_room"}>
            {Object.entries(SPACE_KINDS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Seated" htmlFor={`space-${id}-seated`} hint="Most guests">
          <Input id={`space-${id}-seated`} name="seated_capacity" inputMode="numeric" defaultValue={space?.seated_capacity ?? ""} />
        </Field>
        <Field label="Standing" htmlFor={`space-${id}-standing`} hint="Most guests">
          <Input id={`space-${id}-standing`} name="standing_capacity" inputMode="numeric" defaultValue={space?.standing_capacity ?? ""} />
        </Field>
        <Field label="Activity" htmlFor={`space-${id}-active`} hint="Most taking part">
          <Input id={`space-${id}-active`} name="active_capacity" inputMode="numeric" defaultValue={space?.active_capacity ?? ""} />
        </Field>
        <Field label="Smallest group" htmlFor={`space-${id}-min`} hint="Guests">
          <Input id={`space-${id}-min`} name="min_guests" inputMode="numeric" defaultValue={space?.min_guests ?? 1} />
        </Field>
      </div>
      <fieldset>
        <legend className="text-sm font-semibold">What can groups do here?</legend>
        <div className="flex flex-wrap gap-x-6">
          <Checkbox name="offers_meal" defaultChecked={space?.offers_meal ?? true} label="Meals and drinks" />
          <Checkbox name="offers_activity" defaultChecked={space?.offers_activity ?? false} label="An activity" />
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Usual food and drink minimum ($)" htmlFor={`space-${id}-fb`} optional hint="Used to avoid sending you requests far below it.">
          <Input id={`space-${id}-fb`} name="fb_minimum" inputMode="decimal" defaultValue={centsToDollars(space?.fb_minimum_cents)} />
        </Field>
        <Field label="Usual room fee ($)" htmlFor={`space-${id}-fee`} optional>
          <Input id={`space-${id}-fee`} name="room_fee" inputMode="decimal" defaultValue={centsToDollars(space?.room_fee_cents)} />
        </Field>
      </div>
      <Field label="Description" htmlFor={`space-${id}-description`} optional>
        <Textarea id={`space-${id}-description`} name="description" rows={2} maxLength={2000} defaultValue={space?.description ?? ""} />
      </Field>
      <Details summary="Features that differ in this space">
        <FeatureFields values={space?.features ?? {}} idPrefix={`space-${id}-feature`} inherit />
      </Details>
      <SubmitButton pendingLabel="Saving…">{space ? "Save space" : "Add space"}</SubmitButton>
    </ActionForm>
  );
}

export default async function VenueSettingsPage({ params, searchParams }: PageProps<"/venue/[locationId]/settings">) {
  const { locationId } = await params;
  const query = await searchParams;
  const { location: summary, organization } = await requireLocation(locationId, "/settings");
  const supabase = await createClient();
  const [locationResult, spacesResult, windowsResult, blackoutsResult, templatesResult, config] = await Promise.all([
    supabase.from("locations").select("*").eq("id", locationId).maybeSingle(),
    supabase.from("spaces").select("*").eq("location_id", locationId).order("active", { ascending: false }).order("position").order("name"),
    supabase.from("service_windows").select("id, weekday, start_time, end_time, space_id").eq("location_id", locationId).is("space_id", null).order("weekday"),
    supabase.from("blackouts").select("id, space_id, start_date, end_date, reason").eq("location_id", locationId).order("start_date"),
    supabase.from("offer_templates").select("id, name").eq("location_id", locationId).is("archived_at", null).order("name"),
    getPublicConfig(),
  ]);
  const location = locationResult.data as LocationRow | null;
  if (!location) notFound();
  const spaces = (spacesResult.data ?? []) as SpaceRow[];
  const windows = (windowsResult.data ?? []) as ServiceWindowRow[];
  const blackouts = (blackoutsResult.data ?? []) as BlackoutRow[];
  const templates = (templatesResult.data ?? []) as { id: string; name: string }[];
  const canManage = summary.can.manage;
  const today = new Date().toISOString().slice(0, 10);
  const activeSpaces = spaces.filter((s) => s.active);
  const referralUrl = `${env.siteUrl}/request/new?ref=${location.referral_code}`;

  return (
    <>
      <h1 className="sr-only">Venue settings</h1>
      {query.created ? (
        <Notice tone="good" role="status" title="Thanks. Your venue is in review" className="mb-4">
          While we check your details, add your spaces and features below. The more complete this is, the better your matches will be.
        </Notice>
      ) : null}
      {!canManage ? (
        <Notice tone="neutral" className="mb-4">
          You can view these settings. Only owners and managers can change them.
        </Notice>
      ) : null}

      <Section title="Receiving requests" id="status">
        <Card>
          {location.status === "verified" ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">
                {location.opted_in
                  ? "You're opted in. We send you event requests that fit your spaces."
                  : "You're paused. Opt in to receive event requests that fit your spaces."}
              </p>
              {canManage ? (
                <ActionForm action={setOptIn} hidden={{ location_id: locationId, opted_in: location.opted_in ? "no" : "yes" }}>
                  <SubmitButton variant={location.opted_in ? "secondary" : "primary"} pendingLabel="Saving…">
                    {location.opted_in ? "Pause requests" : "Opt in to requests"}
                  </SubmitButton>
                </ActionForm>
              ) : null}
            </div>
          ) : location.status === "draft" ? (
            <>
              <p className="text-sm">{location.status_note ?? "We couldn't verify this venue from the details you gave."} Send us updated details below.</p>
              {canManage ? (
                <ActionForm action={runCommand} className="mt-3 space-y-4" hidden={{ _command: "resubmit_claim", location_id: locationId }}>
                  <Field label="Your role at the venue" htmlFor="claim-role">
                    <Input id="claim-role" name="role_at_venue" required minLength={2} maxLength={80} />
                  </Field>
                  <Field label="How can we check?" htmlFor="claim-evidence">
                    <Textarea id="claim-evidence" name="evidence" required minLength={5} maxLength={2000} rows={3} />
                  </Field>
                  <SubmitButton pendingLabel="Sending…">Send for review</SubmitButton>
                </ActionForm>
              ) : null}
            </>
          ) : (
            <p className="text-sm">
              {location.status === "pending_review"
                ? "We're reviewing your venue. You'll be able to opt in to requests as soon as it's verified."
                : (location.status_note ?? "This venue can't receive requests right now. Contact support for help.")}
            </p>
          )}
          {organization ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-sm">
                {organization.notify_opportunities ? "You get an email for each new event request." : "You don't get emails for new event requests."}
              </p>
              <ActionForm action={setNotify} hidden={{ membership_id: organization.membership_id, notify: organization.notify_opportunities ? "no" : "yes" }}>
                <SubmitButton variant="secondary" pendingLabel="Saving…">
                  {organization.notify_opportunities ? "Turn off my emails" : "Email me new requests"}
                </SubmitButton>
              </ActionForm>
            </div>
          ) : null}
        </Card>
      </Section>

      <Section title="Spaces" id="spaces" description="Each request is matched to a space by group size and privacy. Add every area you'd host a group in.">
        <ul className="space-y-3">
          {spaces.map((space) => (
            <li key={space.id}>
              <Details
                summary={
                  <span className="flex flex-wrap items-center gap-2">
                    {space.name}
                    <span className="font-normal text-muted">
                      {SPACE_KINDS[space.kind] ?? space.kind}
                      {space.seated_capacity ? ` · seats ${space.seated_capacity}` : ""}
                      {space.standing_capacity ? ` · ${space.standing_capacity} standing` : ""}
                      {space.fb_minimum_cents ? ` · ${money(space.fb_minimum_cents)} minimum` : ""}
                    </span>
                    {space.active ? null : <Badge>Archived</Badge>}
                  </span>
                }
              >
                {canManage ? (
                  <>
                    <SpaceForm locationId={locationId} space={space} />
                    <ActionForm
                      action={setSpaceActive}
                      className="mt-4 border-t border-line pt-4"
                      confirm={space.active ? "Archive this space? It won't be matched to new requests. Existing offers are not affected." : undefined}
                      hidden={{ location_id: locationId, space_id: space.id, active: space.active ? "no" : "yes" }}
                    >
                      <SubmitButton variant={space.active ? "danger" : "secondary"} pendingLabel="Saving…">
                        {space.active ? "Archive space" : "Restore space"}
                      </SubmitButton>
                    </ActionForm>
                  </>
                ) : (
                  <p className="text-sm text-muted">{space.description ?? "No description."}</p>
                )}
              </Details>
            </li>
          ))}
        </ul>
        {canManage ? (
          <Details summary="Add a space" className="mt-3" open={activeSpaces.length === 0}>
            <SpaceForm locationId={locationId} />
          </Details>
        ) : null}
      </Section>

      <Section title="Venue details" id="details">
        <Card>
          <ActionForm action={updateLocation} className="space-y-5" hidden={{ location_id: locationId }}>
            <fieldset disabled={!canManage} className="space-y-5">
              <Field label="Venue name" htmlFor="loc-name">
                <Input id="loc-name" name="name" required minLength={2} maxLength={120} defaultValue={location.name} />
              </Field>
              <Field label="Description" htmlFor="loc-description" optional hint="Shown to organizers with your offers.">
                <Textarea id="loc-description" name="description" rows={3} maxLength={2000} defaultValue={location.description ?? ""} />
              </Field>
              <Field label="Street address" htmlFor="loc-address" optional hint="Shared with an organizer only after a booking is confirmed.">
                <Input id="loc-address" name="address_line" maxLength={200} defaultValue={location.address_line ?? ""} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="City" htmlFor="loc-city" optional>
                  <Input id="loc-city" name="city" maxLength={80} defaultValue={location.city ?? ""} />
                </Field>
                <Field label="State" htmlFor="loc-region" optional>
                  <Input id="loc-region" name="region" maxLength={40} defaultValue={location.region ?? ""} />
                </Field>
                <Field label="ZIP code" htmlFor="loc-postal" optional>
                  <Input id="loc-postal" name="postal_code" maxLength={20} defaultValue={location.postal_code ?? ""} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Phone" htmlFor="loc-phone" optional>
                  <Input id="loc-phone" name="phone" type="tel" maxLength={40} defaultValue={location.phone ?? ""} />
                </Field>
                <Field label="Website" htmlFor="loc-website" optional hint="Starts with https://">
                  <Input id="loc-website" name="website_url" type="url" maxLength={500} defaultValue={location.website_url ?? ""} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Booking or deposit link" htmlFor="loc-booking" optional hint="Pre-filled into your offers. Starts with https://">
                  <Input id="loc-booking" name="booking_url" type="url" maxLength={500} defaultValue={location.booking_url ?? ""} />
                </Field>
                <Field label="Reservation system" htmlFor="loc-system" optional hint="For example OpenTable, Tripleseat, Resy.">
                  <Input id="loc-system" name="booking_system" maxLength={60} defaultValue={location.booking_system ?? ""} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Minimum notice (hours)" htmlFor="loc-notice" hint="We won't send requests for events sooner than this.">
                  <Input id="loc-notice" name="min_notice_hours" inputMode="numeric" required defaultValue={location.min_notice_hours} />
                </Field>
                <Field label="Under-21 guests" htmlFor="loc-age">
                  <Select id="loc-age" name="age_policy" defaultValue={location.age_policy}>
                    {Object.entries(AGE_POLICIES).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <fieldset>
                <legend className="text-sm font-semibold">What you offer</legend>
                <p className="mb-3 text-sm text-muted">
                  Organizers can mark these as must-haves. Answer yes or no where you can; with &quot;not sure&quot; we ask you to confirm on each offer.
                </p>
                <FeatureFields values={location.features ?? {}} idPrefix="loc-feature" />
              </fieldset>
              <Field label="Standard cancellation terms" htmlFor="loc-cancel" optional hint="Pre-filled into every new offer. You can change them per offer.">
                <Textarea id="loc-cancel" name="default_cancellation_terms" rows={4} maxLength={4000} defaultValue={location.default_cancellation_terms ?? ""} />
              </Field>
              {canManage ? <SubmitButton pendingLabel="Saving…">Save venue details</SubmitButton> : null}
            </fieldset>
          </ActionForm>
        </Card>
        {canManage && config ? (
          <Card className="mt-3">
            <ActionForm action={runCommand} className="flex flex-wrap items-end gap-3" hidden={{ _command: "set_location_place", location_id: locationId }}>
              <div className="min-w-56 flex-1">
                <Field label="Neighborhood or city" htmlFor="loc-place" hint="Used to match you with nearby requests.">
                  <Select id="loc-place" name="place_id" defaultValue={location.place_id ?? ""} required>
                    {config.areas.map((area) => (
                      <optgroup key={area.id} label={area.name}>
                        {area.places.map((place) => (
                          <option key={place.id} value={place.id}>
                            {place.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </Select>
                </Field>
              </div>
              <SubmitButton variant="secondary" pendingLabel="Saving…">
                Save area
              </SubmitButton>
            </ActionForm>
          </Card>
        ) : null}
      </Section>

      <Section title="When you host groups" id="hours" description="Leave every day unticked if you can host groups at any time. We only send requests that start inside these hours.">
        <Card>
          <ActionForm action={saveHours} hidden={{ location_id: locationId }}>
            <fieldset disabled={!canManage}>
              <legend className="sr-only">Weekly hours for group events</legend>
              <ul className="divide-y divide-line">
                {WEEKDAYS.map((day, index) => {
                  const window = windows.find((w) => w.weekday === index);
                  return (
                    <li key={day} className="grid items-center gap-2 py-2 sm:grid-cols-[10rem_1fr_1fr]">
                      <Checkbox name={`open_${index}`} defaultChecked={Boolean(window)} label={day} />
                      <label className="flex items-center gap-2 text-sm">
                        <span className="w-10 text-muted">From</span>
                        <Input name={`start_${index}`} type="time" defaultValue={window?.start_time.slice(0, 5) ?? "11:00"} aria-label={`${day} from`} />
                      </label>
                      <label className="flex items-center gap-2 text-sm">
                        <span className="w-10 text-muted">Until</span>
                        <Input name={`end_${index}`} type="time" defaultValue={window?.end_time.slice(0, 5) ?? "22:00"} aria-label={`${day} until`} />
                      </label>
                    </li>
                  );
                })}
              </ul>
              {canManage ? (
                <SubmitButton className="mt-3" pendingLabel="Saving…">
                  Save hours
                </SubmitButton>
              ) : null}
            </fieldset>
          </ActionForm>
        </Card>
      </Section>

      <Section title="Closed dates" id="closed" description="Buyouts, holidays, renovations. We won't send requests for these dates.">
        <Card>
          {blackouts.length === 0 ? (
            <p className="text-sm text-muted">No closed dates.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {blackouts.map((blackout) => (
                <li key={blackout.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {localDate(blackout.start_date, { year: true })}
                    {blackout.end_date !== blackout.start_date ? ` – ${localDate(blackout.end_date, { year: true })}` : ""}
                    {blackout.space_id ? ` · ${spaces.find((s) => s.id === blackout.space_id)?.name ?? "one space"}` : " · whole venue"}
                    {blackout.reason ? <span className="text-muted"> · {blackout.reason}</span> : null}
                  </span>
                  {canManage ? (
                    <ActionForm action={deleteBlackout} hidden={{ location_id: locationId, blackout_id: blackout.id }}>
                      <SubmitButton variant="ghost" pendingLabel="Removing…">
                        Remove
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {canManage ? (
            <ActionForm action={addBlackout} resetOnSuccess className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-2" hidden={{ location_id: locationId }}>
              <Field label="First closed date" htmlFor="blackout-start">
                <Input id="blackout-start" name="start_date" type="date" required min={today} />
              </Field>
              <Field label="Last closed date" htmlFor="blackout-end" optional hint="Leave blank for a single day.">
                <Input id="blackout-end" name="end_date" type="date" min={today} />
              </Field>
              <Field label="Which space" htmlFor="blackout-space">
                <Select id="blackout-space" name="space_id" defaultValue="">
                  <option value="">Whole venue</option>
                  {activeSpaces.map((space) => (
                    <option key={space.id} value={space.id}>
                      {space.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Reason" htmlFor="blackout-reason" optional hint="Only your team sees this.">
                <Input id="blackout-reason" name="reason" maxLength={200} />
              </Field>
              <div>
                <SubmitButton variant="secondary" pendingLabel="Adding…">
                  Add closed dates
                </SubmitButton>
              </div>
            </ActionForm>
          ) : null}
        </Card>
      </Section>

      <Section title="Saved packages" id="packages" description="Reusable offer templates. Save one from the offer form on any request.">
        <Card>
          {templates.length === 0 ? (
            <p className="text-sm text-muted">No saved packages yet.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {templates.map((template) => (
                <li key={template.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="font-medium">{template.name}</span>
                  <ActionForm action={archiveTemplate} confirm="Remove this saved package?" hidden={{ location_id: locationId, template_id: template.id }}>
                    <SubmitButton variant="ghost" pendingLabel="Removing…">
                      Remove
                    </SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Section>

      <Section title="Referral link" id="referral" description="Share this with customers planning a group event. We record which requests started from your link.">
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="break-all font-mono text-sm">{referralUrl}</p>
          <CopyButton text={referralUrl} />
        </Card>
      </Section>
    </>
  );
}
