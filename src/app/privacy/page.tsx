import type { Metadata } from "next";
import { Container } from "@/components/ui";
import { getPublicConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What Party Venue Finder collects, who sees it, and the choices you have.",
  alternates: { canonical: "/privacy" },
};

export default async function PrivacyPage() {
  const email = (await getPublicConfig())?.support_email ?? "our support address";
  return (
    <Container size="narrow">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Privacy policy</h1>
      <p className="mt-2 text-sm text-muted">Last updated December 6, 2026</p>
      <div className="prose-content mt-6">
        <p>
          Party Venue Finder helps people planning a group event receive offers from restaurants and venues. This page explains what we collect, who can
          see it and the choices you have.
        </p>

        <h2>What we collect</h2>
        <ul>
          <li><strong>Account details:</strong> your email address, and your name and phone number if you provide them.</li>
          <li><strong>Event requests:</strong> the occasion, dates, guest count, budget, area, preferences, and any dietary or accessibility notes you add.</li>
          <li><strong>Venue information:</strong> venue details, spaces, offers, messages and files that venue staff provide.</li>
          <li><strong>Activity records:</strong> a history of actions such as publishing, selecting and confirming, used for support and dispute resolution.</li>
          <li><strong>Technical data:</strong> basic server logs and the cookies needed to keep you signed in. We do not use advertising cookies.</li>
        </ul>

        <h2>Who sees your information</h2>
        <ul>
          <li>Venues we invite see your event details, including dietary and accessibility notes, but not your name, email or phone number.</li>
          <li>When you select an offer, we share your name, email and any phone number you provide with that one venue so they can complete the booking.</li>
          <li>People you give a share link to can see a read-only summary of your offers. It leaves out your contact details, your notes and messages.</li>
          <li>Venues never see other venues&apos; offers, prices, files or messages.</li>
          <li>Our support staff can view request history to help you. Each such view is recorded.</li>
        </ul>

        <h2>Payments</h2>
        <p>
          We do not collect or store card details for bookings. Deposits and payments are handled by the venue you choose. If a venue subscribes to a paid
          plan, its payment is processed by our billing provider and we store only the subscription status.
        </p>

        <h2>Email</h2>
        <p>
          We send emails that are necessary to run the service, such as sign-in codes, offers and booking confirmations. You can turn off non-essential
          notifications on your account page. We do not sell your information or share it for advertising.
        </p>

        <h2>Service providers</h2>
        <p>We use trusted providers for hosting, the database, email delivery and (for venue subscriptions) billing. They process data only on our instructions.</p>

        <h2>Keeping and deleting data</h2>
        <p>
          We keep requests, offers and booking records for as long as your account is open and for a period afterwards for accounting and dispute
          resolution. To delete your account or get a copy of your data, write to {email}.
        </p>

        <h2>Children</h2>
        <p>The service is for adults arranging events. It is not directed at children under 13.</p>

        <h2>Changes and contact</h2>
        <p>If we make significant changes we will tell you by email or on this page. Questions: {email}.</p>
      </div>
    </Container>
  );
}
