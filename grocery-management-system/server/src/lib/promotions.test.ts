import { applyPromotions, promotionIsLive, unitSalePrice, type PromoLine, type PromotionRule } from "@grocery/shared";
import { describe, expect, it } from "vitest";

const rule = (over: Partial<PromotionRule>): PromotionRule => ({
  id: over.id ?? "1",
  name: over.name ?? "Promo",
  type: "PERCENT_OFF",
  scope: "ALL",
  productIds: [],
  categoryIds: [],
  brandIds: [],
  value: 10,
  buyQuantity: null,
  getQuantity: null,
  minQuantity: null,
  minSubtotalKhr: null,
  maxDiscountKhr: null,
  couponCode: null,
  stackable: false,
  priority: 0,
  startsAt: null,
  endsAt: null,
  daysOfWeek: [],
  startTime: null,
  endTime: null,
  appliesInStore: true,
  appliesOnline: true,
  customerType: "ALL",
  ...over,
});
const line = (over: Partial<PromoLine>): PromoLine => ({ key: over.key ?? "a", productId: "p1", categoryId: "c1", brandId: "b1", unitPriceKhr: 1000, quantity: 1, conversionToBase: 1, ...over });

describe("applyPromotions", () => {
  it("takes a percentage off matching category lines only", () => {
    const r = applyPromotions([line({ key: "a", quantity: 3 }), line({ key: "b", productId: "p2", categoryId: "c2" })], [rule({ scope: "CATEGORY", categoryIds: ["c1"], value: 20 })]);
    expect(r.lineDiscounts).toEqual({ a: 600 });
    expect(r.totalKhr).toBe(600);
  });

  it("prices per base unit for amount off and special price", () => {
    const pack = line({ unitPriceKhr: 15000, conversionToBase: 6, quantity: 2 });
    expect(applyPromotions([pack], [rule({ type: "AMOUNT_OFF", value: 500 })]).lineDiscounts.a).toBe(6000);
    // Special price 2,000 a can: the 6-pack becomes 12,000.
    expect(applyPromotions([pack], [rule({ type: "FIXED_PRICE", value: 2000 })]).lineDiscounts.a).toBe(6000);
    // Never raises a price.
    expect(applyPromotions([pack], [rule({ type: "FIXED_PRICE", value: 3000 })]).lineDiscounts.a).toBeUndefined();
  });

  it("gives buy 2 get 1 free on the cheapest units of the product", () => {
    const r = applyPromotions([line({ key: "a", quantity: 4, unitPriceKhr: 1000 }), line({ key: "b", quantity: 2, unitPriceKhr: 1200 })], [rule({ type: "BUY_X_GET_Y", buyQuantity: 2, getQuantity: 1, value: 100 })]);
    // 6 units = 2 sets = 2 free, both from the cheaper line.
    expect(r.lineDiscounts).toEqual({ a: 2000 });
    const half = applyPromotions([line({ quantity: 2 })], [rule({ type: "BUY_X_GET_Y", buyQuantity: 1, getQuantity: 1, value: 50 })]);
    expect(half.lineDiscounts.a).toBe(500);
  });

  it("respects minimum quantity, minimum spend and the discount cap", () => {
    expect(applyPromotions([line({ quantity: 2 })], [rule({ minQuantity: 3 })]).totalKhr).toBe(0);
    expect(applyPromotions([line({ quantity: 3 })], [rule({ minQuantity: 3 })]).totalKhr).toBe(300);
    expect(applyPromotions([line({ quantity: 4 })], [rule({ type: "ORDER_AMOUNT", value: 1000, minSubtotalKhr: 5000 })]).totalKhr).toBe(0);
    expect(applyPromotions([line({ quantity: 10 })], [rule({ value: 50, maxDiscountKhr: 2000 })]).totalKhr).toBe(2000);
  });

  it("picks the best non-stackable promotion and adds stackable ones", () => {
    const r = applyPromotions(
      [line({ quantity: 10 })],
      [rule({ id: "small", value: 10 }), rule({ id: "big", value: 25 }), rule({ id: "extra", type: "AMOUNT_OFF", value: 100, stackable: true })],
    );
    expect(r.applied.map((a) => [a.promotionId, a.amountKhr])).toEqual([
      ["big", 2500],
      ["extra", 1000],
    ]);
  });

  it("applies order promotions after item promotions and the manual discount", () => {
    const r = applyPromotions([line({ quantity: 10, manualDiscount: 1000 })], [rule({ id: "item", value: 10 }), rule({ id: "order", type: "ORDER_PERCENT", value: 10 })], 500);
    // net 9,000 → item 900 → 8,100 − manual order 500 = 7,600 → 10% = 760
    expect(r.lineDiscounts.a).toBe(900);
    expect(r.orderDiscount).toBe(760);
  });

  it("never discounts more than the line", () => {
    const r = applyPromotions([line({ quantity: 1 })], [rule({ id: "a", type: "AMOUNT_OFF", value: 800 }), rule({ id: "b", type: "AMOUNT_OFF", value: 800, stackable: true })]);
    expect(r.lineDiscounts.a).toBe(1000);
  });
});

describe("promotionIsLive", () => {
  const ctx = { at: new Date("2026-12-04T10:00:00Z"), timeZone: "Asia/Phnom_Penh", channel: "STORE" as const, customerType: "GUEST" as const };
  it("checks dates, days, hours in the store time zone, channel, customer and coupon", () => {
    expect(promotionIsLive(rule({}), ctx)).toBe(true);
    expect(promotionIsLive(rule({ endsAt: "2026-12-04T09:00:00Z" }), ctx)).toBe(false);
    // 10:00 UTC is 17:00 Friday in Phnom Penh.
    expect(promotionIsLive(rule({ daysOfWeek: [5], startTime: "16:00", endTime: "18:00" }), ctx)).toBe(true);
    expect(promotionIsLive(rule({ daysOfWeek: [6] }), ctx)).toBe(false);
    expect(promotionIsLive(rule({ startTime: "22:00", endTime: "02:00" }), ctx)).toBe(false);
    expect(promotionIsLive(rule({ appliesInStore: false }), ctx)).toBe(false);
    expect(promotionIsLive(rule({ customerType: "REGISTERED" }), ctx)).toBe(false);
    expect(promotionIsLive(rule({ couponCode: "SAVE10" }), ctx)).toBe(false);
    expect(promotionIsLive(rule({ couponCode: "SAVE10" }), { ...ctx, couponCode: " save10 " })).toBe(true);
  });
});

describe("unitSalePrice", () => {
  it("shows the one-unit promotional price, ignoring coupons and multi-buys", () => {
    expect(unitSalePrice([rule({ value: 20 })], { productId: "p1", categoryId: null, brandId: null, unitPriceKhr: 5000, conversionToBase: 1 })?.priceKhr).toBe(4000);
    expect(unitSalePrice([rule({ couponCode: "X" }), rule({ type: "BUY_X_GET_Y", buyQuantity: 1, getQuantity: 1 })], { productId: "p1", categoryId: null, brandId: null, unitPriceKhr: 5000, conversionToBase: 1 })).toBeNull();
  });
});
