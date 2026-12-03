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
export declare const PROMOTION_TYPES: readonly ["PERCENT_OFF", "AMOUNT_OFF", "FIXED_PRICE", "BUY_X_GET_Y", "ORDER_PERCENT", "ORDER_AMOUNT"];
export type PromotionType = (typeof PROMOTION_TYPES)[number];
export declare const ITEM_PROMOTION_TYPES: readonly PromotionType[];
export declare const PROMOTION_SCOPES: readonly ["ALL", "CATEGORY", "PRODUCT", "BRAND"];
export type PromotionScope = (typeof PROMOTION_SCOPES)[number];
export declare const PROMOTION_CUSTOMER_TYPES: readonly ["ALL", "RETAIL", "WHOLESALE", "REGISTERED"];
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
export type AppliedPromotion = {
    promotionId: string;
    name: string;
    type: PromotionType;
    couponCode: string | null;
    amountKhr: number;
};
export type PromotionResult = {
    /** Promotion discount per line key (manual discounts not included). */
    lineDiscounts: Record<string, number>;
    orderDiscount: number;
    applied: AppliedPromotion[];
    totalKhr: number;
};
export type PromotionContext = {
    at: Date;
    timeZone: string;
    channel: PromotionChannel;
    /** GUEST = walk-in / no customer. */
    customerType: "GUEST" | "RETAIL" | "WHOLESALE";
    couponCode?: string | null;
};
/** Day of week and "HH:MM" at `at` in a time zone. */
export declare function localClock(at: Date, timeZone: string): {
    day: number;
    time: string;
};
export declare const normalizeCoupon: (code: string | null | undefined) => string;
/** Whether the schedule, channel, customer and coupon allow the promotion right now. */
export declare function promotionIsLive(rule: PromotionRule, ctx: PromotionContext): boolean;
export declare function ruleTargets(rule: Pick<PromotionRule, "scope" | "productIds" | "categoryIds" | "brandIds">, line: Pick<PromoLine, "productId" | "categoryId" | "brandId">): boolean;
/**
 * Applies live promotions to a cart. `rules` must already be filtered with `promotionIsLive`.
 * `manualOrderDiscount` is the order discount the cashier typed; order promotions apply after it.
 */
export declare function applyPromotions(lines: PromoLine[], rules: PromotionRule[], manualOrderDiscount?: number): PromotionResult;
/** Short label for badges: "20% off", "Buy 2 get 1 free", "Save 500 ៛ each", "Special price". */
export declare function promotionLabel(rule: Pick<PromotionRule, "type" | "value" | "buyQuantity" | "getQuantity" | "minSubtotalKhr">): string;
/**
 * The promotional price of one unit bought on its own (for "on sale" badges). Ignores promotions
 * that need a coupon, a minimum spend or quantity, or a multi-buy. Returns null when no promotion applies.
 */
export declare function unitSalePrice(rules: PromotionRule[], line: Omit<PromoLine, "key" | "quantity" | "manualDiscount">): {
    priceKhr: number;
    promotions: string[];
} | null;
//# sourceMappingURL=index.d.ts.map