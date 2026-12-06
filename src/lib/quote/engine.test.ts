import { describe, expect, it } from "vitest";
import { assessBudget, calculateQuote, percentOf, QuoteError, roundHalfUp, validateQuoteInput, type QuoteInput } from "./engine";

const base: QuoteInput = {
  mode: "calculated",
  headcount: { min: 20, max: 20, basis: 20 },
  items: [],
  charges: [],
  gratuity: "not_included",
  taxes: "included_in_prices",
};

describe("HANDOFF section 6 fixtures (20 guests)", () => {
  it("family-style $45 each, $1,000 F&B minimum, 20% service on the minimum, $250 credited deposit", () => {
    const quote = calculateQuote({
      ...base,
      items: [{ label: "Family-style dinner", kind: "food", unit: "per_person", unit_cents: 4500, payer: "organizer" }],
      fb_minimum_cents: 100000,
      charges: [{ label: "Service charge (20%)", kind: "service_charge", base: "fb_or_minimum", rate_bps: 2000 }],
      deposit: { cents: 25000, credited: true },
    });

    const amount = (kind: string) => quote.lines.find((l) => l.kind === kind)?.amount_cents;
    expect(amount("food")).toBe(90000); // Food $900
    expect(amount("minimum_shortfall")).toBe(10000); // shortfall $100
    expect(amount("service_charge")).toBe(20000); // service $200
    expect(quote.price_type).toBe("committed_minimum");
    expect(quote.total_cents).toBe(120000); // $1,200
    expect(quote.per_person_cents).toBe(6000); // $60 per guest
    expect(quote.due_now_cents).toBe(25000); // Due now $250
    expect(quote.balance_cents).toBe(95000); // minimum remaining $950
    expect(quote.minimum).toEqual({ required_cents: 100000, eligible_cents: 90000, shortfall_cents: 10000, owed_by: "organizer" });
  });

  it("private room, $55 per guest, $150 room fee, 20% service on food only, $300 credited deposit", () => {
    const quote = calculateQuote({
      ...base,
      items: [
        { label: "Plated dinner", kind: "food", unit: "per_person", unit_cents: 5500, payer: "organizer" },
        { label: "Private room", kind: "room_fee", unit: "flat", unit_cents: 15000, payer: "organizer" },
      ],
      charges: [{ label: "Service charge (20%)", kind: "service_charge", base: "food", rate_bps: 2000 }],
      deposit: { cents: 30000, credited: true },
    });

    const amount = (kind: string) => quote.lines.find((l) => l.kind === kind)?.amount_cents;
    expect(amount("food")).toBe(110000); // Food $1,100
    expect(amount("room_fee")).toBe(15000); // room $150
    expect(amount("service_charge")).toBe(22000); // service $220, not charged on the room fee
    expect(quote.price_type).toBe("fixed_total");
    expect(quote.total_cents).toBe(147000); // $1,470
    expect(quote.per_person_cents).toBe(7350); // $73.50 per guest
    expect(quote.due_now_cents).toBe(30000); // Due now $300
    expect(quote.balance_cents).toBe(117000); // remaining $1,170
  });

  it("twelve people in the regular dining room, guests pay their own tabs, deposit waived", () => {
    const quote = calculateQuote({
      ...base,
      headcount: { min: 12, max: 12, basis: 12 },
      items: [{ label: "Order from the regular menu", kind: "food", unit: "per_person", unit_cents: 0, payer: "guests", variable: true }],
      deposit: null,
    });
    expect(quote.price_type).toBe("guest_pay");
    expect(quote.total_cents).toBe(0);
    expect(quote.due_now_cents).toBe(0); // Due now $0
    expect(quote.balance_cents).toBe(0);
    expect(assessBudget(quote, { type: "per_person", cents: 4000 })).toBe("not_applicable");
  });

  it("quote for 18-24 with a consumption bar shows both endpoints and marks variable spend", () => {
    const quote = calculateQuote({
      ...base,
      headcount: { min: 18, max: 24, basis: 20 },
      items: [
        { label: "Buffet", kind: "food", unit: "per_person", unit_cents: 4000, payer: "organizer" },
        { label: "Hosted bar, billed on consumption (estimate)", kind: "beverage", unit: "per_person", unit_cents: 2500, payer: "organizer", variable: true },
      ],
      fb_minimum_cents: 100000,
      deposit: { cents: 20000, credited: true },
    });
    expect(quote.price_type).toBe("estimate");
    expect(quote.flags.has_variable).toBe(true);
    expect(quote.headcount_basis).toBe(20); // the count the deposit and headline are based on
    expect(quote.range?.low).toMatchObject({ headcount: 18, total_cents: 117000, per_person_cents: 6500 });
    expect(quote.range?.high).toMatchObject({ headcount: 24, total_cents: 156000, per_person_cents: 6500 });
    // A minimum that fits the cap never proves the final total fits it.
    expect(assessBudget(quote, { type: "total", cents: 200000 })).toBe("not_guaranteed");
    expect(assessBudget(quote, { type: "total", cents: 150000 })).toBe("over_budget");
  });
});

describe("minimums", () => {
  const dinner = { label: "Dinner", kind: "food" as const, unit: "per_person" as const, unit_cents: 4000, payer: "organizer" as const };

  it("adds no shortfall when spend already meets the minimum", () => {
    const quote = calculateQuote({ ...base, items: [{ ...dinner, unit_cents: 5500 }], fb_minimum_cents: 100000 });
    expect(quote.lines.some((l) => l.kind === "minimum_shortfall")).toBe(false);
    expect(quote.price_type).toBe("fixed_total");
    expect(quote.total_cents).toBe(110000);
  });

  it("only eligible spend counts toward the minimum", () => {
    const quote = calculateQuote({
      ...base,
      items: [dinner, { label: "Bowling lanes", kind: "activity", unit: "flat", unit_cents: 30000, payer: "organizer" }],
      fb_minimum_cents: 100000,
    });
    expect(quote.minimum).toMatchObject({ eligible_cents: 80000, shortfall_cents: 20000 });
    expect(quote.total_cents).toBe(80000 + 30000 + 20000);
  });

  it("requires an explicit rule when per-person and room minimums both apply", () => {
    const input: QuoteInput = { ...base, items: [dinner], fb_minimum_cents: 100000, per_person_minimum_cents: 4500 };
    expect(validateQuoteInput(input).join(" ")).toMatch(/overlap/);
    expect(() => calculateQuote(input)).toThrow(QuoteError);

    // overlap: one shortfall, to the larger requirement ($1,000 vs 20 x $45 = $900)
    expect(calculateQuote({ ...input, minimum_overlap: "overlap" }).minimum?.shortfall_cents).toBe(20000);
    // separate: $100 to the per-person minimum plus $200 to the room minimum
    expect(calculateQuote({ ...input, minimum_overlap: "separate" }).minimum?.shortfall_cents).toBe(30000);
  });

  it("guest-paid items never reduce the organizer's shortfall", () => {
    const quote = calculateQuote({
      ...base,
      items: [dinner, { label: "Cash bar", kind: "beverage", unit: "per_person", unit_cents: 2000, payer: "guests", variable: true }],
      fb_minimum_cents: 100000,
    });
    expect(quote.minimum?.shortfall_cents).toBe(20000);
    expect(quote.total_cents).toBe(100000);
    expect(quote.guest_total_cents).toBe(40000);
    expect(quote.price_type).toBe("committed_minimum");
  });
});

describe("fees, gratuity and tax", () => {
  const dinner = { label: "Dinner", kind: "food" as const, unit: "per_person" as const, unit_cents: 5000, payer: "organizer" as const };

  it("applies each fee to its own base", () => {
    const quote = calculateQuote({
      ...base,
      items: [
        dinner,
        { label: "Drinks package", kind: "beverage", unit: "per_person", unit_cents: 2000, payer: "organizer" },
        { label: "Room", kind: "room_fee", unit: "flat", unit_cents: 20000, payer: "organizer" },
      ],
      gratuity: "charged",
      taxes: "charged",
      charges: [
        { label: "Gratuity 18% on food", kind: "gratuity", base: "food", rate_bps: 1800 },
        { label: "Admin fee 3% on everything", kind: "admin_fee", base: "subtotal", rate_bps: 300 },
        { label: "Linen", kind: "other", base: "subtotal", flat_cents: 2500 },
        { label: "Tax 1% on drinks", kind: "tax", base: "beverage", rate_bps: 100 },
      ],
    });
    const byLabel = Object.fromEntries(quote.lines.map((l) => [l.label, l.amount_cents]));
    expect(byLabel["Gratuity 18% on food"]).toBe(18000);
    expect(byLabel["Admin fee 3% on everything"]).toBe(4800); // 3% of $1,600
    expect(byLabel["Linen"]).toBe(2500);
    expect(byLabel["Tax 1% on drinks"]).toBe(400);
    expect(quote.total_cents).toBe(100000 + 40000 + 20000 + 18000 + 4800 + 2500 + 400);
  });

  it("never adds gratuity twice", () => {
    const twice: QuoteInput = {
      ...base,
      items: [dinner],
      gratuity: "charged",
      charges: [
        { label: "Gratuity", kind: "gratuity", base: "food", rate_bps: 2000 },
        { label: "Tip", kind: "gratuity", base: "food", rate_bps: 1800 },
      ],
    };
    expect(validateQuoteInput(twice).join(" ")).toMatch(/more than once/);

    const included: QuoteInput = {
      ...base,
      items: [dinner],
      gratuity: "included_in_prices",
      charges: [{ label: "Gratuity", kind: "gratuity", base: "food", rate_bps: 2000 }],
    };
    expect(validateQuoteInput(included).join(" ")).toMatch(/already included/);

    const ok = calculateQuote({ ...base, items: [dinner], gratuity: "included_in_prices" });
    expect(ok.total_cents).toBe(100000);
    expect(ok.flags.gratuity).toBe("included_in_prices");
  });

  it("unresolved tax blocks a guaranteed within-budget label", () => {
    const fixed = calculateQuote({ ...base, items: [dinner] });
    expect(assessBudget(fixed, { type: "total", cents: 100000 })).toBe("within_budget");
    expect(assessBudget(fixed, { type: "per_person", cents: 4999 })).toBe("over_budget");

    const noTax = calculateQuote({ ...base, items: [dinner], taxes: "not_included" });
    expect(noTax.flags.taxes_unresolved).toBe(true);
    expect(assessBudget(noTax, { type: "total", cents: 150000 })).toBe("not_guaranteed");
  });
});

describe("deposits, credits and prepayment", () => {
  const dinner = { label: "Dinner", kind: "food" as const, unit: "per_person" as const, unit_cents: 5000, payer: "organizer" as const };

  it("a credited deposit lowers the balance, not the total", () => {
    const quote = calculateQuote({ ...base, items: [dinner], deposit: { cents: 40000, credited: true } });
    expect(quote.total_cents).toBe(100000);
    expect(quote.balance_cents).toBe(60000);
  });

  it("a non-credited deposit leaves the full balance owing", () => {
    const quote = calculateQuote({ ...base, items: [dinner], deposit: { cents: 20000, credited: false } });
    expect(quote.due_now_cents).toBe(20000);
    expect(quote.balance_cents).toBe(100000);
  });

  it("full prepayment leaves nothing owing; over-collection is rejected", () => {
    expect(calculateQuote({ ...base, items: [dinner], deposit: { cents: 100000, credited: true } }).balance_cents).toBe(0);
    expect(() => calculateQuote({ ...base, items: [dinner], deposit: { cents: 100001, credited: true } })).toThrow(QuoteError);
  });

  it("credits reduce the total but never below zero", () => {
    const quote = calculateQuote({ ...base, items: [dinner], credits: [{ label: "First-booking credit", cents: 5000 }] });
    expect(quote.total_cents).toBe(95000);
    const huge = calculateQuote({ ...base, items: [dinner], credits: [{ label: "Comp", cents: 999999 }] });
    expect(huge.total_cents).toBe(0);
  });
});

describe("itemized quotes and rounding", () => {
  it("adds up venue-supplied lines without recalculating", () => {
    const quote = calculateQuote({
      ...base,
      mode: "itemized",
      itemized_lines: [
        { label: "Tasting menu, 20 guests", amount_cents: 150000, payer: "organizer" },
        { label: "Corkage, 6 bottles", amount_cents: 15000, payer: "organizer" },
        { label: "Cocktails", amount_cents: 0, payer: "guests" },
      ],
    });
    expect(quote.flags.itemized).toBe(true);
    expect(quote.total_cents).toBe(165000);
    expect(quote.price_type).toBe("fixed_total");
    expect(quote.minimum).toBeNull();
  });

  it("rounds half-up to the cent", () => {
    expect(roundHalfUp(0.5)).toBe(1);
    expect(roundHalfUp(1.49)).toBe(1);
    expect(percentOf(3333, 1750)).toBe(583); // 583.275 -> 583
    expect(percentOf(1050, 500)).toBe(53); // 52.5 -> 53
    // $1,000.01 across 3 guests = $333.336... -> $333.34
    const quote = calculateQuote({
      ...base,
      headcount: { min: 3, max: 3, basis: 3 },
      mode: "itemized",
      itemized_lines: [{ label: "Dinner", amount_cents: 100001, payer: "organizer" }],
    });
    expect(quote.per_person_cents).toBe(33334);
  });

  it("rejects malformed input with readable problems", () => {
    expect(validateQuoteInput({ ...base, items: [] })).toContain("Add at least one item.");
    expect(validateQuoteInput({ ...base, headcount: { min: 10, max: 8, basis: 9 }, items: [] }).length).toBeGreaterThan(0);
    expect(
      validateQuoteInput({
        ...base,
        items: [{ label: "x", kind: "food", unit: "flat", unit_cents: 1.5, payer: "organizer" }],
      }).join(" "),
    ).toMatch(/valid price/);
  });
});
