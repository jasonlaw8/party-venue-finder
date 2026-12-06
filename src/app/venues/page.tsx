import type { Metadata } from "next";
import { Band, CallToAction, Faq, Hero, Steps } from "@/components/marketing";
import { LinkButton } from "@/components/ui";
import { getPublicConfig } from "@/lib/config";
import { money } from "@/lib/format";

export const metadata: Metadata = {
  title: "For restaurants and venues: get group event requests",
  description:
    "Receive group dinner, party and company outing requests that fit your space, calendar and minimums. Reply with an offer in minutes. Free during the launch pilot.",
  alternates: { canonical: "/venues" },
};

export default async function VenuesPage() {
  const config = await getPublicConfig();
  const paid = config?.billing_mode === "paid";
  const free = config?.free_proposals_per_period ?? 3;
  const price = money(config?.subscription_price_cents ?? 4900);

  return (
    <>
      <Hero
        eyebrow="For restaurants, bars, breweries and activity venues"
        title="Group event requests that already fit your venue"
        lead="Organizers post a party, group dinner or company outing once. You see the ones that match your space, your calendar and your minimums, and reply with an offer in a few minutes."
      >
        <LinkButton href="/venue/new" className="px-6 text-base">
          Get event requests
        </LinkButton>
        <LinkButton href="/sign-in?next=/venue" variant="secondary" className="px-6 text-base">
          Venue sign in
        </LinkButton>
      </Hero>

      <Band title="How it works for venues">
        <Steps
          steps={[
            { title: "Tell us about your spaces", body: "Capacity, minimums, hours and what you offer. We verify that you represent the venue." },
            { title: "Get matched requests", body: "You're only invited when the group size, date, budget and must-haves fit. Pass with one tap when it's not right." },
            { title: "Send an offer, confirm the booking", body: "Build a quote with the calculator or reuse a saved package. When you're chosen, book it in your own system and confirm." },
          ]}
        />
      </Band>

      <Band title="Why venues use it">
        <ul className="grid gap-4 sm:grid-cols-2">
          {[
            ["No commission on bookings", "You keep your own booking system, your own contracts and your own payment processing."],
            ["Qualified, not just curious", "Requests include dates, headcount and budget up front. A request is shared with only a few venues at a time."],
            ["A quote calculator that adds up", "Per-person menus, minimums, service charges, tax, gratuity and deposits, totalled the same way every time."],
            ["Your team, your rules", "Invite managers and sales staff. Decide who can confirm bookings and who can manage billing."],
          ].map(([title, body]) => (
            <li key={title} className="rounded-xl border border-line bg-white p-5 shadow-sm">
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-6 text-muted">{body}</p>
            </li>
          ))}
        </ul>
      </Band>

      <Band title="Pricing" id="pricing">
        <div className="rounded-xl border border-line bg-white p-6 shadow-sm">
          {paid ? (
            <>
              <p className="text-lg font-semibold">
                {free} free proposals per location each month, then {price} per month for unlimited proposals.
              </p>
              <p className="mt-2 text-sm leading-6 text-muted">
                A proposal is counted the first time you respond to a request. Revising an offer, passing, or answering questions is always free. No
                commission and no per-booking fee.
              </p>
            </>
          ) : (
            <>
              <p className="text-lg font-semibold">Free during our launch pilot.</p>
              <p className="mt-2 text-sm leading-6 text-muted">
                There is no charge to receive requests or send proposals while the pilot runs, and no commission on bookings. We&apos;ll give at least 30
                days&apos; notice before any paid plan starts, and you can stop at any time.
              </p>
            </>
          )}
        </div>
      </Band>

      <Band title="Questions from venues">
        <Faq
          items={[
            { q: "Do you take payments or deposits?", a: "No. You collect deposits and payment yourself, with the tools you already use. You tell us when the booking is confirmed." },
            { q: "How do you decide who gets a request?", a: "By fit: capacity, dates and notice, privacy, age policy, must-haves, distance and budget against your minimums. New venues get a fair share of invitations." },
            { q: "What does the organizer see?", a: "Your venue name, the offer you send, and how it fits their request. Your contract or booking link is shown only after they choose you." },
            { q: "Can I use my existing booking link?", a: "Yes. Add your OpenTable, Tripleseat, SimBook or other link and it's handed to the organizer once you're selected." },
            { q: "How long does verification take?", a: "Usually one business day. We may contact the venue's public phone number or email to confirm." },
          ]}
        />
      </Band>

      <CallToAction title="Start receiving requests" body="Set up takes about ten minutes." href="/venue/new" label="Get event requests" />
    </>
  );
}
