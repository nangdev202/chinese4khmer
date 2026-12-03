import type { Statement, StatementEntry } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { D, num, storeContext, ZERO } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { resolveRange } from "../../lib/time.js";

/**
 * Account statements rebuilt from the posted documents, so they always agree with the live balance:
 * - customer balance = opening balance + Σ (sale total − returns − payments) over non-voided sales;
 * - supplier balance = opening balance + Σ (goods received − returns − payments) over open orders.
 * Voided sales are left out entirely (with their payments), as if they never happened.
 */

type Movement = { at: Date; order: number; type: StatementEntry["type"]; reference: string; description: string; debit: Prisma.Decimal; credit: Prisma.Decimal };

function build(party: Statement["party"], opening: Prisma.Decimal, movements: Movement[], range: { from: string; to: string; start: Date; endExclusive: Date }): Statement {
  movements.sort((a, b) => a.at.getTime() - b.at.getTime() || a.order - b.order);
  let balance = opening;
  for (const m of movements.filter((m) => m.at < range.start)) balance = balance.add(m.debit).sub(m.credit);
  const openingBalance = balance;
  let debit = ZERO;
  let credit = ZERO;
  const entries: StatementEntry[] = [];
  for (const m of movements.filter((m) => m.at >= range.start && m.at < range.endExclusive)) {
    balance = balance.add(m.debit).sub(m.credit);
    debit = debit.add(m.debit);
    credit = credit.add(m.credit);
    entries.push({ date: m.at.toISOString(), type: m.type, reference: m.reference, description: m.description, debit: num(m.debit), credit: num(m.credit), balance: num(balance) });
  }
  return { party, from: range.from, to: range.to, openingBalance: num(openingBalance), entries, totals: { debit: num(debit), credit: num(credit) }, closingBalance: num(balance) };
}

export async function customerStatement(customerId: bigint, query: { from?: string; to?: string }): Promise<Statement> {
  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) throw HttpError.notFound("Customer not found");
  const { timezone } = await storeContext();
  const range = resolveRange(query, timezone, 90);

  const sales = await prisma.sale.findMany({
    where: { customerId, saleStatus: { notIn: ["VOIDED", "DRAFT"] } },
    select: {
      id: true,
      saleNo: true,
      soldAt: true,
      totalKhr: true,
      changeKhr: true,
      _count: { select: { items: true } },
      payments: { select: { amountKhr: true, paidAt: true, paymentMethod: { select: { methodName: true } } } },
      returns: { where: { status: "POSTED" }, select: { id: true, returnNo: true, returnedAt: true, refundAmountKhr: true } },
    },
  });
  const returnIds = sales.flatMap((s) => s.returns.map((r) => r.id));
  const [refunds, openingPayments] = await Promise.all([
    returnIds.length
      ? prisma.cashTransaction.findMany({ where: { transactionType: "CUSTOMER_REFUND", referenceType: "SALES_RETURN", referenceId: { in: returnIds } }, select: { referenceId: true, amountKhr: true, transactionAt: true } })
      : [],
    prisma.cashTransaction.findMany({ where: { referenceType: "CUSTOMER_OPENING", referenceId: customerId }, select: { amountKhr: true, transactionAt: true, description: true } }),
  ]);

  const movements: Movement[] = [];
  for (const sale of sales) {
    movements.push({ at: sale.soldAt, order: 0, type: "SALE", reference: sale.saleNo, description: `${sale._count.items} item(s)`, debit: sale.totalKhr, credit: ZERO });
    const atTill = sale.payments.filter((p) => p.paidAt.getTime() === sale.soldAt.getTime());
    const paidAtTill = atTill.reduce((sum, p) => sum.add(p.amountKhr), ZERO).sub(sale.changeKhr);
    if (paidAtTill.gt(0)) {
      movements.push({ at: sale.soldAt, order: 1, type: "PAYMENT", reference: sale.saleNo, description: `Paid at till (${[...new Set(atTill.map((p) => p.paymentMethod.methodName))].join(", ")})`, debit: ZERO, credit: paidAtTill });
    }
    for (const payment of sale.payments.filter((p) => p.paidAt.getTime() !== sale.soldAt.getTime())) {
      movements.push({ at: payment.paidAt, order: 2, type: "PAYMENT", reference: sale.saleNo, description: payment.paymentMethod.methodName, debit: ZERO, credit: payment.amountKhr });
    }
    for (const ret of sale.returns) {
      movements.push({ at: ret.returnedAt, order: 3, type: "RETURN", reference: ret.returnNo, description: `Return on ${sale.saleNo}`, debit: ZERO, credit: ret.refundAmountKhr });
      for (const refund of refunds.filter((r) => r.referenceId === ret.id)) {
        movements.push({ at: refund.transactionAt, order: 4, type: "REFUND", reference: ret.returnNo, description: "Refund paid out", debit: refund.amountKhr, credit: ZERO });
      }
    }
  }
  for (const payment of openingPayments) {
    movements.push({ at: payment.transactionAt, order: 2, type: "OPENING_PAYMENT", reference: customer.customerCode, description: "Payment on opening balance", debit: ZERO, credit: payment.amountKhr });
  }
  // Payments on the opening balance reduced the stored figure, so add them back to get the original.
  const originalOpening = customer.openingBalanceKhr.add(openingPayments.reduce((sum, p) => sum.add(p.amountKhr), ZERO));
  return build({ id: customer.id.toString(), code: customer.customerCode, name: customer.customerName, phone: customer.phone }, originalOpening, movements, range);
}

export async function supplierStatement(supplierId: bigint, query: { from?: string; to?: string }): Promise<Statement> {
  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) throw HttpError.notFound("Supplier not found");
  const { timezone } = await storeContext();
  const range = resolveRange(query, timezone, 90);

  const orders = await prisma.purchaseOrder.findMany({
    where: { supplierId, status: { not: "CANCELLED" } },
    select: {
      purchaseNo: true,
      status: true,
      totalKhr: true,
      receipts: { where: { status: "POSTED" }, select: { receiptNo: true, receivedAt: true, items: { select: { quantityBase: true, unitCostKhr: true } } } },
      payments: { select: { amountKhr: true, paidAt: true, referenceNo: true, paymentMethod: { select: { methodName: true } } } },
      returns: { where: { status: "POSTED" }, select: { returnNo: true, returnedAt: true, totalKhr: true, reason: true } },
    },
  });

  const movements: Movement[] = [];
  for (const po of orders) {
    let receivedTotal = ZERO;
    let lastReceipt: Date | null = null;
    for (const receipt of po.receipts) {
      const value = receipt.items.reduce((sum, i) => sum.add(D(i.quantityBase).mul(i.unitCostKhr)), ZERO);
      receivedTotal = receivedTotal.add(value);
      if (!lastReceipt || receipt.receivedAt > lastReceipt) lastReceipt = receipt.receivedAt;
      movements.push({ at: receipt.receivedAt, order: 0, type: "RECEIPT", reference: receipt.receiptNo, description: `Goods received on ${po.purchaseNo}`, debit: value, credit: ZERO });
    }
    // A fully received order owes its invoice total; the difference from landed line costs is rounding.
    if (po.status === "RECEIVED" && lastReceipt) {
      const rounding = po.totalKhr.sub(receivedTotal);
      if (rounding.abs().gte(0.01)) {
        movements.push({ at: lastReceipt, order: 1, type: "ADJUSTMENT", reference: po.purchaseNo, description: "Rounding to invoice total", debit: rounding.gt(0) ? rounding : ZERO, credit: rounding.lt(0) ? rounding.abs() : ZERO });
      }
    }
    for (const payment of po.payments) {
      movements.push({ at: payment.paidAt, order: 2, type: "PAYMENT", reference: po.purchaseNo, description: [payment.paymentMethod.methodName, payment.referenceNo].filter(Boolean).join(" · "), debit: ZERO, credit: payment.amountKhr });
    }
    for (const ret of po.returns) {
      movements.push({ at: ret.returnedAt, order: 3, type: "PURCHASE_RETURN", reference: ret.returnNo, description: ret.reason ?? `Returned from ${po.purchaseNo}`, debit: ZERO, credit: ret.totalKhr });
    }
  }
  return build({ id: supplier.id.toString(), code: supplier.supplierCode, name: supplier.supplierName, phone: supplier.phone }, supplier.openingBalanceKhr, movements, range);
}
