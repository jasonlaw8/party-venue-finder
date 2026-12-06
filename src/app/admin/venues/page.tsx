import type { Metadata } from "next";
import { runCommand } from "@/app/actions/command";
import { ActionForm, Details, SubmitButton } from "@/components/forms";
import { Badge, Card, EmptyState, Field, Input, Section, Select, Textarea } from "@/components/ui";
import { relative } from "@/lib/format";
import { LOCATION_STATUS, VENUE_TYPES } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Venues" };

type Claim = { id: string; location_id: string; claimed_by: string; role_at_venue: string; evidence: string; contact_phone: string | null; created_at: string };
type Location = {
  id: string; org_id: string; name: string; venue_type: string; status: string; opted_in: boolean; city: string | null; address_line: string | null;
  website_url: string | null; phone: string | null; duplicate_of: string | null; lat: number; lng: number; status_note: string | null;
  subscription_status: string; created_at: string;
};
type Org = { id: string; name: string; status: string };

export default async function AdminVenuesPage() {
  const supabase = await createClient();
  const [claimsResult, locationsResult, orgsResult] = await Promise.all([
    supabase.from("venue_claims").select("id, location_id, claimed_by, role_at_venue, evidence, contact_phone, created_at").eq("status", "pending").order("created_at"),
    supabase
      .from("locations")
      .select("id, org_id, name, venue_type, status, opted_in, city, address_line, website_url, phone, duplicate_of, lat, lng, status_note, subscription_status, created_at")
      .order("name")
      .limit(500),
    supabase.from("organizations").select("id, name, status").limit(500),
  ]);
  const claims = (claimsResult.data ?? []) as Claim[];
  const locations = (locationsResult.data ?? []) as Location[];
  const orgs = new Map(((orgsResult.data ?? []) as Org[]).map((o) => [o.id, o]));
  const byId = new Map(locations.map((l) => [l.id, l]));
  const claimantIds = [...new Set(claims.map((c) => c.claimed_by))];
  const profiles = claimantIds.length
    ? (((await supabase.from("profiles").select("id, email, full_name").in("id", claimantIds)).data ?? []) as { id: string; email: string; full_name: string | null }[])
    : [];
  const people = new Map(profiles.map((p) => [p.id, p]));

  return (
    <>
      <h1 className="sr-only">Venues</h1>
      <Section title="Claims to review" id="claims" description="Approve only when you're confident this person can commit the venue to a booking.">
        {claims.length === 0 ? (
          <EmptyState title="No claims waiting" />
        ) : (
          <ul className="space-y-4">
            {claims.map((claim) => {
              const location = byId.get(claim.location_id);
              const person = people.get(claim.claimed_by);
              const similar = locations.filter((l) => l.id !== claim.location_id && location && l.name.toLowerCase() === location.name.toLowerCase());
              return (
                <li key={claim.id}>
                  <Card>
                    <h3 className="text-base font-semibold">{location?.name ?? "Unknown venue"}</h3>
                    <p className="text-sm text-muted">
                      {location ? (VENUE_TYPES[location.venue_type] ?? location.venue_type) : ""} · {[location?.address_line, location?.city].filter(Boolean).join(", ") || "no address"} ·
                      submitted {relative(claim.created_at)}
                    </p>
                    <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="font-medium text-muted">Claimed by</dt>
                        <dd>{person ? `${person.full_name ?? "No name"} · ${person.email}` : claim.claimed_by}</dd>
                      </div>
                      <div>
                        <dt className="font-medium text-muted">Role</dt>
                        <dd>{claim.role_at_venue}</dd>
                      </div>
                      <div>
                        <dt className="font-medium text-muted">Website</dt>
                        <dd className="break-all">{location?.website_url ?? "Not given"}</dd>
                      </div>
                      <div>
                        <dt className="font-medium text-muted">Phone</dt>
                        <dd>{claim.contact_phone ?? location?.phone ?? "Not given"}</dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="font-medium text-muted">How to check</dt>
                        <dd className="whitespace-pre-line">{claim.evidence}</dd>
                      </div>
                    </dl>
                    {similar.length > 0 ? (
                      <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                        Possible duplicate: {similar.length} other {similar.length === 1 ? "venue has" : "venues have"} the same name.
                      </p>
                    ) : null}
                    <ActionForm action={runCommand} className="mt-4" hidden={{ _command: "admin_review_claim", claim_id: claim.id }}>
                      <Field label="Note" htmlFor={`claim-note-${claim.id}`} optional hint="If you reject, the venue sees this as the reason.">
                        <Textarea id={`claim-note-${claim.id}`} name="note" rows={2} maxLength={500} />
                      </Field>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <SubmitButton name="approve" value="yes" pendingLabel="Saving…">
                          Approve
                        </SubmitButton>
                        <SubmitButton name="approve" value="no" variant="danger" pendingLabel="Saving…">
                          Reject
                        </SubmitButton>
                      </div>
                    </ActionForm>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title={`All venues (${locations.length})`} id="all">
        {locations.length === 0 ? (
          <EmptyState title="No venues yet" />
        ) : (
          <ul className="space-y-2">
            {locations.map((location) => {
              const status = LOCATION_STATUS[location.status] ?? { label: location.status, tone: "neutral" as const };
              const org = orgs.get(location.org_id);
              return (
                <li key={location.id}>
                  <Details
                    summary={
                      <span className="flex flex-wrap items-center gap-2">
                        {location.name}
                        <Badge tone={status.tone}>{status.label}</Badge>
                        {location.status === "verified" && !location.opted_in ? <Badge>Not opted in</Badge> : null}
                        {location.duplicate_of ? <Badge tone="warn">Duplicate</Badge> : null}
                        {org?.status === "suspended" ? <Badge tone="bad">Business suspended</Badge> : null}
                        <span className="font-normal text-muted">{location.city ?? ""}</span>
                      </span>
                    }
                  >
                    <p className="text-sm text-muted">
                      ID {location.id} · business: {org?.name ?? location.org_id} · subscription: {location.subscription_status}
                      {location.status_note ? ` · note: ${location.status_note}` : ""}
                    </p>
                    <div className="mt-4 grid gap-6 lg:grid-cols-2">
                      <ActionForm action={runCommand} className="space-y-3" hidden={{ _command: "admin_set_location_status", location_id: location.id }}>
                        <Field label="Venue status" htmlFor={`status-${location.id}`} hint="A venue can only be set to verified after a claim was approved.">
                          <Select id={`status-${location.id}`} name="status" defaultValue={["verified", "paused", "suspended"].includes(location.status) ? location.status : "paused"}>
                            <option value="verified">Verified</option>
                            <option value="paused">Paused</option>
                            <option value="suspended">Suspended</option>
                          </Select>
                        </Field>
                        <Field label="Note" htmlFor={`status-note-${location.id}`} optional hint="Shown to the venue.">
                          <Input id={`status-note-${location.id}`} name="note" maxLength={500} />
                        </Field>
                        <SubmitButton variant="secondary" pendingLabel="Saving…">
                          Save status
                        </SubmitButton>
                      </ActionForm>

                      <ActionForm action={runCommand} className="space-y-3" hidden={{ _command: "admin_set_location_coordinates", location_id: location.id }}>
                        <div className="grid grid-cols-2 gap-3">
                          <Field label="Latitude" htmlFor={`lat-${location.id}`}>
                            <Input id={`lat-${location.id}`} name="lat" inputMode="decimal" required defaultValue={location.lat} />
                          </Field>
                          <Field label="Longitude" htmlFor={`lng-${location.id}`}>
                            <Input id={`lng-${location.id}`} name="lng" inputMode="decimal" required defaultValue={location.lng} />
                          </Field>
                        </div>
                        <p className="text-sm text-muted">Starts at the centre of the neighbourhood the venue chose. Set the real position for accurate distance matching.</p>
                        <SubmitButton variant="secondary" pendingLabel="Saving…">
                          Save position
                        </SubmitButton>
                      </ActionForm>

                      <ActionForm action={runCommand} className="space-y-3" hidden={{ _command: "admin_mark_duplicate", location_id: location.id }}>
                        <Field label="Duplicate of (venue ID)" htmlFor={`dup-${location.id}`} optional hint="Duplicates receive no requests. Clear the box to undo.">
                          <Input id={`dup-${location.id}`} name="duplicate_of" defaultValue={location.duplicate_of ?? ""} />
                        </Field>
                        <SubmitButton variant="secondary" pendingLabel="Saving…">
                          Save duplicate link
                        </SubmitButton>
                      </ActionForm>

                      <ActionForm action={runCommand} resetOnSuccess className="space-y-3" hidden={{ _command: "admin_adjust_usage", location_id: location.id }}>
                        <div className="grid grid-cols-[6rem_1fr] gap-3">
                          <Field label="Usage +/−" htmlFor={`usage-${location.id}`}>
                            <Input id={`usage-${location.id}`} name="quantity" inputMode="numeric" required placeholder="-1" />
                          </Field>
                          <Field label="Reason" htmlFor={`usage-note-${location.id}`}>
                            <Input id={`usage-note-${location.id}`} name="note" required maxLength={300} />
                          </Field>
                        </div>
                        <SubmitButton variant="secondary" pendingLabel="Saving…">
                          Adjust usage
                        </SubmitButton>
                      </ActionForm>

                      {org ? (
                        <ActionForm
                          action={runCommand}
                          className="space-y-3"
                          confirm={org.status === "active" ? `Suspend ${org.name}? All of its venues stop receiving requests.` : undefined}
                          hidden={{ _command: "admin_set_org_status", org_id: org.id, status: org.status === "active" ? "suspended" : "active" }}
                        >
                          <Field label={`Business: ${org.name}`} htmlFor={`org-note-${location.id}`} optional hint="Internal note for the audit log.">
                            <Input id={`org-note-${location.id}`} name="note" maxLength={500} />
                          </Field>
                          <SubmitButton variant={org.status === "active" ? "danger" : "secondary"} pendingLabel="Saving…">
                            {org.status === "active" ? "Suspend business" : "Reactivate business"}
                          </SubmitButton>
                        </ActionForm>
                      ) : null}
                    </div>
                  </Details>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </>
  );
}
