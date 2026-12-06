import { Facts } from "@/components/ui";
import { duration, headcount, localDate, localTime, money } from "@/lib/format";
import { BUDGET_TYPES, KINDS, PAYERS, PRIVACY, SEATING, SERVICE_STYLES, requirementLabel } from "@/lib/labels";
import type { Brief } from "@/lib/types";

type BriefLike = Partial<Brief> &
  Pick<Brief, "kind" | "area_label" | "headcount_min" | "headcount_max" | "budget_type" | "budget_cents" | "budget_strict" | "payer" | "privacy" | "privacy_required" | "requirements" | "date_options">;

export function budgetText(brief: Pick<Brief, "budget_type" | "budget_cents" | "budget_strict">): string {
  if (brief.budget_type === "none" || brief.budget_cents === null) return "Not set";
  return `${money(brief.budget_cents)} ${BUDGET_TYPES[brief.budget_type].toLowerCase()}${brief.budget_strict ? " (hard limit)" : " (some flexibility)"}`;
}

/** The request as venues and guests see it: no organizer identity. */
export function BriefFacts({ brief, showPrivateNotes = true }: { brief: BriefLike; showPrivateNotes?: boolean }) {
  const musts = brief.requirements.filter((r) => r.level === "must").map((r) => requirementLabel(r.key));
  const prefers = brief.requirements.filter((r) => r.level === "prefer").map((r) => requirementLabel(r.key));
  const wantsMeal = brief.kind !== "activity";
  return (
    <Facts
      items={[
        { label: "Type", value: KINDS[brief.kind] },
        { label: "Area", value: brief.radius_km ? `${brief.area_label}, within about ${Math.round(brief.radius_km / 1.609)} miles` : brief.area_label },
        {
          label: "Guests",
          value: `${headcount(brief.headcount_min, brief.headcount_max)}${brief.includes_minors ? ", including under-21s" : ""}${
            brief.participants ? ` · ${brief.participants} taking part in the activity` : ""
          }`,
        },
        {
          label: brief.date_options.length > 1 ? "Date options" : "Date",
          value: (
            <ul>
              {brief.date_options.map((option) => (
                <li key={option.id}>
                  {localDate(option.local_date)} at {localTime(option.start_time)}
                </li>
              ))}
              {brief.dates_flexible ? <li>Flexible{brief.flexibility_note ? `: ${brief.flexibility_note}` : ""}</li> : null}
            </ul>
          ),
        },
        { label: "Length", value: brief.duration_minutes ? `About ${duration(brief.duration_minutes)}` : null },
        { label: "Budget", value: budgetText(brief) },
        { label: "Paying", value: `${PAYERS[brief.payer]}${brief.separate_checks ? " · separate checks" : ""}` },
        { label: "Space", value: `${PRIVACY[brief.privacy]}${brief.privacy_required ? " (required)" : brief.privacy !== "shared_ok" ? " (preferred)" : ""}` },
        ...(wantsMeal && brief.seating && brief.service_style
          ? [{ label: "Seating and service", value: `${SEATING[brief.seating]} · ${SERVICE_STYLES[brief.service_style]}` }]
          : []),
        { label: "Must-haves", value: musts.join(", ") },
        { label: "Nice to have", value: prefers.join(", ") },
        ...(showPrivateNotes
          ? [
              { label: "Allergies and dietary needs", value: brief.dietary_notes },
              { label: "Activity", value: brief.activity_notes },
              { label: "Notes", value: brief.notes },
            ]
          : []),
      ]}
    />
  );
}
