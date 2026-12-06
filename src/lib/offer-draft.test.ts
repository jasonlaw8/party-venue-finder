import { describe, expect, it } from "vitest";
import { applyTemplate, centsToDollars, dollarsToCents, offerDraftSchema, templatePayload, toQuoteInput, type OfferDraft } from "./offer-draft";
import { calculateQuote, validateQuoteInput } from "./quote/engine";

const draft: OfferDraft = {
  label: "Private room dinner",
  space_id: "11111111-1111-4111-8111-111111111111",
  date_choice: "22222222-2222-4222-8222-222222222222",
  alt_date: "",
  alt_start: "18:00",
  end_time: "21:00",
  headcount_min: "18",
  headcount_max: "20",
  headcount_basis: "20",
  mode: "calculated",
  items: [
    { label: "Three-course dinner", kind: "food", unit: "per_person", amount: "55", payer: "organizer", variable: false },
    { label: "Bar tab", kind: "beverage", unit: "per_person", amount: "$20.50", payer: "guests", variable: true },
  ],
  itemized_lines: [],
  fb_minimum: "1,500",
  per_person_minimum: "",
  minimum_overlap: "overlap",
  charges: [{ label: "Service charge", kind: "service_charge", base: "food_and_beverage", mode: "percent", value: "20" }],
  gratuity: "not_included",
  taxes: "included_in_prices",
  deposit: "250",
  deposit_credited: true,
  seating: "",
  inclusions: "",
  bar_rules: "",
  check_rules: "",
  guarantee: "",
  cancellation_terms: "Free cancellation up to 7 days before.",
  venue_note: "",
  final_headcount_days: "3",
  availability_status: "confirmed",
  hold_hours: 48,
  valid_hours: 120,
  verified: {},
  handoff_url: "",
  handoff_instructions: "",
  event_contact_name: "",
  event_contact_phone: "",
  links: [],
};

describe("offer draft", () => {
  it("reads dollars the way people type them", () => {
    expect(dollarsToCents("45")).toBe(4500);
    expect(dollarsToCents("$1,200.50")).toBe(120050);
    expect(dollarsToCents(" ")).toBeNull();
    expect(dollarsToCents("12.345")).toBeNaN();
    expect(dollarsToCents("abc")).toBeNaN();
    expect(centsToDollars(4500)).toBe("45");
    expect(centsToDollars(4550)).toBe("45.50");
    expect(centsToDollars(null)).toBe("");
  });

  it("turns the form into quote input the engine accepts", () => {
    const input = toQuoteInput(draft);
    expect(validateQuoteInput(input)).toEqual([]);
    expect(input.headcount).toEqual({ min: 18, max: 20, basis: 20 });
    expect(input.items[1]).toMatchObject({ unit_cents: 2050, payer: "guests", variable: true });
    expect(input.fb_minimum_cents).toBe(150000);
    expect(input.minimum_overlap).toBeNull(); // only one minimum is set
    expect(input.charges[0]).toMatchObject({ rate_bps: 2000, flat_cents: null });
    expect(input.deposit).toEqual({ cents: 25000, credited: true });

    const quote = calculateQuote(input);
    // 20 x $55 = $1,100 of food, $400 short of the $1,500 minimum the host
    // guarantees, plus 20% service on the food.
    expect(quote.minimum?.shortfall_cents).toBeGreaterThan(0);
    expect(quote.due_now_cents).toBe(25000);
    expect(quote.guest_total_cents).toBe(41000);
  });

  it("reports mistyped numbers instead of guessing", () => {
    const input = toQuoteInput({
      ...draft,
      headcount_basis: "twenty",
      items: [{ ...draft.items[0], amount: "" }],
      charges: [{ ...draft.charges[0], value: "abc" }],
    });
    const problems = validateQuoteInput(input);
    expect(problems.join(" ")).toContain("Guest counts must be whole numbers");
    expect(problems.join(" ")).toContain("needs a valid price");
    expect(problems.join(" ")).toContain("invalid percentage");
  });

  it("itemized mode ignores the calculator fields", () => {
    const input = toQuoteInput({
      ...draft,
      mode: "itemized",
      itemized_lines: [{ label: "Buyout package", amount: "3000", payer: "organizer" }],
    });
    expect(input.items).toEqual([]);
    expect(input.charges).toEqual([]);
    expect(input.fb_minimum_cents).toBeNull();
    expect(validateQuoteInput(input)).toEqual([]);
    expect(calculateQuote(input).total_cents).toBe(300000);
  });

  it("a saved package keeps prices and terms but not the date, guests or verification", () => {
    const payload = templatePayload(draft);
    expect(payload).toHaveProperty("items");
    expect(payload).toHaveProperty("cancellation_terms");
    for (const key of ["date_choice", "alt_date", "headcount_min", "headcount_basis", "verified", "availability_status", "venue_note"]) {
      expect(payload).not.toHaveProperty(key);
    }

    const fresh: OfferDraft = { ...draft, label: "", items: [], headcount_basis: "12", space_id: "33333333-3333-4333-8333-333333333333" };
    const spaces = [{ id: fresh.space_id }] as never;
    const applied = applyTemplate(fresh, payload, spaces);
    expect(applied.label).toBe("Private room dinner");
    expect(applied.items).toHaveLength(2);
    expect(applied.headcount_basis).toBe("12");
    // The package's space no longer exists at this venue, so the current one stays.
    expect(applied.space_id).toBe(fresh.space_id);
  });

  it("the server-side shape check accepts a real draft and rejects junk", () => {
    expect(offerDraftSchema.safeParse(draft).success).toBe(true);
    expect(offerDraftSchema.safeParse({ ...draft, space_id: "not-a-uuid" }).success).toBe(false);
    expect(offerDraftSchema.safeParse({ ...draft, valid_hours: 100000 }).success).toBe(false);
    expect(offerDraftSchema.safeParse({ ...draft, items: [{ ...draft.items[0], kind: "bribe" }] }).success).toBe(false);
  });
});
