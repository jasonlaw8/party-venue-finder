import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Band, CallToAction, Hero, Steps } from "@/components/marketing";
import { LinkButton } from "@/components/ui";
import { findArea } from "@/content/areas";

async function find(params: Promise<{ area: string; category: string }>) {
  const { area: areaSlug, category: categorySlug } = await params;
  const area = findArea(areaSlug);
  const category = area?.categories.find((c) => c.slug === categorySlug);
  return area && category ? { area, category } : null;
}

export async function generateMetadata({ params }: PageProps<"/[area]/[category]">): Promise<Metadata> {
  const found = await find(params);
  if (!found) return {};
  return {
    title: found.category.title,
    description: found.category.description,
    alternates: { canonical: `/${found.area.slug}/${found.category.slug}` },
  };
}

export default async function CategoryPage({ params }: PageProps<"/[area]/[category]">) {
  const found = await find(params);
  if (!found) notFound();
  const { area, category } = found;
  const start = `/request/new?area=${area.slug}&kind=${category.kind}&source=${category.slug}`;

  return (
    <>
      <Hero eyebrow={`${area.name} area`} title={category.heading} lead={category.intro}>
        <LinkButton href={start} className="px-6 text-base">
          Find my venue
        </LinkButton>
      </Hero>

      <Band title="What you can ask for">
        <ul className="grid gap-3 sm:grid-cols-2">
          {category.points.map((point) => (
            <li key={point} className="flex gap-3 rounded-xl border border-line bg-white p-4 text-sm shadow-sm">
              <span aria-hidden="true" className="font-bold text-brand-700">
                ✓
              </span>
              {point}
            </li>
          ))}
        </ul>
      </Band>

      <Band title="How it works">
        <Steps
          steps={[
            { title: "Post your event once", body: "Dates, guest count, budget and must-haves. Free, and about three minutes." },
            { title: "Venues send offers", body: "Verified venues that fit reply with a date, a space and a clear total." },
            { title: "Compare and book", body: "Choose the offer you like. The venue confirms and you book with them directly." },
          ]}
        />
      </Band>

      <CallToAction title="Tell us about your event" body="Your contact details stay private until you choose a venue." href={start} label="Find my venue" />
    </>
  );
}
