import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { RequestWizard, WizardShell } from "@/components/request-wizard";
import { getPublicConfig } from "@/lib/config";
import { todayIn } from "@/lib/format";
import { draftFromBrief } from "@/lib/request-draft";
import { load } from "@/lib/rpc";
import { requireViewer } from "@/lib/supabase/server";
import type { OrganizerRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Edit your request", robots: { index: false } };

export default async function EditRequestPage({ params }: PageProps<"/requests/[id]/edit">) {
  const { id } = await params;
  await requireViewer(`/requests/${id}/edit`);
  const [data, config] = await Promise.all([load<OrganizerRequest>("organizer_request", { p_request_id: id }), getPublicConfig()]);
  if (!data || !config) notFound();
  if (data.request.status !== "open") redirect(`/requests/${id}`);

  const area = config.areas.find((a) => a.places.some((p) => p.id === data.request.place_id)) ?? config.areas[0];
  return (
    <WizardShell title="Edit your request" lead={data.request.occasion}>
      <RequestWizard
        places={area.places}
        areaName={area.name}
        today={todayIn(area.time_zone)}
        signedIn
        maxOffers={config.max_offers}
        edit={{
          requestId: id,
          revision: data.request.revision_no,
          draft: draftFromBrief(data.request),
          hasOffers: data.offers.some((o) => o.status === "submitted"),
        }}
      />
    </WizardShell>
  );
}
