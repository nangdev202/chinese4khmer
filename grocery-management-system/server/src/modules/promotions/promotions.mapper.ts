import { promotionLabel, type Promotion, type PromotionRule, type PromotionStatus } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { num } from "../../lib/db.js";
import { localDay } from "../../lib/time.js";

export const promotionInclude = {
  targets: {
    include: {
      product: { select: { id: true, productName: true } },
      category: { select: { id: true, categoryName: true } },
      brand: { select: { id: true, brandName: true } },
    },
  },
  creator: { select: { fullName: true } },
} satisfies Prisma.PromotionInclude;

export type PromotionRow = Prisma.PromotionGetPayload<{ include: typeof promotionInclude }>;
type Usage = { count: number; discountKhr: number; salesKhr: number };

const nullableNum = (v: Prisma.Decimal | null) => (v === null ? null : num(v));
export const parseDays = (value: string | null) => (value ? value.split(",").map(Number).filter((d) => d >= 0 && d <= 6) : []);

export function promotionStatus(row: { isActive: boolean; startsAt: Date | null; endsAt: Date | null; usageLimit: number | null }, usageCount: number, now = new Date()): PromotionStatus {
  if (!row.isActive) return "INACTIVE";
  if (row.endsAt && row.endsAt <= now) return "EXPIRED";
  if (row.usageLimit !== null && usageCount >= row.usageLimit) return "LIMIT_REACHED";
  if (row.startsAt && row.startsAt > now) return "SCHEDULED";
  return "ACTIVE";
}

/** What the engine needs. `categoryTree` expands each category target to include its subcategories. */
export function toRule(row: PromotionRow | Prisma.PromotionGetPayload<{ include: { targets: true } }>, categoryTree: (id: bigint) => bigint[]): PromotionRule {
  const productIds = row.targets.flatMap((t) => (t.productId ? [t.productId.toString()] : []));
  const categoryIds = [...new Set(row.targets.flatMap((t) => (t.categoryId ? categoryTree(t.categoryId).map(String) : [])))];
  const brandIds = row.targets.flatMap((t) => (t.brandId ? [t.brandId.toString()] : []));
  return {
    id: row.id.toString(),
    name: row.name,
    type: row.promoType,
    scope: row.scope,
    productIds,
    categoryIds,
    brandIds,
    value: num(row.value),
    buyQuantity: nullableNum(row.buyQuantity),
    getQuantity: nullableNum(row.getQuantity),
    minQuantity: nullableNum(row.minQuantity),
    minSubtotalKhr: nullableNum(row.minSubtotalKhr),
    maxDiscountKhr: nullableNum(row.maxDiscountKhr),
    couponCode: row.couponCode,
    stackable: row.stackable,
    priority: row.priority,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
    daysOfWeek: parseDays(row.daysOfWeek),
    startTime: row.startTime,
    endTime: row.endTime,
    appliesInStore: row.appliesInStore,
    appliesOnline: row.appliesOnline,
    customerType: row.customerType,
  };
}

export function toPromotion(row: PromotionRow, usage: Usage, timezone: string): Promotion {
  return {
    id: row.id.toString(),
    code: row.code,
    name: row.name,
    description: row.description,
    type: row.promoType,
    scope: row.scope,
    value: num(row.value),
    buyQuantity: nullableNum(row.buyQuantity),
    getQuantity: nullableNum(row.getQuantity),
    minQuantity: nullableNum(row.minQuantity),
    minSubtotalKhr: nullableNum(row.minSubtotalKhr),
    maxDiscountKhr: nullableNum(row.maxDiscountKhr),
    couponCode: row.couponCode,
    startDate: row.startsAt ? localDay(row.startsAt, timezone) : null,
    // endsAt is the start of the day after the last day.
    endDate: row.endsAt ? localDay(new Date(row.endsAt.getTime() - 1), timezone) : null,
    daysOfWeek: parseDays(row.daysOfWeek),
    startTime: row.startTime,
    endTime: row.endTime,
    appliesInStore: row.appliesInStore,
    appliesOnline: row.appliesOnline,
    customerType: row.customerType,
    usageLimit: row.usageLimit,
    perCustomerLimit: row.perCustomerLimit,
    stackable: row.stackable,
    priority: row.priority,
    isActive: row.isActive,
    status: promotionStatus(row, usage.count),
    label: promotionLabel({ type: row.promoType, value: num(row.value), buyQuantity: nullableNum(row.buyQuantity), getQuantity: nullableNum(row.getQuantity), minSubtotalKhr: nullableNum(row.minSubtotalKhr) }),
    targets: {
      products: row.targets.flatMap((t) => (t.product ? [{ id: t.product.id.toString(), name: t.product.productName }] : [])),
      categories: row.targets.flatMap((t) => (t.category ? [{ id: t.category.id.toString(), name: t.category.categoryName }] : [])),
      brands: row.targets.flatMap((t) => (t.brand ? [{ id: t.brand.id.toString(), name: t.brand.brandName }] : [])),
    },
    usage,
    createdBy: row.creator?.fullName ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
