import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Signed-in and tokenised pages are never indexed.
        disallow: ["/requests", "/request/", "/venue/", "/venue", "/admin", "/account", "/s/", "/auth/", "/sign-in", "/api/"],
      },
    ],
    sitemap: `${env.siteUrl}/sitemap.xml`,
  };
}
