import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireLocation } from "@/lib/venue";

/** Emails link here by request; this finds the venue's invitation and sends staff to it. */
export default async function RequestRedirectPage({ params }: PageProps<"/venue/[locationId]/r/[requestId]">) {
  const { locationId, requestId } = await params;
  await requireLocation(locationId, `/r/${requestId}`);
  const supabase = await createClient();
  const { data } = await supabase.from("invitations").select("id").eq("location_id", locationId).eq("request_id", requestId).maybeSingle();
  if (!data) notFound();
  redirect(`/venue/${locationId}/opportunities/${data.id}`);
}
