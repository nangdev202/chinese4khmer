import { promotionLabel, ruleTargets, unitSalePrice, ITEM_PROMOTION_TYPES, type PriceType, type PromotionRule, type ShopCustomer, type ShopProduct, type StockStatus } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { num, ZERO } from "../../lib/db.js";
import { priceInKhr } from "../../lib/pricing.js";
import { orderable, type Availability } from "../online-orders/online-orders.service.js";

export const shopProductInclude = {
  category: { select: { id: true, categoryName: true } },
  brand: { select: { brandName: true } },
  baseUnit: { select: { unitSymbol: true } },
  units: {
    where: { isActive: true, canSell: true },
    include: { unit: true, barcodes: { where: { isPrimary: true }, take: 1 }, prices: { where: { effectiveTo: null } } },
    orderBy: [{ isBaseUnit: "desc" }, { conversionToBase: "asc" }],
  },
} satisfies Prisma.ProductInclude;

export type ShopProductRow = Prisma.ProductGetPayload<{ include: typeof shopProductInclude }>;

/** Only products that are active and have a sellable unit with a current price are in the shop. */
export const shopProductWhere: Prisma.ProductWhereInput = { isActive: true, units: { some: { isActive: true, canSell: true, prices: { some: { effectiveTo: null } } } } };

function stockStatusOf(available: Prisma.Decimal | null, reorderLevel: Prisma.Decimal): StockStatus {
  if (available === null) return "in_stock";
  if (available.lte(0)) return "out_of_stock";
  return available.lte(reorderLevel) ? "low_stock" : "in_stock";
}

/** Prices for the shopper's price list (wholesale falls back to retail), converted to riel. */
export function toShopProduct(row: ShopProductRow, ctx: { saleType: PriceType; usdRate: Prisma.Decimal; availability?: Availability; showQuantity: boolean; rules: PromotionRule[] }): ShopProduct {
  const available = orderable(ctx.availability);
  const target = { productId: row.id.toString(), categoryId: row.categoryId?.toString() ?? null, brandId: row.brandId?.toString() ?? null };
  const rules = ctx.rules.filter((r) => ITEM_PROMOTION_TYPES.includes(r.type) && !r.couponCode && ruleTargets(r, target));
  const units = row.units.flatMap((unit) => {
    const price = unit.prices.find((p) => p.priceType === ctx.saleType) ?? unit.prices.find((p) => p.priceType === "RETAIL");
    if (!price) return [];
    const rate = price.currencyCode === "USD" ? ctx.usdRate : new Prisma.Decimal(1);
    return [
      {
        productUnitId: unit.id.toString(),
        unitName: unit.unit.unitName,
        unitSymbol: unit.unit.unitSymbol,
        conversionToBase: num(unit.conversionToBase),
        allowsDecimal: unit.unit.allowsDecimal,
        isBaseUnit: unit.isBaseUnit,
        priceKhr: num(priceInKhr(price.unitPrice, rate)),
        barcode: unit.barcodes[0]?.barcode ?? null,
        salePriceKhr: unitSalePrice(rules, { ...target, unitPriceKhr: num(priceInKhr(price.unitPrice, rate)), conversionToBase: num(unit.conversionToBase) })?.priceKhr ?? null,
      },
    ];
  });
  return {
    id: row.id.toString(),
    name: row.productName,
    description: row.description,
    category: row.category ? { id: row.category.id.toString(), name: row.category.categoryName } : null,
    brand: row.brand?.brandName ?? null,
    baseUnitSymbol: row.baseUnit.unitSymbol,
    units,
    stockStatus: stockStatusOf(available, ctx.availability?.reorderLevel ?? ZERO),
    available: ctx.showQuantity && available !== null ? num(available) : null,
    promotions: [...new Set(rules.map((r) => promotionLabel(r) + (r.minQuantity ? ` (from ${r.minQuantity} ${row.baseUnit.unitSymbol})` : "")))],
  };
}

export function toShopCustomer(row: Prisma.CustomerGetPayload<object>, balance: Prisma.Decimal, loginPhone: string): ShopCustomer {
  return {
    id: row.id.toString(),
    code: row.customerCode,
    name: row.customerName,
    phone: loginPhone,
    email: row.email,
    address: row.address,
    priceType: row.priceType,
    balanceKhr: num(balance),
    creditLimitKhr: num(row.creditLimitKhr),
    availableCreditKhr: num(Prisma.Decimal.max(ZERO, row.creditLimitKhr.sub(balance))),
  };
}
