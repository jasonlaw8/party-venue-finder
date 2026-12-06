import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { runCommand } from "@/app/actions/command";
import { ActionForm, Details, SubmitButton } from "@/components/forms";
import { Badge, Card, Checkbox, Field, Input, Section, Select } from "@/components/ui";
import { localDate } from "@/lib/format";
import { ROLES } from "@/lib/labels";
import { load } from "@/lib/rpc";
import type { VenueTeam } from "@/lib/types";
import { requireLocation } from "@/lib/venue";

export const metadata: Metadata = { title: "Team", robots: { index: false } };

function AccessFields({
  idPrefix,
  locations,
  role = "sales",
  canConfirm = false,
  canBilling = false,
  allLocations = true,
  locationIds = [],
}: {
  idPrefix: string;
  locations: { id: string; name: string }[];
  role?: string;
  canConfirm?: boolean;
  canBilling?: boolean;
  allLocations?: boolean;
  locationIds?: string[];
}) {
  return (
    <>
      <Field
        label="Role"
        htmlFor={`${idPrefix}-role`}
        hint="Sales can answer requests. Managers can also change venue settings. Owners can do everything, including managing the team."
      >
        <Select id={`${idPrefix}-role`} name="role" defaultValue={role}>
          {Object.entries(ROLES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <fieldset>
        <legend className="text-sm font-semibold">Extra permissions</legend>
        <Checkbox name="can_confirm" defaultChecked={canConfirm} label="Can confirm bookings" hint="Confirming commits the venue to the event." />
        <Checkbox name="can_manage_billing" defaultChecked={canBilling} label="Can manage billing" />
      </fieldset>
      {locations.length > 1 ? (
        <fieldset>
          <legend className="text-sm font-semibold">Venues</legend>
          <Checkbox name="all_locations" defaultChecked={allLocations} label="All venues, including ones added later" />
          <p className="mt-1 text-sm text-muted">Or untick that and choose:</p>
          {locations.map((location) => (
            <Checkbox key={location.id} name="location_ids" value={location.id} defaultChecked={locationIds.includes(location.id)} label={location.name} />
          ))}
        </fieldset>
      ) : (
        <input type="hidden" name="all_locations" value="yes" />
      )}
    </>
  );
}

export default async function VenueTeamPage({ params }: PageProps<"/venue/[locationId]/team">) {
  const { locationId } = await params;
  const { location } = await requireLocation(locationId, "/team");
  if (!location.can.access) notFound();
  const team = await load<VenueTeam>("venue_team", { p_org_id: location.org_id });
  if (!team) notFound();

  return (
    <>
      <h1 className="sr-only">Team</h1>
      <Section title={`People at ${team.org.name}`} id="members" description="Everyone here can see event requests and reply to organizers for the venues they have access to.">
        <ul className="space-y-3">
          {team.members.map((member) => (
            <li key={member.membership_id}>
              <Details
                summary={
                  <span className="flex flex-wrap items-center gap-2">
                    {member.full_name ?? member.email}
                    {member.is_me ? <Badge tone="info">You</Badge> : null}
                    <span className="font-normal text-muted">
                      {member.full_name ? `${member.email} · ` : ""}
                      {ROLES[member.role] ?? member.role}
                      {member.role !== "owner" && member.can_confirm ? " · can confirm" : ""}
                      {member.role !== "owner" && member.can_manage_billing ? " · billing" : ""}
                    </span>
                  </span>
                }
              >
                <ActionForm action={runCommand} className="space-y-4" hidden={{ _command: "update_member", membership_id: member.membership_id }}>
                  <AccessFields
                    idPrefix={`member-${member.membership_id}`}
                    locations={team.locations}
                    role={member.role}
                    canConfirm={member.can_confirm}
                    canBilling={member.can_manage_billing}
                    allLocations={member.all_locations}
                    locationIds={member.location_ids}
                  />
                  <SubmitButton pendingLabel="Saving…">Save changes</SubmitButton>
                </ActionForm>
                <ActionForm
                  action={runCommand}
                  className="mt-4 border-t border-line pt-4"
                  confirm={member.is_me ? "Remove yourself from this team? You'll lose access straight away." : `Remove ${member.email} from the team?`}
                  hidden={{ _command: "remove_member", membership_id: member.membership_id, _redirect: member.is_me ? "/venue" : undefined }}
                >
                  <SubmitButton variant="danger" pendingLabel="Removing…">
                    {member.is_me ? "Leave this team" : "Remove from team"}
                  </SubmitButton>
                </ActionForm>
              </Details>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Invite a colleague" id="invite" description="They get an email. When they sign in with that address they join automatically.">
        <Card>
          <ActionForm action={runCommand} resetOnSuccess className="space-y-4" hidden={{ _command: "invite_member", org_id: location.org_id }}>
            <Field label="Work email" htmlFor="invite-email">
              <Input id="invite-email" name="email" type="email" required maxLength={254} autoComplete="off" />
            </Field>
            <AccessFields idPrefix="invite" locations={team.locations} />
            <SubmitButton pendingLabel="Sending…">Send invitation</SubmitButton>
          </ActionForm>
        </Card>
      </Section>

      {team.invites.length > 0 ? (
        <Section title="Invitations not yet accepted" id="invites">
          <Card>
            <ul className="divide-y divide-line text-sm">
              {team.invites.map((invite) => (
                <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <span className="font-medium">{invite.email}</span>
                    <span className="text-muted">
                      {" "}
                      · {ROLES[invite.role] ?? invite.role} · expires {localDate(invite.expires_at.slice(0, 10))}
                    </span>
                  </span>
                  <ActionForm action={runCommand} hidden={{ _command: "revoke_invite", invite_id: invite.id }}>
                    <SubmitButton variant="ghost" pendingLabel="Cancelling…">
                      Cancel invitation
                    </SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      ) : null}
    </>
  );
}
