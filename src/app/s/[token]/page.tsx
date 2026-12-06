import type { Metadata } from "next";
import { BriefFacts } from "@/components/brief";
import { Details } from "@/components/forms";
import { FitList, MoneyDue, OfferTerms, PriceHeadline, QuoteBreakdown } from "@/components/offer";
import { Card, Container, EmptyState, LinkButton, Notice } from "@/components/ui";
import { headcount, instant } from "@/lib/format";
import { createAnonClient } from "@/lib/supabase/server";
import type { SharedShortlist } from "@/lib/types";

export const metadata: Metadata = {
  title: "Shared shortlist",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** The read-only page behind a share link. No sign-in, no private details. */
export default async function SharedPage({ params }: PageProps<"/s/[token]">) {
  const { token } = await params;
  const { data } = await createAnonClient().rpc("shared_shortlist", { p_token: token });
  const shortlist = data as SharedShortlist | null;

  if (!shortlist) {
    return (
      <Container size="narrow">
        <h1 className="text-2xl font-bold tracking-tight">This link isn&apos;t active</h1>
        <p className="mt-2 text-muted">It may have expired or been switched off by the person who shared it. Ask them for a new link.</p>
        <LinkButton href="/" className="mt-6">
          Go to Party Venue Finder
        </LinkButton>
      </Container>
    );
  }

  const { request, offers } = shortlist;
  return (
    <Container>
      <p className="text-sm font-semibold uppercase tracking-wide text-brand-800">Shared with you · read only</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{request.occasion}</h1>
      <p className="mt-1 text-muted">
        {headcount(request.headcount_min, request.headcount_max)} · {request.area_label}
      </p>
      <Notice tone="neutral" className="mt-4">
        You&apos;re looking at venue offers for this event. Only the organizer can choose one. This link works until{" "}
        {instant(shortlist.expires_at, request.time_zone)}.
      </Notice>

      <div className="mt-6">
        <Details summary="What was asked for">
          <BriefFacts brief={request} showPrivateNotes={false} />
        </Details>
      </div>

      <h2 className="mt-8 text-lg font-semibold">Offers ({offers.length})</h2>
      {offers.length === 0 ? (
        <div className="mt-3">
          <EmptyState title="No offers to show yet">Check back later, or ask the organizer for an update.</EmptyState>
        </div>
      ) : (
        <ul className="mt-3 grid gap-4 lg:grid-cols-2">
          {offers.map((offer) => (
            <li key={offer.proposal_id}>
              <Card className="h-full">
                <h3 className="text-lg font-semibold">{offer.location.name}</h3>
                <p className="text-sm text-muted">
                  {offer.label}
                  {offer.status === "booked" ? " · Booked" : offer.status === "selected" ? " · Selected by the organizer" : ""}
                </p>
                <div className="mt-4">
                  <PriceHeadline version={offer.version} brief={request} />
                </div>
                <div className="mt-4">
                  <MoneyDue version={offer.version} />
                </div>
                <div className="mt-4">
                  <FitList fit={offer.fit} viewer="guest" />
                </div>
                <div className="mt-4 space-y-3">
                  <Details summary="Price breakdown">
                    <QuoteBreakdown quote={offer.version.quote} />
                  </Details>
                  <Details summary="Date, space and terms">
                    <OfferTerms version={offer.version} />
                  </Details>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}
