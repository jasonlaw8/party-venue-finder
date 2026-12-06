import type { Metadata } from "next";
import { Band, CallToAction, Faq, Hero, Steps } from "@/components/marketing";
import { LinkButton } from "@/components/ui";

export const metadata: Metadata = {
  title: "How it works",
  description: "How Party Venue Finder works for organizers: post your group event once, compare venue offers, and book with the venue directly.",
  alternates: { canonical: "/how-it-works" },
};

export default function HowItWorksPage() {
  return (
    <>
      <Hero
        title="How Party Venue Finder works"
        lead="One request, a few real offers, and a clear way to compare them. You stay in control of who gets your contact details."
      >
        <LinkButton href="/request/new" className="px-6 text-base">
          Find my venue
        </LinkButton>
      </Hero>

      <Band title="From request to booking">
        <Steps
          steps={[
            { title: "1. Describe your event", body: "Up to five date options, the group size, your budget and any must-haves such as a private room or wheelchair access." },
            { title: "2. We invite venues that fit", body: "Only verified venues whose space, calendar and minimums match are invited, a few at a time." },
            { title: "3. Offers arrive in one place", body: "Each offer names the date, the space, what's included, the total and what's due now. Up to three venues can hold an offer." },
          ]}
        />
        <div className="mt-6">
          <Steps
            steps={[
              { title: "4. Compare side by side", body: "Totals, minimums, deposits, cancellation terms and whether each must-have is confirmed. Share a read-only shortlist with co-hosts." },
              { title: "5. Choose one", body: "Accept the offer's terms. Only then does the venue see your name and contact details." },
              { title: "6. The venue confirms", body: "The venue completes the booking in its own system, collects any deposit itself and confirms. You get a booking reference." },
            ]}
          />
        </div>
      </Band>

      <Band title="Understanding the price on an offer">
        <dl className="grid gap-4 sm:grid-cols-2">
          {[
            ["Fixed total", "The full price for the event as described. Nothing more is owed unless you change the booking."],
            ["Committed minimum", "You agree to spend at least this much on food and drink. If you order more, you pay more."],
            ["Estimate", "The final bill depends on what's ordered or how many people come. The offer shows the range."],
            ["Guests pay their own", "Everyone pays for what they order. There's no bill for the host."],
          ].map(([term, meaning]) => (
            <div key={term} className="rounded-xl border border-line bg-white p-5 shadow-sm">
              <dt className="font-semibold">{term}</dt>
              <dd className="mt-1 text-sm leading-6 text-muted">{meaning}</dd>
            </div>
          ))}
        </dl>
      </Band>

      <Band title="Questions">
        <Faq
          items={[
            { q: "Who can see my request?", a: "Only the venues we invite. They see the event details but not who you are. Allergy and dietary notes are shared only with invited venues." },
            { q: "Can I change my request after posting?", a: "Yes. If you change something that affects the price or availability, venues are asked to reconfirm their offers before you can accept them." },
            { q: "What happens if the venue doesn't confirm?", a: "They have a set time to confirm. If they don't, or the deposit doesn't go through, your request reopens and you can pick another offer." },
            { q: "How do deposits and refunds work?", a: "The venue collects deposits and handles refunds under the cancellation terms on the offer you accepted. Your booking page keeps a copy of those terms." },
            { q: "Can I cancel?", a: "Yes, from your booking page. The venue's cancellation terms apply and are shown before you confirm the cancellation." },
          ]}
        />
      </Band>

      <CallToAction title="Ready when you are" body="Posting takes about three minutes. No account needed until you publish." href="/request/new" label="Find my venue" />
    </>
  );
}
