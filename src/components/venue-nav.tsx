"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

export type VenueTab = { href: string; label: string; count?: number };

/** The tabs across the top of a venue's pages. */
export function VenueNav({ tabs, base, label = "Venue" }: { tabs: VenueTab[]; base: string; label?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="-mx-4 mb-6 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1">
        {tabs.map((tab) => {
          const active = tab.href === base ? pathname === base || pathname.startsWith(`${base}/opportunities`) : pathname.startsWith(tab.href);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-semibold",
                  active ? "border-brand-700 text-brand-900" : "border-transparent text-muted hover:text-ink",
                )}
              >
                {tab.label}
                {tab.count ? <span className="rounded-full bg-brand-700 px-2 py-0.5 text-xs text-white">{tab.count}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
