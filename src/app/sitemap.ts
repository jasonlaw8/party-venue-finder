import type { MetadataRoute } from "next";
import { AREAS } from "@/content/areas";
import { env } from "@/lib/env";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/", "/how-it-works", "/venues", "/support", "/privacy", "/terms"];
  for (const area of AREAS) {
    paths.push(`/${area.slug}`);
    for (const category of area.categories) paths.push(`/${area.slug}/${category.slug}`);
  }
  return paths.map((path) => ({ url: `${env.siteUrl}${path}`, changeFrequency: "weekly", priority: path === "/" ? 1 : 0.7 }));
}
