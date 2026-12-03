import type { CurrencyCode, Payment, Sale } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { num, ZERO } from "../../lib/db.js";

export const saleListInclude = {
  customer: { select: { id: true, customerName: true, phone: true } },
  cashier: { select: { fullName: true } },
  _count: { select: { items: true } },
} satisfies Prisma.SaleInclude;

export const saleDetailInclude = {
  ...saleListInclude,
  items: { orderBy: { id: "asc" } },
  payments: { include: { paymentMethod: true, cashAccount: true, receiver: { select: { fullName: true } } }, orderBy: { id: "asc" } },
  promotions: { include: { promotion: { select: { name: true } } }, orderBy: { discountKhr: "desc" } },
  returns: { where: { status: "POSTED" }, include: { creator: { select: { fullName: true } }, items: { include: { saleItem: { select: { productNameSnapshot: true } } } } }, orderBy: { id: "asc" } },
} satisfies Prisma.SaleInclude;

export type SaleListRow = Prisma.SaleGetPayload<{ include: typeof saleListInclude }>;
export type SaleDetailRow = Prisma.SaleGetPayload<{ include: typeof saleDetailInclude }>;

/** What the customer still owes on a sale: net of returns, minus payments. */
export const saleBalance = (sale: { totalKhr: Prisma.Decimal; refundedAmountKhr: Prisma.Decimal; paidAmountKhr: Prisma.Decimal; saleStatus: string }) =>
  sale.saleStatus === "VOIDED" || sale.saleStatus === "DRAFT" ? ZERO : Prisma.Decimal.max(ZERO, sale.totalKhr.sub(sale.refundedAmountKhr).sub(sale.paidAmountKhr));

export const toPayment = (p: SaleDetailRow["payments"][number]): Payment => ({
  id: p.id.toString(),
  method: p.paymentMethod.methodName,
  account: p.cashAccount.accountName,
  amount: num(p.amount),
  currencyCode: p.currencyCode as CurrencyCode,
  exchangeRate: num(p.exchangeRateToKhr),
  amountKhr: num(p.amountKhr),
  referenceNo: p.referenceNo,
  paidAt: p.paidAt.toISOString(),
  by: p.receiver.fullName,
});

export function toSale(row: SaleListRow | SaleDetailRow): Sale {
  const detail = "items" in row ? (row as SaleDetailRow) : null;
  return {
    id: row.id.toString(),
    saleNo: row.saleNo,
    soldAt: row.soldAt.toISOString(),
    status: row.saleStatus,
    paymentStatus: row.paymentStatus,
    saleType: row.saleType,
    customer: row.customer ? { id: row.customer.id.toString(), name: row.customer.customerName, phone: row.customer.phone } : null,
    cashier: row.cashier.fullName,
    subtotal: num(row.subtotal),
    discount: num(row.discountAmount),
    tax: num(row.taxAmount),
    total: num(row.totalKhr),
    paidKhr: num(row.paidAmountKhr),
    changeKhr: num(row.changeKhr),
    refundedKhr: num(row.refundedAmountKhr),
    balanceKhr: num(saleBalance(row)),
    usdRate: row.usdRateSnapshot ? num(row.usdRateSnapshot) : null,
    itemCount: row._count.items,
    notes: row.notes,
    voidReason: row.voidReason,
    items: detail?.items.map((item) => ({
      id: item.id.toString(),
      productId: item.productId.toString(),
      productUnitId: item.productUnitId.toString(),
      name: item.productNameSnapshot,
      unitSymbol: item.unitSymbolSnapshot,
      conversionToBase: num(item.conversionToBaseSnapshot),
      quantity: num(item.quantity),
      quantityReturned: num(item.quantityReturnedBase.div(item.conversionToBaseSnapshot)),
      unitPrice: num(item.unitPrice),
      discount: num(item.discountAmount),
      tax: num(item.taxAmount),
      lineTotal: num(item.lineTotal),
      costTotalKhr: num(item.costTotalKhr),
    })),
    payments: detail?.payments.map(toPayment),
    promotions: detail?.promotions.map((p) => ({ promotionId: p.promotionId.toString(), name: p.promotion.name, couponCode: p.couponCode, amountKhr: num(p.discountKhr) })),
    returns: detail?.returns.map((r) => ({
      id: r.id.toString(),
      returnNo: r.returnNo,
      returnedAt: r.returnedAt.toISOString(),
      reason: r.reason,
      refundAmountKhr: num(r.refundAmountKhr),
      createdBy: r.creator.fullName,
      items: r.items.map((i) => ({ saleItemId: i.saleItemId.toString(), name: i.saleItem.productNameSnapshot, quantityBase: num(i.quantityBase), refundAmount: num(i.refundAmount), condition: i.restockCondition })),
    })),
  };
}
