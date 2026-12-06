import type { Metadata } from "next";
import { Container } from "@/components/ui";
import { getPublicConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The terms for using Party Venue Finder as an organizer or a venue.",
  alternates: { canonical: "/terms" },
};

export default async function TermsPage() {
  const email = (await getPublicConfig())?.support_email ?? "our support address";
  return (
    <Container size="narrow">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Terms of use</h1>
      <p className="mt-2 text-sm text-muted">Last updated December 6, 2026</p>
      <div className="prose-content mt-6">
        <h2>1. What Party Venue Finder is</h2>
        <p>
          Party Venue Finder is a marketplace that connects people planning group events (&quot;organizers&quot;) with restaurants and venues
          (&quot;venues&quot;). We pass requests to venues and offers back to organizers. We are not a party to the booking between an organizer and a
          venue, and we do not provide the event, the food or the space.
        </p>

        <h2>2. Accounts</h2>
        <p>You need a working email address. Keep access to it secure: anyone who can read your email can sign in. You must be at least 18.</p>

        <h2>3. For organizers</h2>
        <ul>
          <li>Post only genuine requests for events you intend to hold, with accurate details.</li>
          <li>Selecting an offer tells the venue you intend to book on the terms shown, and shares your contact details with that venue.</li>
          <li>A booking exists when the venue confirms it. The venue&apos;s terms on the offer you accepted, including its cancellation and deposit terms, apply.</li>
          <li>Deposits, payments and refunds are between you and the venue.</li>
        </ul>

        <h2>4. For venues</h2>
        <ul>
          <li>You must be authorised to act for the venue you list, and keep its details, capacity and policies accurate.</li>
          <li>Offers must be honest and complete. Hold to the price and terms of an offer until it expires or you withdraw it.</li>
          <li>Use organizer contact details only for the event they selected you for.</li>
          <li>Confirm a booking only once it is actually booked in your own system, and record cancellations and refunds promptly.</li>
          <li>During the free pilot there is no charge. If paid plans apply to you, the price and what is counted are shown on your billing page before you subscribe.</li>
        </ul>

        <h2>5. Acceptable use</h2>
        <p>
          Do not post spam or misleading content, harass other users, try to obtain other people&apos;s data, or interfere with the service. We may
          remove content or suspend accounts that break these terms.
        </p>

        <h2>6. Prices and availability</h2>
        <p>
          Offers are written by venues. We show each offer&apos;s price type (fixed total, committed minimum, estimate or guest-pay) and check that the
          lines add up, but we do not guarantee a venue&apos;s availability, quality or performance.
        </p>

        <h2>7. Liability</h2>
        <p>
          The service is provided as is. To the extent the law allows, we are not liable for the acts or omissions of organizers or venues, or for indirect
          or consequential losses. Nothing in these terms limits liability that cannot be limited by law.
        </p>

        <h2>8. Changes</h2>
        <p>We may update these terms. If the changes are significant we will give notice by email or on the site before they take effect.</p>

        <h2>9. Contact</h2>
        <p>Questions about these terms: {email}.</p>
      </div>
    </Container>
  );
}
