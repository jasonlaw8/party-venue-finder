import type { Metadata } from "next";
import Link from "next/link";
import { Faq } from "@/components/marketing";
import { Card, Container } from "@/components/ui";
import { getPublicConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: "Help and support",
  description: "Get help with a request, an offer or a booking on Party Venue Finder.",
  alternates: { canonical: "/support" },
};

export default async function SupportPage() {
  const config = await getPublicConfig();
  const email = config?.support_email ?? null;

  return (
    <Container>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Help and support</h1>
      <p className="mt-2 max-w-2xl text-muted">Most questions are answered below. If yours isn&apos;t, write to us and a person will reply.</p>

      <Card className="mt-6">
        <h2 className="font-semibold">Contact us</h2>
        {email ? (
          <p className="mt-1 text-sm text-muted">
            Email{" "}
            <a href={`mailto:${email}`} className="font-medium text-brand-800 underline">
              {email}
            </a>
            . Include your booking reference (it starts with PVF-) if you have one. We reply within one business day.
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted">Our support address will be listed here shortly.</p>
        )}
        <p className="mt-2 text-sm text-muted">
          For anything urgent on the day of your event, contact the venue directly using the phone number on your booking page.
        </p>
      </Card>

      <h2 className="mt-10 text-lg font-semibold">For organizers</h2>
      <div className="mt-3">
        <Faq
          items={[
            { q: "I didn't get the sign-in email", a: "Check your spam folder and that the address is spelled correctly, then ask for a new code. Codes expire after an hour." },
            { q: "No venues have replied", a: "Your request page shows how many venues were invited and which requirements narrowed the search. Relaxing a must-have, adding a date or widening the distance usually helps." },
            { q: "The venue hasn't confirmed my selection", a: "Venues have a set time to confirm, shown on your request page. If it passes, your request reopens automatically and you can pick another offer." },
            { q: "I need to change the headcount or date after booking", a: "Open your booking and choose “Request a change”. Nothing changes until the venue accepts, and the page keeps both versions." },
            { q: "How do refunds work?", a: "Refunds are handled by the venue under the cancellation terms you accepted. Your booking page shows those terms and the refund status the venue records." },
          ]}
        />
      </div>

      <h2 className="mt-10 text-lg font-semibold">For venues</h2>
      <div className="mt-3">
        <Faq
          items={[
            { q: "Why can't I send an offer?", a: "Your venue must be verified and opted in, the request must be open, and no more than three venues can hold an offer at once. The request page tells you which applies." },
            { q: "The organizer changed their request", a: "Your offer is paused until you reconfirm it or send an updated version. You'll get an email when this happens." },
            { q: "I confirmed by mistake", a: "Cancel the booking from your bookings page with a reason, then record the refund status. The organizer is told straight away." },
            { q: "How do I add a colleague?", a: "Owners can invite team members from the Team page and choose whether they can confirm bookings or manage billing." },
          ]}
        />
      </div>

      <p className="mt-10 text-sm text-muted">
        See also our <Link href="/terms" className="text-brand-800 underline">terms</Link> and{" "}
        <Link href="/privacy" className="text-brand-800 underline">privacy policy</Link>.
      </p>
    </Container>
  );
}
