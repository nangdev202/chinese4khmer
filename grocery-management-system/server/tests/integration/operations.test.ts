/**
 * Till shifts, statements, the new reports, sessions, devices, batch quarantine and product import,
 * against a real MySQL / MariaDB database. Runs only when TEST_DATABASE_URL is set; that database is
 * WIPED and re-seeded (see store-flows.test.ts).
 */
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../../src/app.js";
import { prisma } from "../../src/config/database.js";
import { invalidateStoreContext } from "../../src/lib/db.js";
import { resetDatabase } from "./helpers.js";

const enabled = !!process.env.TEST_DATABASE_URL;

describe.skipIf(!enabled)("store operations (integration)", () => {
  const admin = request.agent(app);
  const cashier = request.agent(app);
  const ids = { cash: "", bank: "", rice: "", riceUnit: "", customer: "", supplier: "", btl: "", kg: "" };

  const sell = (agent: typeof admin, body: Record<string, unknown>) => agent.post("/api/sales").send({ clientTransactionId: randomUUID(), ...body });
  const drawer = async (currency: "KHR" | "USD") =>
    ((await admin.get("/api/finance/accounts")).body.data as { name: string; balance: number }[]).find((a) => a.name === `Cash drawer (${currency})`)!.balance;

  beforeAll(async () => {
    await resetDatabase();
    invalidateStoreContext();
    expect((await admin.post("/api/auth/login").send({ login: "admin", password: "ChangeMe123!" })).status).toBe(200);
    const roles = (await admin.get("/api/roles")).body.data as { id: string; name: string }[];
    await admin.post("/api/users").send({ username: "sam", fullName: "Sam Cashier", password: "Password123!", roleIds: [roles.find((r) => r.name === "Cashier")!.id] });
    expect((await cashier.post("/api/auth/login").send({ login: "sam", password: "Password123!" })).status).toBe(200);

    const units = (await admin.get("/api/units")).body.data as { id: string; symbol: string }[];
    ids.btl = units.find((u) => u.symbol === "btl")!.id;
    ids.kg = units.find((u) => u.symbol === "kg")!.id;
    const methods = (await admin.get("/api/settings/payment-methods")).body.data as { id: string; code: string }[];
    ids.cash = methods.find((m) => m.code === "CASH")!.id;
    ids.bank = methods.find((m) => m.code === "BANK_TRANSFER")!.id;

    const rice = await admin.post("/api/products").send({
      sku: "RICE-KG",
      name: "Jasmine Rice",
      baseUnitId: ids.kg,
      units: [{ unitId: ids.kg, conversionToBase: 1, barcodes: ["8851111111111"], retailPrice: 4000, wholesalePrice: 3600 }],
      openingStock: { quantity: 100, unitCostKhr: 3000 },
    });
    expect(rice.status, JSON.stringify(rice.body)).toBe(201);
    ids.rice = rice.body.data.id;
    ids.riceUnit = rice.body.data.units[0].id;
    ids.customer = (await admin.post("/api/customers").send({ name: "Mrs. Dara", creditLimitKhr: 500000, openingBalanceKhr: 20000 })).body.data.id;
    ids.supplier = (await admin.post("/api/suppliers").send({ name: "Rice Mill", openingBalanceKhr: 50000 })).body.data.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("till shifts", () => {
    let shiftId = "";

    it("can require an open shift before selling", async () => {
      const settings = (await admin.get("/api/settings")).body.data;
      const { usdRate: _rate, baseCurrency: _base, ...input } = settings;
      expect((await admin.put("/api/settings").send({ ...input, requireOpenShift: true })).status).toBe(200);
      const refused = await sell(cashier, { items: [{ productUnitId: ids.riceUnit, quantity: 1 }], payments: [{ paymentMethodId: ids.cash, amount: 4000, currencyCode: "KHR" }] });
      expect(refused.status).toBe(409);
      expect(refused.body.error.code).toBe("NO_OPEN_SHIFT");
      // A settings save that leaves the field out keeps it.
      const { requireOpenShift: _keep, ...older } = input;
      expect((await admin.put("/api/settings").send(older)).body.data.requireOpenShift).toBe(true);
    });

    it("opens a shift with a float, once", async () => {
      const opened = await cashier.post("/api/shifts/open").send({ openingFloatKhr: 100000, openingFloatUsd: 20 });
      expect(opened.status, JSON.stringify(opened.body)).toBe(201);
      shiftId = opened.body.data.id;
      expect(opened.body.data).toMatchObject({ status: "OPEN", openingFloat: { khr: 100000, usd: 20 }, expected: { khr: 100000, usd: 20 } });
      expect((await cashier.post("/api/shifts/open").send({ openingFloatKhr: 0 })).body.error.code).toBe("SHIFT_ALREADY_OPEN");
    });

    it("tags sales and drawer cash with the shift", async () => {
      // 5 kg = 20,000 ៛; pays $10 (41,000 ៛), gets 21,000 ៛ change.
      const sale = await sell(cashier, { items: [{ productUnitId: ids.riceUnit, quantity: 5 }], payments: [{ paymentMethodId: ids.cash, amount: 10, currencyCode: "USD" }] });
      expect(sale.status, JSON.stringify(sale.body)).toBe(201);
      expect((await cashier.post("/api/shifts/current/cash").send({ direction: "OUT", amount: 5000, currencyCode: "KHR", description: "Ice delivery" })).status).toBe(201);
      const current = (await cashier.get("/api/shifts/current")).body.data;
      expect(current).toMatchObject({ id: shiftId, saleCount: 1, salesKhr: 20000, expected: { khr: 100000 - 21000 - 5000, usd: 30 } });
      expect(current.payments).toEqual([expect.objectContaining({ method: "Cash", currencyCode: "USD", amount: 10 })]);
    });

    it("refuses a pay-out larger than the drawer", async () => {
      const res = await cashier.post("/api/shifts/current/cash").send({ direction: "OUT", amount: 1000, currencyCode: "USD", description: "Too much" });
      expect(res.body.error.code).toBe("INSUFFICIENT_CASH");
    });

    it("closes with a count and posts the shortage", async () => {
      const before = await drawer("KHR");
      const closed = await cashier.post(`/api/shifts/${shiftId}/close`).send({ countedKhr: 73000, countedUsd: 30 });
      expect(closed.status, JSON.stringify(closed.body)).toBe(200);
      expect(closed.body.data).toMatchObject({ status: "CLOSED", expected: { khr: 74000, usd: 30 }, counted: { khr: 73000, usd: 30 }, differenceKhr: -1000 });
      expect(await drawer("KHR")).toBe(before - 1000);
      expect((await cashier.post(`/api/shifts/${shiftId}/close`).send({ countedKhr: 0 })).body.error.code).toBe("SHIFT_CLOSED");
      expect((await cashier.get("/api/shifts/current")).body.data).toBeNull();
    });

    it("lets cashiers see only their own shifts", async () => {
      await admin.post("/api/shifts/open").send({ openingFloatKhr: 0 });
      expect((await cashier.get("/api/shifts")).body.data).toHaveLength(1);
      expect((await admin.get("/api/shifts")).body.data).toHaveLength(2);
      const adminShift = (await admin.get("/api/shifts/current")).body.data;
      expect((await cashier.get(`/api/shifts/${adminShift.id}`)).status).toBe(403);
      await admin.post(`/api/shifts/${adminShift.id}/close`).send({ countedKhr: 0 });
      const settings = (await admin.get("/api/settings")).body.data;
      const { usdRate: _rate, baseCurrency: _base, ...input } = settings;
      await admin.put("/api/settings").send({ ...input, requireOpenShift: false });
    });
  });

  describe("statements", () => {
    it("rebuilds the customer's balance from sales, payments, returns and the opening balance", async () => {
      // Credit sale of 10 kg (40,000 ៛), 10,000 ៛ paid at the till.
      const sale = await sell(admin, { customerId: ids.customer, items: [{ productUnitId: ids.riceUnit, quantity: 10 }], payments: [{ paymentMethodId: ids.cash, amount: 10000, currencyCode: "KHR" }] });
      expect(sale.status, JSON.stringify(sale.body)).toBe(201);
      const itemId = sale.body.data.items[0].id;
      // Return 2 kg (8,000 ៛) and collect 35,000 ៛: 22,000 to the sale, 13,000 to the opening balance.
      expect((await admin.post(`/api/sales/${sale.body.data.id}/returns`).send({ items: [{ saleItemId: itemId, quantity: 2, condition: "SELLABLE" }] })).status).toBe(201);
      const collected = await admin.post(`/api/customers/${ids.customer}/payments`).send({ paymentMethodId: ids.cash, amount: 35000, currencyCode: "KHR" });
      expect(collected.status, JSON.stringify(collected.body)).toBe(201);
      expect(collected.body.data.customer.balanceKhr).toBe(7000);

      const statement = (await admin.get(`/api/customers/${ids.customer}/statement`)).body.data;
      expect(statement.openingBalance).toBe(20000);
      expect(statement.closingBalance).toBe(7000);
      expect(statement.entries.map((e: { type: string }) => e.type)).toEqual(["SALE", "PAYMENT", "RETURN", "PAYMENT", "OPENING_PAYMENT"]);
      expect(statement.totals).toEqual({ debit: 40000, credit: 53000 });
    });

    it("rebuilds what the store owes a supplier", async () => {
      const po = await admin.post("/api/purchases").send({ supplierId: ids.supplier, currencyCode: "KHR", items: [{ productUnitId: ids.riceUnit, quantity: 50, unitCost: 3100 }] });
      expect(po.status, JSON.stringify(po.body)).toBe(201);
      await admin.post(`/api/purchases/${po.body.data.id}/order`);
      expect((await admin.post(`/api/purchases/${po.body.data.id}/receive-all`)).status).toBe(200);
      expect((await admin.post(`/api/purchases/${po.body.data.id}/payments`).send({ paymentMethodId: ids.bank, amount: 100000, currencyCode: "KHR" })).status).toBe(201);
      const supplier = (await admin.get(`/api/suppliers/${ids.supplier}`)).body.data;
      const statement = (await admin.get(`/api/suppliers/${ids.supplier}/statement`)).body.data;
      expect(statement.openingBalance).toBe(50000);
      expect(statement.closingBalance).toBe(supplier.balanceKhr);
      expect(statement.closingBalance).toBe(50000 + 155000 - 100000);
    });
  });

  describe("reports", () => {
    it("agrees with the sales report and itemises losses and expenses", async () => {
      await admin.post("/api/inventory/adjustments").send({ reason: "DAMAGED", items: [{ productId: ids.rice, quantity: -2 }] });
      const categories = (await admin.get("/api/expenses/categories")).body.data as { id: string }[];
      expect((await admin.post("/api/expenses").send({ expenseCategoryId: categories[0]!.id, paymentMethodId: ids.cash, expenseDate: new Date().toISOString().slice(0, 10), description: "Electricity", amount: 30000, currencyCode: "KHR" })).status).toBe(201);
      const [pl, sales] = await Promise.all([admin.get("/api/reports/profit-loss"), admin.get("/api/reports/sales")]);
      expect(pl.status, JSON.stringify(pl.body)).toBe(200);
      expect(pl.body.data.revenue.net).toBe(sales.body.data.totals.netRevenue);
      expect(pl.body.data.grossProfit).toBe(sales.body.data.totals.grossProfit);
      expect(pl.body.data.stockLosses.damaged).toBeGreaterThan(0);
      expect(pl.body.data.expensesTotal).toBe(30000);
      expect(pl.body.data.netProfit).toBe(pl.body.data.grossProfit - pl.body.data.stockLosses.total - 30000);
    });

    it("summarises purchases and the store day", async () => {
      const purchases = (await admin.get("/api/reports/purchases")).body.data;
      expect(purchases.totals).toMatchObject({ orderCount: 1, receivedKhr: 155000, paidKhr: 100000 });
      expect(purchases.bySupplier[0]).toMatchObject({ name: "Rice Mill", balanceKhr: 105000 });
      const daily = await admin.get("/api/reports/daily");
      expect(daily.status, JSON.stringify(daily.body)).toBe(200);
      expect(daily.body.data.sales.count).toBe(2);
      expect(daily.body.data.byHour).toHaveLength(24);
      expect(daily.body.data.shifts).toHaveLength(2);
      expect((await cashier.get("/api/reports/profit-loss")).status).toBe(403);
    });
  });

  describe("sessions and devices", () => {
    it("lists and revokes your own sessions", async () => {
      const other = request.agent(app);
      await other.post("/api/auth/login").send({ login: "sam", password: "Password123!" });
      const sessions = (await cashier.get("/api/auth/sessions")).body.data as { id: string; current: boolean }[];
      expect(sessions).toHaveLength(2);
      const otherSession = sessions.find((s) => !s.current)!;
      expect((await cashier.delete(`/api/auth/sessions/${otherSession.id}`)).status).toBe(204);
      expect((await other.get("/api/auth/me")).body.data).toBeNull();
      expect((await cashier.get("/api/auth/me")).body.data.username).toBe("sam");
    });

    it("registers tills on sync and refuses disabled ones", async () => {
      const deviceUuid = randomUUID();
      const sync = (op = randomUUID()) =>
        cashier.post("/api/sync/sales").send({ deviceUuid, deviceName: "Till 2", operations: [{ clientOperationId: op, payload: { items: [{ productUnitId: ids.riceUnit, quantity: 1 }], payments: [{ paymentMethodId: ids.cash, amount: 4000, currencyCode: "KHR" }] } }] });
      expect((await sync()).body.data[0].status).toBe("APPLIED");
      const devices = (await admin.get("/api/devices")).body.data as { id: string; name: string; saleCount: number }[];
      const till = devices.find((d) => d.name === "Till 2")!;
      expect(till.saleCount).toBe(1);
      expect((await admin.patch(`/api/devices/${till.id}`).send({ isActive: false })).status).toBe(200);
      expect((await sync()).body.error.code).toBe("DEVICE_DISABLED");
      expect((await admin.get("/api/devices/sync-operations")).body.data).toHaveLength(1);
      expect((await cashier.get("/api/devices")).status).toBe(403);
    });
  });

  describe("batches", () => {
    it("holds a quarantined batch back from sale until it is released", async () => {
      const batches = (await admin.get(`/api/inventory/batches?productId=${ids.rice}`)).body.data as { id: string; quantityRemaining: number }[];
      const onHand = batches.reduce((sum, b) => sum + b.quantityRemaining, 0);
      const biggest = batches.sort((a, b) => b.quantityRemaining - a.quantityRemaining)[0]!;
      const held = await admin.patch(`/api/inventory/batches/${biggest.id}`).send({ status: "QUARANTINED", reason: "Supplier recall" });
      expect(held.status, JSON.stringify(held.body)).toBe(200);
      expect(held.body.data.status).toBe("QUARANTINED");
      const tooMuch = await sell(admin, { items: [{ productUnitId: ids.riceUnit, quantity: onHand - biggest.quantityRemaining + 1 }], payments: [{ paymentMethodId: ids.cash, amount: 999999, currencyCode: "KHR" }] });
      expect(tooMuch.body.error.code).toBe("INSUFFICIENT_STOCK");
      expect((await admin.get("/api/inventory/batches?view=quarantined")).body.data).toHaveLength(1);
      expect((await admin.patch(`/api/inventory/batches/${biggest.id}`).send({ status: "ACTIVE", reason: "Cleared" })).body.data.status).toBe("ACTIVE");
      expect((await sell(admin, { items: [{ productUnitId: ids.riceUnit, quantity: onHand - biggest.quantityRemaining + 1 }], payments: [{ paymentMethodId: ids.cash, amount: 999999, currencyCode: "KHR" }] })).status).toBe(201);
    });
  });

  describe("catalog tools", () => {
    const rows = [
      { sku: "coke-330", name: "Coca-Cola 330ml", category: "Drinks", brand: "Coca-Cola", unit: "btl", barcode: "8852222222222", retailPrice: 2500, openingQuantity: 24, unitCostKhr: 1700 },
      { sku: "RICE-KG", name: "Jasmine Rice (5% broken)", unit: "kg", retailPrice: 4200 },
      { sku: "bad-unit", name: "Mystery", unit: "crate" },
      { sku: "dupe-code", name: "Uses rice barcode", unit: "btl", barcode: "8851111111111" },
      { sku: "", name: "No SKU", unit: "btl" },
    ];

    it("checks an import without saving, then imports and updates", async () => {
      const dry = (await admin.post("/api/products/import").send({ rows, dryRun: true })).body.data;
      expect(dry).toMatchObject({ dryRun: true, created: 1, updated: 0, skipped: 1 });
      expect(dry.rows.filter((r: { status: string }) => r.status === "ERROR")).toHaveLength(3);
      expect(await prisma.product.count({ where: { sku: "COKE-330" } })).toBe(0);

      const real = await admin.post("/api/products/import").send({ rows, updateExisting: true });
      expect(real.status).toBe(201);
      expect(real.body.data).toMatchObject({ created: 1, updated: 1 });
      const coke = (await admin.get("/api/products/lookup/8852222222222")).body.data.product;
      expect(coke).toMatchObject({ sku: "COKE-330", stockOnHand: 24, category: { name: "Drinks" }, brand: { name: "Coca-Cola" } });
      const rice = (await admin.get(`/api/products/${ids.rice}`)).body.data;
      expect(rice).toMatchObject({ name: "Jasmine Rice (5% broken)", units: [expect.objectContaining({ retailPrice: { amount: 4200, currencyCode: "KHR" } })] });
    });

    it("raises prices by a percentage with history", async () => {
      const preview = (await admin.post("/api/products/bulk-prices").send({ productIds: [ids.rice], priceType: "RETAIL", percent: 10, dryRun: true })).body.data;
      expect(preview.items[0]).toMatchObject({ before: 4200, after: 4600 });
      expect((await admin.post("/api/products/bulk-prices").send({ productIds: [ids.rice], priceType: "RETAIL", percent: 10 })).body.data.changed).toBe(1);
      const history = (await admin.get(`/api/products/${ids.rice}/prices`)).body.data as { priceType: string; amount: number; effectiveTo: string | null }[];
      expect(history.filter((h) => h.priceType === "RETAIL").map((h) => h.amount)).toEqual([4600, 4200, 4000]);
      expect(history.find((h) => h.amount === 4600)!.effectiveTo).toBeNull();
    });
  });
});
