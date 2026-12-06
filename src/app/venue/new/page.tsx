import type { Metadata } from "next";
import { createVenue } from "@/app/actions/venue";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Checkbox, Container, Field, Input, Notice, PageHeader, Select, Textarea } from "@/components/ui";
import { getPublicConfig } from "@/lib/config";
import { VENUE_TYPES } from "@/lib/labels";
import { requireViewer } from "@/lib/supabase/server";
import { getVenueHome } from "@/lib/venue";

export const metadata: Metadata = { title: "Add your venue", robots: { index: false } };

export default async function NewVenuePage() {
  const viewer = await requireViewer("/venue/new");
  const [config, home] = await Promise.all([getPublicConfig(), getVenueHome()]);
  const areas = config?.areas ?? [];
  const ownedOrgs = (home?.organizations ?? []).filter((o) => o.role === "owner");

  return (
    <Container size="narrow">
      <PageHeader
        back={{ href: "/venue", label: "Your venues" }}
        title="Add your venue"
        description="Tell us the basics. We review every venue before it receives event requests, usually within one business day."
      />
      {!viewer.email_verified ? (
        <Notice tone="warn" className="mb-4" title="Confirm your email first">
          Sign out and sign in again with the code we email you, then come back to this page.
        </Notice>
      ) : null}
      <Card>
        <ActionForm action={createVenue} className="space-y-5">
          <Field label="Venue name" htmlFor="name">
            <Input id="name" name="name" required minLength={2} maxLength={120} autoComplete="organization" />
          </Field>
          <Field label="Type of venue" htmlFor="venue_type">
            <Select id="venue_type" name="venue_type" defaultValue="restaurant">
              {Object.entries(VENUE_TYPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Neighborhood or city" htmlFor="place_id" hint="Pick the closest match. We use it to send you nearby requests.">
            <Select id="place_id" name="place_id" required defaultValue="">
              <option value="" disabled>
                Choose…
              </option>
              {areas.map((area) => (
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
          <Field label="Street address" htmlFor="address_line" optional hint="Shared with an organizer only after a booking is confirmed.">
            <Input id="address_line" name="address_line" maxLength={200} autoComplete="street-address" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="City" htmlFor="city" optional>
              <Input id="city" name="city" maxLength={80} autoComplete="address-level2" />
            </Field>
            <Field label="ZIP code" htmlFor="postal_code" optional>
              <Input id="postal_code" name="postal_code" maxLength={20} autoComplete="postal-code" />
            </Field>
          </div>
          <Field label="Venue phone" htmlFor="phone" optional>
            <Input id="phone" name="phone" type="tel" maxLength={40} autoComplete="tel" />
          </Field>
          <Field label="Website" htmlFor="website_url" optional hint="Starts with https://">
            <Input id="website_url" name="website_url" type="url" maxLength={500} placeholder="https://" />
          </Field>
          <Field label="Short description" htmlFor="description" optional hint="One or two sentences organizers will see with your offers.">
            <Textarea id="description" name="description" rows={3} maxLength={2000} />
          </Field>

          {ownedOrgs.length > 0 ? (
            <Field label="Business" htmlFor="org_id" hint="Add this venue to a business you already manage, or start a new one.">
              <Select id="org_id" name="org_id" defaultValue={ownedOrgs[0].id}>
                {ownedOrgs.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
                <option value="">A new business</option>
              </Select>
            </Field>
          ) : null}

          <fieldset className="space-y-4 rounded-lg border border-line p-4">
            <legend className="px-1 text-sm font-semibold">Show us you represent this venue</legend>
            <Field label="Your role there" htmlFor="role_at_venue">
              <Input id="role_at_venue" name="role_at_venue" required minLength={2} maxLength={80} placeholder="Owner, general manager, events manager…" />
            </Field>
            <Field
              label="How can we check?"
              htmlFor="evidence"
              hint="For example: your work email matches the venue's website, your name is on the venue's contact page, or a number we can call."
            >
              <Textarea id="evidence" name="evidence" required minLength={5} maxLength={2000} rows={3} />
            </Field>
            <Checkbox name="authorized" required label="I'm authorized to send offers and accept bookings for this venue." />
          </fieldset>

          <SubmitButton pendingLabel="Adding your venue…">Add venue</SubmitButton>
        </ActionForm>
      </Card>
    </Container>
  );
}
