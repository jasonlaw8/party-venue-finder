import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { load } from "@/lib/rpc";
import { requireViewer } from "@/lib/supabase/server";
import type { VenueHome } from "@/lib/types";

/** The signed-in person's venues. Loaded once per page render. */
export const getVenueHome = cache(async (): Promise<VenueHome | null> => load<VenueHome>("venue_home"));

/** For pages under /venue/[locationId]: sign-in, then check the person works there. */
export async function requireLocation(locationId: string, path = "") {
  const viewer = await requireViewer(`/venue/${locationId}${path}`);
  const home = await getVenueHome();
  const location = home?.locations.find((l) => l.id === locationId);
  if (!home || !location) notFound();
  const organization = home.organizations.find((o) => o.id === location.org_id);
  return { viewer, home, location, organization };
}

/** In plain words: why a venue is not receiving requests yet, or null if it is. */
export function notLiveReason(location: VenueHome["locations"][number]): { title: string; body: string; action?: "settings" } | null {
  if (location.live && location.spaces > 0) return null;
  if (location.status === "pending_review") {
    return { title: "We're reviewing your venue", body: "We check every venue before it receives requests. This usually takes one business day, and we'll email you when it's done. You can finish your settings while you wait." };
  }
  if (location.status === "draft") {
    return { title: "We need a bit more information", body: location.status_note ?? "Please update the details that show you represent this venue, then send them again from Settings.", action: "settings" };
  }
  if (location.status === "paused" || location.status === "suspended") {
    return { title: location.status === "paused" ? "This venue is paused" : "This venue is suspended", body: location.status_note ?? "Contact support if you think this is a mistake." };
  }
  if (!location.opted_in) {
    return { title: "You're not receiving event requests yet", body: "Your venue is verified. Opt in from Settings when you're ready for requests.", action: "settings" };
  }
  if (location.spaces === 0) {
    return { title: "Add a space to start getting matched", body: "We match requests to a space and its capacity. Add at least one in Settings.", action: "settings" };
  }
  return { title: "This venue isn't receiving requests", body: "Contact support and we'll look into it." };
}
