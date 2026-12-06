import type { Metadata } from "next";
import { runCommand } from "@/app/actions/command";
import { ActionForm, SubmitButton } from "@/components/forms";
import { RequestWizard, WizardShell } from "@/components/request-wizard";
import { Card, Field, Input, Notice } from "@/components/ui";
import { getPublicConfig } from "@/lib/config";
import { todayIn } from "@/lib/format";
import { getViewer } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Find my venue",
  description: "Tell us about your group event and get offers from restaurants and venues.",
  robots: { index: false },
};

export default async function NewRequestPage({ searchParams }: PageProps<"/request/new">) {
  const params = await searchParams;
  const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
  const [config, viewer] = await Promise.all([getPublicConfig(), getViewer()]);

  if (!config) {
    return (
      <WizardShell title="Find my venue">
        <Notice tone="bad" role="alert" title="We can't load the form right now">
          This is a problem on our side. Please try again in a few minutes.
        </Notice>
      </WizardShell>
    );
  }

  const area = config.areas.find((a) => a.slug === one(params.area)) ?? config.areas[0];
  if (!area || !area.accepting_requests) {
    return (
      <WizardShell
        title="We're not open in your area yet"
        lead="We're signing up restaurants and venues around Portland now. Leave your email and we'll tell you the day requests open."
      >
        <Card>
          <ActionForm action={runCommand} hidden={{ _command: "join_waitlist", area_slug: area?.slug ?? "portland" }} className="space-y-4" resetOnSuccess>
            <Field label="Email address" htmlFor="waitlist-email" hint="One email when we open. Nothing else.">
              <Input id="waitlist-email" name="email" type="email" autoComplete="email" required defaultValue={viewer?.email ?? ""} />
            </Field>
            <SubmitButton pendingLabel="Adding you…">Tell me when it opens</SubmitButton>
          </ActionForm>
        </Card>
      </WizardShell>
    );
  }

  const kind = one(params.kind);
  return (
    <WizardShell title="Find my venue" lead="Answer a few questions. Venues that fit reply with real offers.">
      <RequestWizard
        places={area.places}
        areaName={area.name}
        today={todayIn(area.time_zone)}
        signedIn={Boolean(viewer)}
        maxOffers={config.max_offers}
        defaults={{
          kind: kind === "meal" || kind === "activity" || kind === "either" ? kind : "",
          source: one(params.source).slice(0, 80),
          referral_code: one(params.ref).slice(0, 40),
        }}
      />
    </WizardShell>
  );
}
