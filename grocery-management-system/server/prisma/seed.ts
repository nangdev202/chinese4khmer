/**
 * Base seed (idempotent): currencies, the store and its default warehouse, units, payment methods,
 * cash accounts, expense categories, permissions, default roles, a USD→KHR rate, and a first admin
 * account when no users exist yet.
 *
 * `--demo` also loads a sample Phnom Penh mini-mart: multi-unit products (can / 6-pack / carton),
 * weighed rice, expiry-tracked dairy, suppliers, customers with credit, staff, and ~30 days of
 * purchases, sales (through the real POS code: FEFO batches, KHR/USD payments, change, credit)
 * and expenses. Demo data is only added to an empty catalog.
 */
import { ALL_PERMISSIONS, DEFAULT_ROLES, DEFAULT_STORE_SETTINGS, PERMISSION_INFO, permissionModule } from "@grocery/shared";
import { Prisma, PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const D = (value: Prisma.Decimal.Value) => new Prisma.Decimal(value);
const withDemo = process.argv.includes("--demo");

const ADMIN_USERNAME = (process.env.SEED_ADMIN_USERNAME ?? "admin").toLowerCase();
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL?.toLowerCase() || null;
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe123!";
const DEMO_PASSWORD = "Password123!";
const DEFAULT_USD_RATE = 4100;

async function seedBase() {
  for (const currency of [
    { currencyCode: "KHR", currencyName: "Cambodian Riel", symbol: "៛", decimalPlaces: 0 },
    { currencyCode: "USD", currencyName: "US Dollar", symbol: "$", decimalPlaces: 2 },
  ]) {
    await prisma.currency.upsert({ where: { currencyCode: currency.currencyCode }, update: {}, create: currency });
  }

  const store = await prisma.store.upsert({ where: { storeCode: "MAIN" }, update: {}, create: { storeCode: "MAIN", storeName: "Grocery Store", baseCurrencyCode: "KHR", timezone: "Asia/Phnom_Penh" } });
  await prisma.warehouse.upsert({
    where: { storeId_warehouseCode: { storeId: store.id, warehouseCode: "MAIN" } },
    update: {},
    create: { storeId: store.id, warehouseCode: "MAIN", warehouseName: "Shop floor", isDefault: true },
  });
  await prisma.storeSetting.upsert({ where: { storeId_settingKey: { storeId: store.id, settingKey: "store" } }, update: {}, create: { storeId: store.id, settingKey: "store", settingValue: DEFAULT_STORE_SETTINGS } });

  for (const [unitName, unitSymbol, allowsDecimal] of [
    ["Piece", "pc", false],
    ["Bottle", "btl", false],
    ["Can", "can", false],
    ["Pack", "pack", false],
    ["Carton", "ctn", false],
    ["Kilogram", "kg", true],
    ["Gram", "g", true],
    ["Liter", "L", true],
    ["Milliliter", "ml", true],
    ["Box", "box", false],
    ["Bag", "bag", false],
  ] as const) {
    await prisma.unit.upsert({ where: { unitSymbol }, update: {}, create: { unitName, unitSymbol, allowsDecimal } });
  }

  for (const [methodCode, methodName, cashAccountType] of [
    ["CASH", "Cash", "CASH"],
    ["BANK_TRANSFER", "Bank Transfer", "BANK"],
    ["QR_PAYMENT", "QR Payment (KHQR)", "DIGITAL_WALLET"],
    ["CARD", "Card", "BANK"],
    ["OTHER", "Other", "CASH"],
  ] as const) {
    await prisma.paymentMethod.upsert({ where: { methodCode }, update: {}, create: { methodCode, methodName, cashAccountType } });
  }

  for (const [accountName, accountType, currencyCode] of [
    ["Cash drawer (KHR)", "CASH", "KHR"],
    ["Cash drawer (USD)", "CASH", "USD"],
    ["Bank account (KHR)", "BANK", "KHR"],
    ["Bank account (USD)", "BANK", "USD"],
    ["KHQR wallet (KHR)", "DIGITAL_WALLET", "KHR"],
    ["KHQR wallet (USD)", "DIGITAL_WALLET", "USD"],
  ] as const) {
    await prisma.cashAccount.upsert({ where: { accountName }, update: {}, create: { accountName, accountType, currencyCode } });
  }

  for (const [categoryName, description] of [
    ["Rent", "Shop or warehouse rent"],
    ["Utilities", "Electricity, water and internet"],
    ["Salary", "Employee salary"],
    ["Transport", "Transportation and delivery"],
    ["Maintenance", "Repair and maintenance"],
    ["Other", "Other operating expenses"],
  ] as const) {
    await prisma.expenseCategory.upsert({ where: { categoryName }, update: {}, create: { categoryName, description } });
  }

  for (const key of ALL_PERMISSIONS) {
    await prisma.permission.upsert({ where: { permissionKey: key }, update: { description: PERMISSION_INFO[key], moduleName: permissionModule(key) }, create: { permissionKey: key, moduleName: permissionModule(key), description: PERMISSION_INFO[key] } });
  }
  const permissions = await prisma.permission.findMany();

  for (const [roleName, role] of Object.entries(DEFAULT_ROLES)) {
    const row = await prisma.role.upsert({
      where: { storeId_roleName: { storeId: store.id, roleName } },
      update: { description: role.description, isSystem: true },
      create: { storeId: store.id, roleName, description: role.description, isSystem: true },
    });
    // Built-in roles gain new permissions on re-seed; nothing an admin granted is removed.
    await prisma.rolePermission.createMany({
      data: role.permissions.map((key) => ({ roleId: row.id, permissionId: permissions.find((p) => p.permissionKey === key)!.id })),
      skipDuplicates: true,
    });
  }

  if ((await prisma.exchangeRate.count()) === 0) {
    await prisma.exchangeRate.create({ data: { fromCurrencyCode: "USD", toCurrencyCode: "KHR", rate: D(DEFAULT_USD_RATE), effectiveAt: new Date(Date.now() - 90 * 86_400_000), source: "Seed default" } });
  }

  if ((await prisma.user.count()) === 0) {
    const admin = await prisma.role.findFirstOrThrow({ where: { storeId: store.id, roleName: "Admin" } });
    await prisma.user.create({
      data: { storeId: store.id, username: ADMIN_USERNAME, email: ADMIN_EMAIL, fullName: "Store Admin", passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10), roles: { create: { roleId: admin.id } } },
    });
    console.info(`\nCreated admin account\n  username: ${ADMIN_USERNAME}\n  password: ${ADMIN_PASSWORD}\nChange this password after your first sign-in.\n`);
  }
  return store;
}

// ─── Demo store ──────────────────────────────────────────────────────────────

type DemoProduct = {
  sku: string;
  name: string;
  category: string;
  brand?: string;
  base: string;
  /** Extra units: [symbol, conversion, retail, wholesale] */
  units?: [string, number, number, number?][];
  retail: number;
  wholesale?: number;
  currency?: "KHR" | "USD";
  cost: number;
  reorder: number;
  tax?: number;
  expiryDays?: number;
  barcode?: string;
  popularity: number;
};

const PRODUCTS: DemoProduct[] = [
  { sku: "BEV-COKE-330", name: "Coca-Cola 330ml", category: "Beverages", brand: "Coca-Cola", base: "can", units: [["pack", 6, 14000, 13200], ["ctn", 24, 54000, 51000]], retail: 2500, wholesale: 2200, cost: 1950, reorder: 48, barcode: "8850999320013", popularity: 10 },
  { sku: "BEV-ANGKOR-330", name: "Angkor Beer 330ml", category: "Beverages", brand: "Angkor", base: "can", units: [["ctn", 24, 56000, 53000]], retail: 2500, wholesale: 2300, cost: 2050, reorder: 48, tax: 0.1, barcode: "8847100110018", popularity: 9 },
  { sku: "BEV-VITAL-500", name: "Vital Water 500ml", category: "Beverages", brand: "Vital", base: "btl", units: [["pack", 24, 18000, 16800]], retail: 1000, wholesale: 750, cost: 600, reorder: 72, barcode: "8847100220014", popularity: 10 },
  { sku: "BEV-REDBULL", name: "Red Bull (Thai) 250ml", category: "Beverages", base: "can", units: [["pack", 10, 18000, 17000]], retail: 2000, wholesale: 1800, cost: 1550, reorder: 40, popularity: 7 },
  { sku: "BEV-ICECOFFEE", name: "Iced Coffee Bottle 230ml", category: "Beverages", base: "btl", retail: 3000, cost: 2100, reorder: 24, expiryDays: 60, popularity: 6 },
  { sku: "RIC-JASMINE", name: "Jasmine Rice (Phka Rumduol)", category: "Rice & Noodles", base: "kg", units: [["bag", 25, 100000, 95000]], retail: 4200, wholesale: 3900, cost: 3300, reorder: 50, popularity: 9 },
  { sku: "NOO-MAMA-PORK", name: "Mama Instant Noodles Pork", category: "Rice & Noodles", brand: "Mama", base: "pack", units: [["box", 30, 21000, 19500]], retail: 800, wholesale: 680, cost: 560, reorder: 60, barcode: "8850987101021", popularity: 9 },
  { sku: "NOO-RICE-VERMI", name: "Rice Vermicelli 400g", category: "Rice & Noodles", base: "pack", retail: 3500, cost: 2600, reorder: 15, popularity: 4 },
  { sku: "SNK-OISHI", name: "Oishi Prawn Crackers 60g", category: "Snacks", brand: "Oishi", base: "pack", units: [["box", 20, 28000]], retail: 1500, cost: 1050, reorder: 30, popularity: 6 },
  { sku: "SNK-LAYS", name: "Potato Chips Original 75g", category: "Snacks", base: "pack", retail: 4000, cost: 2900, reorder: 20, popularity: 5 },
  { sku: "SNK-COOKIES", name: "Butter Cookies Tin 454g", category: "Snacks", base: "box", retail: 6.5, currency: "USD", cost: 19500, reorder: 6, popularity: 2 },
  { sku: "DAI-MILK-1L", name: "Fresh Milk 1L", category: "Dairy & Eggs", brand: "Dutch Mill", base: "btl", retail: 7500, cost: 5800, reorder: 12, expiryDays: 12, popularity: 6 },
  { sku: "DAI-YOGURT", name: "Drinking Yogurt 180ml", category: "Dairy & Eggs", brand: "Dutch Mill", base: "btl", units: [["pack", 4, 6000]], retail: 1600, cost: 1150, reorder: 24, expiryDays: 20, popularity: 6 },
  { sku: "DAI-EGGS-10", name: "Chicken Eggs (10)", category: "Dairy & Eggs", base: "pack", retail: 6500, cost: 5000, reorder: 12, expiryDays: 18, popularity: 7 },
  { sku: "DAI-CONDENSED", name: "Sweetened Condensed Milk 380g", category: "Dairy & Eggs", base: "can", units: [["ctn", 48, 120000]], retail: 2800, cost: 2150, reorder: 24, popularity: 5 },
  { sku: "COO-FISHSAUCE", name: "Fish Sauce 700ml", category: "Cooking Essentials", base: "btl", units: [["ctn", 12, 54000, 51000]], retail: 5000, wholesale: 4500, cost: 3800, reorder: 12, popularity: 6 },
  { sku: "COO-SOY", name: "Soy Sauce 700ml", category: "Cooking Essentials", base: "btl", retail: 4500, cost: 3300, reorder: 10, popularity: 4 },
  { sku: "COO-OIL-1L", name: "Vegetable Oil 1L", category: "Cooking Essentials", base: "btl", units: [["ctn", 12, 92000, 88000]], retail: 8000, wholesale: 7400, cost: 6600, reorder: 12, popularity: 6 },
  { sku: "COO-OLIVE", name: "Extra Virgin Olive Oil 1L (imported)", category: "Cooking Essentials", base: "btl", retail: 9.5, currency: "USD", cost: 30000, reorder: 4, popularity: 1 },
  { sku: "COO-SUGAR", name: "White Sugar", category: "Cooking Essentials", base: "kg", retail: 3800, wholesale: 3500, cost: 3000, reorder: 20, popularity: 5 },
  { sku: "COO-SALT", name: "Iodized Salt 500g", category: "Cooking Essentials", base: "pack", retail: 1000, cost: 650, reorder: 15, popularity: 3 },
  { sku: "COO-MSG", name: "Seasoning Powder 400g", category: "Cooking Essentials", base: "pack", retail: 5500, cost: 4200, reorder: 10, popularity: 4 },
  { sku: "PRO-MORNINGGLORY", name: "Morning Glory (bunch)", category: "Fresh Produce", base: "pc", retail: 1000, cost: 600, reorder: 10, expiryDays: 3, popularity: 5 },
  { sku: "PRO-BANANA", name: "Bananas", category: "Fresh Produce", base: "kg", retail: 4000, cost: 2800, reorder: 8, expiryDays: 6, popularity: 5 },
  { sku: "PRO-LIME", name: "Limes", category: "Fresh Produce", base: "kg", retail: 6000, cost: 4200, reorder: 4, expiryDays: 10, popularity: 4 },
  { sku: "BAK-BREAD", name: "Sandwich Bread", category: "Bakery", base: "pc", retail: 5000, cost: 3600, reorder: 8, expiryDays: 5, popularity: 5 },
  { sku: "FRZ-ICECREAM", name: "Ice Cream Tub 1L", category: "Frozen", base: "box", retail: 12000, cost: 8800, reorder: 6, expiryDays: 120, popularity: 2 },
  { sku: "HOU-DETERGENT", name: "Laundry Detergent 900g", category: "Household", base: "pack", retail: 9000, cost: 6800, reorder: 8, tax: 0.1, popularity: 3 },
  { sku: "HOU-DISH", name: "Dishwashing Liquid 500ml", category: "Household", base: "btl", retail: 4500, cost: 3200, reorder: 8, tax: 0.1, popularity: 3 },
  { sku: "HOU-TISSUE", name: "Tissue Roll 10-pack", category: "Household", base: "pack", retail: 11000, cost: 8200, reorder: 6, tax: 0.1, popularity: 3 },
  { sku: "PER-SHAMPOO", name: "Shampoo 340ml", category: "Personal Care", base: "btl", retail: 3.75, currency: "USD", cost: 11500, reorder: 6, tax: 0.1, popularity: 2 },
  { sku: "PER-TOOTHPASTE", name: "Toothpaste 160g", category: "Personal Care", base: "pc", retail: 6000, cost: 4400, reorder: 8, tax: 0.1, popularity: 3 },
  { sku: "PER-SOAP", name: "Bath Soap Bar", category: "Personal Care", base: "pc", units: [["box", 12, 30000]], retail: 2700, cost: 1900, reorder: 12, tax: 0.1, popularity: 3 },
];

let seed = 42;
const random = () => {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
  return seed / 2_147_483_648;
};
const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)]!;
const daysAgo = (days: number, hour = 9, minute = 0) => {
  const date = new Date();
  date.setUTCHours(hour - 7, minute, 0, 0); // Phnom Penh is UTC+7
  date.setUTCDate(date.getUTCDate() - days);
  return date;
};
const dayOnly = (date: Date) => new Date(date.toISOString().slice(0, 10));

async function seedDemo(storeId: bigint) {
  if ((await prisma.product.count()) > 0) {
    console.info("Demo data skipped: the catalog already has products.");
    return;
  }
  // The real posting code, so stock, batches, costs and cash all reconcile exactly.
  const { addStock } = await import("../src/lib/stock.js");
  const { createSale, quoteSale } = await import("../src/modules/sales/sales.service.js");
  const { nextDocumentNo, recordCash, toKhr, invalidateStoreContext } = await import("../src/lib/db.js");
  invalidateStoreContext();

  const warehouse = await prisma.warehouse.findFirstOrThrow({ where: { storeId, isDefault: true } });
  const units = Object.fromEntries((await prisma.unit.findMany()).map((u) => [u.unitSymbol, u]));
  const methods = Object.fromEntries((await prisma.paymentMethod.findMany()).map((m) => [m.methodCode, m]));
  const accounts = Object.fromEntries((await prisma.cashAccount.findMany()).map((a) => [a.accountName, a]));
  const roles = Object.fromEntries((await prisma.role.findMany()).map((r) => [r.roleName, r]));
  const admin = await prisma.user.findFirstOrThrow({ orderBy: { id: "asc" } });

  // Staff
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const staff: Prisma.UserGetPayload<object>[] = [];
  for (const [username, fullName, role] of [
    ["manager", "Chan Sophea", "Manager"],
    ["sokha", "Sok Sokha", "Cashier"],
    ["dara", "Vann Dara", "Cashier"],
  ] as const) {
    staff.push(await prisma.user.create({ data: { storeId, username, fullName, passwordHash: hash, roles: { create: { roleId: roles[role]!.id } } } }));
  }
  const cashiers = [staff[1]!, staff[2]!, staff[0]!];

  // Exchange rate history: a few recent changes.
  for (const [days, rate] of [
    [28, 4095],
    [14, 4105],
    [3, 4100],
  ] as const) {
    await prisma.exchangeRate.create({ data: { fromCurrencyCode: "USD", toCurrencyCode: "KHR", rate: D(rate), effectiveAt: daysAgo(days, 7), source: "National Bank (demo)", createdBy: admin.id } });
  }

  // Catalog
  const categories: Record<string, bigint> = {};
  const parent = await prisma.category.create({ data: { categoryName: "Food & Drink", description: "Everything edible" } });
  for (const name of [...new Set(PRODUCTS.map((p) => p.category))]) {
    const food = !["Household", "Personal Care"].includes(name);
    categories[name] = (await prisma.category.create({ data: { categoryName: name, parentId: food ? parent.id : null } })).id;
  }
  const brands: Record<string, bigint> = {};
  for (const name of [...new Set(PRODUCTS.map((p) => p.brand).filter(Boolean) as string[])]) brands[name] = (await prisma.brand.create({ data: { brandName: name } })).id;

  const catalog: { product: DemoProduct; id: bigint; baseUnitId: bigint; unitIds: Record<string, bigint> }[] = [];
  for (const p of PRODUCTS) {
    const product = await prisma.product.create({
      data: {
        sku: p.sku,
        productName: p.name,
        categoryId: categories[p.category],
        brandId: p.brand ? brands[p.brand] : null,
        baseUnitId: units[p.base]!.id,
        taxRate: D(p.tax ?? 0),
        reorderLevelBase: D(p.reorder),
        trackExpiry: Boolean(p.expiryDays),
      },
    });
    const unitIds: Record<string, bigint> = {};
    const currency = p.currency ?? "KHR";
    const base = await prisma.productUnit.create({ data: { productId: product.id, unitId: units[p.base]!.id, conversionToBase: D(1), isBaseUnit: true } });
    unitIds[p.base] = base.id;
    await prisma.productPrice.create({ data: { productUnitId: base.id, priceType: "RETAIL", currencyCode: currency, unitPrice: D(p.retail), effectiveFrom: daysAgo(60) } });
    if (p.wholesale) await prisma.productPrice.create({ data: { productUnitId: base.id, priceType: "WHOLESALE", currencyCode: currency, unitPrice: D(p.wholesale), effectiveFrom: daysAgo(60) } });
    if (p.barcode) await prisma.productBarcode.create({ data: { productUnitId: base.id, barcode: p.barcode, isPrimary: true } });
    for (const [index, [symbol, conversion, retail, wholesale]] of (p.units ?? []).entries()) {
      const unit = await prisma.productUnit.create({ data: { productId: product.id, unitId: units[symbol]!.id, conversionToBase: D(conversion) } });
      unitIds[symbol] = unit.id;
      await prisma.productPrice.create({ data: { productUnitId: unit.id, priceType: "RETAIL", currencyCode: currency, unitPrice: D(retail), effectiveFrom: daysAgo(60) } });
      if (wholesale) await prisma.productPrice.create({ data: { productUnitId: unit.id, priceType: "WHOLESALE", currencyCode: currency, unitPrice: D(wholesale), effectiveFrom: daysAgo(60) } });
      // Pack/carton barcodes: in-store codes (prefix 2) derived from the item barcode.
      if (p.barcode) await prisma.productBarcode.create({ data: { productUnitId: unit.id, barcode: `2${p.barcode.slice(1, 12)}${index}` } });
    }
    catalog.push({ product: p, id: product.id, baseUnitId: units[p.base]!.id, unitIds });
  }
  // A price change, so price history shows on the product.
  const coke = catalog[0]!;
  const cokePrice = await prisma.productPrice.findFirstOrThrow({ where: { productUnitId: coke.unitIds.can, priceType: "RETAIL", effectiveTo: null } });
  await prisma.productPrice.update({ where: { id: cokePrice.id }, data: { effectiveTo: daysAgo(10) } });
  await prisma.productPrice.create({ data: { productUnitId: coke.unitIds.can!, priceType: "RETAIL", currencyCode: "KHR", unitPrice: D(2500), effectiveFrom: daysAgo(10) } });

  // Suppliers
  const supplierNames = [
    ["SUP-00001", "Cambrew Distribution", "Mr. Kim Heng", "012 345 678"],
    ["SUP-00002", "Phnom Penh Wholesale Market", "Ms. Srey Leak", "017 222 333"],
    ["SUP-00003", "Fresh Farm Kandal", "Mr. Rith", "089 555 012"],
    ["SUP-00004", "Golden Rice Mill Battambang", "Mr. Sovann", "092 777 410"],
    ["SUP-00005", "Imported Goods Co. (USD)", "Ms. Lina", "023 880 990"],
  ];
  const suppliers: Prisma.SupplierGetPayload<object>[] = [];
  for (const [supplierCode, supplierName, contactPerson, phone] of supplierNames) suppliers.push(await prisma.supplier.create({ data: { supplierCode: supplierCode!, supplierName: supplierName!, contactPerson, phone } }));
  await prisma.$executeRaw`INSERT INTO document_sequences (sequence_key, last_value) VALUES ('SUP', 5) ON DUPLICATE KEY UPDATE last_value = 5`;
  const supplierFor = (p: DemoProduct) =>
    p.currency === "USD" ? suppliers[4]! : p.category === "Fresh Produce" || p.category === "Bakery" ? suppliers[2]! : p.category === "Rice & Noodles" && p.base === "kg" ? suppliers[3]! : p.category === "Beverages" ? suppliers[0]! : suppliers[1]!;

  // Customers: walk-ins are anonymous; these are regulars, some wholesale on credit.
  const customerRows = [
    ["Sok Pisey", "012 111 222", "RETAIL", 0],
    ["Chea Vuthy", "016 333 444", "RETAIL", 200000],
    ["Lim Sreymom", "077 555 666", "RETAIL", 0],
    ["Neang Bopha", "010 777 888", "RETAIL", 100000],
    ["Keo Ratanak", "015 999 000", "RETAIL", 0],
    ["Phalla Noodle Shop", "093 121 212", "WHOLESALE", 2000000],
    ["Riverside Café", "098 343 434", "WHOLESALE", 1500000],
    ["Mr. Heng Mini-mart (Takhmao)", "011 565 656", "WHOLESALE", 3000000],
    ["Ouk Sothea", "087 787 878", "RETAIL", 0],
    ["Prak Malis", "069 909 090", "RETAIL", 50000],
  ] as const;
  const customers: Prisma.CustomerGetPayload<object>[] = [];
  for (const [index, [customerName, phone, priceType, limit]] of customerRows.entries()) {
    customers.push(await prisma.customer.create({ data: { customerCode: `CUS-${String(index + 1).padStart(5, "0")}`, customerName, phone, priceType, creditLimitKhr: D(limit), openingBalanceKhr: D(index === 7 ? 150000 : 0) } }));
  }
  await prisma.$executeRaw`INSERT INTO document_sequences (sequence_key, last_value) VALUES ('CUS', ${customers.length}) ON DUPLICATE KEY UPDATE last_value = ${customers.length}`;

  // Opening cash
  for (const [name, amount] of [
    ["Cash drawer (KHR)", 400000],
    ["Cash drawer (USD)", 100],
    ["Bank account (USD)", 2500],
    ["Bank account (KHR)", 45_000_000],
  ] as const) {
    const account = accounts[name]!;
    const khr = toKhr(amount, D(account.currencyCode === "USD" ? 4095 : 1));
    await recordCash(prisma as never, { cashAccountId: account.id, type: "OPENING", direction: "IN", amount: D(amount), currencyCode: account.currencyCode, amountKhr: khr, description: "Opening balance", userId: admin.id, at: daysAgo(31, 7) });
  }

  // Purchases: an opening stock-up 30 days ago, then weekly restocks per supplier.
  async function purchase(supplier: (typeof suppliers)[number], lines: { item: (typeof catalog)[number]; quantityBase: number; expiry?: Date }[], at: Date, paid: number) {
    const usd = supplier.supplierCode === "SUP-00005";
    const rate = usd ? D(4100) : D(1);
    const items = lines.map(({ item, quantityBase }) => {
      const unitCost = usd ? D(item.product.cost).div(rate).toDecimalPlaces(4) : D(item.product.cost);
      return { item, quantityBase, unitCost, lineTotal: unitCost.mul(quantityBase).toDecimalPlaces(4) };
    });
    const subtotal = items.reduce((s, i) => s.add(i.lineTotal), D(0));
    await prisma.$transaction(
      async (tx) => {
        const po = await tx.purchaseOrder.create({
          data: {
            purchaseNo: await nextDocumentNo(tx, "PO", "Asia/Phnom_Penh", at),
            supplierId: supplier.id,
            warehouseId: warehouse.id,
            orderDate: at,
            currencyCode: usd ? "USD" : "KHR",
            exchangeRateToKhr: rate,
            subtotal,
            totalAmount: subtotal,
            totalKhr: subtotal.mul(rate).toDecimalPlaces(2),
            status: "RECEIVED",
            createdBy: admin.id,
            createdAt: at,
          },
        });
        const receipt = await tx.goodsReceipt.create({ data: { receiptNo: await nextDocumentNo(tx, "GRN", "Asia/Phnom_Penh", at), purchaseOrderId: po.id, receivedAt: at, receivedBy: admin.id, status: "POSTED", createdAt: at } });
        for (const { item, quantityBase, unitCost, lineTotal } of items) {
          const purchaseItem = await tx.purchaseItem.create({
            data: { purchaseOrderId: po.id, productId: item.id, productUnitId: item.unitIds[item.product.base]!, quantity: D(quantityBase), conversionToBaseSnapshot: D(1), quantityBase: D(quantityBase), quantityReceivedBase: D(quantityBase), unitCost, lineTotal },
          });
          const line = lines.find((l) => l.item === item)!;
          const receiptItem = await tx.goodsReceiptItem.create({
            data: { goodsReceiptId: receipt.id, purchaseItemId: purchaseItem.id, productId: item.id, productUnitId: purchaseItem.productUnitId, quantityReceived: D(quantityBase), quantityBase: D(quantityBase), unitCostKhr: D(item.product.cost), batchNo: line.expiry ? `L${at.toISOString().slice(2, 10).replaceAll("-", "")}` : null, expiryDate: line.expiry ? dayOnly(line.expiry) : null },
          });
          await addStock(tx, { warehouseId: warehouse.id, productId: item.id, quantity: D(quantityBase), unitCostKhr: D(item.product.cost), type: "PURCHASE_IN", batch: { batchNo: receiptItem.batchNo, expiryDate: receiptItem.expiryDate, goodsReceiptItemId: receiptItem.id }, referenceType: "GOODS_RECEIPT", referenceId: receipt.id, userId: admin.id, at, notes: po.purchaseNo });
        }
        if (paid > 0) {
          const totalKhr = subtotal.mul(rate).toDecimalPlaces(2);
          const amountKhr = totalKhr.mul(paid).toDecimalPlaces(0);
          const account = usd ? accounts["Bank account (USD)"]! : accounts["Bank account (KHR)"]!;
          const amount = usd ? amountKhr.div(rate).toDecimalPlaces(2) : amountKhr;
          const payment = await tx.purchasePayment.create({ data: { purchaseOrderId: po.id, paymentMethodId: methods.BANK_TRANSFER!.id, cashAccountId: account.id, amount, currencyCode: account.currencyCode, exchangeRateToKhr: rate, amountKhr, paidAt: at, paidBy: admin.id } });
          await tx.purchaseOrder.update({ where: { id: po.id }, data: { paidAmountKhr: amountKhr, paymentStatus: paid >= 1 ? "PAID" : "PARTIAL" } });
          await recordCash(tx, { cashAccountId: account.id, type: "PURCHASE_PAYMENT", direction: "OUT", amount, currencyCode: account.currencyCode, amountKhr, referenceType: "PURCHASE_PAYMENT", referenceId: payment.id, description: po.purchaseNo, userId: admin.id, at });
        }
      },
      { timeout: 60_000 },
    );
  }

  const bySupplier = new Map<bigint, typeof catalog>();
  for (const item of catalog) bySupplier.set(supplierFor(item.product).id, [...(bySupplier.get(supplierFor(item.product).id) ?? []), item]);

  for (const day of [31, 24, 17, 10, 3]) {
    for (const [supplierId, items] of bySupplier) {
      const supplier = suppliers.find((s) => s.id === supplierId)!;
      const fresh = supplier.supplierCode === "SUP-00003";
      if (!fresh && day !== 31 && random() < 0.35) continue;
      const lines = items.map((item) => {
        const bulk = Math.max(1, ...(item.product.units ?? []).map((u) => u[1]));
        const weekly = item.product.popularity * (item.product.base === "kg" ? 9 : 14) * (bulk >= 12 ? 3 : 1);
        // Perishables arrive weekly, so give them at least ~10 days of shelf life in the demo.
        const shelfLife = item.product.expiryDays ? Math.max(item.product.expiryDays, 10) : 0;
        const expiry = shelfLife ? daysAgo(day - shelfLife, 0) : undefined;
        const factor = shelfLife && shelfLife < 30 ? 0.45 : day === 31 ? 1.6 : 1.1;
        return { item, quantityBase: Math.max(item.product.reorder, Math.round(weekly * factor)), expiry };
      });
      await purchase(supplier, lines, daysAgo(day, 7, 30), day <= 3 ? 0 : day === 10 ? 0.5 : 1);
    }
  }
  // One delivery of milk that is already past its date, so the expired write-off has something to do.
  const milk = catalog.find((c) => c.product.sku === "DAI-MILK-1L")!;
  await purchase(suppliers[1]!, [{ item: milk, quantityBase: 4, expiry: daysAgo(2, 0) }], daysAgo(14, 8), 1);

  // Sales: 30 days of trading through the real POS posting code.
  const sellable = catalog.flatMap((item) => Array.from({ length: item.product.popularity }, () => item));
  let saleCount = 0;
  for (let day = 30; day >= 0; day--) {
    const perDay = 14 + Math.floor(random() * 10) + (day % 7 === 0 || day % 7 === 6 ? 6 : 0);
    for (let n = 0; n < perDay; n++) {
      const minute = Math.floor((n / perDay) * 12 * 60) + Math.floor(random() * 20);
      const soldAt = daysAgo(day, 7 + Math.floor(minute / 60), minute % 60);
      if (soldAt > new Date()) continue;
      const wholesale = random() < 0.12;
      const customer = wholesale ? pick(customers.filter((c) => c.priceType === "WHOLESALE")) : random() < 0.3 ? pick(customers.filter((c) => c.priceType === "RETAIL")) : null;
      const chosen = new Map<bigint, { productUnitId: bigint; quantity: number }>();
      const lineCount = wholesale ? 3 + Math.floor(random() * 4) : 1 + Math.floor(random() * 4);
      for (let l = 0; l < lineCount; l++) {
        const item = pick(sellable);
        const bulk = wholesale && item.product.units?.length ? item.product.units[item.product.units.length - 1]![0] : null;
        const unitSymbol = bulk ?? item.product.base;
        const weighed = item.product.base === "kg" && !bulk;
        chosen.set(item.unitIds[unitSymbol]!, { productUnitId: item.unitIds[unitSymbol]!, quantity: weighed ? Math.round((0.5 + random() * 2.5) * 4) / 4 : wholesale ? 1 + Math.floor(random() * 2) : 1 + Math.floor(random() * 3) });
      }
      const cashier = pick(cashiers);
      const roll = random();
      const credit = customer && wholesale && roll < 0.6;
      // Tender: a rough guess; the posting code computes change.
      const payments = credit
        ? []
        : roll < 0.55
          ? [{ paymentMethodId: methods.CASH!.id, amount: 200000, currencyCode: "KHR" as const }]
          : roll < 0.75
            ? [{ paymentMethodId: methods.CASH!.id, amount: 100, currencyCode: "USD" as const }]
            : [{ paymentMethodId: methods.QR_PAYMENT!.id, amount: 0, currencyCode: "KHR" as const }];
      const items = [...chosen.values()];
      const discount = random() < 0.05 ? 500 : 0;
      const { total, usd } = await quoteSale(prisma as never, { customerId: customer?.id ?? null, items, discount, soldAt: soldAt.toISOString() } as never);
      const tender = payments.map((p) => {
        if (p.currencyCode === "USD") return { ...p, amount: Math.ceil(total.div(usd ?? 4100).toNumber()) };
        if (p.amount === 0) return { ...p, amount: total.toNumber() };
        const notes = [5000, 10000, 20000, 50000, 100000];
        return { ...p, amount: notes.find((v) => v >= total.toNumber()) ?? Math.ceil(total.toNumber() / 10000) * 10000 };
      });
      await prisma.$transaction((tx) => createSale(tx, { customerId: customer?.id ?? null, items, discount, payments: tender, soldAt: soldAt.toISOString(), notes: null } as never, cashier.id, { allowNegative: true }), { timeout: 60_000 });
      saleCount++;
    }
  }

  // Some wholesale customers paid part of their tab.
  const { applySalePayment } = await import("../src/modules/sales/sales.service.js");
  for (const customer of customers.filter((c) => c.priceType === "WHOLESALE").slice(0, 2)) {
    const unpaid = await prisma.sale.findMany({ where: { customerId: customer.id, paymentStatus: { not: "PAID" }, soldAt: { lt: daysAgo(7) } }, orderBy: { soldAt: "asc" }, take: 3 });
    for (const sale of unpaid) {
      const due = sale.totalKhr.sub(sale.refundedAmountKhr).sub(sale.paidAmountKhr);
      await prisma.$transaction((tx) => applySalePayment(tx, sale, { methodId: methods.BANK_TRANSFER!.id, accountId: accounts["Bank account (KHR)"]!.id, amount: due, currencyCode: "KHR", exchangeRate: D(1), amountKhr: due }, admin.id));
    }
  }

  // Expenses
  const expenseCategories = Object.fromEntries((await prisma.expenseCategory.findMany()).map((c) => [c.categoryName, c]));
  const expenses: [number, string, string, number, "KHR" | "USD", string][] = [
    [30, "Rent", "Shop rent", 450, "USD", "Bank account (USD)"],
    [28, "Utilities", "Electricity (EDC)", 380000, "KHR", "Bank account (KHR)"],
    [27, "Utilities", "Internet", 25, "USD", "Bank account (USD)"],
    [20, "Transport", "Tuk-tuk delivery", 15000, "KHR", "Cash drawer (KHR)"],
    [16, "Maintenance", "Freezer repair", 40, "USD", "Cash drawer (USD)"],
    [12, "Other", "Plastic bags", 60000, "KHR", "Cash drawer (KHR)"],
    [1, "Salary", "Staff salaries", 600, "USD", "Bank account (USD)"],
    [0, "Transport", "Moto delivery", 8000, "KHR", "Cash drawer (KHR)"],
  ];
  for (const [day, category, description, amount, currencyCode, accountName] of expenses) {
    const at = daysAgo(day, 15);
    const rate = currencyCode === "USD" ? D(4100) : D(1);
    const account = accounts[accountName]!;
    await prisma.$transaction(async (tx) => {
      const expense = await tx.expense.create({
        data: {
          expenseNo: await nextDocumentNo(tx, "EXP", "Asia/Phnom_Penh", at),
          expenseCategoryId: expenseCategories[category]!.id,
          cashAccountId: account.id,
          paymentMethodId: account.accountType === "BANK" ? methods.BANK_TRANSFER!.id : methods.CASH!.id,
          expenseDate: at,
          description,
          amount: D(amount),
          currencyCode,
          exchangeRateToKhr: rate,
          amountKhr: D(amount).mul(rate),
          createdBy: admin.id,
          createdAt: at,
        },
      });
      await recordCash(tx, { cashAccountId: account.id, type: "EXPENSE", direction: "OUT", amount: D(amount), currencyCode, amountKhr: D(amount).mul(rate), referenceType: "EXPENSE", referenceId: expense.id, description: `${category}: ${description}`, userId: admin.id, at });
    });
  }

  console.info(`Demo store loaded: ${catalog.length} products, ${suppliers.length} suppliers, ${customers.length} customers, ${saleCount} sales.`);
  console.info(`Demo staff (password ${DEMO_PASSWORD}): manager (Manager), sokha and dara (Cashier).`);
}

async function main() {
  const store = await seedBase();
  if (withDemo) await seedDemo(store.id);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
