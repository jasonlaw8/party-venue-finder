import type { Metadata } from "next";
import { BookingPanel } from "@/components/booking";
import { Details } from "@/components/forms";
import { Badge, EmptyState, LinkButton, Section } from "@/components/ui";
import { SelectionPanel } from "@/components/venue-selection";
import { instant, serverNow } from "@/lib/format";
import { load } from "@/lib/rpc";
import type { Booking, VenueBookings } from "@/lib/types";
import { requireLocation } from "@/lib/venue";

export const metadata: Metadata = { title: "Bookings", robots: { index: false } };

function BookingRow({ booking, base, canAct, open }: { booking: Booking; base: string; canAct: boolean; open?: boolean }) {
  const tz = booking.time_zone || booking.terms.time_zone;
  const contact = [booking.contact_name, booking.contact_phone, booking.contact_email].filter(Boolean).join(" · ");
  return (
    <li>
      <Details
        open={open}
        summary={
          <span className="flex flex-wrap items-center gap-2">
            <span>{booking.occasion ?? "Event"}</span>
            <span className="font-normal text-muted">
              {instant(booking.starts_at, tz)} · {booking.headcount} guests · {booking.reference}
            </span>
            {booking.status !== "confirmed" ? <Badge tone={booking.status === "completed" ? "neutral" : "bad"}>{booking.status.replace("_", " ")}</Badge> : null}
          </span>
        }
      >
        {contact ? <p className="mb-3 text-sm">Organizer: {contact}</p> : null}
        <BookingPanel booking={booking} viewerRole="venue" canAct={canAct} />
        {booking.invitation_id ? (
          <LinkButton href={`${base}/opportunities/${booking.invitation_id}#messages`} variant="ghost" className="mt-2">
            Open the request and messages
          </LinkButton>
        ) : null}
      </Details>
    </li>
  );
}

export default async function VenueBookingsPage({ params }: PageProps<"/venue/[locationId]/bookings">) {
  const { locationId } = await params;
  const { location } = await requireLocation(locationId, "/bookings");
  const data = await load<VenueBookings>("venue_bookings", { p_location_id: locationId });
  const base = `/venue/${locationId}`;
  const awaiting = data?.awaiting ?? [];
  const bookings = data?.bookings ?? [];
  const now = serverNow();
  const upcoming = bookings.filter((b) => b.status === "confirmed" && new Date(b.ends_at).getTime() > now).reverse();
  const past = bookings.filter((b) => !upcoming.includes(b));

  if (awaiting.length === 0 && bookings.length === 0) {
    return (
      <EmptyState title="No bookings yet">
        When an organizer chooses one of your offers, it appears here for you to confirm.
      </EmptyState>
    );
  }

  return (
    <>
      <h1 className="sr-only">Bookings</h1>
      {awaiting.length > 0 ? (
        <Section title="Waiting for you to confirm" id="awaiting" description="The organizer picked your offer. Their request is on hold for you until the deadline shown.">
          <ul className="space-y-4">
            {awaiting.map((selection) => (
              <li key={selection.selection_id}>
                <p className="mb-1 text-sm font-semibold">{selection.occasion}</p>
                <SelectionPanel selection={selection} canConfirm={data?.can_confirm ?? false} redirectTo={`${base}/bookings`} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Upcoming" id="upcoming">
        {upcoming.length === 0 ? (
          <p className="text-sm text-muted">No upcoming bookings.</p>
        ) : (
          <ul className="space-y-3">
            {upcoming.map((booking, index) => (
              <BookingRow key={booking.id} booking={booking} base={base} canAct={location.can.propose} open={index === 0} />
            ))}
          </ul>
        )}
      </Section>

      {past.length > 0 ? (
        <Section title="Past and cancelled" id="past" description="Record how each event went. It helps us send you better matches.">
          <ul className="space-y-3">
            {past.map((booking) => (
              <BookingRow key={booking.id} booking={booking} base={base} canAct={location.can.propose} />
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );
}
