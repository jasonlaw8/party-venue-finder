import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, EmptyState } from "@/components/ui";
import { headcount, money, relative, shortInstant } from "@/lib/format";
import { KINDS, REQUEST_STATUS, matchReasonLabel, type Tone } from "@/lib/labels";
import { load } from "@/lib/rpc";
import type { InboxItem } from "@/lib/types";
import { requireLocation } from "@/lib/venue";

export const metadata: Metadata = { title: "Event requests", robots: { index: false } };

function state(item: InboxItem): { label: string; tone: Tone } {
  if (item.request_status === "selected" && item.my_offers > 0) return { label: "Organizer is deciding", tone: "info" };
  if (item.request_status === "booked") return { label: REQUEST_STATUS.booked?.label ?? "Booked", tone: "neutral" };
  if (!item.open && item.status !== "proposed") return { label: "Closed", tone: "neutral" };
  if (item.needs_reconfirmation) return { label: "Reconfirm your offer", tone: "warn" };
  if (item.status === "proposed") return { label: item.my_offers === 1 ? "Offer sent" : `${item.my_offers} offers sent`, tone: "good" };
  if (item.status === "passed") return { label: "Passed", tone: "neutral" };
  if (item.status === "snoozed") return { label: "Snoozed", tone: "neutral" };
  if (item.slots.taken >= item.slots.max && !item.slots.mine) return { label: "Offers full", tone: "neutral" };
  return { label: item.status === "invited" ? "New" : "Not answered yet", tone: "info" };
}

function budget(item: InboxItem): string {
  if (item.payer === "guests") return "Guests pay their own way";
  if (item.budget_type === "none" || item.budget_cents === null) return "No budget given";
  return item.budget_type === "per_person" ? `${money(item.budget_cents)} per person` : `${money(item.budget_cents)} total`;
}

function Item({ item, base }: { item: InboxItem; base: string }) {
  const badge = state(item);
  return (
    <li>
      <Card className="transition-shadow hover:shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="text-base font-semibold">
            <Link href={`${base}/opportunities/${item.invitation_id}`} className="hover:underline">
              {item.occasion}
            </Link>
          </h3>
          <div className="flex flex-wrap gap-2">
            {item.unread > 0 ? <Badge tone="warn">{item.unread === 1 ? "New message" : `${item.unread} new messages`}</Badge> : null}
            <Badge tone={badge.tone}>{badge.label}</Badge>
          </div>
        </div>
        <p className="mt-1 text-sm text-muted">
          {headcount(item.headcount_min, item.headcount_max)} · {KINDS[item.kind] ?? item.kind} · {item.area_label}
        </p>
        <p className="mt-1 text-sm">
          {item.first_date ? shortInstant(item.first_date, item.time_zone) : "Date to be agreed"}
          {item.date_count > 1 ? ` (+${item.date_count - 1} other ${item.date_count === 2 ? "date" : "dates"})` : ""} · {budget(item)}
        </p>
        {item.open && item.status !== "proposed" && item.reasons.length > 0 ? (
          <p className="mt-2 text-sm text-muted">Why you: {item.reasons.slice(0, 3).map(matchReasonLabel).join(" · ")}</p>
        ) : null}
        {item.open ? (
          <p className="mt-2 text-sm font-medium">
            Respond {relative(item.response_deadline_at)} · {item.slots.taken} of {item.slots.max} offers in
          </p>
        ) : null}
      </Card>
    </li>
  );
}

export default async function VenueInboxPage({ params }: PageProps<"/venue/[locationId]">) {
  const { locationId } = await params;
  const { location } = await requireLocation(locationId);
  const items = (await load<InboxItem[]>("venue_inbox", { p_location_id: locationId })) ?? [];
  const base = `/venue/${locationId}`;

  const todo = items.filter((i) => (i.open && ["invited", "viewed"].includes(i.status)) || i.needs_reconfirmation || (i.unread > 0 && i.status !== "passed"));
  const todoIds = new Set(todo.map((i) => i.invitation_id));
  const active = items.filter((i) => !todoIds.has(i.invitation_id) && (i.status === "proposed" || i.status === "snoozed") && ["open", "selected", "booked"].includes(i.request_status));
  const activeIds = new Set(active.map((i) => i.invitation_id));
  const past = items.filter((i) => !todoIds.has(i.invitation_id) && !activeIds.has(i.invitation_id));

  if (items.length === 0) {
    return (
      <EmptyState title="No event requests yet">
        {location.live
          ? "When an organizer posts an event that fits your space, it appears here and we email you."
          : "Requests appear here once your venue is verified and opted in."}
      </EmptyState>
    );
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="todo-title">
        <h1 id="todo-title" className="text-lg font-semibold">
          Needs your reply
        </h1>
        {todo.length === 0 ? (
          <p className="mt-2 text-sm text-muted">You&apos;re all caught up.</p>
        ) : (
          <ul className="mt-3 grid gap-3 lg:grid-cols-2">
            {todo.map((item) => (
              <Item key={item.invitation_id} item={item} base={base} />
            ))}
          </ul>
        )}
      </section>
      {active.length > 0 ? (
        <section aria-labelledby="active-title">
          <h2 id="active-title" className="text-lg font-semibold">
            Waiting on the organizer
          </h2>
          <ul className="mt-3 grid gap-3 lg:grid-cols-2">
            {active.map((item) => (
              <Item key={item.invitation_id} item={item} base={base} />
            ))}
          </ul>
        </section>
      ) : null}
      {past.length > 0 ? (
        <section aria-labelledby="past-title">
          <h2 id="past-title" className="text-lg font-semibold">
            Past requests
          </h2>
          <ul className="mt-3 grid gap-3 lg:grid-cols-2">
            {past.map((item) => (
              <Item key={item.invitation_id} item={item} base={base} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
