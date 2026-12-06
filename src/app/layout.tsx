import type { Metadata, Viewport } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { env } from "@/lib/env";
import { getViewer } from "@/lib/supabase/server";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(env.siteUrl),
  title: {
    default: "Party Venue Finder — venues send you offers for your group event",
    template: "%s · Party Venue Finder",
  },
  description: "Post your party, group dinner, or company outing once. Restaurants and venues send you offers.",
  openGraph: {
    siteName: "Party Venue Finder",
    type: "website",
    title: "Party Venue Finder",
    description: "Post your party, group dinner, or company outing once. Restaurants and venues send you offers.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f766e",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const viewer = await getViewer();
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <SiteHeader viewer={viewer} />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter supportEmail={process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? null} />
      </body>
    </html>
  );
}
