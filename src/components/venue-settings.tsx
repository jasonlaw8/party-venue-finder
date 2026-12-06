import { Select } from "@/components/ui";
import { REQUIREMENTS } from "@/lib/labels";

/** Yes / no / not sure for each thing an organizer can ask for. */
export function FeatureFields({ values, idPrefix, inherit }: { values: Record<string, string>; idPrefix: string; inherit?: boolean }) {
  return (
    <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
      {REQUIREMENTS.map((feature) => {
        const id = `${idPrefix}-${feature.key}`;
        return (
          <div key={feature.key}>
            <label htmlFor={id} className="block text-sm font-medium">
              {feature.label}
            </label>
            <p id={`${id}-hint`} className="text-xs text-muted">
              {feature.ask}
            </p>
            <Select id={id} name={`feature_${feature.key}`} defaultValue={values[feature.key] ?? "unknown"} aria-describedby={`${id}-hint`} className="mt-1">
              <option value="unknown">{inherit ? "Same as the venue" : "Not sure / it depends"}</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </Select>
          </div>
        );
      })}
    </div>
  );
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
