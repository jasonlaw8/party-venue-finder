import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { buttonClass } from "@/components/ui";
import type { Viewer } from "@/lib/supabase/server";

type NavLink = { href: string; label: string };

function links(viewer: Viewer | null): NavLink[] {
  if (!viewer) {
    return [
      { href: "/how-it-works", label: "How it works" },
      { href: "/venues", label: "For venues" },
    ];
  }
  const items: NavLink[] = [{ href: "/requests", label: "My requests" }];
  if (viewer.has_venue || viewer.pending_invites > 0) items.push({ href: "/venue", label: "Venue dashboard" });
  else items.push({ href: "/venues", label: "For venues" });
  if (viewer.is_admin) items.push({ href: "/admin", label: "Admin" });
  items.push({ href: "/account", label: "Account" });
  return items;
}

const NAV_LINK = "inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-ink hover:bg-slate-100";

export function SiteHeader({ viewer }: { viewer: Viewer | null }) {
  const items = links(viewer);
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:shadow">
        Skip to content
      </a>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center gap-2 text-base font-bold tracking-tight text-brand-900">
          <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-brand-700 text-sm text-white">
            PV
          </span>
          Party Venue Finder
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {items.map((item) => (
            <Link key={item.href} href={item.href} className={NAV_LINK}>
              {item.label}
            </Link>
          ))}
          {viewer ? (
            <form action={signOut}>
              <button type="submit" className={NAV_LINK}>
                Sign out
              </button>
            </form>
          ) : (
            <Link href="/sign-in" className={NAV_LINK}>
              Sign in
            </Link>
          )}
          <Link href="/request/new" className={buttonClass("primary", "ml-2")}>
            Find my venue
          </Link>
        </nav>

        <details className="group relative md:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center rounded-md border border-slate-300 px-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            Menu
          </summary>
          <nav aria-label="Main" className="absolute right-0 top-full z-40 mt-2 flex w-64 flex-col rounded-xl border border-line bg-white p-2 shadow-lg">
            {items.map((item) => (
              <Link key={item.href} href={item.href} className={NAV_LINK}>
                {item.label}
              </Link>
            ))}
            {viewer ? (
              <form action={signOut}>
                <button type="submit" className={`${NAV_LINK} w-full`}>
                  Sign out
                </button>
              </form>
            ) : (
              <Link href="/sign-in" className={NAV_LINK}>
                Sign in
              </Link>
            )}
            <Link href="/request/new" className={buttonClass("primary", "mt-2")}>
              Find my venue
            </Link>
          </nav>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter({ supportEmail }: { supportEmail?: string | null }) {
  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm sm:grid-cols-3 sm:px-6">
        <div>
          <p className="font-bold text-brand-900">Party Venue Finder</p>
          <p className="mt-2 max-w-xs text-muted">Post your party, group dinner, or company outing once. Restaurants and venues send you offers.</p>
        </div>
        <nav aria-label="Organizers" className="flex flex-col gap-1">
          <p className="font-semibold">Planning an event</p>
          <Link className="inline-flex min-h-9 items-center hover:underline" href="/request/new">Find my venue</Link>
          <Link className="inline-flex min-h-9 items-center hover:underline" href="/how-it-works">How it works</Link>
          <Link className="inline-flex min-h-9 items-center hover:underline" href="/portland">Portland area</Link>
          <Link className="inline-flex min-h-9 items-center hover:underline" href="/support">Help and support</Link>
        </nav>
        <nav aria-label="Venues and legal" className="flex flex-col gap-1">
          <p className="font-semibold">Venues</p>
          <Link className="inline-flex min-h-9 items-center hover:underline" href="/venues">Get event requests</Link>
          <Link className="inline-flex min-h-9 items-center hover:underline" href="/terms">Terms</Link>
          <Link className="inline-flex min-h-9 items-center hover:underline" href="/privacy">Privacy</Link>
          {supportEmail ? (
            <a className="inline-flex min-h-9 items-center hover:underline" href={`mailto:${supportEmail}`}>
              {supportEmail}
            </a>
          ) : null}
        </nav>
      </div>
    </footer>
  );
}
