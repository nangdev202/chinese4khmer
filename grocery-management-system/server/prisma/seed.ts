/**
 * Base seed (idempotent): roles, units, categories, store settings, and a first admin account
 * when no users exist yet.
 *
 * `--demo` also loads a realistic sample store: products, suppliers, customers, staff, and
 * ~60 days of purchases, sales, and expenses — created through the same rules as the app
 * (stock ledger, finance ledger). Demo data is only added to an empty catalog.
 */
import { Prisma, PrismaClient, type PaymentMethod } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_ROLES, DEFAULT_STORE_SETTINGS } from "@grocery/shared";

const prisma = new PrismaClient();
const D = (value: Prisma.Decimal.Value) => new Prisma.Decimal(value);
const withDemo = process.argv.includes("--demo");

const ADMIN_EMAIL = (process.env.SEED_ADMIN_EMAIL ?? "admin@grocery.local").toLowerCase();
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe123!";
const DEMO_PASSWORD = "Password123!";

async function seedBase() {
  for (const [name, role] of Object.entries(DEFAULT_ROLES)) {
    await prisma.role.upsert({
      where: { name },
      update: { description: role.description, permissions: role.permissions },
      create: { name, description: role.description, permissions: role.permissions },
    });
  }

  for (const unit of [
    { name: "Each", shortName: "ea", allowsDecimal: false },
    { name: "Pack", shortName: "pk", allowsDecimal: false },
    { name: "Bottle", shortName: "btl", allowsDecimal: false },
    { name: "Kilogram", shortName: "kg", allowsDecimal: true },
    { name: "Gram", shortName: "g", allowsDecimal: true },
    { name: "Liter", shortName: "L", allowsDecimal: true },
  ]) {
    await prisma.unit.upsert({ where: { shortName: unit.shortName }, update: {}, create: unit });
  }

  for (const [name, description] of [
    ["Produce", "Fresh fruit and vegetables"],
    ["Dairy", "Milk, cheese, eggs, and yogurt"],
    ["Bakery", "Bread and baked goods"],
    ["Pantry", "Dry and canned goods"],
    ["Beverages", "Drinks and juices"],
    ["Frozen", "Frozen foods"],
    ["Household", "Cleaning and home essentials"],
  ] as const) {
    await prisma.category.upsert({ where: { name }, update: {}, create: { name, description } });
  }

  await prisma.setting.upsert({ where: { key: "store" }, update: {}, create: { key: "store", value: DEFAULT_STORE_SETTINGS } });

  if ((await prisma.user.count()) === 0) {
    const admin = await prisma.role.findUniqueOrThrow({ where: { name: "Admin" } });
    await prisma.user.create({
      data: { email: ADMIN_EMAIL, firstName: "Store", lastName: "Admin", roleId: admin.id, passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10) },
    });
    console.info(`\nCreated admin account\n  email:    ${ADMIN_EMAIL}\n  password: ${ADMIN_PASSWORD}\nChange this password after your first sign-in.\n`);
  }
}

// ─── Demo data ───────────────────────────────────────────────────────────────

// [name, category, unit, cost, price, taxRate, reorderLevel]
const CATALOG: [string, string, string, number, number, number, number][] = [
  ["Bananas", "Produce", "kg", 0.55, 1.19, 0, 15],
  ["Gala apples", "Produce", "kg", 1.4, 2.99, 0, 10],
  ["Hass avocados", "Produce", "ea", 0.7, 1.49, 0, 20],
  ["Roma tomatoes", "Produce", "kg", 1.2, 2.49, 0, 8],
  ["Baby spinach 150g", "Produce", "pk", 1.1, 2.79, 0, 12],
  ["Yellow onions", "Produce", "kg", 0.6, 1.29, 0, 10],
  ["Carrots 1kg bag", "Produce", "pk", 0.65, 1.49, 0, 12],
  ["Lemons", "Produce", "ea", 0.25, 0.59, 0, 30],
  ["Whole milk 1 gal", "Dairy", "btl", 2.4, 3.89, 0, 18],
  ["Large eggs, dozen", "Dairy", "pk", 2.1, 3.49, 0, 20],
  ["Greek yogurt 500g", "Dairy", "ea", 2.2, 4.29, 0, 10],
  ["Cheddar block 200g", "Dairy", "ea", 2.6, 4.99, 0, 8],
  ["Salted butter 250g", "Dairy", "ea", 2.3, 3.99, 0, 10],
  ["Sourdough loaf", "Bakery", "ea", 2.2, 5.49, 0, 6],
  ["Whole wheat bread", "Bakery", "ea", 1.5, 3.29, 0, 10],
  ["Butter croissant", "Bakery", "ea", 0.6, 1.79, 0, 12],
  ["Bagels 6-pack", "Bakery", "pk", 1.9, 3.99, 0, 6],
  ["Spaghetti 500g", "Pantry", "pk", 0.8, 1.79, 0, 20],
  ["Basmati rice 2kg", "Pantry", "pk", 3.4, 6.49, 0, 10],
  ["Extra virgin olive oil 1L", "Pantry", "btl", 6.5, 11.99, 0, 6],
  ["Canned chickpeas", "Pantry", "ea", 0.55, 1.29, 0, 24],
  ["Peanut butter 450g", "Pantry", "ea", 2.1, 3.99, 0, 10],
  ["Rolled oats 1kg", "Pantry", "pk", 1.6, 3.49, 0, 10],
  ["Tomato sauce 680g", "Pantry", "ea", 1.2, 2.49, 0, 15],
  ["Spring water 1.5L", "Beverages", "btl", 0.35, 0.99, 0.07, 36],
  ["Orange juice 1.75L", "Beverages", "btl", 2.6, 4.49, 0.07, 10],
  ["Cola 2L", "Beverages", "btl", 1.1, 2.29, 0.07, 18],
  ["Ground coffee 340g", "Beverages", "pk", 4.8, 8.99, 0.07, 8],
  ["Green tea 20 bags", "Beverages", "pk", 1.7, 3.49, 0.07, 8],
  ["Frozen peas 1kg", "Frozen", "pk", 1.3, 2.79, 0, 10],
  ["Vanilla ice cream 1.5L", "Frozen", "ea", 2.9, 5.99, 0, 6],
  ["Margherita pizza", "Frozen", "ea", 2.5, 5.49, 0, 8],
  ["Dish soap 750ml", "Household", "btl", 1.6, 3.49, 0.07, 8],
  ["Paper towels 6 roll", "Household", "pk", 4.2, 7.99, 0.07, 6],
  ["Laundry detergent 2L", "Household", "btl", 6.1, 11.49, 0.07, 4],
  ["Trash bags 30ct", "Household", "pk", 3.3, 6.49, 0.07, 6],
];

const SUPPLIERS = [
  { name: "Valley Fresh Farms", contactName: "Maria Lopez", email: "orders@valleyfresh.example", phone: "555-0110", categories: ["Produce"] },
  { name: "Northside Dairy Co.", contactName: "Tom Becker", email: "sales@northsidedairy.example", phone: "555-0142", categories: ["Dairy"] },
  { name: "Golden Crust Bakery", contactName: "Aisha Khan", email: "hello@goldencrust.example", phone: "555-0177", categories: ["Bakery"] },
  { name: "Metro Wholesale", contactName: "Daniel Park", email: "accounts@metrowholesale.example", phone: "555-0199", categories: ["Pantry", "Beverages", "Frozen", "Household"] },
];

const CUSTOMERS = [
  ["Olivia", "Rhye"], ["Phoenix", "Baker"], ["Lana", "Steiner"], ["Demi", "Wilkinson"], ["Candice", "Wu"],
  ["Natali", "Craig"], ["Drew", "Cano"], ["Orlando", "Diggs"], ["Andi", "Lane"], ["Kate", "Morrison"],
  ["Koray", "Okumus"], ["Ava", "Wright"],
];

// Deterministic pseudo-random numbers so the demo looks the same on every machine.
let seedState = 42;
const random = () => ((seedState = (seedState * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)]!;
const roundMoney = (value: Prisma.Decimal) => value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

async function stockChange(
  tx: Prisma.TransactionClient,
  productId: string,
  quantity: Prisma.Decimal,
  type: "PURCHASE" | "SALE" | "ADJUSTMENT" | "DAMAGE",
  extra: { referenceType?: string; referenceId?: string; note?: string; userId?: string; createdAt: Date },
) {
  const product = await tx.product.update({ where: { id: productId }, data: { stockQuantity: { increment: quantity } } });
  await tx.inventoryMovement.create({ data: { productId, quantity, type, balanceAfter: product.stockQuantity, ...extra } });
}

async function seedDemo() {
  if ((await prisma.product.count()) > 0) {
    console.info("Demo data skipped: the catalog already has products.");
    return;
  }

  const roles = Object.fromEntries((await prisma.role.findMany()).map((r) => [r.name, r.id]));
  const staffHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const manager = await prisma.user.upsert({
    where: { email: "manager@grocery.local" },
    update: {},
    create: { email: "manager@grocery.local", firstName: "Jamie", lastName: "Davis", roleId: roles.Manager!, passwordHash: staffHash },
  });
  const cashiers = await Promise.all(
    [["Sam", "Rivera", "sam"], ["Priya", "Nair", "priya"]].map(([firstName, lastName, handle]) =>
      prisma.user.upsert({
        where: { email: `${handle}@grocery.local` },
        update: {},
        create: { email: `${handle}@grocery.local`, firstName: firstName!, lastName: lastName!, roleId: roles.Cashier!, passwordHash: staffHash },
      }),
    ),
  );

  const categories = Object.fromEntries((await prisma.category.findMany()).map((c) => [c.name, c.id]));
  const units = Object.fromEntries((await prisma.unit.findMany()).map((u) => [u.shortName, u]));

  const products: Prisma.ProductGetPayload<{ include: { unit: true; category: true } }>[] = [];
  for (const [index, [name, category, unit, cost, price, taxRate, reorderLevel]] of CATALOG.entries()) {
    products.push(
      await prisma.product.create({
        data: {
          sku: `${category.slice(0, 3).toUpperCase()}-${String(index + 1).padStart(4, "0")}`,
          barcode: `20000${String(index + 1).padStart(7, "0")}`,
          name,
          costPrice: cost,
          salePrice: price,
          taxRate,
          reorderLevel,
          categoryId: categories[category]!,
          unitId: units[unit]!.id,
        },
        include: { unit: true, category: true },
      }),
    );
  }

  const suppliers = await Promise.all(
    SUPPLIERS.map(({ categories: _c, ...data }) => prisma.supplier.create({ data: { ...data, address: "Industrial Park, Unit " + Math.ceil(random() * 40) } })),
  );
  const customers = await Promise.all(
    CUSTOMERS.map(([firstName, lastName], i) =>
      prisma.customer.create({
        data: { firstName: firstName!, lastName: lastName!, email: `${firstName!.toLowerCase()}.${lastName!.toLowerCase()}@example.com`, phone: `555-02${String(i).padStart(2, "0")}` },
      }),
    ),
  );

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const DAYS = 60;
  const dayAt = (daysAgo: number, hour: number, minute = 0) => {
    const d = new Date(today);
    d.setDate(d.getDate() - daysAgo);
    d.setHours(hour, minute, 0, 0);
    return d;
  };
  const counters = new Map<string, number>();
  const reference = async (tx: Prisma.TransactionClient, prefix: string, date: Date) => {
    const day = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
    const key = `${prefix}-${day}`;
    const value = (counters.get(key) ?? 0) + 1;
    counters.set(key, value);
    await tx.sequence.upsert({ where: { key }, create: { key, value }, update: { value } });
    return `${key}-${String(value).padStart(4, "0")}`;
  };

  // Restock from each supplier every ~10 days, then sell through the day.
  for (let daysAgo = DAYS; daysAgo >= 0; daysAgo--) {
    await prisma.$transaction(
      async (tx) => {
        if (daysAgo % 10 === 0 || daysAgo === DAYS) {
          for (const [s, supplier] of suppliers.entries()) {
            const lines = products.filter((p) => SUPPLIERS[s]!.categories.includes(p.category.name));
            const receivedAt = dayAt(daysAgo, 7, 30);
            const items = lines.map((p) => {
              const qty = D(Math.round(Number(p.reorderLevel) * (daysAgo === DAYS ? 5 : 3)));
              return { productId: p.id, quantity: qty, unitCost: p.costPrice, total: roundMoney(qty.mul(p.costPrice)) };
            });
            const subtotal = items.reduce((sum, i) => sum.add(i.total), D(0));
            const purchase = await tx.purchase.create({
              data: {
                reference: await reference(tx, "PO", receivedAt),
                supplierId: supplier.id,
                status: "RECEIVED",
                subtotal,
                total: subtotal,
                createdById: manager.id,
                orderedAt: dayAt(daysAgo + 2, 15),
                receivedAt,
                createdAt: dayAt(daysAgo + 2, 15),
                items: { create: items },
              },
            });
            for (const item of items) {
              await stockChange(tx, item.productId, item.quantity, "PURCHASE", {
                referenceType: "Purchase", referenceId: purchase.id, note: purchase.reference, userId: manager.id, createdAt: receivedAt,
              });
            }
            await tx.financeTransaction.create({
              data: { type: "EXPENSE", description: `Purchase ${purchase.reference}`, amount: subtotal, sourceType: "Purchase", sourceId: purchase.id, occurredAt: receivedAt },
            });
          }
        }

        const weekend = [0, 6].includes(dayAt(daysAgo, 12).getDay());
        const orders = daysAgo === 0 ? 9 : Math.round((weekend ? 22 : 14) + random() * 8);
        for (let n = 0; n < orders; n++) {
          const soldAt = dayAt(daysAgo, 8 + Math.floor((n / orders) * 12), Math.floor(random() * 60));
          if (soldAt > new Date()) continue;
          const basket = new Map<string, (typeof products)[number]>();
          const size = 1 + Math.floor(random() * 6);
          while (basket.size < size) {
            const p = pick(products);
            basket.set(p.id, p);
          }
          const lines = [];
          for (const p of basket.values()) {
            const qty = p.unit.allowsDecimal ? D((0.4 + random() * 1.8).toFixed(3)) : D(1 + Math.floor(random() * 3));
            const fresh = await tx.product.findUniqueOrThrow({ where: { id: p.id }, select: { stockQuantity: true } });
            if (fresh.stockQuantity.lt(qty)) continue;
            const gross = roundMoney(qty.mul(p.salePrice));
            const tax = roundMoney(gross.mul(p.taxRate));
            lines.push({ productId: p.id, name: p.name, quantity: qty, unitPrice: p.salePrice, unitCost: p.costPrice, discount: D(0), tax, total: gross.add(tax), gross });
          }
          if (lines.length === 0) continue;
          const subtotal = lines.reduce((sum, l) => sum.add(l.gross), D(0));
          const tax = lines.reduce((sum, l) => sum.add(l.tax), D(0));
          const total = subtotal.add(tax);
          const paymentMethod: PaymentMethod = pick(["CASH", "CARD", "CARD", "CARD", "MOBILE"] as const);
          const amountPaid = paymentMethod === "CASH" ? D(Math.ceil(total.toNumber() / 5) * 5) : total;
          const sale = await tx.sale.create({
            data: {
              reference: await reference(tx, "SAL", soldAt),
              customerId: random() < 0.35 ? pick(customers).id : null,
              cashierId: pick(cashiers).id,
              paymentMethod,
              subtotal,
              tax,
              total,
              amountPaid,
              changeDue: amountPaid.sub(total),
              soldAt,
              createdAt: soldAt,
              items: { create: lines.map(({ gross: _g, ...line }) => line) },
            },
          });
          for (const line of lines) {
            await stockChange(tx, line.productId, line.quantity.negated(), "SALE", {
              referenceType: "Sale", referenceId: sale.id, note: sale.reference, userId: sale.cashierId!, createdAt: soldAt,
            });
          }
          await tx.financeTransaction.create({
            data: { type: "INCOME", description: `Sale ${sale.reference}`, amount: total, sourceType: "Sale", sourceId: sale.id, occurredAt: soldAt },
          });
        }

        if (daysAgo % 30 === 1) {
          for (const [category, description, amount] of [
            ["Rent", "Monthly store rent", 1800],
            ["Utilities", "Electricity and water", 410.55],
            ["Wages", "Part-time staff payroll", 2600],
          ] as const) {
            const spentAt = dayAt(daysAgo, 10);
            const expense = await tx.expense.create({ data: { category, description, amount, spentAt, userId: manager.id, createdAt: spentAt } });
            await tx.financeTransaction.create({
              data: { type: "EXPENSE", description: `${category}: ${description}`, amount, sourceType: "Expense", sourceId: expense.id, occurredAt: spentAt },
            });
          }
        }
      },
      { timeout: 60_000 },
    );
  }

  // Leave a couple of items visibly low so the alerts have something to show.
  await prisma.$transaction(async (tx) => {
    for (const name of ["Sourdough loaf", "Hass avocados"]) {
      const p = await tx.product.findFirstOrThrow({ where: { name } });
      const target = name === "Sourdough loaf" ? D(2) : D(4);
      const diff = target.sub(p.stockQuantity);
      if (!diff.isZero()) {
        await stockChange(tx, p.id, diff, diff.isNegative() ? "DAMAGE" : "ADJUSTMENT", { note: "Stock count", userId: manager.id, createdAt: new Date() });
      }
    }
  });

  console.info(
    `Demo store loaded: ${products.length} products, ${suppliers.length} suppliers, ${customers.length} customers, ${await prisma.sale.count()} sales.\n` +
      `Staff logins (password ${DEMO_PASSWORD}): manager@grocery.local, sam@grocery.local, priya@grocery.local`,
  );
}

async function main() {
  await seedBase();
  if (withDemo) await seedDemo();
  console.info("Seed complete.");
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
