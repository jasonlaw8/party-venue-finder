import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Band, CallToAction, Hero, Steps } from "@/components/marketing";
import { LinkButton } from "@/components/ui";
import { findArea } from "@/content/areas";

export async function generateMetadata({ params }: PageProps<"/[area]">): Promise<Metadata> {
  const area = findArea((await params).area);
  if (!area) return {};
  return { title: area.heading, description: area.description, alternates: { canonical: `/${area.slug}` } };
}

export default async function AreaPage({ params }: PageProps<"/[area]">) {
  const area = findArea((await params).area);
  if (!area) notFound();

  return (
    <>
      <Hero eyebrow={`${area.name} area`} title={area.heading} lead={area.intro}>
        <LinkButton href={`/request/new?area=${area.slug}`} className="px-6 text-base">
          Find my venue
        </LinkButton>
      </Hero>

      <Band title="What are you planning?">
        <ul className="grid gap-4 sm:grid-cols-3">
          {area.categories.map((category) => (
            <li key={category.slug}>
              <Link href={`/${area.slug}/${category.slug}`} className="block h-full rounded-xl border border-line bg-white p-5 shadow-sm hover:border-brand-600">
                <h3 className="font-semibold text-brand-900">{category.title}</h3>
                <p className="mt-1 text-sm leading-6 text-muted">{category.description}</p>
              </Link>
            </li>
          ))}
        </ul>
      </Band>

      <Band title="How it works">
        <Steps
          steps={[
            { title: "Post your event once", body: "Dates, guest count, budget and must-haves. Free, and about three minutes." },
            { title: "Local venues send offers", body: "Verified venues that fit your group reply with a date, a space and a clear total." },
            { title: "Compare and book", body: "Choose the offer you like. The venue confirms and you book with them directly." },
          ]}
        />
      </Band>

      <Band title={`Areas we cover around ${area.name}`}>
        <ul className="flex flex-wrap gap-2">
          {area.neighborhoods.map((name) => (
            <li key={name} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm">
              {name}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted">Not sure if your area is covered? Start a request and pick the nearest neighborhood.</p>
      </Band>

      <CallToAction
        title={`Run a venue in the ${area.name} area?`}
        body="Get group event requests that fit your space and calendar. Free during our launch pilot."
        href="/venues"
        label="Get event requests"
      />
    </>
  );
}
