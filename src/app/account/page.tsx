import type { Metadata } from "next";
import { signOut } from "@/app/actions/auth";
import { updateProfile } from "@/app/actions/account";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Button, Card, Checkbox, Container, Field, Input, PageHeader } from "@/components/ui";
import { requireViewer } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

export default async function AccountPage() {
  const viewer = await requireViewer("/account");
  const prefs = viewer.notification_prefs ?? {};

  return (
    <Container size="narrow">
      <PageHeader title="Your account" description={`Signed in as ${viewer.email}`} />
      <Card>
        <ActionForm action={updateProfile} className="space-y-5">
          <Field label="Your name" htmlFor="full_name" optional hint="Shared with a venue only after you select its offer.">
            <Input id="full_name" name="full_name" autoComplete="name" defaultValue={viewer.full_name ?? ""} maxLength={120} />
          </Field>
          <Field label="Phone number" htmlFor="phone" optional>
            <Input id="phone" name="phone" type="tel" autoComplete="tel" defaultValue={viewer.phone ?? ""} maxLength={40} />
          </Field>
          <fieldset>
            <legend className="text-sm font-semibold">Email notifications</legend>
            <p className="text-sm text-muted">Emails about selections, bookings and cancellations are always sent.</p>
            <Checkbox name="notify_updates" defaultChecked={prefs.updates !== "off"} label="Offer and request updates" />
            <Checkbox name="notify_messages" defaultChecked={prefs.messages !== "off"} label="New messages" />
            <Checkbox name="notify_opportunities" defaultChecked={prefs.opportunities !== "off"} label="New event requests for my venue" hint="Only applies to venue staff." />
          </fieldset>
          <SubmitButton pendingLabel="Saving…">Save changes</SubmitButton>
        </ActionForm>
      </Card>
      <form action={signOut} className="mt-6">
        <Button variant="secondary" type="submit">
          Sign out
        </Button>
      </form>
    </Container>
  );
}
