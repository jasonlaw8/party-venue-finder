import Link from "next/link";
import { Band, CallToAction, Faq, Hero, Steps } from "@/components/marketing";
import { LinkButton } from "@/components/ui";

const ORGANIZER_STEPS = [
  { title: "Post your event once", body: "Date options, guest count, budget and what matters most. It takes about three minutes and it's free." },
  { title: "Venues send real offers", body: "Up to three venues that fit reply with a date they can do, what's included and a clear total." },
  { title: "Compare and choose", body: "See totals, minimums, deposits and terms side by side. Pick one and the venue confirms your booking." },
];

export default function HomePage() {
  return (
    <>
      <Hero
        eyebrow="Portland and the west-side suburbs"
        title="Post your party, group dinner, or company outing once."
        lead="Restaurants and venues send you offers. Compare real dates, totals and terms side by side instead of calling around."
      >
        <LinkButton href="/request/new" className="px-6 text-base">
          Find my venue
        </LinkButton>
        <LinkButton href="/venues" variant="secondary" className="px-6 text-base">
          Get event requests
        </LinkButton>
      </Hero>

      <Band title="How it works">
        <Steps steps={ORGANIZER_STEPS} />
        <p className="mt-4 text-sm text-muted">
          Free for organizers. You book and pay the venue directly.{" "}
          <Link href="/how-it-works" className="font-medium text-brand-800 underline">
            See the details
          </Link>
        </p>
      </Band>

      <Band title="Made for groups that are hard to book">
        <ul className="grid gap-4 sm:grid-cols-2">
          {[
            ["Birthday and graduation dinners", "A long table for 14 on a Saturday, with a cake you bring yourself."],
            ["Rehearsal dinners and showers", "A private room, a set menu and terms you can read before you commit."],
            ["Team lunches and offsites", "One bill for the company, a per-person budget and something for everyone to eat."],
            ["Activities with food", "Bowling, simulators or a brewery mezzanine, with catering in the same booking."],
          ].map(([title, body]) => (
            <li key={title} className="rounded-xl border border-line bg-white p-5 shadow-sm">
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-6 text-muted">{body}</p>
            </li>
          ))}
        </ul>
      </Band>

      <Band title="What you can count on">
        <ul className="grid gap-4 sm:grid-cols-3">
          {[
            ["Your contact details stay private", "Venues see your event, not your name, email or phone, until you choose one."],
            ["Prices you can compare", "Every offer shows what kind of price it is: a fixed total, a committed minimum or an estimate."],
            ["No pile of sales calls", "At most three venues hold an offer at a time, and they reply in one place."],
          ].map(([title, body]) => (
            <li key={title}>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-6 text-muted">{body}</p>
            </li>
          ))}
        </ul>
      </Band>

      <Band title="Common questions">
        <Faq
          items={[
            { q: "Is it free?", a: "Yes, for organizers. You pay the venue you choose directly, on the venue's own terms." },
            {
              q: "Where does it work?",
              a: (
                <>
                  We&apos;re starting in the Portland area, including Beaverton, Hillsboro, Tigard and Lake Oswego.{" "}
                  <Link href="/portland" className="font-medium text-brand-800 underline">
                    See the Portland page
                  </Link>
                  .
                </>
              ),
            },
            { q: "Do I pay through Party Venue Finder?", a: "No. Deposits and final bills are handled by the venue. We show you exactly what the venue says is due and when." },
            { q: "What if no venue replies?", a: "We tell you plainly, show which requirements narrowed the search, and suggest what you could relax." },
          ]}
        />
      </Band>

      <CallToAction
        title="Run a restaurant or venue?"
        body="Get group event requests that already fit your space, your calendar and your minimums. Reply only to the ones you want."
        href="/venues"
        label="Get event requests"
      />
    </>
  );
}
