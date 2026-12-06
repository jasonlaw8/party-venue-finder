import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Container, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { headcount, instant, relative } from "@/lib/format";
import { REQUEST_STATUS } from "@/lib/labels";
import { load } from "@/lib/rpc";
import { requireViewer } from "@/lib/supabase/server";
import type { OrganizerRequestSummary } from "@/lib/types";

export const metadata: Metadata = { title: "My requests", robots: { index: false } };

export default async function RequestsPage() {
  await requireViewer("/requests");
  const requests = (await load<OrganizerRequestSummary[]>("organizer_requests")) ?? [];

  return (
    <Container>
      <PageHeader title="My requests" actions={<LinkButton href="/request/new">New request</LinkButton>} />
      {requests.length === 0 ? (
        <EmptyState title="You haven't posted a request yet" action={<LinkButton href="/request/new">Find my venue</LinkButton>}>
          Tell us about your event once and venues that fit will send you offers.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {requests.map((request) => {
            const status = REQUEST_STATUS[request.status] ?? { label: request.status, tone: "neutral" as const };
            return (
              <li key={request.id}>
                <Link href={`/requests/${request.id}`} className="block rounded-xl border border-line bg-white p-5 shadow-sm hover:border-brand-600">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="text-lg font-semibold">{request.occasion}</h2>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    {headcount(request.headcount_min, request.headcount_max)} · {request.area_label}
                    {request.first_date ? ` · ${instant(request.first_date, request.time_zone, { zone: false })}` : ""}
                  </p>
                  <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {request.booking_reference ? <span className="font-medium">Booking {request.booking_reference}</span> : null}
                    <span>
                      {request.offers} {request.offers === 1 ? "offer" : "offers"}
                    </span>
                    {request.unread > 0 ? (
                      <span className="font-semibold text-brand-800">
                        {request.unread} new {request.unread === 1 ? "message" : "messages"}
                      </span>
                    ) : null}
                    {request.status === "open" ? <span className="text-muted">Replies close {relative(request.response_deadline_at)}</span> : null}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Container>
  );
}
