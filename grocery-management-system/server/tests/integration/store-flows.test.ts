/**
 * End-to-end business flows against a real PostgreSQL database.
 *
 * Runs only when TEST_DATABASE_URL is set (the database is wiped), e.g.:
 *   TEST_DATABASE_URL=postgresql://grocery:grocery@localhost:5432/grocery_test npm run test:integration -w server
 */
import { DEFAULT_ROLES } from "@grocery/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../../src/app.js";
import { prisma } from "../../src/config/database.js";
import { hashPassword } from "../../src/lib/auth.js";

const enabled = !!process.env.TEST_DATABASE_URL;

describe.skipIf(!enabled)("store flows (integration)", () => {
  const admin = request.agent(app);
  const cashier = request.agent(app);
  let milkId = "";
  let breadId = "";
  let supplierId = "";

  beforeAll(async () => {
    const tables = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
    await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);

    const roles: Record<string, string> = {};
    for (const [name, role] of Object.entries(DEFAULT_ROLES)) {
      roles[name] = (await prisma.role.create({ data: { name, description: role.description, permissions: role.permissions } })).id;
    }
    const passwordHash = await hashPassword("Password123!");
    await prisma.user.create({ data: { email: "admin@test.local", firstName: "Ada", lastName: "Admin", roleId: roles.Admin!, passwordHash } });
    await prisma.user.create({ data: { email: "cash@test.local", firstName: "Cal", lastName: "Cashier", roleId: roles.Cashier!, passwordHash } });

    const each = await prisma.unit.create({ data: { name: "Each", shortName: "ea" } });
    const kg = await prisma.unit.create({ data: { name: "Kilogram", shortName: "kg", allowsDecimal: true } });
    const dairy = await prisma.category.create({ data: { name: "Dairy" } });
    supplierId = (await prisma.supplier.create({ data: { name: "Dairy Co" } })).id;

    expect((await admin.post("/api/auth/login").send({ email: "admin@test.local", password: "Password123!" })).status).toBe(200);
    expect((await cashier.post("/api/auth/login").send({ email: "cash@test.local", password: "Password123!" })).status).toBe(200);

    const milk = await admin.post("/api/products").send({ sku: "milk-1", name: "Milk", costPrice: 1.5, salePrice: 2.5, taxRate: 0.1, reorderLevel: 5, categoryId: dairy.id, unitId: each.id, openingStock: 10 });
    expect(milk.status).toBe(201);
    milkId = milk.body.data.id;
    const bread = await admin.post("/api/products").send({ sku: "CHEESE-KG", name: "Cheese", costPrice: 8, salePrice: 12, categoryId: dairy.id, unitId: kg.id, openingStock: 2.5 });
    breadId = bread.body.data.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const stockOf = async (id: string) => (await admin.get(`/api/products/${id}`)).body.data.stockQuantity as number;

  it("records opening stock through the ledger and normalizes SKUs", async () => {
    const product = (await admin.get(`/api/products/${milkId}`)).body.data;
    expect(product.sku).toBe("MILK-1");
    expect(product.stockQuantity).toBe(10);
    const movements = (await admin.get(`/api/inventory/movements?productId=${milkId}`)).body.data;
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({ type: "ADJUSTMENT", quantity: 10, balanceAfter: 10 });
  });

  it("prices a sale on the server, splits the order discount, and reduces stock", async () => {
    const response = await cashier.post("/api/sales").send({
      paymentMethod: "CASH",
      amountPaid: 20,
      discount: 1,
      items: [
        { productId: milkId, quantity: 2 },
        { productId: breadId, quantity: 0.5 },
      ],
    });
    expect(response.status).toBe(201);
    const sale = response.body.data;
    // Milk 2×2.50=5.00, cheese 0.5×12=6.00 → subtotal 11.00. $1 discount split 5:6 → 0.45 / 0.55.
    // Tax: milk (5.00−0.45)×10% = 0.46 (rounded); cheese untaxed.
    expect(sale).toMatchObject({ subtotal: 11, discount: 1, tax: 0.46, total: 10.46, changeDue: 9.54 });
    expect(sale.reference).toMatch(/^SAL-\d{8}-0001$/);
    expect(sale.cashier.name).toBe("Cal Cashier");
    expect(await stockOf(milkId)).toBe(8);
    expect(await stockOf(breadId)).toBe(2);
  });

  it("refuses to oversell, underpay, or sell fractions of whole units", async () => {
    const oversell = await cashier.post("/api/sales").send({ paymentMethod: "CARD", amountPaid: 100, items: [{ productId: milkId, quantity: 9 }] });
    expect(oversell.status).toBe(409);
    expect(oversell.body.error.code).toBe("INSUFFICIENT_STOCK");

    const underpay = await cashier.post("/api/sales").send({ paymentMethod: "CASH", amountPaid: 1, items: [{ productId: milkId, quantity: 1 }] });
    expect(underpay.body.error.code).toBe("INSUFFICIENT_PAYMENT");

    const fraction = await cashier.post("/api/sales").send({ paymentMethod: "CASH", amountPaid: 10, items: [{ productId: milkId, quantity: 1.5 }] });
    expect(fraction.body.error.code).toBe("WHOLE_UNITS_ONLY");

    expect(await stockOf(milkId)).toBe(8);
  });

  it("enforces role permissions", async () => {
    expect((await cashier.get("/api/users")).status).toBe(403);
    expect((await cashier.post("/api/sales/x/refund").send({ reason: "x" })).status).toBe(403);
    expect((await cashier.get("/api/reports/sales")).status).toBe(403);
    expect((await cashier.get("/api/products")).status).toBe(200);
  });

  it("refunds a sale once, returning stock and booking the money out", async () => {
    const sale = (await admin.get("/api/sales")).body.data[0];
    const first = await admin.post(`/api/sales/${sale.id}/refund`).send({ reason: "Damaged" });
    expect(first.status).toBe(200);
    expect(first.body.data.status).toBe("REFUNDED");
    expect(await stockOf(milkId)).toBe(10);

    const second = await admin.post(`/api/sales/${sale.id}/refund`).send({ reason: "Again" });
    expect(second.status).toBe(409);

    const summary = (await admin.get("/api/finance/summary")).body.data;
    expect(summary.income).toBe(10.46);
    expect(summary.expense).toBe(10.46);
  });

  it("runs a purchase order from draft to received", async () => {
    const created = await admin.post("/api/purchases").send({ supplierId, items: [{ productId: milkId, quantity: 24, unitCost: 1.25 }], tax: 2 });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ status: "DRAFT", subtotal: 30, total: 32 });
    const id = created.body.data.id;

    expect((await admin.post(`/api/purchases/${id}/order`)).body.data.status).toBe("ORDERED");
    const received = await admin.post(`/api/purchases/${id}/receive`).send({ updateCostPrices: true });
    expect(received.body.data.status).toBe("RECEIVED");

    const milk = (await admin.get(`/api/products/${milkId}`)).body.data;
    expect(milk.stockQuantity).toBe(34);
    expect(milk.costPrice).toBe(1.25);

    expect((await admin.post(`/api/purchases/${id}/cancel`)).status).toBe(409);
  });

  it("keeps expenses and the finance ledger in sync", async () => {
    const created = await admin.post("/api/expenses").send({ description: "Bulbs", category: "Maintenance", amount: 12.5 });
    expect(created.status).toBe(201);
    await admin.patch(`/api/expenses/${created.body.data.id}`).send({ amount: 15 });
    let tx = (await admin.get("/api/finance/transactions?search=Bulbs")).body.data;
    expect(tx).toHaveLength(1);
    expect(tx[0].amount).toBe(15);

    await admin.delete(`/api/expenses/${created.body.data.id}`);
    tx = (await admin.get("/api/finance/transactions?search=Bulbs")).body.data;
    expect(tx).toHaveLength(0);
  });

  it("reports revenue excluding tax and refunded sales", async () => {
    await cashier.post("/api/sales").send({ paymentMethod: "CARD", amountPaid: 5.5, items: [{ productId: milkId, quantity: 2 }] });
    const report = (await admin.get("/api/reports/sales")).body.data;
    expect(report.totals).toMatchObject({ revenue: 5, orders: 1, cost: 2.5, grossProfit: 2.5, tax: 0.5, refunds: 10.46 });
    expect(report.topProducts[0]).toMatchObject({ name: "Milk", quantity: 2 });
  });

  it("blocks admins from locking themselves out", async () => {
    const me = (await admin.get("/api/auth/me")).body.data;
    const response = await admin.patch(`/api/users/${me.id}`).send({ isActive: false });
    expect(response.body.error.code).toBe("SELF_LOCKOUT");
  });
});
