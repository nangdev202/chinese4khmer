/**
 * Promotions end to end: category and product promotions, coupons with limits, order discounts,
 * the till's live rules, sale history and reports, and online orders keeping their promotions.
 * Runs only when TEST_DATABASE_URL is set; that database is WIPED and re-seeded.
 */
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../../src/app.js";
import { prisma } from "../../src/config/database.js";
import { invalidateStoreContext } from "../../src/lib/db.js";
import { invalidatePromotions } from "../../src/modules/promotions/promotions.service.js";
import { resetDatabase } from "./helpers.js";

const enabled = !!process.env.TEST_DATABASE_URL;

describe.skipIf(!enabled)("promotions (integration)", () => {
  const admin = request.agent(app);
  const cashier = request.agent(app);
  const shopper = request.agent(app);
  const ids = { cash: "", drinks: "", snacks: "", cola: "", colaCan: "", colaPack: "", chips: "", chipsUnit: "", customer: "" };

  const sell = (body: Record<string, unknown>) => cashier.post("/api/sales").send({ clientTransactionId: randomUUID(), ...body });
  const promo = async (body: Record<string, unknown>) => {
    const res = await admin.post("/api/promotions").send(body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    invalidatePromotions();
    return res.body.data as { id: string; status: string };
  };
  const off = async (id: string) => {
    await admin.post(`/api/promotions/${id}/active`).send({ isActive: false });
    invalidatePromotions();
  };

  beforeAll(async () => {
    await resetDatabase();
    invalidateStoreContext();
    invalidatePromotions();
    expect((await admin.post("/api/auth/login").send({ login: "admin", password: "ChangeMe123!" })).status).toBe(200);
    const roles = (await admin.get("/api/roles")).body.data as { id: string; name: string }[];
    await admin.post("/api/users").send({ username: "sam", fullName: "Sam Cashier", password: "Password123!", roleIds: [roles.find((r) => r.name === "Cashier")!.id] });
    expect((await cashier.post("/api/auth/login").send({ login: "sam", password: "Password123!" })).status).toBe(200);

    const units = (await admin.get("/api/units")).body.data as { id: string; symbol: string }[];
    const pcs = units.find((u) => u.symbol === "pcs" || u.symbol === "btl")!.id;
    const pack = units.find((u) => u.symbol === "pack" || u.symbol === "pk" || u.symbol === "box")?.id ?? units.find((u) => u.id !== pcs)!.id;
    ids.cash = ((await admin.get("/api/settings/payment-methods")).body.data as { id: string; code: string }[]).find((m) => m.code === "CASH")!.id;
    ids.drinks = (await admin.post("/api/categories").send({ name: "Drinks" })).body.data.id;
    ids.snacks = (await admin.post("/api/categories").send({ name: "Snacks" })).body.data.id;
    const sodas = (await admin.post("/api/categories").send({ name: "Sodas", parentId: ids.drinks })).body.data.id;

    const cola = await admin.post("/api/products").send({
      sku: "COLA",
      name: "Cola",
      categoryId: sodas,
      baseUnitId: pcs,
      units: [
        { unitId: pcs, conversionToBase: 1, retailPrice: 2500 },
        { unitId: pack, conversionToBase: 6, retailPrice: 14000 },
      ],
      openingStock: { quantity: 100, unitCostKhr: 1500 },
    });
    expect(cola.status, JSON.stringify(cola.body)).toBe(201);
    ids.cola = cola.body.data.id;
    ids.colaCan = cola.body.data.units.find((u: { conversionToBase: number }) => u.conversionToBase === 1).id;
    ids.colaPack = cola.body.data.units.find((u: { conversionToBase: number }) => u.conversionToBase === 6).id;
    const chips = await admin.post("/api/products").send({ sku: "CHIPS", name: "Chips", categoryId: ids.snacks, baseUnitId: pcs, units: [{ unitId: pcs, conversionToBase: 1, retailPrice: 3000 }], openingStock: { quantity: 50, unitCostKhr: 2000 } });
    ids.chips = chips.body.data.id;
    ids.chipsUnit = chips.body.data.units[0].id;
    ids.customer = (await admin.post("/api/customers").send({ name: "Dara", phone: "012 000 111", creditLimitKhr: 100000 })).body.data.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("validates promotions", async () => {
    expect((await admin.post("/api/promotions").send({ name: "Bad", type: "PERCENT_OFF", scope: "CATEGORY", value: 150 })).status).toBe(400);
    expect((await admin.post("/api/promotions").send({ name: "No target", type: "PERCENT_OFF", scope: "PRODUCT", value: 10 })).status).toBe(400);
    expect((await cashier.post("/api/promotions").send({ name: "Nope", type: "PERCENT_OFF", value: 10 })).status).toBe(403);
  });

  it("discounts a parent category (including subcategories) at the till and records it", async () => {
    const drinks = await promo({ name: "Drinks week", type: "PERCENT_OFF", scope: "CATEGORY", categoryIds: [ids.drinks], value: 20 });
    expect(drinks.status).toBe("ACTIVE");
    const active = (await cashier.get("/api/promotions/active")).body.data;
    expect(active.rules).toHaveLength(1);
    expect(active.rules[0].categoryIds.length).toBe(2); // Drinks + Sodas

    const quote = await cashier.post("/api/sales/quote").send({ items: [{ productUnitId: ids.colaCan, quantity: 2 }, { productUnitId: ids.chipsUnit, quantity: 1 }] });
    expect(quote.status, JSON.stringify(quote.body)).toBe(200);
    expect(quote.body.data).toMatchObject({ subtotal: 8000, discount: 1000, total: 7000 });
    expect(quote.body.data.promotions[0]).toMatchObject({ name: "Drinks week", amountKhr: 1000 });

    const sale = await sell({ items: [{ productUnitId: ids.colaCan, quantity: 2 }, { productUnitId: ids.chipsUnit, quantity: 1 }], payments: [{ paymentMethodId: ids.cash, amount: 7000, currencyCode: "KHR" }] });
    expect(sale.status, JSON.stringify(sale.body)).toBe(201);
    expect(sale.body.data.total).toBe(7000);
    expect(sale.body.data.promotions).toEqual([expect.objectContaining({ name: "Drinks week", amountKhr: 1000 })]);
    expect((await admin.get(`/api/promotions/${drinks.id}`)).body.data.usage).toMatchObject({ count: 1, discountKhr: 1000 });
    expect((await admin.delete(`/api/promotions/${drinks.id}`)).status).toBe(409); // used: switch off instead
    await off(drinks.id);
  });

  it("prices special prices and multi-buys per base unit", async () => {
    const special = await promo({ name: "Cola 2,000", type: "FIXED_PRICE", scope: "PRODUCT", productIds: [ids.cola], value: 2000 });
    const q = await cashier.post("/api/sales/quote").send({ items: [{ productUnitId: ids.colaPack, quantity: 1 }] });
    expect(q.body.data.total).toBe(12000);
    await off(special.id);

    const multi = await promo({ name: "Chips 2+1", type: "BUY_X_GET_Y", scope: "PRODUCT", productIds: [ids.chips], buyQuantity: 2, getQuantity: 1, value: 100 });
    const m = await cashier.post("/api/sales/quote").send({ items: [{ productUnitId: ids.chipsUnit, quantity: 3 }] });
    expect(m.body.data.total).toBe(6000);
    await off(multi.id);
  });

  it("unlocks coupons, enforces per-customer limits and order minimums", async () => {
    const coupon = await promo({ name: "Welcome", type: "ORDER_AMOUNT", value: 2000, minSubtotalKhr: 5000, couponCode: "welcome2k", perCustomerLimit: 1 });
    const items = [{ productUnitId: ids.chipsUnit, quantity: 2 }];
    expect((await cashier.post("/api/sales/quote").send({ items, customerId: ids.customer })).body.data.total).toBe(6000);
    const withCode = await cashier.post("/api/sales/quote").send({ items, customerId: ids.customer, couponCode: "WELCOME2K" });
    expect(withCode.body.data).toMatchObject({ total: 4000, coupon: { code: "WELCOME2K", applied: true } });
    // Guests can't use a per-customer coupon; under the minimum it doesn't apply.
    expect((await cashier.post("/api/sales/quote").send({ items, couponCode: "WELCOME2K" })).body.data.coupon.applied).toBe(false);
    expect((await cashier.post("/api/sales/quote").send({ items: [{ productUnitId: ids.chipsUnit, quantity: 1 }], customerId: ids.customer, couponCode: "WELCOME2K" })).body.data.total).toBe(3000);

    const sale = await sell({ items, customerId: ids.customer, couponCode: "welcome2k", payments: [{ paymentMethodId: ids.cash, amount: 4000, currencyCode: "KHR" }] });
    expect(sale.status, JSON.stringify(sale.body)).toBe(201);
    expect(sale.body.data.promotions[0]).toMatchObject({ couponCode: "WELCOME2K", amountKhr: 2000 });
    invalidatePromotions();
    // Used once: the second time the coupon does nothing.
    expect((await cashier.post("/api/sales/quote").send({ items, customerId: ids.customer, couponCode: "WELCOME2K" })).body.data.total).toBe(6000);
    // A voided sale gives the use back.
    expect((await admin.post(`/api/sales/${sale.body.data.id}/void`).send({ reason: "Test" })).status).toBe(200);
    invalidatePromotions();
    expect((await cashier.post("/api/sales/quote").send({ items, customerId: ids.customer, couponCode: "WELCOME2K" })).body.data.total).toBe(4000);
    await off(coupon.id);
  });

  it("skips promotions outside their channel, schedule or customer type", async () => {
    const online = await promo({ name: "Online only", type: "PERCENT_OFF", value: 50, appliesInStore: false, appliesOnline: true });
    const later = await promo({ name: "Next year", type: "PERCENT_OFF", value: 50, startDate: "2099-01-01" });
    const wholesale = await promo({ name: "Wholesale", type: "PERCENT_OFF", value: 50, customerType: "WHOLESALE" });
    expect(later.status).toBe("SCHEDULED");
    expect((await cashier.post("/api/sales/quote").send({ items: [{ productUnitId: ids.chipsUnit, quantity: 1 }] })).body.data.total).toBe(3000);
    await off(later.id);
    await off(wholesale.id);
    // Online-only promotion stays on for the shop test below.
    expect(online.status).toBe("ACTIVE");
  });

  it("shows sale prices in the shop and keeps the order's promotions at completion", async () => {
    await admin.put("/api/settings").send({ ...(await admin.get("/api/settings")).body.data, onlineShopEnabled: true });
    invalidateStoreContext();
    const list = await shopper.get("/api/shop/products").query({ search: "Chips" });
    expect(list.body.data[0].units[0]).toMatchObject({ priceKhr: 3000, salePriceKhr: 1500 });
    expect(list.body.data[0].promotions).toContain("50% off");

    expect((await shopper.post("/api/shop/auth/register").send({ name: "Shopper", phone: "099 111 222", password: "Shopper123!" })).status).toBe(201);
    const placed = await shopper.post("/api/shop/orders").send({ items: [{ productUnitId: ids.chipsUnit, quantity: 2 }], fulfilment: "PICKUP", paymentPreference: "CASH", contactName: "Shopper", contactPhone: "099111222" });
    expect(placed.status, JSON.stringify(placed.body)).toBe(201);
    expect(placed.body.data).toMatchObject({ totalKhr: 3000, promotions: [expect.objectContaining({ name: "Online only", amountKhr: 3000 })] });
    expect((await shopper.post("/api/shop/orders").send({ items: [{ productUnitId: ids.chipsUnit, quantity: 1 }], couponCode: "NOPE", fulfilment: "PICKUP", paymentPreference: "CASH", contactName: "S", contactPhone: "099111222" })).status).toBe(409);

    // The promotion ends before the store completes the order: the customer still gets it.
    const all = (await admin.get("/api/promotions").query({ status: "ACTIVE" })).body.data as { id: string; name: string }[];
    await off(all.find((p) => p.name === "Online only")!.id);
    await admin.post(`/api/online-orders/${placed.body.data.id}/status`).send({ status: "CONFIRMED" });
    const done = await admin.post(`/api/online-orders/${placed.body.data.id}/complete`).send({ payments: [{ paymentMethodId: ids.cash, amount: 3000, currencyCode: "KHR" }] });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    const sale = (await admin.get(`/api/sales/${done.body.data.sale.id}`)).body.data;
    expect(sale).toMatchObject({ total: 3000, promotions: [expect.objectContaining({ name: "Online only", amountKhr: 3000 })] });
  });

  it("reports discount given per promotion", async () => {
    const report = await admin.get("/api/promotions/report").query({ from: "2000-01-01", to: "2099-12-31" });
    expect(report.status, JSON.stringify(report.body)).toBe(200);
    const names = (report.body.data.rows as { name: string }[]).map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining(["Drinks week", "Online only"]));
    expect(names).not.toContain("Welcome"); // its only sale was voided
  });
});
