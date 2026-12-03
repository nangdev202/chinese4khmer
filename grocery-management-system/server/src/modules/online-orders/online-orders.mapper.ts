import type { OnlineOrder, SalePromotion } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { num } from "../../lib/db.js";
import { saleBalance } from "../sales/sales.mapper.js";

export const orderListInclude = {
  customer: { select: { id: true, customerName: true, customerCode: true, phone: true } },
  sale: { select: { id: true, saleNo: true, paymentStatus: true, totalKhr: true, refundedAmountKhr: true, paidAmountKhr: true, saleStatus: true } },
  handler: { select: { fullName: true } },
  _count: { select: { items: true } },
} satisfies Prisma.OnlineOrderInclude;

export const orderDetailInclude = { ...orderListInclude, items: { orderBy: { id: "asc" } } } satisfies Prisma.OnlineOrderInclude;

type ListRow = Prisma.OnlineOrderGetPayload<{ include: typeof orderListInclude }>;
type DetailRow = Prisma.OnlineOrderGetPayload<{ include: typeof orderDetailInclude }>;

const iso = (value: Date | null) => value?.toISOString() ?? null;

export function toOnlineOrder(row: ListRow | DetailRow): OnlineOrder {
  return {
    id: row.id.toString(),
    orderNo: row.orderNo,
    status: row.status,
    fulfilment: row.fulfilment,
    paymentPreference: row.paymentPreference,
    customer: { id: row.customer.id.toString(), name: row.customer.customerName, code: row.customer.customerCode, phone: row.customer.phone },
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    deliveryAddress: row.deliveryAddress,
    preferredTime: row.preferredTime,
    notes: row.notes,
    subtotal: num(row.subtotal),
    discount: num(row.discountAmount),
    tax: num(row.taxAmount),
    totalKhr: num(row.totalKhr),
    itemCount: row._count.items,
    items:
      "items" in row
        ? row.items.map((item) => ({
            id: item.id.toString(),
            productId: item.productId.toString(),
            productUnitId: item.productUnitId.toString(),
            name: item.productNameSnapshot,
            unitSymbol: item.unitSymbolSnapshot,
            quantity: num(item.quantity),
            unitPrice: num(item.unitPrice),
            discount: num(item.discount),
            lineTotal: num(item.lineTotal),
          }))
        : undefined,
    couponCode: row.couponCode,
    promotions: Array.isArray(row.appliedPromotions) ? (row.appliedPromotions as SalePromotion[]) : [],
    sale: row.sale ? { id: row.sale.id.toString(), saleNo: row.sale.saleNo, paymentStatus: row.sale.paymentStatus, balanceKhr: num(saleBalance(row.sale)) } : null,
    handledBy: row.handler?.fullName ?? null,
    cancelReason: row.cancelReason,
    cancelledByCustomer: row.cancelledByCustomer,
    placedAt: row.placedAt.toISOString(),
    confirmedAt: iso(row.confirmedAt),
    readyAt: iso(row.readyAt),
    dispatchedAt: iso(row.dispatchedAt),
    completedAt: iso(row.completedAt),
    cancelledAt: iso(row.cancelledAt),
  };
}
