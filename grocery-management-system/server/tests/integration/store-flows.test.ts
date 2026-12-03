/**
 * End-to-end business flows against a real MySQL / MariaDB database.
 *
 * Runs only when TEST_DATABASE_URL is set. That database is WIPED and re-seeded, so never point it
 * at real data. Apply the migrations to it first:
 *   DATABASE_URL=mysql://grocery:grocery@localhost:3306/grocery_test npx prisma migrate deploy
 *   TEST_DATABASE_URL=mysql://grocery:grocery@localhost:3306/grocery_test npm run test:integration -w server
 */
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../../src/app.js";
import { prisma } from "../../src/config/database.js";
import { invalidateStoreContext } from "../../src/lib/db.js";
import { resetDatabase } from "./helpers.js";

const enabled = !!process.env.TEST_DATABASE_URL;

describe.skipIf(!enabled)("store flows (integration)", () => {
  const admin = request.agent(app);
  const cashier = request.agent(app);
  const ids = { cash: "", bottle: "", pack: "", supplier: "", product: "" };

  beforeAll(async () => {
    await resetDatabase();
    invalidateStoreContext();

    expect((await admin.post("/api/auth/login").send({ login: "admin", password: "ChangeMe123!" })).status).toBe(200);

    const roles = (await admin.get("/api/roles")).body.data as { id: string; name: string }[];
    const created = await admin.post("/api/users").send({ username: "cal", fullName: "Cal Cashier", password: "Password123!", roleIds: [roles.find((r) => r.name === "Cashier")!.id] });
    expect(created.status).toBe(201);
    expect((await cashier.post("/api/auth/login").send({ login: "cal", password: "Password123!" })).status).toBe(200);

    const units = (await admin.get("/api/units")).body.data as { id: string; symbol: string }[];
    const unit = (symbol: string) => units.find((u) => u.symbol === symbol)!.id;
    const methods = (await admin.get("/api/settings/payment-methods")).body.data as { id: string; code: string }[];
    ids.cash = methods.find((m) => m.code === "CASH")!.id;

    const product = await admin.post("/api/products").send({
      sku: "milk-1l",
      name: "Fresh Milk 1L",
      baseUnitId: unit("btl"),
      trackExpiry: true,
      reorderLevel: 6,
      units: [
        { unitId: unit("btl"), conversionToBase: 1, barcodes: ["8850000000017"], retailPrice: 2500, wholesalePrice: 2300 },
        { unitId: unit("pack"), conversionToBase: 6, barcodes: ["8850000000024"], retailPrice: 14000, wholesalePrice: 13000 },
      ],
      openingStock: { quantity: 20, unitCostKhr: 1800, expiryDate: "2099-01-31" },
    });
    expect(product.status, JSON.stringify(product.body)).toBe(201);
    ids.product = product.body.data.id;
    ids.bottle = product.body.data.units.find((u: { conversionToBase: number }) => u.conversionToBase === 1).id;
    ids.pack = product.body.data.units.find((u: { conversionToBase: number }) => u.conversionToBase === 6).id;

    ids.supplier = (await admin.post("/api/suppliers").send({ name: "Dairy Co" })).body.data.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const stockOf = async () => (await admin.get(`/api/products/${ids.product}`)).body.data.stockOnHand as number;

  it("normalizes the SKU, finds units by barcode and posts opening stock to the ledger", async () => {
    const product = (await admin.get(`/api/products/${ids.product}`)).body.data;
    expect(product).toMatchObject({ sku: "MILK-1L", stockOnHand: 20 });

    const lookup = await cashier.get("/api/products/lookup/8850000000024");
    expect(lookup.status).toBe(200);
    expect(lookup.body.data.productUnitId).toBe(ids.pack);

    const movements = (await admin.get(`/api/inventory/movements?productId=${ids.product}`)).body.data;
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({ quantity: 20, balanceAfter: 20 });
  });

  let saleId = "";
  let saleItemId = "";
  const clientTransactionId = randomUUID();
  const saleBody = () => ({
    clientTransactionId,
    items: [
      { productUnitId: ids.bottle, quantity: 2 },
      { productUnitId: ids.pack, quantity: 1 },
    ],
    payments: [{ paymentMethodId: ids.cash, amount: 10, currencyCode: "USD" }],
  });

  it("prices a sale on the server, takes USD and gives change in riel", async () => {
    const response = await cashier.post("/api/sales").send(saleBody());
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    const sale = response.body.data;
    // 2 × 2,500 + 1 pack 14,000 = 19,000 ៛. $10 × 4,100 = 41,000 ៛ → 22,000 ៛ change.
    expect(sale).toMatchObject({ total: 19000, paidKhr: 19000, changeKhr: 22000, balanceKhr: 0, paymentStatus: "PAID", status: "COMPLETED" });
    expect(sale.saleNo).toMatch(/^SAL-\d{8}-0001$/);
    saleId = sale.id;
    saleItemId = sale.items.find((i: { productUnitId: string }) => i.productUnitId === ids.bottle).id;
    expect(await stockOf()).toBe(12);
  });

  it("does not record a retried sale twice", async () => {
    const retry = await cashier.post("/api/sales").send(saleBody());
    expect(retry.body.data.id).toBe(saleId);
    expect(await stockOf()).toBe(12);
  });

  it("refuses to sell more than is in stock", async () => {
    const response = await cashier.post("/api/sales").send({ items: [{ productUnitId: ids.pack, quantity: 5 }], payments: [{ paymentMethodId: ids.cash, amount: 70000, currencyCode: "KHR" }] });
    expect(response.body.error?.code).toBe("INSUFFICIENT_STOCK");
    expect(await stockOf()).toBe(12);
  });

  it("returns an item to stock and refunds it", async () => {
    const response = await admin.post(`/api/sales/${saleId}/returns`).send({ items: [{ saleItemId, quantity: 1, condition: "SELLABLE" }] });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    expect(response.body.data).toMatchObject({ refundedKhr: 2500 });
    expect(await stockOf()).toBe(13);
  });

  it("voids a sale, putting its stock back", async () => {
    const sale = await cashier.post("/api/sales").send({ items: [{ productUnitId: ids.pack, quantity: 1 }], payments: [{ paymentMethodId: ids.cash, amount: 14000, currencyCode: "KHR" }] });
    expect(sale.status).toBe(201);
    expect(await stockOf()).toBe(7);
    // Sales with returns cannot be voided; the cashier role cannot void at all.
    expect((await admin.post(`/api/sales/${saleId}/void`).send({ reason: "Test void" })).body.error.code).toBe("INVALID_STATUS");
    expect((await cashier.post(`/api/sales/${sale.body.data.id}/void`).send({ reason: "Test void" })).status).toBe(403);

    const response = await admin.post(`/api/sales/${sale.body.data.id}/void`).send({ reason: "Test void" });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    expect(response.body.data.status).toBe("VOIDED");
    expect(await stockOf()).toBe(13);
  });

  it("receives a USD purchase into a dated batch at landed KHR cost", async () => {
    const po = await admin.post("/api/purchases").send({ supplierId: ids.supplier, currencyCode: "USD", exchangeRate: 4000, items: [{ productUnitId: ids.pack, quantity: 2, unitCost: 3 }] });
    expect(po.status, JSON.stringify(po.body)).toBe(201);
    const purchaseItemId = po.body.data.items[0].id;
    const missingExpiry = await admin.post(`/api/purchases/${po.body.data.id}/receive-all`).send({});
    expect(missingExpiry.body.error.code).toBe("EXPIRY_REQUIRED");
    const received = await admin.post(`/api/purchases/${po.body.data.id}/receive`).send({ items: [{ purchaseItemId, quantity: 2, batchNo: "L-01", expiryDate: "2098-06-30" }] });
    expect(received.status, JSON.stringify(received.body)).toBeLessThan(300);
    expect(await stockOf()).toBe(25);

    const batches = (await admin.get(`/api/inventory/batches?productId=${ids.product}&view=all`)).body.data as { quantityRemaining: number; unitCostKhr: number }[];
    // $3 per pack of 6 at 4,000 ៛ = 2,000 ៛ per bottle.
    expect(batches.some((b) => b.quantityRemaining === 12 && b.unitCostKhr === 2000)).toBe(true);
  });

  it("applies an offline sale once, even when it oversells", async () => {
    const operation = { clientOperationId: randomUUID(), payload: { items: [{ productUnitId: ids.pack, quantity: 6 }], payments: [{ paymentMethodId: ids.cash, amount: 84000, currencyCode: "KHR" }] } };
    const body = { deviceUuid: randomUUID(), deviceName: "Till 2", operations: [operation] };
    const first = await cashier.post("/api/sync/sales").send(body);
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    expect(first.body.data[0].status).toBe("APPLIED");
    expect(await stockOf()).toBe(-11);

    const again = await cashier.post("/api/sync/sales").send(body);
    expect(again.body.data[0].saleId).toBe(first.body.data[0].saleId);
    expect(await stockOf()).toBe(-11);
  });

  it("keeps cashiers out of admin areas", async () => {
    expect((await cashier.get("/api/users")).status).toBe(403);
    expect((await cashier.get("/api/finance/accounts")).status).toBe(403);
  });
});
