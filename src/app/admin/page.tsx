import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Notice, Section, cx } from "@/components/ui";
import { instant } from "@/lib/format";
import { load } from "@/lib/rpc";

type Dashboard = {
  generated_at: string;
  ops: Record<string, number>;
  pilot: {
    qualified_requests: number;
    mature_24h: number;
    two_offers_24h: number;
    mature_14d: number;
    booked_14d: number;
    median_minutes_to_first_offer: number | null;
    cancelled_bookings: number;
    by_segment: { segment: string; requests: number; with_offer: number; booked: number }[];
    by_source: { source: string; requests: number }[];
  };
};

/** Each health number: what it means, where to act, and when it is a problem. */
const OPS: { key: string; label: string; href: string; bad?: (n: number) => boolean; help: string }[] = [
  { key: "claims_waiting", label: "Venue claims to review", href: "/admin/venues", bad: (n) => n > 0, help: "New venues waiting for verification." },
  { key: "live_venues", label: "Venues receiving requests", href: "/admin/venues", bad: (n) => n === 0, help: "Verified, opted in and active." },
  { key: "open_requests", label: "Open requests", href: "/admin/requests", help: "Currently collecting offers." },
  { key: "zero_invite_requests", label: "Open requests with no venue invited", href: "/admin/requests", bad: (n) => n > 0, help: "Nobody matched. Check supply in that area." },
  { key: "overdue_requests", label: "Requests past their deadline", href: "/admin/ops", bad: (n) => n > 0, help: "Should be closed by the job runner. If this stays above zero, jobs are not running." },
  { key: "confirmations_waiting", label: "Selections awaiting venue confirmation", href: "/admin/requests", help: "Venues have a deadline to confirm." },
  { key: "match_backlog", label: "Jobs due but not run", href: "/admin/ops", bad: (n) => n > 0, help: "Matching waves waiting. Above zero for more than a few minutes means the runner is stuck." },
  { key: "dead_jobs", label: "Jobs that gave up", href: "/admin/ops", bad: (n) => n > 0, help: "Failed every retry. Needs a person." },
  { key: "email_due", label: "Emails overdue", href: "/admin/ops", bad: (n) => n > 0, help: "Queued more than five minutes ago and not sent." },
  { key: "failed_email", label: "Emails failing", href: "/admin/ops", bad: (n) => n > 0, help: "Failed or gave up." },
  { key: "open_reconciliation", label: "Items to reconcile", href: "/admin/ops", bad: (n) => n > 0, help: "Late confirmations and other exceptions." },
  { key: "rejected_provider_events", label: "Rejected billing events", href: "/admin/ops", bad: (n) => n > 0, help: "Billing webhooks we could not apply." },
];

const SEGMENTS: Record<string, string> = { group_meal: "Group meals", private_dining: "Private dining", activity: "Activities" };

function percent(part: number, whole: number): string {
  return whole === 0 ? "n/a" : `${Math.round((part / whole) * 100)}%`;
}

export default async function AdminOverviewPage() {
  const data = await load<Dashboard>("admin_dashboard");
  if (!data) notFound();
  const { ops, pilot } = data;
  const problems = OPS.filter((item) => item.bad?.(ops[item.key] ?? 0) && item.key !== "live_venues");

  return (
    <>
      <h1 className="sr-only">Overview</h1>
      {problems.length === 0 ? (
        <Notice tone="good">Nothing needs attention right now.</Notice>
      ) : (
        <Notice tone="warn" title={`${problems.length} ${problems.length === 1 ? "thing needs" : "things need"} attention`}>
          {problems.map((p) => p.label).join(" · ")}
        </Notice>
      )}

      <Section title="Health" id="health" description={`As of ${instant(data.generated_at)}`}>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {OPS.map((item) => {
            const value = ops[item.key] ?? 0;
            const bad = item.bad?.(value) ?? false;
            return (
              <li key={item.key}>
                <Link href={item.href} className={cx("block h-full rounded-xl border p-4 hover:shadow-md", bad ? "border-amber-400 bg-amber-50" : "border-line bg-white")}>
                  <p className="text-3xl font-bold tabular-nums">{value}</p>
                  <p className="mt-1 text-sm font-semibold">{item.label}</p>
                  <p className="mt-1 text-xs text-muted">{item.help}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Pilot results" id="pilot" description="Real requests only: test and spam requests are left out, and requests nobody matched still count.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <p className="text-3xl font-bold tabular-nums">{pilot.qualified_requests}</p>
            <p className="mt-1 text-sm font-semibold">Qualified requests</p>
          </Card>
          <Card>
            <p className="text-3xl font-bold tabular-nums">{percent(pilot.two_offers_24h, pilot.mature_24h)}</p>
            <p className="mt-1 text-sm font-semibold">Got two or more offers within 24 hours</p>
            <p className="mt-1 text-xs text-muted">
              {pilot.two_offers_24h} of {pilot.mature_24h} requests older than a day
            </p>
          </Card>
          <Card>
            <p className="text-3xl font-bold tabular-nums">{percent(pilot.booked_14d, pilot.mature_14d)}</p>
            <p className="mt-1 text-sm font-semibold">Booked within 14 days</p>
            <p className="mt-1 text-xs text-muted">
              {pilot.booked_14d} of {pilot.mature_14d} requests older than two weeks
            </p>
          </Card>
          <Card>
            <p className="text-3xl font-bold tabular-nums">
              {pilot.median_minutes_to_first_offer === null ? "n/a" : pilot.median_minutes_to_first_offer < 120 ? `${Math.round(pilot.median_minutes_to_first_offer)} min` : `${(pilot.median_minutes_to_first_offer / 60).toFixed(1)} h`}
            </p>
            <p className="mt-1 text-sm font-semibold">Median time to first offer</p>
            <p className="mt-1 text-xs text-muted">{pilot.cancelled_bookings} bookings cancelled</p>
          </Card>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <h3 className="text-sm font-semibold">By type of event</h3>
            {pilot.by_segment.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No requests yet.</p>
            ) : (
              <table className="mt-2 w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th scope="col" className="py-1.5 font-medium">Type</th>
                    <th scope="col" className="py-1.5 text-right font-medium">Requests</th>
                    <th scope="col" className="py-1.5 text-right font-medium">Got an offer</th>
                    <th scope="col" className="py-1.5 text-right font-medium">Booked</th>
                  </tr>
                </thead>
                <tbody>
                  {pilot.by_segment.map((row) => (
                    <tr key={row.segment} className="border-b border-line">
                      <th scope="row" className="py-1.5 text-left font-normal">{SEGMENTS[row.segment] ?? row.segment}</th>
                      <td className="py-1.5 text-right tabular-nums">{row.requests}</td>
                      <td className="py-1.5 text-right tabular-nums">{row.with_offer}</td>
                      <td className="py-1.5 text-right tabular-nums">{row.booked}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <Card>
            <h3 className="text-sm font-semibold">Where requests came from</h3>
            {pilot.by_source.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No requests yet.</p>
            ) : (
              <table className="mt-2 w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th scope="col" className="py-1.5 font-medium">Source</th>
                    <th scope="col" className="py-1.5 text-right font-medium">Requests</th>
                  </tr>
                </thead>
                <tbody>
                  {pilot.by_source.map((row) => (
                    <tr key={row.source} className="border-b border-line">
                      <th scope="row" className="py-1.5 text-left font-normal">{row.source}</th>
                      <td className="py-1.5 text-right tabular-nums">{row.requests}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      </Section>
    </>
  );
}
