import { promotionIsLive, type ActivePromotions, type PromotionChannel, type PromotionReportRow, type PromotionRule } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { audit, D, nextCode, num, runInTransaction, storeContext, type Tx } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import type { Actor } from "../../lib/http.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { addDays, dayStartUtc, resolveRange } from "../../lib/time.js";
import { promotionInclude, promotionStatus, toPromotion, toRule } from "./promotions.mapper.js";
import type { PromotionInput, PromotionListQuery, PromotionReportQuery } from "./promotions.schema.js";

type Client = Tx | typeof prisma;

// ─── Live rules (cached) ─────────────────────────────────────────────────────

type Candidates = { rows: Prisma.PromotionGetPayload<{ include: { targets: true } }>[]; tree: (id: bigint) => bigint[] };
let cache: { at: number; value: Candidates } | null = null;

/** Drops cached promotions after any change, so tills and the shop see it within seconds. */
export const invalidatePromotions = () => {
  cache = null;
};

/** Every switched-on promotion with its targets, and the category tree for expanding targets. */
async function candidates(client: Client): Promise<Candidates> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  const [rows, categories] = await Promise.all([
    client.promotion.findMany({ where: { isActive: true }, include: { targets: true }, orderBy: [{ priority: "desc" }, { id: "asc" }] }),
    client.category.findMany({ select: { id: true, parentId: true } }),
  ]);
  const children = new Map<bigint, bigint[]>();
  for (const c of categories) if (c.parentId) children.set(c.parentId, [...(children.get(c.parentId) ?? []), c.id]);
  const tree = (id: bigint) => {
    const out: bigint[] = [];
    const stack = [id];
    while (stack.length) {
      const next = stack.pop()!;
      if (out.includes(next)) continue;
      out.push(next);
      stack.push(...(children.get(next) ?? []));
    }
    return out;
  };
  const value = { rows, tree };
  cache = { at: Date.now(), value };
  return value;
}

/** Times each limited promotion was used (voided sales don't count), overall and by one customer. */
async function usageCounts(client: Client, promotionIds: bigint[], customerId: bigint | null) {
  if (promotionIds.length === 0) return { total: new Map<string, number>(), mine: new Map<string, number>() };
  const notVoided = { saleStatus: { notIn: ["VOIDED", "DRAFT"] as ("VOIDED" | "DRAFT")[] } };
  const [total, mine] = await Promise.all([
    client.salePromotion.groupBy({ by: ["promotionId"], where: { promotionId: { in: promotionIds }, sale: notVoided }, _count: { _all: true } }),
    customerId ? client.salePromotion.groupBy({ by: ["promotionId"], where: { promotionId: { in: promotionIds }, sale: { ...notVoided, customerId } }, _count: { _all: true } }) : Promise.resolve([]),
  ]);
  return {
    total: new Map(total.map((g) => [g.promotionId.toString(), g._count._all])),
    mine: new Map(mine.map((g) => [g.promotionId.toString(), g._count._all])),
  };
}

export type PromotionCustomer = { id: bigint; priceType: "RETAIL" | "WHOLESALE" } | null;

/**
 * The promotions that apply to one sale: switched on, in their dates, days and hours (store time),
 * for this channel and customer, unlocked by the coupon when they need one, and not used up.
 */
export async function rulesFor(client: Client, ctx: { at: Date; channel: PromotionChannel; customer: PromotionCustomer; couponCode?: string | null }): Promise<PromotionRule[]> {
  const [{ timezone }, { rows, tree }] = await Promise.all([storeContext(client), candidates(client)]);
  const live = rows.filter((row) =>
    promotionIsLive(toRule(row, () => []), { at: ctx.at, timeZone: timezone, channel: ctx.channel, customerType: ctx.customer ? ctx.customer.priceType : "GUEST", couponCode: ctx.couponCode }),
  );
  const limited = live.filter((r) => r.usageLimit !== null || r.perCustomerLimit !== null);
  const { total, mine } = await usageCounts(client, limited.map((r) => r.id), ctx.customer?.id ?? null);
  return live
    .filter((r) => {
      if (r.usageLimit !== null && (total.get(r.id.toString()) ?? 0) >= r.usageLimit) return false;
      if (r.perCustomerLimit !== null && (!ctx.customer || (mine.get(r.id.toString()) ?? 0) >= r.perCustomerLimit)) return false;
      return true;
    })
    .map((r) => toRule(r, tree));
}

/**
 * Promotions the till may apply now, for it to price carts with the shared engine. Day, hour,
 * customer and coupon checks happen on the till for each cart (and again on the server).
 */
export async function activeForStore(): Promise<ActivePromotions> {
  const [{ timezone }, { rows, tree }] = await Promise.all([storeContext(), candidates(prisma)]);
  const now = new Date();
  const inDates = rows.filter((r) => r.appliesInStore && (!r.startsAt || r.startsAt <= now) && (!r.endsAt || r.endsAt > now));
  const { total } = await usageCounts(prisma, inDates.filter((r) => r.usageLimit !== null).map((r) => r.id), null);
  return { timeZone: timezone, rules: inDates.filter((r) => r.usageLimit === null || (total.get(r.id.toString()) ?? 0) < r.usageLimit).map((r) => toRule(r, tree)) };
}

// ─── Usage ───────────────────────────────────────────────────────────────────

async function usageOf(ids: bigint[], range?: { start: Date; endExclusive: Date }) {
  const map = new Map<string, { count: number; discountKhr: number; salesKhr: number }>();
  if (ids.length === 0) return map;
  const rows = await prisma.$queryRaw<{ id: bigint; count: bigint; discount: Prisma.Decimal; sales: Prisma.Decimal }[]>`
    SELECT sp.promotion_id AS id, COUNT(*) AS count, COALESCE(SUM(sp.discount_khr), 0) AS discount, COALESCE(SUM(s.total_khr - s.refunded_amount_khr), 0) AS sales
    FROM sale_promotions sp JOIN sales s ON s.id = sp.sale_id
    WHERE s.sale_status NOT IN ('VOIDED', 'DRAFT') AND sp.promotion_id IN (${Prisma.join(ids)})
      ${range ? Prisma.sql`AND s.sold_at >= ${range.start} AND s.sold_at < ${range.endExclusive}` : Prisma.empty}
    GROUP BY sp.promotion_id`;
  for (const r of rows) map.set(r.id.toString(), { count: Number(r.count), discountKhr: Math.round(num(r.discount)), salesKhr: Math.round(num(r.sales)) });
  return map;
}
const NO_USAGE = { count: 0, discountKhr: 0, salesKhr: 0 };

// ─── CRUD ────────────────────────────────────────────────────────────────────

function statusWhere(status: PromotionListQuery["status"]): Prisma.PromotionWhereInput {
  const now = new Date();
  switch (status) {
    case "ACTIVE":
      return { isActive: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] };
    case "SCHEDULED":
      return { isActive: true, startsAt: { gt: now } };
    case "EXPIRED":
      return { isActive: true, endsAt: { lte: now } };
    case "INACTIVE":
      return { isActive: false };
    default:
      return {};
  }
}

export async function listPromotions(query: PromotionListQuery) {
  const { timezone } = await storeContext();
  const where: Prisma.PromotionWhereInput = {
    ...statusWhere(query.status),
    promoType: query.type,
    OR: query.search ? [{ name: { contains: query.search } }, { code: { contains: query.search } }, { couponCode: { contains: query.search.toUpperCase() } }] : undefined,
  };
  const [rows, total] = await Promise.all([
    prisma.promotion.findMany({ where, include: promotionInclude, orderBy: [{ isActive: "desc" }, { createdAt: "desc" }], ...toSkipTake(query) }),
    prisma.promotion.count({ where }),
  ]);
  const usage = await usageOf(rows.map((r) => r.id));
  return { data: rows.map((r) => toPromotion(r, usage.get(r.id.toString()) ?? NO_USAGE, timezone)), meta: buildPaginationMeta(query, total) };
}

export async function getPromotion(promotionId: bigint) {
  const { timezone } = await storeContext();
  const row = await prisma.promotion.findUnique({ where: { id: promotionId }, include: promotionInclude });
  if (!row) throw HttpError.notFound("Promotion not found");
  return toPromotion(row, (await usageOf([row.id])).get(row.id.toString()) ?? NO_USAGE, timezone);
}

async function dataFor(tx: Tx, input: PromotionInput) {
  const { timezone } = await storeContext(tx);
  const orderLevel = input.type === "ORDER_PERCENT" || input.type === "ORDER_AMOUNT";
  const scope = orderLevel ? "ALL" : input.scope;
  const targets = [
    ...(scope === "PRODUCT" ? input.productIds.map((productId) => ({ productId })) : []),
    ...(scope === "CATEGORY" ? input.categoryIds.map((categoryId) => ({ categoryId })) : []),
    ...(scope === "BRAND" ? input.brandIds.map((brandId) => ({ brandId })) : []),
  ];
  const [products, categories, brands] = await Promise.all([
    scope === "PRODUCT" ? tx.product.count({ where: { id: { in: input.productIds } } }) : 0,
    scope === "CATEGORY" ? tx.category.count({ where: { id: { in: input.categoryIds } } }) : 0,
    scope === "BRAND" ? tx.brand.count({ where: { id: { in: input.brandIds } } }) : 0,
  ]);
  if (scope === "PRODUCT" && products !== new Set(input.productIds).size) throw HttpError.badRequest("A chosen product no longer exists", "TARGET_NOT_FOUND");
  if (scope === "CATEGORY" && categories !== new Set(input.categoryIds).size) throw HttpError.badRequest("A chosen category no longer exists", "TARGET_NOT_FOUND");
  if (scope === "BRAND" && brands !== new Set(input.brandIds).size) throw HttpError.badRequest("A chosen brand no longer exists", "TARGET_NOT_FOUND");
  const decimal = (v: number | null | undefined) => (v === null || v === undefined ? null : D(v));
  return {
    data: {
      name: input.name,
      description: input.description ?? null,
      promoType: input.type,
      scope,
      value: D(input.value),
      buyQuantity: input.type === "BUY_X_GET_Y" ? decimal(input.buyQuantity) : null,
      getQuantity: input.type === "BUY_X_GET_Y" ? decimal(input.getQuantity) : null,
      minQuantity: orderLevel ? null : decimal(input.minQuantity),
      minSubtotalKhr: decimal(input.minSubtotalKhr),
      maxDiscountKhr: decimal(input.maxDiscountKhr),
      couponCode: input.couponCode ?? null,
      startsAt: input.startDate ? dayStartUtc(input.startDate, timezone) : null,
      endsAt: input.endDate ? dayStartUtc(addDays(input.endDate, 1), timezone) : null,
      daysOfWeek: input.daysOfWeek.length && input.daysOfWeek.length < 7 ? [...new Set(input.daysOfWeek)].sort().join(",") : null,
      startTime: input.startTime ?? null,
      endTime: input.endTime ?? null,
      appliesInStore: input.appliesInStore,
      appliesOnline: input.appliesOnline,
      customerType: input.customerType,
      usageLimit: input.usageLimit ?? null,
      perCustomerLimit: input.perCustomerLimit ?? null,
      stackable: input.stackable,
      priority: input.priority,
      isActive: input.isActive,
    },
    targets,
  };
}

export async function createPromotion(input: PromotionInput, actor: Actor) {
  const id = await runInTransaction(async (tx) => {
    const { data, targets } = await dataFor(tx, input);
    const row = await tx.promotion.create({ data: { ...data, code: await nextCode(tx, "PRM"), createdBy: actor.userId, targets: { create: targets } } });
    await audit(tx, { userId: actor.userId, action: "CREATE", entityType: "promotion", entityId: row.id, newValues: input, ipAddress: actor.ip });
    return row.id;
  });
  invalidatePromotions();
  return getPromotion(id);
}

export async function updatePromotion(promotionId: bigint, input: PromotionInput, actor: Actor) {
  const before = await getPromotion(promotionId);
  await runInTransaction(async (tx) => {
    const { data, targets } = await dataFor(tx, input);
    await tx.promotionTarget.deleteMany({ where: { promotionId } });
    await tx.promotion.update({ where: { id: promotionId }, data: { ...data, targets: { create: targets } } });
    await audit(tx, { userId: actor.userId, action: "UPDATE", entityType: "promotion", entityId: promotionId, oldValues: before, newValues: input, ipAddress: actor.ip });
  });
  invalidatePromotions();
  return getPromotion(promotionId);
}

export async function setPromotionActive(promotionId: bigint, isActive: boolean, actor: Actor) {
  const result = await prisma.promotion.updateMany({ where: { id: promotionId }, data: { isActive } });
  if (result.count === 0) throw HttpError.notFound("Promotion not found");
  await audit(prisma, { userId: actor.userId, action: isActive ? "ACTIVATE" : "DEACTIVATE", entityType: "promotion", entityId: promotionId, ipAddress: actor.ip });
  invalidatePromotions();
  return getPromotion(promotionId);
}

/** A switched-off copy to edit, for running a similar promotion again. */
export async function duplicatePromotion(promotionId: bigint, actor: Actor) {
  const id = await runInTransaction(async (tx) => {
    const source = await tx.promotion.findUnique({ where: { id: promotionId }, include: { targets: true } });
    if (!source) throw HttpError.notFound("Promotion not found");
    const { id: _id, code: _code, createdAt: _c, updatedAt: _u, targets, couponCode: _coupon, ...rest } = source;
    const row = await tx.promotion.create({
      data: {
        ...rest,
        daysOfWeek: rest.daysOfWeek,
        name: `${source.name} (copy)`.slice(0, 150),
        code: await nextCode(tx, "PRM"),
        couponCode: null,
        isActive: false,
        createdBy: actor.userId,
        targets: { create: targets.map((t) => ({ productId: t.productId, categoryId: t.categoryId, brandId: t.brandId })) },
      },
    });
    return row.id;
  });
  return getPromotion(id);
}

/** Deletes a promotion that was never used; used ones are switched off instead, to keep sales history. */
export async function deletePromotion(promotionId: bigint, actor: Actor) {
  const used = await prisma.salePromotion.count({ where: { promotionId } });
  if (used > 0) throw HttpError.conflict("This promotion is on past sales. Switch it off instead.", "PROMOTION_IN_USE");
  const result = await prisma.promotion.deleteMany({ where: { id: promotionId } });
  if (result.count === 0) throw HttpError.notFound("Promotion not found");
  await audit(prisma, { userId: actor.userId, action: "DELETE", entityType: "promotion", entityId: promotionId, ipAddress: actor.ip });
  invalidatePromotions();
}

/** Each promotion's sales and discount given in a date range. */
export async function promotionReport(query: PromotionReportQuery): Promise<{ from: string; to: string; rows: PromotionReportRow[]; totals: { count: number; discountKhr: number; salesKhr: number } }> {
  const { timezone } = await storeContext();
  const range = resolveRange(query, timezone);
  const promotions = await prisma.promotion.findMany({ include: promotionInclude });
  const usage = await usageOf(promotions.map((p) => p.id), range);
  const lifetime = await usageOf(promotions.filter((p) => p.usageLimit !== null).map((p) => p.id));
  const rows = promotions
    .filter((p) => usage.has(p.id.toString()))
    .map((p) => {
      const u = usage.get(p.id.toString())!;
      const dto = toPromotion(p, NO_USAGE, timezone);
      return { id: dto.id, code: dto.code, name: dto.name, label: dto.label, status: promotionStatus(p, lifetime.get(p.id.toString())?.count ?? 0), ...u };
    })
    .sort((a, b) => b.discountKhr - a.discountKhr);
  const totals = rows.reduce((t, r) => ({ count: t.count + r.count, discountKhr: t.discountKhr + r.discountKhr, salesKhr: t.salesKhr + r.salesKhr }), { count: 0, discountKhr: 0, salesKhr: 0 });
  return { from: range.from, to: range.to, rows, totals };
}
