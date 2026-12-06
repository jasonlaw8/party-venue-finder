"use client";

import { useRouter } from "next/navigation";
import { useActionState, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { editRequest, publishRequest } from "@/app/actions/requests";
import { SubmitButton, type ActionState } from "@/components/forms";
import { SignInForm } from "@/components/sign-in-form";
import { Button, Checkbox, Facts, Field, Input, Notice, Select, Textarea, cx } from "@/components/ui";
import { duration, headcount, localDate, localTime, money } from "@/lib/format";
import { BUDGET_TYPES, KINDS, PAYERS, PRIVACY, REQUIREMENTS, SEATING, SERVICE_STYLES } from "@/lib/labels";
import {
  STEPS,
  STEP_TITLES,
  emptyDraft,
  parseAmount,
  toPayload,
  validateAll,
  validateStep,
  type RequestDraft,
  type RequirementLevel,
  type Step,
} from "@/lib/request-draft";

const STORAGE_KEY = "pvf:request-draft:v1";

type Place = { id: string; name: string };

type Props = {
  places: Place[];
  areaName: string;
  today: string;
  signedIn: boolean;
  maxOffers: number;
  /** Values from the link that brought the visitor here. */
  defaults?: Partial<RequestDraft>;
  /** Present when editing an existing request. */
  edit?: { requestId: string; revision: number; draft: RequestDraft; hasOffers: boolean };
};

const DISTANCES = [
  { km: 5, label: "Very close (about 3 miles)" },
  { km: 10, label: "Nearby (about 6 miles)" },
  { km: 16, label: "A short drive (about 10 miles)" },
  { km: 30, label: "Anywhere in the area (about 20 miles)" },
];

const DURATIONS = [60, 90, 120, 150, 180, 240, 300];

function RadioCards<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
  error,
  columns = 1,
}: {
  legend: string;
  name: string;
  value: T | "";
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
  error?: string;
  columns?: 1 | 2 | 3;
}) {
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className={cx("mt-2 grid gap-2", columns === 3 ? "sm:grid-cols-3" : columns === 2 ? "sm:grid-cols-2" : "")}>
        {options.map((option) => (
          <label
            key={option.value}
            className={cx(
              "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm",
              value === option.value ? "border-brand-700 bg-brand-50 ring-1 ring-brand-700" : "border-slate-300 bg-white hover:bg-slate-50",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="mt-0.5 size-5 shrink-0 accent-brand-700"
            />
            <span>
              <span className="font-medium">{option.label}</span>
              {option.hint ? <span className="block text-muted">{option.hint}</span> : null}
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${name}-error`} className="mt-1 text-sm font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export function RequestWizard({ places, areaName, today, signedIn, maxOffers, defaults, edit }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState<RequestDraft>(() => edit?.draft ?? emptyDraft(defaults));
  const [stepIndex, setStepIndex] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [restored, setRestored] = useState(false);
  const [loaded, setLoaded] = useState(Boolean(edit));
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [state, formAction] = useActionState<ActionState, FormData>(edit ? editRequest : publishRequest, null);

  const step: Step = STEPS[stepIndex];
  const wantsMeal = draft.kind === "meal" || draft.kind === "either";
  const wantsActivity = draft.kind === "activity" || draft.kind === "either";

  // Restore a saved draft (new requests only), then keep saving as they type.
  // The saved draft lives in the browser, so it can only be read after the
  // page has loaded; that is why this effect sets state once on mount.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (edit) return;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { draft: RequestDraft; stepIndex: number };
        if (parsed?.draft?.id) {
          setDraft({ ...emptyDraft(), ...parsed.draft, ...(defaults?.referral_code ? { referral_code: defaults.referral_code } : {}) });
          setStepIndex(Math.min(Math.max(parsed.stepIndex ?? 0, 0), STEPS.length - 1));
          setRestored(Boolean(parsed.draft.occasion || parsed.draft.kind));
        }
      }
    } catch {
      // A broken or blocked localStorage just means starting fresh.
    }
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (edit || !loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ draft, stepIndex }));
    } catch {
      // Ignore: saving the draft is a convenience.
    }
  }, [draft, stepIndex, loaded, edit]);

  const update = useCallback(<K extends keyof RequestDraft>(key: K, value: RequestDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  }, []);

  const goTo = useCallback((index: number) => {
    setStepIndex(index);
    setErrors({});
    window.requestAnimationFrame(() => {
      headingRef.current?.focus();
      window.scrollTo({ top: 0 });
    });
  }, []);

  const next = () => {
    const found = validateStep(draft, step, today);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      window.requestAnimationFrame(() => document.getElementById("form-errors")?.focus());
      return;
    }
    goTo(stepIndex + 1);
  };

  const startOver = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setDraft(emptyDraft(defaults));
    setRestored(false);
    goTo(0);
  };

  const payload = useMemo(() => toPayload(draft), [draft]);
  const blocking = step === "review" ? validateAll(draft, today) : null;
  const placeName = places.find((p) => p.id === draft.place_id)?.name ?? "";
  const errorList = Object.entries(errors);

  if (!loaded) {
    return (
      <p role="status" className="text-muted">
        Loading your request…
      </p>
    );
  }

  return (
    <div>
      <p className="text-sm font-medium text-muted" aria-live="polite">
        Step {stepIndex + 1} of {STEPS.length}
      </p>
      <div className="mt-2 flex gap-1.5" aria-hidden="true">
        {STEPS.map((s, index) => (
          <span key={s} className={cx("h-1.5 flex-1 rounded-full", index <= stepIndex ? "bg-brand-700" : "bg-slate-200")} />
        ))}
      </div>
      <h2 ref={headingRef} tabIndex={-1} className="mt-5 text-xl font-bold tracking-tight outline-none sm:text-2xl">
        {STEP_TITLES[step]}
      </h2>

      {restored && stepIndex < STEPS.length - 1 ? (
        <Notice tone="info" className="mt-4">
          We saved what you entered earlier on this device.{" "}
          <button type="button" onClick={startOver} className="font-semibold underline">
            Start over
          </button>
        </Notice>
      ) : null}

      {errorList.length > 0 ? (
        <div id="form-errors" tabIndex={-1} className="mt-4 outline-none">
          <Notice tone="bad" role="alert" title={errorList.length === 1 ? "Please fix one thing" : `Please fix ${errorList.length} things`}>
            <ul className="list-disc pl-5">
              {errorList.map(([field, message]) => (
                <li key={field}>
                  <a href={`#${field}`} className="underline">
                    {message}
                  </a>
                </li>
              ))}
            </ul>
          </Notice>
        </div>
      ) : null}

      <div className="mt-6 space-y-6">
        {step === "basics" ? (
          <>
            <RadioCards
              legend="What kind of event is it?"
              name="kind"
              value={draft.kind}
              error={errors.kind}
              onChange={(value) => update("kind", value)}
              options={[
                { value: "meal", label: "A group meal", hint: "Dinner, lunch or brunch at a restaurant or bar." },
                { value: "activity", label: "An activity or outing", hint: "Bowling, games, simulators, tastings and similar." },
                { value: "either", label: "Open to ideas", hint: "A meal, an activity or both. Let venues suggest." },
              ]}
            />
            <Field label="What's the occasion?" htmlFor="occasion" error={errors.occasion} hint="Venues see this as the title of your request.">
              <Input
                id="occasion"
                value={draft.occasion}
                onChange={(e) => update("occasion", e.target.value)}
                maxLength={120}
                placeholder="For example: Mia's graduation dinner"
                aria-invalid={Boolean(errors.occasion)}
                aria-describedby="occasion-hint"
              />
            </Field>
            <Field label={`Where in the ${areaName} area?`} htmlFor="place_id" error={errors.place_id} hint="Pick the neighborhood or city you'd most like to be in.">
              <Select id="place_id" value={draft.place_id} onChange={(e) => update("place_id", e.target.value)} aria-invalid={Boolean(errors.place_id)} aria-describedby="place_id-hint">
                <option value="">Choose an area…</option>
                {places.map((place) => (
                  <option key={place.id} value={place.id}>
                    {place.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="How far will the group travel?" htmlFor="radius_km">
              <Select id="radius_km" value={draft.radius_km} onChange={(e) => update("radius_km", Number(e.target.value))}>
                {DISTANCES.map((d) => (
                  <option key={d.km} value={d.km}>
                    {d.label}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        ) : null}

        {step === "guests" ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="How many guests?" htmlFor="guests" error={errors.guests} hint="Count everyone, including children.">
                <Input id="guests" inputMode="numeric" value={draft.guests} onChange={(e) => update("guests", e.target.value)} aria-invalid={Boolean(errors.guests)} aria-describedby="guests-hint" />
              </Field>
              <Field label="Could be up to" htmlFor="guests_up_to" optional error={errors.guests_up_to} hint="Leave empty if the number is firm.">
                <Input id="guests_up_to" inputMode="numeric" value={draft.guests_up_to} onChange={(e) => update("guests_up_to", e.target.value)} aria-invalid={Boolean(errors.guests_up_to)} aria-describedby="guests_up_to-hint" />
              </Field>
            </div>
            <Checkbox
              checked={draft.includes_minors}
              onChange={(e) => update("includes_minors", e.target.checked)}
              label="Some guests are under 21"
              hint="We'll only invite venues that can host them at your time."
            />
            {wantsActivity ? (
              <Field label="How many will take part in the activity?" htmlFor="participants" optional error={errors.participants} hint="If some guests will only watch or eat.">
                <Input id="participants" inputMode="numeric" value={draft.participants} onChange={(e) => update("participants", e.target.value)} className="max-w-40" aria-describedby="participants-hint" />
              </Field>
            ) : null}

            <fieldset>
              <legend className="text-sm font-semibold">Which dates could work?</legend>
              <p className="text-sm text-muted">Add up to five options. More options means more venues can say yes.</p>
              <div className="mt-2 space-y-3">
                {draft.date_options.map((option, index) => (
                  <div key={index} className="rounded-lg border border-line bg-surface p-3">
                    <div className="flex flex-wrap items-end gap-3">
                      <div>
                        <label htmlFor={`date-${index}`} className="block text-sm font-medium">
                          Date {draft.date_options.length > 1 ? index + 1 : ""}
                        </label>
                        <Input
                          id={`date-${index}`}
                          type="date"
                          min={today}
                          value={option.local_date}
                          aria-invalid={Boolean(errors[`date-${index}`])}
                          onChange={(e) =>
                            update(
                              "date_options",
                              draft.date_options.map((o, i) => (i === index ? { ...o, local_date: e.target.value } : o)),
                            )
                          }
                        />
                      </div>
                      <div>
                        <label htmlFor={`time-${index}`} className="block text-sm font-medium">
                          Start time
                        </label>
                        <Input
                          id={`time-${index}`}
                          type="time"
                          step={900}
                          value={option.start_time}
                          aria-invalid={Boolean(errors[`time-${index}`])}
                          onChange={(e) =>
                            update(
                              "date_options",
                              draft.date_options.map((o, i) => (i === index ? { ...o, start_time: e.target.value } : o)),
                            )
                          }
                        />
                      </div>
                      {draft.date_options.length > 1 ? (
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() =>
                            update(
                              "date_options",
                              draft.date_options.filter((_, i) => i !== index),
                            )
                          }
                        >
                          Remove<span className="sr-only"> date {index + 1}</span>
                        </Button>
                      ) : null}
                    </div>
                    {errors[`date-${index}`] || errors[`time-${index}`] ? (
                      <p className="mt-1 text-sm font-medium text-red-700">{errors[`date-${index}`] ?? errors[`time-${index}`]}</p>
                    ) : null}
                  </div>
                ))}
              </div>
              {draft.date_options.length < 5 ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="mt-3"
                  onClick={() => update("date_options", [...draft.date_options, { local_date: "", start_time: draft.date_options.at(-1)?.start_time ?? "18:00" }])}
                >
                  Add another date
                </Button>
              ) : null}
            </fieldset>

            <Checkbox
              checked={draft.dates_flexible}
              onChange={(e) => update("dates_flexible", e.target.checked)}
              label="I'm flexible"
              hint="Venues may suggest a different date or time close to these."
            />
            {draft.dates_flexible ? (
              <Field label="How flexible?" htmlFor="flexibility_note" optional error={errors.flexibility_note}>
                <Input id="flexibility_note" value={draft.flexibility_note} onChange={(e) => update("flexibility_note", e.target.value)} maxLength={300} placeholder="For example: any Friday or Saturday in May" />
              </Field>
            ) : null}
            <Field label="How long do you need?" htmlFor="duration_minutes">
              <Select id="duration_minutes" value={draft.duration_minutes} onChange={(e) => update("duration_minutes", Number(e.target.value))} className="max-w-60">
                {DURATIONS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    About {duration(minutes)}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        ) : null}

        {step === "budget" ? (
          <>
            <RadioCards
              legend="Who is paying?"
              name="payer"
              value={draft.payer}
              onChange={(value) => update("payer", value)}
              options={[
                { value: "organizer", label: "One bill, paid by the host", hint: "You (or your company) pay for everything." },
                { value: "guests", label: "Guests pay for themselves", hint: "Everyone covers what they order." },
                { value: "split", label: "A mix", hint: "The host covers part, for example food, and guests buy their own drinks." },
              ]}
            />
            <RadioCards
              legend="Do you have a budget in mind?"
              name="budget_type"
              value={draft.budget_type}
              columns={3}
              onChange={(value) => update("budget_type", value)}
              options={[
                { value: "per_person", label: "Per person" },
                { value: "total", label: "A total" },
                { value: "none", label: "Not sure yet" },
              ]}
            />
            {draft.budget_type !== "none" ? (
              <>
                <Field
                  label={draft.budget_type === "per_person" ? "Budget per person" : "Total budget"}
                  htmlFor="budget_amount"
                  error={errors.budget_amount}
                  hint="In dollars, before tax and tip. Venues see this, so offers land in the right range."
                >
                  <div className="flex max-w-48 items-center gap-2">
                    <span aria-hidden="true" className="text-lg text-muted">
                      $
                    </span>
                    <Input id="budget_amount" inputMode="decimal" value={draft.budget_amount} onChange={(e) => update("budget_amount", e.target.value)} aria-invalid={Boolean(errors.budget_amount)} aria-describedby="budget_amount-hint" />
                  </div>
                </Field>
                <Checkbox
                  checked={draft.budget_strict}
                  onChange={(e) => update("budget_strict", e.target.checked)}
                  label="This is a hard limit"
                  hint="Venues whose minimum spend is above it won't be invited. Leave unticked if you have some room."
                />
              </>
            ) : null}
            {wantsMeal && draft.payer !== "organizer" ? (
              <Checkbox checked={draft.separate_checks} onChange={(e) => update("separate_checks", e.target.checked)} label="We'll need separate checks" />
            ) : null}
          </>
        ) : null}

        {step === "details" ? (
          <>
            <RadioCards
              legend="What kind of space?"
              name="privacy"
              value={draft.privacy}
              columns={3}
              onChange={(value) => update("privacy", value)}
              options={[
                { value: "shared_ok", label: "Main room is fine" },
                { value: "semi_private", label: "Semi-private area" },
                { value: "private_room", label: "Private room" },
              ]}
            />
            {draft.privacy !== "shared_ok" ? (
              <Checkbox
                checked={draft.privacy_required}
                onChange={(e) => update("privacy_required", e.target.checked)}
                label="This is a must"
                hint="Only venues with that kind of space will be invited. Leave unticked to see other options too."
              />
            ) : null}

            {wantsMeal ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Seating" htmlFor="seating">
                  <Select id="seating" value={draft.seating} onChange={(e) => update("seating", e.target.value)}>
                    {Object.entries(SEATING).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="How would you like to eat?" htmlFor="service_style">
                  <Select id="service_style" value={draft.service_style} onChange={(e) => update("service_style", e.target.value)}>
                    {Object.entries(SERVICE_STYLES).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            ) : null}

            <fieldset>
              <legend className="text-sm font-semibold">Anything you need or would like?</legend>
              <p className="text-sm text-muted">Must-haves limit which venues are invited. Nice-to-haves are shown on each offer.</p>
              <div className="mt-2 divide-y divide-line rounded-lg border border-line">
                {REQUIREMENTS.map((requirement) => (
                  <div key={requirement.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <label htmlFor={`req-${requirement.key}`} className="text-sm">
                      <span className="font-medium">{requirement.label}</span>
                      <span className="block text-muted">{requirement.ask}</span>
                    </label>
                    <Select
                      id={`req-${requirement.key}`}
                      className="w-auto"
                      value={draft.requirements[requirement.key] ?? ""}
                      onChange={(e) => update("requirements", { ...draft.requirements, [requirement.key]: e.target.value as RequirementLevel })}
                    >
                      <option value="">Not needed</option>
                      <option value="prefer">Nice to have</option>
                      <option value="must">Must have</option>
                    </Select>
                  </div>
                ))}
              </div>
            </fieldset>

            {wantsMeal ? (
              <Field
                label="Allergies or dietary needs"
                htmlFor="dietary_notes"
                optional
                error={errors.dietary_notes}
                hint="Shared only with the venues we invite, never shown publicly."
              >
                <Textarea id="dietary_notes" rows={3} value={draft.dietary_notes} onChange={(e) => update("dietary_notes", e.target.value)} maxLength={600} aria-describedby="dietary_notes-hint" />
              </Field>
            ) : null}
            {wantsActivity ? (
              <Field label="What kind of activity?" htmlFor="activity_notes" optional error={errors.activity_notes} hint="Anything you have in mind, or things to avoid.">
                <Textarea id="activity_notes" rows={3} value={draft.activity_notes} onChange={(e) => update("activity_notes", e.target.value)} maxLength={600} aria-describedby="activity_notes-hint" />
              </Field>
            ) : null}
            <Field label="Anything else venues should know?" htmlFor="notes" optional error={errors.notes} hint="Please don't include your name, phone number or email. Venues get those only when you choose one.">
              <Textarea id="notes" rows={4} value={draft.notes} onChange={(e) => update("notes", e.target.value)} maxLength={1500} aria-describedby="notes-hint" />
            </Field>
          </>
        ) : null}

        {step === "review" ? (
          <>
            {blocking ? (
              <Notice tone="bad" role="alert" title="Something needs fixing before you can publish">
                <ul className="list-disc pl-5">
                  {Object.values(blocking.errors).map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
                <Button type="button" variant="secondary" className="mt-3" onClick={() => goTo(STEPS.indexOf(blocking.step))}>
                  Go to “{STEP_TITLES[blocking.step]}”
                </Button>
              </Notice>
            ) : null}

            <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">What venues will see</p>
              <h3 className="mt-1 text-lg font-bold">{draft.occasion || "Your event"}</h3>
              <Facts
                className="mt-4"
                items={[
                  { label: "Type", value: draft.kind ? KINDS[draft.kind] : "" },
                  { label: "Area", value: placeName ? `${placeName}, within about ${Math.round(draft.radius_km / 1.609)} miles` : "" },
                  {
                    label: "Guests",
                    value:
                      payload.headcount_min && payload.headcount_max
                        ? `${headcount(Number(payload.headcount_min), Number(payload.headcount_max))}${draft.includes_minors ? ", including under-21s" : ""}`
                        : "",
                  },
                  {
                    label: draft.date_options.length > 1 ? "Date options" : "Date",
                    value: (
                      <ul>
                        {draft.date_options
                          .filter((o) => o.local_date && o.start_time)
                          .map((o) => (
                            <li key={`${o.local_date}${o.start_time}`}>
                              {localDate(o.local_date)} at {localTime(o.start_time)}
                            </li>
                          ))}
                        {draft.dates_flexible ? <li>Flexible{draft.flexibility_note ? `: ${draft.flexibility_note}` : ""}</li> : null}
                      </ul>
                    ),
                  },
                  { label: "Length", value: `About ${duration(draft.duration_minutes)}` },
                  {
                    label: "Budget",
                    value:
                      draft.budget_type === "none"
                        ? "Not set"
                        : `${money(parseAmount(draft.budget_amount))} ${BUDGET_TYPES[draft.budget_type].toLowerCase()}${draft.budget_strict ? " (hard limit)" : ""}`,
                  },
                  { label: "Paying", value: PAYERS[draft.payer] },
                  { label: "Space", value: `${PRIVACY[draft.privacy]}${payload.privacy_required ? " (required)" : ""}` },
                  ...(wantsMeal ? [{ label: "Seating and service", value: `${SEATING[draft.seating]} · ${SERVICE_STYLES[draft.service_style]}` }] : []),
                  {
                    label: "Must-haves",
                    value: REQUIREMENTS.filter((r) => draft.requirements[r.key] === "must").map((r) => r.label).join(", "),
                  },
                  {
                    label: "Nice to have",
                    value: REQUIREMENTS.filter((r) => draft.requirements[r.key] === "prefer").map((r) => r.label).join(", "),
                  },
                  ...(wantsMeal ? [{ label: "Dietary needs", value: draft.dietary_notes }] : []),
                  ...(wantsActivity ? [{ label: "Activity", value: draft.activity_notes }] : []),
                  { label: "Notes", value: draft.notes },
                ]}
              />
            </div>

            <Notice tone="neutral" title="What happens next">
              <ul className="list-disc space-y-1 pl-5">
                {edit ? (
                  <>
                    <li>Venues you&apos;ve heard from are told what changed.</li>
                    {edit.hasOffers ? (
                      <li>
                        <strong>If you changed the date, guest count, budget, space or must-haves, existing offers pause until each venue reconfirms.</strong>
                      </li>
                    ) : null}
                  </>
                ) : (
                  <>
                    <li>We invite verified venues that fit. Up to {maxOffers} can hold an offer at a time.</li>
                    <li>Venues don&apos;t see your name, email or phone until you choose one.</li>
                    <li>We&apos;ll email you when an offer arrives. It&apos;s free, and there&apos;s no obligation to book.</li>
                  </>
                )}
              </ul>
            </Notice>

            {!signedIn ? (
              <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
                <h3 className="font-semibold">Confirm your email to publish</h3>
                <p className="mt-1 text-sm text-muted">This is how we tell you about offers. Your request is saved on this device while you do this.</p>
                <div className="mt-4">
                  <SignInForm next="/request/new" onSignedIn={() => router.refresh()} />
                </div>
              </div>
            ) : (
              <form action={formAction}>
                {state?.error ? (
                  <Notice tone="bad" role="alert" className="mb-4">
                    {state.error}
                  </Notice>
                ) : null}
                <input type="hidden" name="payload" value={JSON.stringify(payload)} />
                <input type="hidden" name="draft_id" value={draft.id} />
                {edit ? (
                  <>
                    <input type="hidden" name="request_id" value={edit.requestId} />
                    <input type="hidden" name="expected_revision" value={edit.revision} />
                  </>
                ) : null}
                <SubmitButton disabled={Boolean(blocking)} pendingLabel={edit ? "Saving…" : "Publishing…"} className="w-full px-6 text-base sm:w-auto">
                  {edit ? "Save changes" : "Publish my request"}
                </SubmitButton>
              </form>
            )}
          </>
        ) : null}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        {stepIndex > 0 ? (
          <Button type="button" variant="secondary" onClick={() => goTo(stepIndex - 1)}>
            Back
          </Button>
        ) : (
          <span />
        )}
        {step !== "review" ? (
          <Button type="button" onClick={next} className="px-6">
            Continue
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function WizardShell({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      {lead ? <p className="mt-2 text-muted">{lead}</p> : null}
      <div className="mt-6">{children}</div>
    </div>
  );
}
