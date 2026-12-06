import type { Metadata } from "next";
import Link from "next/link";
import { Badge, EmptyState } from "@/components/ui";
import { headcount, shortInstant } from "@/lib/format";
import { KINDS, REQUEST_STATUS } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Requests" };

type Row = {
  id: string; occasion: string; status: string; kind: string; area_label: string; headcount_min: number; headcount_max: number;
  time_zone: string; published_at: string; response_deadline_at: string; is_test: boolean; is_spam: boolean; source: string | null; waves_sent: number;
};

export default async function AdminRequestsPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("requests")
    .select("id, occasion, status, kind, area_label, headcount_min, headcount_max, time_zone, published_at, response_deadline_at, is_test, is_spam, source, waves_sent")
    .order("published_at", { ascending: false })
    .limit(200);
  const rows = (data ?? []) as Row[];

  if (rows.length === 0) return <EmptyState title="No requests yet" />;

  return (
    <>
      <h1 className="text-lg font-semibold">Latest requests</h1>
      <p className="mt-1 text-sm text-muted">The newest 200. Opening a request&apos;s history is recorded in the audit log.</p>
      <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full min-w-[44rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th scope="col" className="px-3 py-2 font-medium">Request</th>
              <th scope="col" className="px-3 py-2 font-medium">Status</th>
              <th scope="col" className="px-3 py-2 font-medium">Area</th>
              <th scope="col" className="px-3 py-2 font-medium">Published</th>
              <th scope="col" className="px-3 py-2 font-medium">Deadline</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const status = REQUEST_STATUS[row.status] ?? { label: row.status, tone: "neutral" as const };
              return (
                <tr key={row.id} className="border-b border-line align-top last:border-0">
                  <td className="px-3 py-2">
                    <Link href={`/admin/requests/${row.id}`} className="font-medium text-brand-800 underline">
                      {row.occasion}
                    </Link>
                    <p className="text-muted">
                      {headcount(row.headcount_min, row.headcount_max)} · {KINDS[row.kind] ?? row.kind}
                      {row.source ? ` · via ${row.source}` : ""}
                    </p>
                  </td>
                  <td className="px-3 py-2">
                    <span className="flex flex-wrap gap-1">
                      <Badge tone={status.tone}>{status.label}</Badge>
                      {row.is_test ? <Badge>Test</Badge> : null}
                      {row.is_spam ? <Badge tone="bad">Spam</Badge> : null}
                      {row.status === "open" && row.waves_sent === 0 ? <Badge tone="warn">Not matched yet</Badge> : null}
                    </span>
                  </td>
                  <td className="px-3 py-2">{row.area_label}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{shortInstant(row.published_at, row.time_zone)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{shortInstant(row.response_deadline_at, row.time_zone)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
