/**
 * Quote engine.
 *
 * Turns what venue staff type into the exact figures an organizer sees.
 * All money is integer cents (USD). Rules, from HANDOFF section 6:
 *
 *  - One food-and-beverage (F&B) minimum adds only max(0, minimum - eligible spend).
 *  - A per-person minimum together with a room minimum needs an explicit
 *    "overlap" or "separate" rule.
 *  - Each fee applies only to the base it is configured for.
 *  - Gratuity is never added twice.
 *  - A credited deposit lowers the balance still owed, never the quote total.
 *  - Variable (on-consumption) spend or unresolved tax means the total is not
 *    guaranteed, so it can never be labelled "within budget".
 *
 * Rounding: every percentage is rounded half-up to the cent on its own line.
 * Per-guest figures are the total divided by the guest count, rounded half-up.
 */

export type Payer = "organizer" | "guests";

export type ItemKind = "food" | "beverage" | "activity" | "room_fee" | "other";

export type QuoteItem = {
  label: string;
  kind: ItemKind;
  /** per_person is multiplied by the guest count; flat is charged once. */
  unit: "per_person" | "flat";
  unit_cents: number;
  payer: Payer;
  /** Counts toward the F&B minimum. Defaults to true for food and beverage. */
  fb_eligible?: boolean;
  /** Billed on consumption: the amount is an estimate, not a commitment. */
  variable?: boolean;
};

export type ChargeBase =
  | "food"
  | "beverage"
  | "food_and_beverage"
  /** Eligible F&B spend or the minimum, whichever is higher. */
  | "fb_or_minimum"
  | "room_fee"
  | "activity"
  /** Everything the organizer pays before fees, including any shortfall. */
  | "subtotal";

export type ChargeKind = "service_charge" | "gratuity" | "admin_fee" | "tax" | "other";

export type QuoteCharge = {
  label: string;
  kind: ChargeKind;
  base: ChargeBase;
  /** Percentage in basis points (2000 = 20%). Use this or flat_cents. */
  rate_bps?: number | null;
  flat_cents?: number | null;
};

export type QuoteInput = {
  /**
   * calculated: the engine works out minimums and fees.
   * itemized: the venue supplies confirmed lines for a rule the engine cannot
   * model; the engine only adds them up.
   */
  mode: "calculated" | "itemized";
  headcount: { min: number; max: number; basis: number };
  items: QuoteItem[];
  fb_minimum_cents?: number | null;
  per_person_minimum_cents?: number | null;
  /** Required when both minimums are set. */
  minimum_overlap?: "overlap" | "separate" | null;
  charges: QuoteCharge[];
  gratuity: "included_in_prices" | "charged" | "not_included";
  taxes: "included_in_prices" | "charged" | "not_included";
  credits?: { label: string; cents: number }[];
  /** Amount due at booking. `credited` deposits come off the final bill. */
  deposit?: { cents: number; credited: boolean } | null;
  /** itemized mode only */
  itemized_lines?: { label: string; amount_cents: number; payer: Payer }[];
};

export type QuoteLine = {
  kind: string;
  label: string;
  payer: Payer;
  quantity: number | null;
  unit_cents: number | null;
  amount_cents: number;
  variable: boolean;
};

export type PriceType = "fixed_total" | "committed_minimum" | "estimate" | "guest_pay";

export type QuoteEndpoint = {
  headcount: number;
  total_cents: number;
  per_person_cents: number;
  guest_total_cents: number;
};

export type QuoteResult = {
  currency: "USD";
  price_type: PriceType;
  headcount_basis: number;
  lines: QuoteLine[];
  /** What the organizer is committing to at the basis headcount. */
  total_cents: number;
  per_person_cents: number;
  /** What guests pay separately (their own tabs), at the basis headcount. */
  guest_total_cents: number;
  guest_per_person_cents: number;
  minimum: {
    required_cents: number;
    eligible_cents: number;
    shortfall_cents: number;
    /** The organizer guarantees any shortfall. */
    owed_by: Payer;
  } | null;
  deposit: { cents: number; credited: boolean } | null;
  due_now_cents: number;
  /** Still owed after the amount due now, if that amount is credited. */
  balance_cents: number;
  flags: {
    has_variable: boolean;
    taxes_unresolved: boolean;
    gratuity: QuoteInput["gratuity"];
    itemized: boolean;
  };
  /** Present when the offer covers a range of guest counts. */
  range: { low: QuoteEndpoint; high: QuoteEndpoint } | null;
};

export class QuoteError extends Error {
  constructor(public readonly problems: string[]) {
    super(problems.join(" "));
    this.name = "QuoteError";
  }
}

/** Round half-up to a whole cent. Inputs are never negative here. */
export function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5);
}

export function percentOf(amountCents: number, rateBps: number): number {
  return roundHalfUp((amountCents * rateBps) / 10000);
}

function isCents(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 100_000_000;
}

/** Returns a list of plain-English problems; empty means the input is usable. */
export function validateQuoteInput(input: QuoteInput): string[] {
  const problems: string[] = [];
  const { min, max, basis } = input.headcount;
  if (![min, max, basis].every((n) => Number.isInteger(n) && n >= 1 && n <= 5000)) {
    problems.push("Guest counts must be whole numbers of at least 1.");
  } else if (min > max || basis < min || basis > max) {
    problems.push("The guest count used for pricing must sit inside the quoted range.");
  }

  if (input.mode === "itemized") {
    const lines = input.itemized_lines ?? [];
    if (lines.length === 0) problems.push("Add at least one line to an itemized quote.");
    for (const line of lines) {
      if (!line.label.trim()) problems.push("Every line needs a description.");
      if (!isCents(line.amount_cents)) problems.push(`"${line.label}" needs a valid amount.`);
    }
  } else {
    if (input.items.length === 0) problems.push("Add at least one item.");
    for (const item of input.items) {
      if (!item.label.trim()) problems.push("Every item needs a description.");
      if (!isCents(item.unit_cents)) problems.push(`"${item.label}" needs a valid price.`);
    }
    if (input.fb_minimum_cents != null && !isCents(input.fb_minimum_cents)) {
      problems.push("The food and beverage minimum is not a valid amount.");
    }
    if (input.per_person_minimum_cents != null && !isCents(input.per_person_minimum_cents)) {
      problems.push("The per-person minimum is not a valid amount.");
    }
    if (input.fb_minimum_cents != null && input.per_person_minimum_cents != null && !input.minimum_overlap) {
      problems.push(
        "Both a per-person minimum and a room minimum are set. Say whether they overlap (only the larger shortfall applies) or apply separately.",
      );
    }
    for (const charge of input.charges) {
      if (!charge.label.trim()) problems.push("Every fee needs a description.");
      const hasRate = charge.rate_bps != null;
      const hasFlat = charge.flat_cents != null;
      if (hasRate === hasFlat) {
        problems.push(`"${charge.label}" needs either a percentage or a flat amount.`);
      } else if (hasRate && !(Number.isInteger(charge.rate_bps) && charge.rate_bps! >= 0 && charge.rate_bps! <= 10000)) {
        problems.push(`"${charge.label}" has an invalid percentage.`);
      } else if (hasFlat && !isCents(charge.flat_cents)) {
        problems.push(`"${charge.label}" has an invalid amount.`);
      }
    }
    const gratuityCharges = input.charges.filter((c) => c.kind === "gratuity").length;
    if (gratuityCharges > 1) problems.push("Gratuity is listed more than once.");
    if (input.gratuity === "included_in_prices" && gratuityCharges > 0) {
      problems.push("Gratuity is marked as already included in prices, so it cannot also be added as a fee.");
    }
    if (input.gratuity === "charged" && gratuityCharges === 0) {
      problems.push("Gratuity is marked as charged, but no gratuity fee is listed.");
    }
    const taxCharges = input.charges.filter((c) => c.kind === "tax").length;
    if (input.taxes === "included_in_prices" && taxCharges > 0) {
      problems.push("Tax is marked as already included in prices, so it cannot also be added as a fee.");
    }
    if (input.taxes === "charged" && taxCharges === 0) {
      problems.push("Tax is marked as charged, but no tax line is listed.");
    }
  }

  for (const credit of input.credits ?? []) {
    if (!credit.label.trim() || !isCents(credit.cents)) problems.push("Every credit needs a description and an amount.");
  }
  if (input.deposit && !isCents(input.deposit.cents)) problems.push("The amount due now is not valid.");
  return problems;
}

type Computed = {
  lines: QuoteLine[];
  total: number;
  guestTotal: number;
  minimum: QuoteResult["minimum"];
  hasVariable: boolean;
};

function fbEligible(item: QuoteItem): boolean {
  return item.fb_eligible ?? (item.kind === "food" || item.kind === "beverage");
}

function computeAt(input: QuoteInput, headcount: number): Computed {
  const lines: QuoteLine[] = [];
  let minimum: QuoteResult["minimum"] = null;

  if (input.mode === "itemized") {
    for (const line of input.itemized_lines ?? []) {
      lines.push({
        kind: "itemized",
        label: line.label.trim(),
        payer: line.payer,
        quantity: null,
        unit_cents: null,
        amount_cents: line.amount_cents,
        variable: false,
      });
    }
  } else {
    // 1. Items
    const sums = { food: 0, beverage: 0, activity: 0, room_fee: 0, other: 0 };
    let eligible = 0;
    let organizerItems = 0;
    for (const item of input.items) {
      const quantity = item.unit === "per_person" ? headcount : 1;
      const amount = item.unit_cents * quantity;
      lines.push({
        kind: item.kind,
        label: item.label.trim(),
        payer: item.payer,
        quantity,
        unit_cents: item.unit_cents,
        amount_cents: amount,
        variable: Boolean(item.variable),
      });
      if (item.payer === "organizer") {
        sums[item.kind] += amount;
        organizerItems += amount;
        if (fbEligible(item)) eligible += amount;
      }
    }

    // 2. Minimum shortfall (the organizer guarantees it)
    const roomMin = input.fb_minimum_cents ?? null;
    const perPersonMin = input.per_person_minimum_cents != null ? input.per_person_minimum_cents * headcount : null;
    let required = 0;
    let shortfall = 0;
    if (roomMin != null && perPersonMin != null) {
      if (input.minimum_overlap === "separate") {
        shortfall = Math.max(0, perPersonMin - eligible) + Math.max(0, roomMin - eligible);
        required = eligible + shortfall;
      } else {
        required = Math.max(roomMin, perPersonMin);
        shortfall = Math.max(0, required - eligible);
      }
    } else if (roomMin != null || perPersonMin != null) {
      required = (roomMin ?? perPersonMin)!;
      shortfall = Math.max(0, required - eligible);
    }
    if (shortfall > 0) {
      lines.push({
        kind: "minimum_shortfall",
        label: "Shortfall to reach the minimum",
        payer: "organizer",
        quantity: null,
        unit_cents: null,
        amount_cents: shortfall,
        variable: false,
      });
    }

    // 3. Fees, each on its own configured base
    const bases: Record<ChargeBase, number> = {
      food: sums.food,
      beverage: sums.beverage,
      food_and_beverage: eligible,
      fb_or_minimum: Math.max(eligible, required),
      room_fee: sums.room_fee,
      activity: sums.activity,
      subtotal: organizerItems + shortfall,
    };
    for (const charge of input.charges) {
      const amount = charge.rate_bps != null ? percentOf(bases[charge.base], charge.rate_bps) : (charge.flat_cents ?? 0);
      lines.push({
        kind: charge.kind,
        label: charge.label.trim(),
        payer: "organizer",
        quantity: null,
        unit_cents: null,
        amount_cents: amount,
        variable: false,
      });
    }

    if (roomMin != null || perPersonMin != null) {
      minimum = { required_cents: required, eligible_cents: eligible, shortfall_cents: shortfall, owed_by: "organizer" };
    }
  }

  // 4. Credits (discounts) come off the organizer's total, never below zero.
  const beforeCredits = lines.filter((l) => l.payer === "organizer").reduce((sum, l) => sum + l.amount_cents, 0);
  let creditLeft = beforeCredits;
  for (const credit of input.credits ?? []) {
    const amount = Math.min(credit.cents, creditLeft);
    creditLeft -= amount;
    if (amount > 0) {
      lines.push({
        kind: "credit",
        label: credit.label.trim(),
        payer: "organizer",
        quantity: null,
        unit_cents: null,
        amount_cents: -amount,
        variable: false,
      });
    }
  }

  const total = lines.filter((l) => l.payer === "organizer").reduce((sum, l) => sum + l.amount_cents, 0);
  const guestTotal = lines.filter((l) => l.payer === "guests").reduce((sum, l) => sum + l.amount_cents, 0);
  return {
    lines,
    total,
    guestTotal,
    minimum,
    hasVariable: lines.some((l) => l.variable),
  };
}

function endpoint(input: QuoteInput, headcount: number): QuoteEndpoint {
  const c = computeAt(input, headcount);
  return {
    headcount,
    total_cents: c.total,
    per_person_cents: roundHalfUp(c.total / headcount),
    guest_total_cents: c.guestTotal,
  };
}

export function calculateQuote(input: QuoteInput): QuoteResult {
  const problems = validateQuoteInput(input);
  if (problems.length > 0) throw new QuoteError(problems);

  const { min, max, basis } = input.headcount;
  const c = computeAt(input, basis);

  const organizerVariable = c.lines.some((l) => l.variable && l.payer === "organizer");
  let priceType: PriceType;
  if (organizerVariable) {
    priceType = "estimate";
  } else if (c.total === 0 && c.lines.some((l) => l.payer === "guests")) {
    priceType = "guest_pay";
  } else if (c.minimum && c.minimum.shortfall_cents > 0) {
    priceType = "committed_minimum";
  } else {
    priceType = "fixed_total";
  }

  const deposit = input.deposit && input.deposit.cents > 0 ? { ...input.deposit } : null;
  const dueNow = deposit ? deposit.cents : 0;
  if (deposit?.credited && dueNow > c.total && !organizerVariable) {
    throw new QuoteError(["A credited deposit cannot be larger than the quote total."]);
  }
  const balance = deposit?.credited ? Math.max(0, c.total - dueNow) : c.total;

  return {
    currency: "USD",
    price_type: priceType,
    headcount_basis: basis,
    lines: c.lines,
    total_cents: c.total,
    per_person_cents: roundHalfUp(c.total / basis),
    guest_total_cents: c.guestTotal,
    guest_per_person_cents: roundHalfUp(c.guestTotal / basis),
    minimum: c.minimum,
    deposit,
    due_now_cents: dueNow,
    balance_cents: balance,
    flags: {
      has_variable: c.hasVariable,
      taxes_unresolved: input.taxes === "not_included",
      gratuity: input.gratuity,
      itemized: input.mode === "itemized",
    },
    range: min !== max ? { low: endpoint(input, min), high: endpoint(input, max) } : null,
  };
}

export type BudgetVerdict =
  /** Fixed total, fully resolved, at or under the organizer's budget. */
  | "within_budget"
  /** Even the committed figure is over the budget. */
  | "over_budget"
  /** Could fit, but the final bill is not fixed (minimum, variable spend, tax). */
  | "not_guaranteed"
  /** Guests pay their own way, or no budget was given. */
  | "not_applicable";

/**
 * Compares a quote with the organizer's budget. Only a fixed, fully resolved
 * total can ever be "within budget": a minimum alone never proves the final
 * bill fits.
 */
export function assessBudget(
  quote: QuoteResult,
  budget: { type: "none" | "total" | "per_person"; cents: number | null },
): BudgetVerdict {
  if (budget.type === "none" || budget.cents == null || quote.price_type === "guest_pay") return "not_applicable";

  const points = quote.range
    ? [quote.range.low, quote.range.high]
    : [{ headcount: quote.headcount_basis, total_cents: quote.total_cents, per_person_cents: quote.per_person_cents }];
  const over = (p: { headcount: number; total_cents: number }) =>
    budget.type === "total" ? p.total_cents > budget.cents! : p.total_cents > budget.cents! * p.headcount;

  // For a total budget the largest party is the test; for a per-person budget
  // every quoted size must fit.
  const exceeds = budget.type === "total" ? over(points[points.length - 1]) : points.some(over);
  if (exceeds) return "over_budget";

  const guaranteed = quote.price_type === "fixed_total" && !quote.flags.has_variable && !quote.flags.taxes_unresolved;
  return guaranteed ? "within_budget" : "not_guaranteed";
}
