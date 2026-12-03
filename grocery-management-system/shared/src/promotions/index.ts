/**
 * The promotions engine. Pure and number-based (whole riel), so the server, the till and the online
 * shop all compute the same discounts. The server's result is what gets recorded.
 *
 * Item promotions (PERCENT_OFF, AMOUNT_OFF, FIXED_PRICE, BUY_X_GET_Y) discount matching lines.
 * Order promotions (ORDER_PERCENT, ORDER_AMOUNT) discount the basket after item promotions.
 * Quantities in rules (minimum, buy X, get Y) and per-unit amounts are in the product's BASE unit,
 * so "2,500 ៛ a can" also prices a 6-pack correctly.
 * On each line (and on the order) the best non-stackable promotion wins; stackable ones add on top.
 */

export const PROMOTION_TYPES = ["PERCENT_OFF", "AMOUNT_OFF", "FIXED_PRICE", "BUY_X_GET_Y", "ORDER_PERCENT", "ORDER_AMOUNT"] as const;
export type PromotionType = (typeof PROMOTION_TYPES)[number];
export const ITEM_PROMOTION_TYPES: readonly PromotionType[] = ["PERCENT_OFF", "AMOUNT_OFF", "FIXED_PRICE", "BUY_X_GET_Y"];
export const PROMOTION_SCOPES = ["ALL", "CATEGORY", "PRODUCT", "BRAND"] as const;
export type PromotionScope = (typeof PROMOTION_SCOPES)[number];
export const PROMOTION_CUSTOMER_TYPES = ["ALL", "RETAIL", "WHOLESALE", "REGISTERED"] as const;
export type PromotionCustomerType = (typeof PROMOTION_CUSTOMER_TYPES)[number];
export type PromotionChannel = "STORE" | "ONLINE";

/** A promotion as the engine needs it. Category targets already include their subcategories. */
export type PromotionRule = {
  id: string;
  name: string;
  type: PromotionType;
  scope: PromotionScope;
  productIds: string[];
  categoryIds: string[];
  brandIds: string[];
  /** Percent (0–100) for percentage types and BUY_X_GET_Y (100 = free); KHR for the others. */
  value: number;
  buyQuantity: number | null;
  getQuantity: number | null;
  /** Item promotions: the product must be bought in at least this many base units. */
  minQuantity: number | null;
  /** The basket (after manual discounts) must reach this to qualify. */
  minSubtotalKhr: number | null;
  /** Most this promotion can take off one sale. */
  maxDiscountKhr: number | null;
  couponCode: string | null;
  stackable: boolean;
  priority: number;
  startsAt: string | null;
  endsAt: string | null;
  /** 0 = Sunday … 6 = Saturday; empty = every day. */
  daysOfWeek: number[];
  /** "HH:MM" in the store time zone; a window may run past midnight. */
  startTime: string | null;
  endTime: string | null;
  appliesInStore: boolean;
  appliesOnline: boolean;
  customerType: PromotionCustomerType;
};

export type PromoLine = {
  key: string;
  productId: string;
  categoryId: string | null;
  brandId: string | null;
  unitPriceKhr: number;
  quantity: number;
  conversionToBase: number;
  /** Discount the cashier typed on the line, in KHR. Promotions apply to what is left. */
  manualDiscount?: number;
};

export type AppliedPromotion = { promotionId: string; name: string; type: PromotionType; couponCode: string | null; amountKhr: number };

export type PromotionResult = {
  /** Promotion discount per line key (manual discounts not included). */
  lineDiscounts: Record<string, number>;
  orderDiscount: number;
  applied: AppliedPromotion[];
  totalKhr: number;
};

const riel = (value: number) => Math.round(value);
const EPS = 1e-9;

// ─── When a promotion is on ──────────────────────────────────────────────────

export type PromotionContext = {
  at: Date;
  timeZone: string;
  channel: PromotionChannel;
  /** GUEST = walk-in / no customer. */
  customerType: "GUEST" | "RETAIL" | "WHOLESALE";
  couponCode?: string | null;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Day of week and "HH:MM" at `at` in a time zone. */
export function localClock(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { day: WEEKDAYS.indexOf(get("weekday")), time: `${get("hour").padStart(2, "0")}:${get("minute").padStart(2, "0")}` };
}

export const normalizeCoupon = (code: string | null | undefined) => (code ?? "").trim().toUpperCase();

/** Whether the schedule, channel, customer and coupon allow the promotion right now. */
export function promotionIsLive(rule: PromotionRule, ctx: PromotionContext) {
  if (rule.startsAt && ctx.at < new Date(rule.startsAt)) return false;
  if (rule.endsAt && ctx.at >= new Date(rule.endsAt)) return false;
  if (ctx.channel === "STORE" ? !rule.appliesInStore : !rule.appliesOnline) return false;
  if (rule.customerType === "REGISTERED" && ctx.customerType === "GUEST") return false;
  if (rule.customerType === "WHOLESALE" && ctx.customerType !== "WHOLESALE") return false;
  if (rule.customerType === "RETAIL" && ctx.customerType === "WHOLESALE") return false;
  if (rule.couponCode && normalizeCoupon(rule.couponCode) !== normalizeCoupon(ctx.couponCode)) return false;
  if (rule.daysOfWeek.length > 0 || rule.startTime || rule.endTime) {
    const { day, time } = localClock(ctx.at, ctx.timeZone);
    if (rule.daysOfWeek.length > 0 && !rule.daysOfWeek.includes(day)) return false;
    const start = rule.startTime ?? "00:00";
    const end = rule.endTime ?? "24:00";
    const inWindow = start <= end ? time >= start && time < end : time >= start || time < end;
    if (!inWindow) return false;
  }
  return true;
}

// ─── Discounts ───────────────────────────────────────────────────────────────

type Prepared = PromoLine & { gross: number; net: number; base: number; perBase: number };

export function ruleTargets(rule: Pick<PromotionRule, "scope" | "productIds" | "categoryIds" | "brandIds">, line: Pick<PromoLine, "productId" | "categoryId" | "brandId">) {
  switch (rule.scope) {
    case "ALL":
      return true;
    case "PRODUCT":
      return rule.productIds.includes(line.productId);
    case "CATEGORY":
      return !!line.categoryId && rule.categoryIds.includes(line.categoryId);
    case "BRAND":
      return !!line.brandId && rule.brandIds.includes(line.brandId);
  }
}

/** Scales amounts down so they add up to at most `cap`, keeping whole riel. */
function capAmounts(amounts: Map<string, number>, cap: number) {
  const total = [...amounts.values()].reduce((s, a) => s + a, 0);
  if (total <= cap) return amounts;
  const scaled = new Map<string, number>();
  let left = Math.max(0, cap);
  const entries = [...amounts.entries()];
  entries.forEach(([key, amount], index) => {
    const share = index === entries.length - 1 ? left : Math.min(left, Math.floor((amount * cap) / total));
    scaled.set(key, share);
    left -= share;
  });
  return scaled;
}

/** What one item promotion would take off each matching line. */
function itemCandidates(rule: PromotionRule, lines: Prepared[]) {
  const amounts = new Map<string, number>();
  const matching = lines.filter((l) => l.net > 0 && ruleTargets(rule, l));
  const byProduct = new Map<string, Prepared[]>();
  for (const line of matching) byProduct.set(line.productId, [...(byProduct.get(line.productId) ?? []), line]);

  for (const group of byProduct.values()) {
    const baseQty = group.reduce((s, l) => s + l.base, 0);
    if (rule.minQuantity && baseQty + EPS < rule.minQuantity) continue;
    if (rule.type === "BUY_X_GET_Y") {
      const buy = rule.buyQuantity ?? 0;
      const get = rule.getQuantity ?? 0;
      if (buy <= 0 || get <= 0) continue;
      let freeBase = Math.floor(baseQty / (buy + get) + EPS) * get;
      const percent = Math.min(100, rule.value > 0 ? rule.value : 100);
      // The cheapest units go free first.
      for (const line of [...group].sort((a, b) => a.perBase - b.perBase)) {
        if (freeBase <= EPS) break;
        const take = Math.min(line.base, freeBase);
        freeBase -= take;
        amounts.set(line.key, Math.min(line.net, riel((take * line.perBase * percent) / 100)));
      }
      continue;
    }
    for (const line of group) {
      let amount = 0;
      if (rule.type === "PERCENT_OFF") amount = riel((line.net * Math.min(100, rule.value)) / 100);
      else if (rule.type === "AMOUNT_OFF") amount = riel(rule.value * line.base);
      else if (rule.type === "FIXED_PRICE") {
        const target = riel(rule.value * line.conversionToBase);
        amount = line.unitPriceKhr > target ? riel((line.unitPriceKhr - target) * line.quantity) : 0;
      }
      if (amount > 0) amounts.set(line.key, Math.min(line.net, amount));
    }
  }
  return rule.maxDiscountKhr ? capAmounts(amounts, rule.maxDiscountKhr) : amounts;
}

/** Picks the best non-stackable candidate plus every stackable one, capped at `limit`. */
function choose(candidates: { rule: PromotionRule; amount: number }[], limit: number) {
  const exclusive = candidates.filter((c) => !c.rule.stackable && c.amount > 0).sort((a, b) => b.amount - a.amount || b.rule.priority - a.rule.priority)[0];
  const chosen = [...(exclusive ? [exclusive] : []), ...candidates.filter((c) => c.rule.stackable && c.amount > 0)];
  const capped = capAmounts(new Map(chosen.map((c) => [c.rule.id, c.amount])), Math.max(0, limit));
  return chosen.map((c) => ({ rule: c.rule, amount: capped.get(c.rule.id) ?? 0 })).filter((c) => c.amount > 0);
}

/**
 * Applies live promotions to a cart. `rules` must already be filtered with `promotionIsLive`.
 * `manualOrderDiscount` is the order discount the cashier typed; order promotions apply after it.
 */
export function applyPromotions(lines: PromoLine[], rules: PromotionRule[], manualOrderDiscount = 0): PromotionResult {
  const prepared: Prepared[] = lines.map((l) => {
    const gross = riel(l.unitPriceKhr * l.quantity);
    const net = Math.max(0, gross - Math.min(gross, riel(l.manualDiscount ?? 0)));
    const conversion = l.conversionToBase > 0 ? l.conversionToBase : 1;
    return { ...l, gross, net, base: l.quantity * conversion, perBase: l.unitPriceKhr / conversion };
  });
  const netSubtotal = prepared.reduce((s, l) => s + l.net, 0);
  const eligible = rules.filter((r) => !r.minSubtotalKhr || netSubtotal >= r.minSubtotalKhr).sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  const totals = new Map<string, number>();
  const add = (rule: PromotionRule, amount: number) => totals.set(rule.id, (totals.get(rule.id) ?? 0) + amount);

  // Item promotions, line by line.
  const perRule = eligible.filter((r) => ITEM_PROMOTION_TYPES.includes(r.type)).map((rule) => ({ rule, amounts: itemCandidates(rule, prepared) }));
  const lineDiscounts: Record<string, number> = {};
  for (const line of prepared) {
    const picked = choose(perRule.map(({ rule, amounts }) => ({ rule, amount: amounts.get(line.key) ?? 0 })), line.net);
    const sum = picked.reduce((s, p) => s + p.amount, 0);
    if (sum > 0) lineDiscounts[line.key] = (lineDiscounts[line.key] ?? 0) + sum;
    for (const p of picked) add(p.rule, p.amount);
  }

  // Order promotions on what is left.
  const afterItems = netSubtotal - Object.values(lineDiscounts).reduce((s, a) => s + a, 0);
  const orderBase = Math.max(0, afterItems - Math.min(afterItems, riel(manualOrderDiscount)));
  const orderCandidates = eligible
    .filter((r) => r.type === "ORDER_PERCENT" || r.type === "ORDER_AMOUNT")
    .map((rule) => {
      let amount = rule.type === "ORDER_PERCENT" ? riel((orderBase * Math.min(100, rule.value)) / 100) : Math.min(orderBase, riel(rule.value));
      if (rule.maxDiscountKhr) amount = Math.min(amount, rule.maxDiscountKhr);
      return { rule, amount };
    });
  const pickedOrder = choose(orderCandidates, orderBase);
  for (const p of pickedOrder) add(p.rule, p.amount);
  const orderDiscount = pickedOrder.reduce((s, p) => s + p.amount, 0);

  const applied = eligible
    .filter((r) => (totals.get(r.id) ?? 0) > 0)
    .map((r) => ({ promotionId: r.id, name: r.name, type: r.type, couponCode: r.couponCode, amountKhr: totals.get(r.id)! }))
    .sort((a, b) => b.amountKhr - a.amountKhr);
  return { lineDiscounts, orderDiscount, applied, totalKhr: applied.reduce((s, a) => s + a.amountKhr, 0) };
}

/** Short label for badges: "20% off", "Buy 2 get 1 free", "Save 500 ៛ each", "Special price". */
export function promotionLabel(rule: Pick<PromotionRule, "type" | "value" | "buyQuantity" | "getQuantity" | "minSubtotalKhr">) {
  const khr = (v: number) => `${new Intl.NumberFormat("en-US").format(Math.round(v))} ៛`;
  const spend = rule.minSubtotalKhr ? ` over ${khr(rule.minSubtotalKhr)}` : "";
  switch (rule.type) {
    case "PERCENT_OFF":
      return `${rule.value}% off`;
    case "AMOUNT_OFF":
      return `Save ${khr(rule.value)} each`;
    case "FIXED_PRICE":
      return `Special price ${khr(rule.value)}`;
    case "BUY_X_GET_Y":
      return `Buy ${rule.buyQuantity ?? 0} get ${rule.getQuantity ?? 0} ${rule.value > 0 && rule.value < 100 ? `${rule.value}% off` : "free"}`;
    case "ORDER_PERCENT":
      return `${rule.value}% off your order${spend}`;
    case "ORDER_AMOUNT":
      return `${khr(rule.value)} off your order${spend}`;
  }
}

/**
 * The promotional price of one unit bought on its own (for "on sale" badges). Ignores promotions
 * that need a coupon, a minimum spend or quantity, or a multi-buy. Returns null when no promotion applies.
 */
export function unitSalePrice(rules: PromotionRule[], line: Omit<PromoLine, "key" | "quantity" | "manualDiscount">) {
  const simple = rules.filter((r) => ["PERCENT_OFF", "AMOUNT_OFF", "FIXED_PRICE"].includes(r.type) && !r.couponCode && !r.minSubtotalKhr && (!r.minQuantity || r.minQuantity <= line.conversionToBase));
  if (simple.length === 0) return null;
  const result = applyPromotions([{ ...line, key: "x", quantity: 1 }], simple);
  const off = result.lineDiscounts.x ?? 0;
  return off > 0 ? { priceKhr: line.unitPriceKhr - off, promotions: result.applied.map((a) => a.name) } : null;
}
