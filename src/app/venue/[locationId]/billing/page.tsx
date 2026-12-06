import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { startCheckout } from "@/app/actions/billing";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Notice, Section } from "@/components/ui";
import { instant, localDate, money } from "@/lib/format";
import { load } from "@/lib/rpc";
import type { VenueUsage } from "@/lib/types";
import { requireLocation } from "@/lib/venue";

export const metadata: Metadata = { title: "Usage and billing", robots: { index: false } };

const ENTRY_KINDS: Record<string, string> = {
  proposal: "Request answered",
  void: "Credit for a removed offer",
  adjustment: "Adjustment by our team",
};

const SUBSCRIPTION: Record<string, { label: string; tone: "good" | "warn" | "neutral" | "bad" }> = {
  none: { label: "No subscription", tone: "neutral" },
  active: { label: "Active", tone: "good" },
  past_due: { label: "Payment overdue", tone: "warn" },
  canceled: { label: "Cancelled", tone: "bad" },
};

export default async function VenueBillingPage({ params, searchParams }: PageProps<"/venue/[locationId]/billing">) {
  const { locationId } = await params;
  const query = await searchParams;
  await requireLocation(locationId, "/billing");
  const usage = await load<VenueUsage>("venue_usage", { p_location_id: locationId });
  if (!usage) notFound();

  const paid = usage.billing_mode === "paid";
  const subscribed = ["active", "past_due"].includes(usage.subscription_status);
  const remaining = Math.max(0, usage.free_proposals_per_period - usage.used);
  const subscription = SUBSCRIPTION[usage.subscription_status] ?? SUBSCRIPTION.none;

  return (
    <>
      <h1 className="sr-only">Usage and billing</h1>
      {query.checkout === "success" ? (
        <Notice tone="good" role="status" title="Thanks. Your subscription is being set up" className="mb-4">
          It can take a minute to show here. You can keep sending offers.
        </Notice>
      ) : null}
      {query.checkout === "cancelled" ? (
        <Notice tone="neutral" role="status" className="mb-4">
          Checkout was cancelled. Nothing was charged.
        </Notice>
      ) : null}

      <Section title={paid ? "Your plan" : "Free pilot"} id="plan">
        <Card>
          {paid ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-base font-semibold">{subscribed ? "Unlimited offers" : `${usage.free_proposals_per_period} free requests answered each month`}</p>
                <Badge tone={subscription.tone}>{subscription.label}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted">
                {subscribed
                  ? usage.subscription_period_end
                    ? `Renews ${instant(usage.subscription_period_end)}.`
                    : "Your subscription is active."
                  : `After that, a subscription is ${money(usage.subscription_price_cents)} per month for unlimited offers. Revising an offer never counts.`}
              </p>
              {usage.subscription_status === "past_due" ? (
                <Notice tone="warn" className="mt-3">
                  Your last payment didn&apos;t go through. Update your payment method to keep sending offers.
                </Notice>
              ) : null}
              {!subscribed && usage.can_manage_billing ? (
                <ActionForm action={startCheckout} className="mt-4" hidden={{ location_id: locationId }}>
                  <SubmitButton pendingLabel="Opening checkout…">Subscribe for {money(usage.subscription_price_cents)} a month</SubmitButton>
                </ActionForm>
              ) : null}
              {!subscribed && !usage.can_manage_billing ? (
                <p className="mt-3 text-sm text-muted">Ask an owner or someone with billing rights to subscribe.</p>
              ) : null}
            </>
          ) : (
            <>
              <p className="text-base font-semibold">Sending offers is free during our pilot.</p>
              <p className="mt-1 text-sm text-muted">
                We count the requests you answer so you can see what you&apos;d use. We&apos;ll give you plenty of notice before any pricing starts,
                and you will never be charged without agreeing first.
              </p>
            </>
          )}
        </Card>
      </Section>

      <Section title="This period" id="usage" description={`${localDate(usage.period_start, { year: true })} to ${localDate(usage.period_end, { year: true })}`}>
        <Card>
          <dl className="grid grid-cols-2 gap-4 text-center sm:max-w-md">
            <div className="rounded-lg bg-surface p-3">
              <dd className="text-2xl font-bold">{usage.used}</dd>
              <dt className="text-sm text-muted">Requests answered</dt>
            </div>
            <div className="rounded-lg bg-surface p-3">
              <dd className="text-2xl font-bold">{paid && !subscribed ? remaining : "∞"}</dd>
              <dt className="text-sm text-muted">{paid && !subscribed ? "Free answers left" : "No limit"}</dt>
            </div>
          </dl>
          <p className="mt-3 text-sm text-muted">One count per request you answer, however many packages or revisions you send.</p>
        </Card>
      </Section>

      <Section title="History" id="history">
        <Card>
          {usage.entries.length === 0 ? (
            <p className="text-sm text-muted">Nothing yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-96 text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th scope="col" className="py-1.5 font-medium">Date</th>
                    <th scope="col" className="py-1.5 font-medium">What</th>
                    <th scope="col" className="py-1.5 font-medium">Request</th>
                    <th scope="col" className="py-1.5 text-right font-medium">Count</th>
                  </tr>
                </thead>
                <tbody>
                  {usage.entries.map((entry, index) => (
                    <tr key={index} className="border-b border-line align-top">
                      <td className="py-1.5 pr-3 whitespace-nowrap">{instant(entry.created_at, undefined, { zone: false })}</td>
                      <td className="py-1.5 pr-3">
                        {ENTRY_KINDS[entry.kind] ?? entry.kind}
                        {entry.note ? <span className="text-muted"> · {entry.note}</span> : null}
                      </td>
                      <td className="py-1.5 pr-3">{entry.occasion ?? ""}</td>
                      <td className="py-1.5 text-right tabular-nums">{entry.quantity > 0 ? `+${entry.quantity}` : entry.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </Section>
    </>
  );
}
