import Link from "next/link";
import { VenueNav, type VenueTab } from "@/components/venue-nav";
import { Badge, Container, LinkButton, Notice } from "@/components/ui";
import { LOCATION_STATUS } from "@/lib/labels";
import { notLiveReason, requireLocation } from "@/lib/venue";

export default async function VenueLayout({ children, params }: LayoutProps<"/venue/[locationId]">) {
  const { locationId } = await params;
  const { home, location } = await requireLocation(locationId);
  const base = `/venue/${locationId}`;
  const status = LOCATION_STATUS[location.status] ?? { label: location.status, tone: "neutral" as const };
  const reason = notLiveReason(location);

  const tabs: VenueTab[] = [
    { href: base, label: "Requests", count: location.open_invitations },
    { href: `${base}/bookings`, label: "Bookings", count: location.awaiting_confirmation },
    { href: `${base}/settings`, label: "Settings" },
  ];
  if (location.can.access) tabs.push({ href: `${base}/team`, label: "Team" });
  tabs.push({ href: `${base}/billing`, label: home.billing_mode === "paid" ? "Billing" : "Usage" });

  return (
    <Container size="wide">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          {home.locations.length > 1 ? (
            <Link href="/venue" className="inline-flex min-h-11 items-center text-sm font-medium text-brand-800 hover:underline">
              <span aria-hidden="true">←&nbsp;</span>All venues
            </Link>
          ) : null}
          <p className="flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight">
            {location.name}
            <Badge tone={reason ? status.tone : "good"}>{reason ? status.label : "Receiving requests"}</Badge>
          </p>
        </div>
      </div>
      <VenueNav tabs={tabs} base={base} />
      {reason ? (
        <Notice tone={location.status === "suspended" ? "bad" : "warn"} title={reason.title} className="mb-6">
          <p>{reason.body}</p>
          {reason.action === "settings" ? (
            <LinkButton href={`${base}/settings`} variant="secondary" className="mt-3">
              Go to settings
            </LinkButton>
          ) : null}
        </Notice>
      ) : null}
      {children}
    </Container>
  );
}
