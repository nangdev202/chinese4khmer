import type { SalePromotion } from "@grocery/shared";
import { OPEN_ONLINE_ORDER_STATUSES, type OnlineOrderCounts, type OnlineOrderStatus } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { audit, D, runInTransaction, storeContext, ZERO, type Tx } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import type { Actor } from "../../lib/http.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { resolveRange, todayIn } from "../../lib/time.js";
import { createSale } from "../sales/sales.service.js";
import { orderDetailInclude, orderListInclude, toOnlineOrder } from "./online-orders.mapper.js";
import type { CancelOrderInput, CompleteOrderInput, OrderListQuery, OrderStatusInput } from "./online-orders.schema.js";

const OPEN = [...OPEN_ONLINE_ORDER_STATUSES] as OnlineOrderStatus[];

// ─── Stock available to order ────────────────────────────────────────────────

export type Availability = { sellable: Prisma.Decimal; reserved: Prisma.Decimal; onHand: Prisma.Decimal; reorderLevel: Prisma.Decimal; allowNegative: boolean };

/**
 * Per product: sellable stock (active, unexpired batches) and what open online orders have already
 * claimed. Online orders don't move stock until they're completed, so the claim is subtracted here.
 */
export async function stockAvailability(client: Tx | typeof prisma, productIds: bigint[], excludeOrderId?: bigint) {
  const result = new Map<bigint, Availability>();
  if (productIds.length === 0) return result;
  const { warehouseId, timezone } = await storeContext(client);
  const today = new Date(todayIn(timezone));
  const exclude = excludeOrderId ?? BigInt(0);
  const rows = await client.$queryRaw<{ id: bigint; allowNeg: number | boolean; reorder: Prisma.Decimal; onHand: Prisma.Decimal | null; sellable: Prisma.Decimal | null; reserved: Prisma.Decimal | null }[]>`
    SELECT p.id, p.allow_negative_stock AS allowNeg, p.reorder_level_base AS reorder,
      (SELECT s.quantity_on_hand_base FROM inventory_stocks s WHERE s.product_id = p.id AND s.warehouse_id = ${warehouseId}) AS onHand,
      (SELECT SUM(b.quantity_remaining_base) FROM stock_batches b
        WHERE b.product_id = p.id AND b.warehouse_id = ${warehouseId} AND b.batch_status = 'ACTIVE'
          AND b.quantity_remaining_base > 0 AND (b.expiry_date IS NULL OR b.expiry_date >= ${today})) AS sellable,
      (SELECT SUM(i.quantity * i.conversion_to_base_snapshot) FROM online_order_items i JOIN online_orders o ON o.id = i.order_id
        WHERE i.product_id = p.id AND o.id <> ${exclude} AND o.status IN ('PENDING', 'CONFIRMED', 'READY', 'OUT_FOR_DELIVERY')) AS reserved
    FROM products p WHERE p.id IN (${Prisma.join(productIds)})`;
  for (const row of rows) {
    result.set(row.id, { sellable: D(row.sellable ?? 0), reserved: D(row.reserved ?? 0), onHand: D(row.onHand ?? 0), reorderLevel: D(row.reorder), allowNegative: Boolean(row.allowNeg) });
  }
  return result;
}

/** Base quantity that can still be ordered, or null when the product may go negative (no limit). */
export const orderable = (a: Availability | undefined) => (!a ? ZERO : a.allowNegative ? null : Prisma.Decimal.max(ZERO, a.sellable.sub(a.reserved)));

// ─── Staff: reads ────────────────────────────────────────────────────────────

export async function listOrders(query: OrderListQuery) {
  const { timezone } = await storeContext();
  const range = query.from || query.to ? resolveRange(query, timezone) : null;
  const where: Prisma.OnlineOrderWhereInput = {
    status: query.status === "open" ? { in: OPEN } : query.status,
    fulfilment: query.fulfilment,
    placedAt: range ? { gte: range.start, lt: range.endExclusive } : undefined,
    OR: query.search
      ? [{ orderNo: { contains: query.search } }, { contactName: { contains: query.search } }, { contactPhone: { contains: query.search } }, { customer: { customerName: { contains: query.search } } }]
      : undefined,
  };
  const [rows, total] = await Promise.all([
    // Open orders oldest first (first come, first served); history newest first.
    prisma.onlineOrder.findMany({ where, include: orderListInclude, orderBy: { placedAt: query.status === "open" ? "asc" : "desc" }, ...toSkipTake(query) }),
    prisma.onlineOrder.count({ where }),
  ]);
  return { data: rows.map(toOnlineOrder), meta: buildPaginationMeta(query, total) };
}

export async function orderCounts(): Promise<OnlineOrderCounts> {
  const groups = await prisma.onlineOrder.groupBy({ by: ["status"], where: { status: { in: OPEN } }, _count: { _all: true } });
  const counts = { PENDING: 0, CONFIRMED: 0, READY: 0, OUT_FOR_DELIVERY: 0, COMPLETED: 0, CANCELLED: 0 };
  for (const group of groups) counts[group.status] = group._count._all;
  return counts;
}

export async function getOrder(orderId: bigint) {
  const row = await prisma.onlineOrder.findUnique({ where: { id: orderId }, include: orderDetailInclude });
  if (!row) throw HttpError.notFound("Order not found");
  return toOnlineOrder(row);
}

// ─── Staff: workflow ─────────────────────────────────────────────────────────

/** Allowed moves. Completing and cancelling are separate actions, open to every open status. */
const NEXT: Record<OnlineOrderStatus, OnlineOrderStatus[]> = {
  PENDING: ["CONFIRMED"],
  CONFIRMED: ["READY", "OUT_FOR_DELIVERY"],
  READY: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: [],
  COMPLETED: [],
  CANCELLED: [],
};

async function lockOrder(tx: Tx, orderId: bigint) {
  await tx.$queryRaw`SELECT id FROM online_orders WHERE id = ${orderId} FOR UPDATE`;
  const order = await tx.onlineOrder.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) throw HttpError.notFound("Order not found");
  return order;
}

export async function setOrderStatus(orderId: bigint, input: OrderStatusInput, actor: Actor) {
  await runInTransaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!NEXT[order.status].includes(input.status)) throw HttpError.conflict(`A ${order.status.toLowerCase().replaceAll("_", " ")} order can't be marked ${input.status.toLowerCase().replaceAll("_", " ")}`, "INVALID_STATUS");
    if (input.status === "OUT_FOR_DELIVERY" && order.fulfilment !== "DELIVERY") throw HttpError.badRequest("This order is for pickup", "INVALID_STATUS");
    const now = new Date();
    await tx.onlineOrder.update({
      where: { id: orderId },
      data: {
        status: input.status,
        handledBy: actor.userId,
        confirmedAt: input.status === "CONFIRMED" ? now : undefined,
        readyAt: input.status === "READY" ? now : undefined,
        dispatchedAt: input.status === "OUT_FOR_DELIVERY" ? now : undefined,
      },
    });
    await audit(tx, { userId: actor.userId, action: input.status, entityType: "online_order", entityId: orderId, oldValues: { status: order.status }, newValues: input, ipAddress: actor.ip });
  });
  return getOrder(orderId);
}

export async function cancelOrder(orderId: bigint, input: CancelOrderInput, actor: Actor) {
  await runInTransaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!OPEN.includes(order.status)) throw HttpError.conflict(`This order is already ${order.status.toLowerCase()}`, "INVALID_STATUS");
    await tx.onlineOrder.update({ where: { id: orderId }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: input.reason, handledBy: actor.userId } });
    await audit(tx, { userId: actor.userId, action: "CANCEL", entityType: "online_order", entityId: orderId, oldValues: { status: order.status }, newValues: input, ipAddress: actor.ip });
  });
  return getOrder(orderId);
}

/**
 * Hands the order over: rings it up as a normal sale at the prices the customer was quoted (stock is
 * taken FEFO and payments recorded, exactly like the POS). No payments = it goes on the customer's account.
 */
export async function completeOrder(orderId: bigint, input: CompleteOrderInput, actor: Actor) {
  await runInTransaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!OPEN.includes(order.status)) throw HttpError.conflict(`This order is already ${order.status.toLowerCase()}`, "INVALID_STATUS");
    const prices = new Map(order.items.map((item) => [item.productUnitId.toString(), item.unitPrice]));
    const { saleId } = await createSale(
      tx,
      {
        customerId: order.customerId,
        saleType: order.saleType,
        // The promotions the customer was given when ordering are kept, even if they've ended since.
        items: order.items.map((item) => ({ productUnitId: item.productUnitId, quantity: Number(item.quantity), discount: Number(item.discount) })),
        discount: Number(order.orderDiscount),
        couponCode: order.couponCode,
        payments: input.payments,
        notes: [`Online order ${order.orderNo}`, input.notes].filter(Boolean).join(" · "),
      },
      actor.userId,
      { priceOverrides: prices, channel: "ONLINE", promotionSnapshot: Array.isArray(order.appliedPromotions) ? (order.appliedPromotions as SalePromotion[]) : [] },
    );
    await tx.onlineOrder.update({ where: { id: orderId }, data: { status: "COMPLETED", completedAt: new Date(), saleId, handledBy: actor.userId } });
    await audit(tx, { userId: actor.userId, action: "COMPLETE", entityType: "online_order", entityId: orderId, newValues: { saleId, payments: input.payments }, ipAddress: actor.ip });
  });
  return getOrder(orderId);
}
