/**
 * The customer online shop end to end: sign-up, catalog, cart quote, ordering with stock claims,
 * the staff fulfilment flow into a real sale, plus the admin overview, staff profile and "my day".
 * Runs only when TEST_DATABASE_URL is set; that database is WIPED and re-seeded.
 */
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../../src/app.js";
import { prisma } from "../../src/config/database.js";
import { invalidateStoreContext } from "../../src/lib/db.js";
import { resetDatabase } from "./helpers.js";

const enabled = !!process.env.TEST_DATABASE_URL;

describe.skipIf(!enabled)("online shop (integration)", () => {
  const admin = request.agent(app);
  const cashier = request.agent(app);
  const shopper = request.agent(app);
  const other = request.agent(app);
  const ids = { cash: "", rice: "", riceUnit: "", order: "" };

  const setShop = async (patch: Record<string, unknown>) => {
    const current = (await admin.get("/api/settings")).body.data as Record<string, unknown>;
    const res = await admin.put("/api/settings").send({ ...current, ...patch });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    invalidateStoreContext();
  };

  beforeAll(async () => {
    await resetDatabase();
    invalidateStoreContext();
    expect((await admin.post("/api/auth/login").send({ login: "admin", password: "ChangeMe123!" })).status).toBe(200);
    const roles = (await admin.get("/api/roles")).body.data as { id: string; name: string }[];
    await admin.post("/api/users").send({ username: "sam", fullName: "Sam Cashier", password: "Password123!", roleIds: [roles.find((r) => r.name === "Cashier")!.id] });
    expect((await cashier.post("/api/auth/login").send({ login: "sam", password: "Password123!" })).status).toBe(200);

    const kg = ((await admin.get("/api/units")).body.data as { id: string; symbol: string }[]).find((u) => u.symbol === "kg")!.id;
    ids.cash = ((await admin.get("/api/settings/payment-methods")).body.data as { id: string; code: string }[]).find((m) => m.code === "CASH")!.id;
    const rice = await admin.post("/api/products").send({
      sku: "RICE-KG",
      name: "Jasmine Rice",
      baseUnitId: kg,
      units: [{ unitId: kg, conversionToBase: 1, retailPrice: 4000, wholesalePrice: 3600 }],
      openingStock: { quantity: 10, unitCostKhr: 3000 },
    });
    expect(rice.status, JSON.stringify(rice.body)).toBe(201);
    ids.rice = rice.body.data.id;
    ids.riceUnit = rice.body.data.units[0].id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("is closed until the store switches it on", async () => {
    expect((await shopper.get("/api/shop/info")).body.data.enabled).toBe(false);
    expect((await shopper.get("/api/shop/products")).status).toBe(503);
    expect((await shopper.get("/api/shop/auth/me")).body.data).toBeNull();
    await setShop({ onlineShopEnabled: true });
    expect((await shopper.get("/api/shop/info")).body.data.enabled).toBe(true);
  });

  it("lets guests browse and price a cart", async () => {
    const list = await shopper.get("/api/shop/products").query({ search: "rice" });
    expect(list.status, JSON.stringify(list.body)).toBe(200);
    expect(list.body.data[0]).toMatchObject({ id: ids.rice, name: "Jasmine Rice" });
    expect(list.body.data[0].units[0].priceKhr).toBe(4000);
    const quote = await shopper.post("/api/shop/cart/quote").send({ items: [{ productUnitId: ids.riceUnit, quantity: 3 }] });
    expect(quote.status, JSON.stringify(quote.body)).toBe(200);
    expect(quote.body.data).toMatchObject({ total: 12000, problems: [] });
    expect((await shopper.post("/api/shop/cart/quote").send({ items: [{ productUnitId: ids.riceUnit, quantity: 11 }] })).body.data.problems).toHaveLength(1);
  });

  it("signs shoppers up and keeps their session separate from staff", async () => {
    expect((await shopper.post("/api/shop/orders").send({})).status).toBe(401);
    const reg = await shopper.post("/api/shop/auth/register").send({ name: "Srey Neang", phone: "+855 12 345 678", password: "Shopper123!" });
    expect(reg.status, JSON.stringify(reg.body)).toBe(201);
    expect((await shopper.get("/api/shop/auth/me")).body.data.name).toBe("Srey Neang");
    expect((await shopper.get("/api/sales")).status).toBe(401); // a shopper cookie is not a staff session
    expect((await other.post("/api/shop/auth/register").send({ name: "Copy", phone: "012345678", password: "Shopper123!" })).status).toBe(409);
    expect((await other.post("/api/shop/auth/login").send({ phone: "012345678", password: "wrong-pass" })).status).toBe(401);
  });

  it("places an order that claims stock, idempotently", async () => {
    const clientOrderId = randomUUID();
    const body = { clientOrderId, items: [{ productUnitId: ids.riceUnit, quantity: 8 }], fulfilment: "PICKUP", paymentPreference: "CASH", contactName: "Srey Neang", contactPhone: "012345678" };
    const placed = await shopper.post("/api/shop/orders").send(body);
    expect(placed.status, JSON.stringify(placed.body)).toBe(201);
    expect(placed.body.data).toMatchObject({ status: "PENDING", totalKhr: 32000 });
    ids.order = placed.body.data.id;
    expect((await shopper.post("/api/shop/orders").send(body)).body.data.id).toBe(ids.order);

    // Only 2 kg are left for everyone else.
    const second = await shopper.post("/api/shop/orders").send({ ...body, clientOrderId: randomUUID(), items: [{ productUnitId: ids.riceUnit, quantity: 3 }] });
    expect(second.status).toBe(409);
    expect((await shopper.get("/api/shop/orders").query({ status: "open" })).body.data).toHaveLength(1);
    // Delivery needs an address.
    expect((await shopper.post("/api/shop/orders").send({ ...body, clientOrderId: randomUUID(), fulfilment: "DELIVERY" })).status).toBe(400);
  });

  it("is fulfilled by staff into a real sale", async () => {
    expect((await cashier.get("/api/online-orders")).status).toBe(403); // cashiers don't have online_orders.manage
    expect((await admin.get("/api/online-orders/counts")).status).toBe(200);
    expect((await admin.post(`/api/online-orders/${ids.order}/status`).send({ status: "OUT_FOR_DELIVERY" })).status).toBe(409);
    expect((await admin.post(`/api/online-orders/${ids.order}/status`).send({ status: "CONFIRMED" })).body.data.status).toBe("CONFIRMED");
    expect((await shopper.post(`/api/shop/orders/${ids.order}/cancel`).send({})).status).toBe(409); // too late for the shopper
    expect((await admin.post(`/api/online-orders/${ids.order}/status`).send({ status: "READY" })).body.data.status).toBe("READY");

    const done = await admin.post(`/api/online-orders/${ids.order}/complete`).send({ payments: [{ paymentMethodId: ids.cash, amount: 32000, currencyCode: "KHR" }] });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    expect(done.body.data.status).toBe("COMPLETED");
    expect(done.body.data.sale.id).toBeTruthy();
    const product = (await admin.get(`/api/products/${ids.rice}`)).body.data;
    expect(product.stockOnHand).toBe(2);

    const purchases = await shopper.get("/api/shop/account/purchases");
    expect(purchases.body.data).toHaveLength(1);
    expect((await shopper.get(`/api/shop/account/purchases/${done.body.data.sale.id}`)).status).toBe(200);
    expect((await other.get(`/api/shop/account/purchases/${done.body.data.sale.id}`)).status).toBe(401);
  });

  it("lets shoppers cancel pending orders", async () => {
    const placed = await shopper.post("/api/shop/orders").send({ items: [{ productUnitId: ids.riceUnit, quantity: 1 }], fulfilment: "DELIVERY", deliveryAddress: "St 271", paymentPreference: "TRANSFER", contactName: "Srey", contactPhone: "012345678" });
    expect(placed.status, JSON.stringify(placed.body)).toBe(201);
    const cancelled = await shopper.post(`/api/shop/orders/${placed.body.data.id}/cancel`).send({ reason: "Changed my mind" });
    expect(cancelled.body.data).toMatchObject({ status: "CANCELLED", cancelledByCustomer: true });
  });

  it("lets staff manage a customer's online access", async () => {
    const customer = (await admin.post("/api/customers").send({ name: "Walk-in Vanna", phone: "098 765 432" })).body.data.id;
    expect((await admin.get(`/api/customers/${customer}/online-access`)).body.data.enabled).toBe(false);
    const set = await admin.put(`/api/customers/${customer}/online-access`).send({ password: "Vanna1234!" });
    expect(set.status, JSON.stringify(set.body)).toBe(200);
    expect(set.body.data).toMatchObject({ enabled: true, loginPhone: "098765432" });
    expect((await other.post("/api/shop/auth/login").send({ phone: "098765432", password: "Vanna1234!" })).status).toBe(200);
    await admin.put(`/api/customers/${customer}/online-access`).send({ isActive: false });
    expect((await other.get("/api/shop/auth/me")).body.data).toBeNull();
  });

  it("gives staff a profile and their own day, and admins an overview", async () => {
    const profile = await cashier.patch("/api/auth/profile").send({ fullName: "Sam C.", phone: "011 222 333" });
    expect(profile.status, JSON.stringify(profile.body)).toBe(200);
    expect(profile.body.data).toMatchObject({ fullName: "Sam C.", roles: ["Cashier"] });
    const me = await cashier.get("/api/dashboard/me");
    expect(me.status, JSON.stringify(me.body)).toBe(200);
    expect(me.body.data).toMatchObject({ openOnlineOrders: null, today: { saleCount: 0 } });
    expect((await admin.get("/api/dashboard/me")).body.data.today.saleCount).toBe(1);

    expect((await cashier.get("/api/admin/overview")).status).toBe(403);
    const overview = await admin.get("/api/admin/overview");
    expect(overview.status, JSON.stringify(overview.body)).toBe(200);
    expect(overview.body.data).toMatchObject({ database: "up", shop: { enabled: true }, customers: { onlineAccounts: 1 } });
    const samSession = (overview.body.data.staffOnline as { sessionId: string; user: { username: string } }[]).find((s) => s.user.username === "sam")!;
    expect((await admin.delete(`/api/admin/sessions/${samSession.sessionId}`)).status).toBe(204);
    expect((await cashier.get("/api/dashboard/me")).status).toBe(401);
  });
});
