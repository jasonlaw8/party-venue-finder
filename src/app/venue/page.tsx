import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, Container, EmptyState, LinkButton, Notice, PageHeader } from "@/components/ui";
import { LOCATION_STATUS, VENUE_TYPES } from "@/lib/labels";
import { requireViewer } from "@/lib/supabase/server";
import { getVenueHome, notLiveReason } from "@/lib/venue";

export const metadata: Metadata = { title: "Your venues", robots: { index: false } };

export default async function VenueHomePage() {
  await requireViewer("/venue");
  const home = await getVenueHome();
  const locations = home?.locations ?? [];

  return (
    <Container>
      <PageHeader
        title="Your venues"
        description="Event requests, offers and bookings for the venues you work with."
        actions={locations.length > 0 ? <LinkButton href="/venue/new" variant="secondary">Add another venue</LinkButton> : null}
      />

      {home && home.joined > 0 ? (
        <Notice tone="good" role="status" className="mb-4" title="You've joined a venue team">
          A colleague invited you. Their venue is listed below.
        </Notice>
      ) : null}

      {locations.length === 0 ? (
        <EmptyState title="You haven't added a venue yet" action={<LinkButton href="/venue/new">Get event requests</LinkButton>}>
          Tell us about your venue and we&apos;ll send you group dinners, parties and company outings that fit your space. It&apos;s free during
          our pilot.
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {locations.map((location) => {
            const status = LOCATION_STATUS[location.status] ?? { label: location.status, tone: "neutral" as const };
            const reason = notLiveReason(location);
            return (
              <li key={location.id}>
                <Card className="h-full">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="text-lg font-semibold">
                      <Link href={`/venue/${location.id}`} className="hover:underline">
                        {location.name}
                      </Link>
                    </h2>
                    <Badge tone={reason ? status.tone : "good"}>{reason ? status.label : "Receiving requests"}</Badge>
                  </div>
                  <p className="text-sm text-muted">{VENUE_TYPES[location.venue_type] ?? location.venue_type}</p>
                  {reason ? <p className="mt-3 text-sm">{reason.title}.</p> : null}
                  <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
                    <div className="rounded-lg bg-surface p-2">
                      <dd className="text-xl font-bold">{location.open_invitations}</dd>
                      <dt className="text-muted">New requests</dt>
                    </div>
                    <div className="rounded-lg bg-surface p-2">
                      <dd className="text-xl font-bold">{location.awaiting_confirmation}</dd>
                      <dt className="text-muted">To confirm</dt>
                    </div>
                    <div className="rounded-lg bg-surface p-2">
                      <dd className="text-xl font-bold">{location.upcoming_bookings}</dd>
                      <dt className="text-muted">Upcoming</dt>
                    </div>
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <LinkButton href={`/venue/${location.id}`}>Open</LinkButton>
                    {location.awaiting_confirmation > 0 ? (
                      <LinkButton href={`/venue/${location.id}/bookings`} variant="secondary">
                        Confirm a booking
                      </LinkButton>
                    ) : null}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </Container>
  );
}
