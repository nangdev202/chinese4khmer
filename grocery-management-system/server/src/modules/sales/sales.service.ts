import { applyPromotions, normalizeCoupon, type PromotionChannel, type PromotionResult, type SalePromotion } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { audit, D, nextDocumentNo, num, openShiftOf, paymentStatusOf, rateToKhr, recordCash, resolvePayment, round2, round4, runInTransaction, storeContext, toKhr, ZERO, type Tx } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import type { Actor } from "../../lib/http.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { priceInKhr, priceSale, PricingError } from "../../lib/pricing.js";
import { addStock, removeStock } from "../../lib/stock.js";
import { resolveRange } from "../../lib/time.js";
import { rulesFor } from "../promotions/promotions.service.js";
import { saleBalance, saleDetailInclude, saleListInclude, toSale } from "./sales.mapper.js";
import type { QuoteInput, ReturnInput, SaleInput, SaleListQuery, SalePaymentInput } from "./sales.schema.js";

export { saleBalance } from "./sales.mapper.js";

// ─── Reads ───────────────────────────────────────────────────────────────────

export async function loadSale(saleId: bigint) {
  const row = await prisma.sale.findUnique({ where: { id: saleId }, include: saleDetailInclude });
  if (!row) throw HttpError.notFound("Sale not found");
  return toSale(row);
}

export async function listSales(query: SaleListQuery, actor: Actor) {
  const { timezone } = await storeContext();
  const range = query.from || query.to ? resolveRange(query, timezone) : null;
  const where: Prisma.SaleWhereInput = {
    saleStatus: query.status ?? { not: "DRAFT" },
    paymentStatus: query.paymentStatus,
    customerId: query.customerId ?? undefined,
    cashierId: query.cashier === "me" ? actor.userId : undefined,
    soldAt: range ? { gte: range.start, lt: range.endExclusive } : undefined,
    OR: query.search ? [{ saleNo: { contains: query.search } }, { customer: { customerName: { contains: query.search } } }, { customer: { phone: { contains: query.search } } }] : undefined,
  };
  const [rows, total] = await Promise.all([
    prisma.sale.findMany({ where, include: saleListInclude, orderBy: { soldAt: "desc" }, ...toSkipTake(query) }),
    prisma.sale.count({ where }),
  ]);
  return { data: rows.map(toSale), meta: buildPaginationMeta(query, total) };
}

/** Opening balance plus every open sale's balance, per customer. */
export async function customerBalances(client: Tx | typeof prisma, customerIds: bigint[]) {
  const balances = new Map<bigint, Prisma.Decimal>();
  if (customerIds.length === 0) return balances;
  const rows = await client.$queryRaw<{ id: bigint; opening: Prisma.Decimal; due: Prisma.Decimal | null }[]>`
    SELECT c.id, c.opening_balance_khr AS opening,
      (SELECT SUM(GREATEST(s.total_khr - s.refunded_amount_khr - s.paid_amount_khr, 0)) FROM sales s
       WHERE s.customer_id = c.id AND s.sale_status NOT IN ('VOIDED', 'DRAFT')) AS due
    FROM customers c WHERE c.id IN (${Prisma.join(customerIds)})`;
  for (const row of rows) balances.set(row.id, D(row.opening).add(D(row.due ?? 0)));
  return balances;
}

// ─── Pricing ─────────────────────────────────────────────────────────────────

/**
 * Resolves units, prices (by sale type, falling back to retail) and totals without writing anything.
 * `priceOverrides` (KHR per unit, keyed by product unit id) fixes prices agreed earlier, e.g. an online order.
 */
export type QuoteOptions = {
  /** Fixed KHR unit prices by product unit id (online orders keep the price the customer saw). */
  priceOverrides?: Map<string, Prisma.Decimal>;
  /** Where the sale happens, for channel-specific promotions. Defaults to the store. */
  channel?: PromotionChannel;
  /**
   * Promotions already worked out (an online order being completed): the item and order discounts
   * in the input are taken as they are, and these are recorded instead of re-running the engine.
   */
  promotionSnapshot?: SalePromotion[];
};

const NO_PROMOTIONS: PromotionResult = { lineDiscounts: {}, orderDiscount: 0, applied: [], totalKhr: 0 };

export async function quoteSale(tx: Tx, input: QuoteInput, options: QuoteOptions = {}) {
  const { priceOverrides } = options;
  const { warehouseId, timezone, settings } = await storeContext(tx);
  const soldAt = input.soldAt ? new Date(input.soldAt) : new Date();
  const usd = await rateToKhr(tx, "USD", soldAt).catch(() => null);

  const customer = input.customerId ? await tx.customer.findUnique({ where: { id: input.customerId } }) : null;
  if (input.customerId && (!customer || !customer.isActive)) throw HttpError.badRequest("Choose an active customer", "CUSTOMER_NOT_FOUND");
  const saleType = input.saleType ?? customer?.priceType ?? "RETAIL";

  const lines = [];
  for (const item of input.items) {
    const unit = await tx.productUnit.findUnique({
      where: { id: item.productUnitId },
      include: { unit: true, product: true, prices: { where: { effectiveTo: null } } },
    });
    if (!unit || !unit.isActive || !unit.product.isActive) throw HttpError.badRequest("A product in the cart is no longer available", "PRODUCT_NOT_FOUND");
    if (!unit.canSell) throw HttpError.badRequest(`"${unit.product.productName}" is not sold by the ${unit.unit.unitName}`, "UNIT_NOT_SELLABLE");
    if (!unit.unit.allowsDecimal && !Number.isInteger(item.quantity)) throw HttpError.badRequest(`"${unit.product.productName}" is sold in whole ${unit.unit.unitName.toLowerCase()}s`, "WHOLE_UNITS_ONLY");
    const fixed = priceOverrides?.get(unit.id.toString());
    if (fixed) {
      lines.push({ unit, item, unitPriceKhr: fixed });
      continue;
    }
    const price = unit.prices.find((p) => p.priceType === saleType) ?? unit.prices.find((p) => p.priceType === "RETAIL");
    if (!price) throw HttpError.badRequest(`"${unit.product.productName}" (${unit.unit.unitSymbol}) has no price`, "NO_PRICE");
    const rate = price.currencyCode === "KHR" ? D(1) : price.currencyCode === "USD" && usd ? usd : await rateToKhr(tx, price.currencyCode, soldAt);
    lines.push({ unit, item, unitPriceKhr: priceInKhr(price.unitPrice, rate) });
  }

  // Promotions: on top of any discount the cashier typed. Line keys are the line's position.
  const couponCode = normalizeCoupon(input.couponCode) || null;
  let promotions = NO_PROMOTIONS;
  let applied: SalePromotion[] = [];
  if (options.promotionSnapshot) {
    applied = options.promotionSnapshot;
  } else {
    const rules = await rulesFor(tx, { at: soldAt, channel: options.channel ?? "STORE", customer: customer ? { id: customer.id, priceType: customer.priceType } : null, couponCode });
    if (rules.length) {
      promotions = applyPromotions(
        lines.map((l, index) => ({
          key: String(index),
          productId: l.unit.productId.toString(),
          categoryId: l.unit.product.categoryId?.toString() ?? null,
          brandId: l.unit.product.brandId?.toString() ?? null,
          unitPriceKhr: num(l.unitPriceKhr),
          quantity: l.item.quantity,
          conversionToBase: num(l.unit.conversionToBase),
          manualDiscount: l.item.discount ?? 0,
        })),
        rules,
        input.discount ?? 0,
      );
      applied = promotions.applied.map((a) => ({ promotionId: a.promotionId, name: a.name, couponCode: a.couponCode, amountKhr: a.amountKhr }));
    }
  }
  const promoLine = (index: number) => promotions.lineDiscounts[String(index)] ?? 0;

  let pricing: ReturnType<typeof priceSale>;
  try {
    pricing = priceSale(
      lines.map((l, index) => ({ unitPriceKhr: l.unitPriceKhr, quantity: l.item.quantity, discount: D(l.item.discount ?? 0).add(promoLine(index)), taxRate: l.unit.product.taxRate })),
      D(input.discount ?? 0).add(promotions.orderDiscount),
      settings.khrRounding,
    );
  } catch (error) {
    if (error instanceof PricingError) throw HttpError.badRequest(error.message, "INVALID_DISCOUNT");
    throw error;
  }
  return {
    warehouseId,
    timezone,
    settings,
    soldAt,
    usd,
    customer,
    saleType,
    lines,
    pricing,
    total: pricing.total,
    couponCode,
    promotions: applied,
    /** Promotion discount per line (same order as `lines`) and on the order, in KHR. */
    promotionLineDiscounts: lines.map((_l, index) => promoLine(index)),
    promotionOrderDiscount: promotions.orderDiscount,
  };
}

/** Server-priced totals for a cart, so the till shows exactly what will be charged. */
export async function quote(input: QuoteInput) {
  const result = await quoteSale(prisma as unknown as Tx, input);
  return {
    saleType: result.saleType,
    subtotal: num(result.pricing.subtotal),
    discount: num(result.pricing.discount),
    tax: num(result.pricing.tax),
    total: num(result.total),
    rounding: num(result.pricing.rounding),
    usdRate: result.usd ? num(result.usd) : null,
    lines: result.lines.map((line, index) => ({ productUnitId: line.unit.id.toString(), unitPrice: num(line.unitPriceKhr), discount: num(result.pricing.lines[index]!.discount), lineTotal: num(result.pricing.lines[index]!.lineTotal) })),
    promotions: result.promotions,
    coupon: result.couponCode ? { code: result.couponCode, applied: result.promotions.some((p) => p.couponCode), message: result.promotions.some((p) => p.couponCode) ? null : "This code isn't valid for this sale" } : null,
  };
}

// ─── Create ──────────────────────────────────────────────────────────────────

/** offline: the sale already happened at the counter (sync), so shop rules that would block it are relaxed. */
export type CreateSaleOptions = { allowNegative?: boolean; deviceId?: bigint | null; offline?: boolean } & Omit<QuoteOptions, "channel"> & { channel?: PromotionChannel };

/**
 * Posts a sale atomically: prices on the server, takes stock FEFO from batches, records payments,
 * change and cash movements. Idempotent on clientTransactionId: a retry returns the original sale.
 */
export async function createSale(tx: Tx, input: SaleInput, userId: bigint, options: CreateSaleOptions = {}) {
  if (input.clientTransactionId) {
    const existing = await tx.sale.findUnique({ where: { clientTransactionId: input.clientTransactionId }, select: { id: true } });
    if (existing) return { saleId: existing.id, duplicate: true };
  }
  const { warehouseId, timezone, settings, soldAt, usd, customer, saleType, lines, pricing, total, promotions } = await quoteSale(tx, input, options);
  const shift = await openShiftOf(tx, userId);
  if (!shift && settings.requireOpenShift && !options.offline) throw HttpError.conflict("Open a till shift before selling", "NO_OPEN_SHIFT");

  // Payments: tendered amounts, each converted at the current rate.
  const payments = [];
  let tenderedKhr = ZERO;
  for (const payment of input.payments) {
    const exchangeRate = payment.currencyCode === "KHR" ? D(1) : await rateToKhr(tx, payment.currencyCode, soldAt);
    const { method, account } = await resolvePayment(tx, payment.paymentMethodId, payment.currencyCode);
    const amountKhr = toKhr(payment.amount, exchangeRate);
    tenderedKhr = tenderedKhr.add(amountKhr);
    payments.push({ payment, method, account, exchangeRate, amountKhr });
  }

  let changeKhr = ZERO;
  if (tenderedKhr.gt(total)) {
    changeKhr = tenderedKhr.sub(total);
    const cashKhr = payments.filter((p) => p.method.cashAccountType === "CASH").reduce((sum, p) => sum.add(p.amountKhr), ZERO);
    if (cashKhr.lt(changeKhr)) throw HttpError.badRequest("Only cash can be overpaid; card and transfer payments must not exceed the total", "OVERPAYMENT");
  } else if (tenderedKhr.lt(total)) {
    // Credit sale: the rest goes on the customer's account, within their limit.
    const due = total.sub(tenderedKhr);
    if (!customer) throw HttpError.badRequest("Walk-in sales must be paid in full. Choose a customer to sell on credit.", "INSUFFICIENT_PAYMENT");
    if (!settings.allowCreditSales) throw HttpError.badRequest("Credit sales are turned off in Settings", "CREDIT_DISABLED");
    const balance = (await customerBalances(tx, [customer.id])).get(customer.id) ?? ZERO;
    if (balance.add(due).gt(customer.creditLimitKhr) && !options.allowNegative) {
      throw HttpError.badRequest(
        `This exceeds ${customer.customerName}'s credit limit (${customer.creditLimitKhr.toFixed(0)} ៛; already owes ${balance.toFixed(0)} ៛)`,
        "CREDIT_LIMIT_EXCEEDED",
      );
    }
  }

  const paidKhr = Prisma.Decimal.min(tenderedKhr, total);
  const sale = await tx.sale.create({
    data: {
      saleNo: await nextDocumentNo(tx, "SAL", timezone, soldAt),
      clientTransactionId: input.clientTransactionId ?? null,
      customerId: customer?.id ?? null,
      warehouseId,
      deviceId: options.deviceId ?? null,
      shiftId: shift?.id ?? null,
      saleType,
      saleStatus: "COMPLETED",
      soldAt,
      currencyCode: "KHR",
      exchangeRateToKhr: D(1),
      usdRateSnapshot: usd,
      subtotal: pricing.subtotal,
      discountAmount: pricing.discount,
      taxAmount: pricing.tax,
      totalAmount: total,
      totalKhr: total,
      paidAmountKhr: paidKhr,
      changeKhr,
      paymentStatus: paymentStatusOf(total, paidKhr),
      notes: input.notes ?? null,
      cashierId: userId,
    },
  });
  // Promotions that still exist (a snapshot may name one deleted since).
  if (promotions.length) {
    const existing = new Set((await tx.promotion.findMany({ where: { id: { in: promotions.map((p) => BigInt(p.promotionId)) } }, select: { id: true } })).map((p) => p.id.toString()));
    const rows = promotions.filter((p) => existing.has(p.promotionId) && p.amountKhr > 0);
    if (rows.length) await tx.salePromotion.createMany({ data: rows.map((p) => ({ saleId: sale.id, promotionId: BigInt(p.promotionId), couponCode: p.couponCode, discountKhr: D(p.amountKhr) })) });
  }

  for (const [index, line] of lines.entries()) {
    const priced = pricing.lines[index]!;
    const quantityBase = D(line.item.quantity).mul(line.unit.conversionToBase);
    const saleItem = await tx.saleItem.create({
      data: {
        saleId: sale.id,
        productId: line.unit.productId,
        productUnitId: line.unit.id,
        productNameSnapshot: line.unit.product.productName,
        unitSymbolSnapshot: line.unit.unit.unitSymbol,
        quantity: D(line.item.quantity),
        conversionToBaseSnapshot: line.unit.conversionToBase,
        quantityBase,
        unitPrice: line.unitPriceKhr,
        discountAmount: priced.discount,
        taxAmount: priced.tax,
        lineTotal: priced.lineTotal,
        unitCostKhrSnapshot: 0,
        costTotalKhr: 0,
      },
    });
    const { allocations, costKhr } = await removeStock(tx, {
      warehouseId,
      productId: line.unit.productId,
      quantity: quantityBase,
      type: "SALE_OUT",
      allowNegative: line.unit.product.allowNegativeStock || options.allowNegative,
      referenceType: "SALE",
      referenceId: sale.id,
      userId,
      at: soldAt,
      notes: sale.saleNo,
    });
    for (const allocation of allocations.filter((a) => a.batchId)) {
      await tx.saleItemBatch.create({ data: { saleItemId: saleItem.id, batchId: allocation.batchId!, quantityBase: allocation.quantity, unitCostKhr: round4(allocation.unitCostKhr) } });
    }
    await tx.saleItem.update({ where: { id: saleItem.id }, data: { unitCostKhrSnapshot: round4(costKhr.div(quantityBase)), costTotalKhr: round2(costKhr) } });
  }

  for (const { payment, method, account, exchangeRate, amountKhr } of payments) {
    const row = await tx.salePayment.create({
      data: { saleId: sale.id, paymentMethodId: method.id, cashAccountId: account.id, amount: D(payment.amount), currencyCode: payment.currencyCode, exchangeRateToKhr: exchangeRate, amountKhr, referenceNo: payment.referenceNo ?? null, paidAt: soldAt, receivedBy: userId, notes: payment.notes ?? null },
    });
    await recordCash(tx, { cashAccountId: account.id, type: "SALE_PAYMENT", direction: "IN", amount: D(payment.amount), currencyCode: payment.currencyCode, amountKhr, referenceType: "SALE_PAYMENT", referenceId: row.id, description: sale.saleNo, userId, at: soldAt });
  }
  if (changeKhr.gt(0)) {
    // Change is handed back in riel from the KHR cash drawer.
    const cashMethod = payments.find((p) => p.method.cashAccountType === "CASH")!.method;
    const { account } = await resolvePayment(tx, cashMethod.id, "KHR");
    await recordCash(tx, { cashAccountId: account.id, type: "SALE_CHANGE", direction: "OUT", amount: changeKhr, currencyCode: "KHR", amountKhr: changeKhr, referenceType: "SALE", referenceId: sale.id, description: `${sale.saleNo} change`, userId, at: soldAt });
  }
  return { saleId: sale.id, duplicate: false };
}

/** Rings up a sale from the till; `duplicate` is true when it was a retry of an earlier request. */
export async function ringUpSale(input: SaleInput, actor: Actor) {
  const deviceId = input.deviceUuid ? (await prisma.device.findUnique({ where: { deviceUuid: input.deviceUuid } }))?.id : null;
  const { saleId, duplicate } = await runInTransaction((tx) => createSale(tx, input, actor.userId, { deviceId }));
  return { sale: await loadSale(saleId), duplicate };
}

// ─── Payments on credit sales ────────────────────────────────────────────────

/** Applies a payment (already converted to KHR) to one sale and records the cash. */
export async function applySalePayment(
  tx: Tx,
  sale: { id: bigint; saleNo: string; totalKhr: Prisma.Decimal; refundedAmountKhr: Prisma.Decimal; paidAmountKhr: Prisma.Decimal },
  payment: { methodId: bigint; accountId: bigint; amount: Prisma.Decimal; currencyCode: string; exchangeRate: Prisma.Decimal; amountKhr: Prisma.Decimal; referenceNo?: string | null; notes?: string | null },
  userId: bigint,
  recordCashEntry = true,
) {
  const row = await tx.salePayment.create({
    data: { saleId: sale.id, paymentMethodId: payment.methodId, cashAccountId: payment.accountId, amount: payment.amount, currencyCode: payment.currencyCode, exchangeRateToKhr: payment.exchangeRate, amountKhr: payment.amountKhr, referenceNo: payment.referenceNo ?? null, paidAt: new Date(), receivedBy: userId, notes: payment.notes ?? null },
  });
  const paid = sale.paidAmountKhr.add(payment.amountKhr);
  await tx.sale.update({ where: { id: sale.id }, data: { paidAmountKhr: paid, paymentStatus: paymentStatusOf(sale.totalKhr.sub(sale.refundedAmountKhr), paid) } });
  if (recordCashEntry) {
    await recordCash(tx, { cashAccountId: payment.accountId, type: "SALE_PAYMENT", direction: "IN", amount: payment.amount, currencyCode: payment.currencyCode, amountKhr: payment.amountKhr, referenceType: "SALE_PAYMENT", referenceId: row.id, description: `${sale.saleNo} payment`, userId });
  }
  return row;
}

export async function paySale(saleId: bigint, input: SalePaymentInput, actor: Actor) {
  await runInTransaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM sales WHERE id = ${saleId} FOR UPDATE`;
    const sale = await tx.sale.findUnique({ where: { id: saleId } });
    if (!sale) throw HttpError.notFound("Sale not found");
    const due = saleBalance(sale);
    if (due.lte(0)) throw HttpError.conflict("This sale is already paid", "ALREADY_PAID");
    const exchangeRate = await rateToKhr(tx, input.currencyCode);
    const amountKhr = toKhr(input.amount, exchangeRate);
    if (amountKhr.gt(due.add(100))) throw HttpError.badRequest(`Only ${due.toFixed(0)} ៛ is owed on this sale`, "OVERPAYMENT");
    const { method, account } = await resolvePayment(tx, input.paymentMethodId, input.currencyCode);
    await applySalePayment(tx, sale, { methodId: method.id, accountId: account.id, amount: D(input.amount), currencyCode: input.currencyCode, exchangeRate, amountKhr: Prisma.Decimal.min(amountKhr, due), referenceNo: input.referenceNo, notes: input.notes }, actor.userId);
    await audit(tx, { userId: actor.userId, action: "COLLECT", entityType: "sale", entityId: sale.id, newValues: input, ipAddress: actor.ip });
  });
  return loadSale(saleId);
}

// ─── Returns ─────────────────────────────────────────────────────────────────

/** Puts returned quantity back into the batches the sale took it from (in the same order). */
async function restockSaleItem(
  tx: Tx,
  saleItem: { id: bigint; productId: bigint; quantityReturnedBase: Prisma.Decimal; unitCostKhrSnapshot: Prisma.Decimal },
  quantity: Prisma.Decimal,
  warehouseId: bigint,
  reference: { referenceType: string; referenceId: bigint; userId: bigint; notes: string },
) {
  const allocations = await tx.saleItemBatch.findMany({ where: { saleItemId: saleItem.id }, orderBy: { id: "asc" } });
  let skip = saleItem.quantityReturnedBase; // already returned earlier
  let remaining = quantity;
  for (const allocation of allocations) {
    if (remaining.lte(0)) break;
    const availableHere = allocation.quantityBase.sub(Prisma.Decimal.min(skip, allocation.quantityBase));
    skip = Prisma.Decimal.max(ZERO, skip.sub(allocation.quantityBase));
    if (availableHere.lte(0)) continue;
    const put = Prisma.Decimal.min(availableHere, remaining);
    await addStock(tx, { warehouseId, productId: saleItem.productId, quantity: put, unitCostKhr: allocation.unitCostKhr, type: "SALE_RETURN_IN", batchId: allocation.batchId, ...reference });
    remaining = remaining.sub(put);
  }
  // Sold from negative stock (no batch): returns come back as a new batch at the sale's cost.
  if (remaining.gt(0)) await addStock(tx, { warehouseId, productId: saleItem.productId, quantity: remaining, unitCostKhr: saleItem.unitCostKhrSnapshot, type: "SALE_RETURN_IN", ...reference });
}

/**
 * Returns items: sellable goods go back into their original batches. The returned value first
 * reduces what the customer owes; anything already paid beyond the new total is refunded in cash.
 */
export async function returnSale(saleId: bigint, input: ReturnInput, actor: Actor) {
  const userId = actor.userId;
  await runInTransaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM sales WHERE id = ${saleId} FOR UPDATE`;
    const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { items: true } });
    if (!sale) throw HttpError.notFound("Sale not found");
    if (sale.saleStatus !== "COMPLETED" && sale.saleStatus !== "PARTIALLY_RETURNED") throw HttpError.conflict(`A ${sale.saleStatus.toLowerCase().replace("_", " ")} sale cannot be returned`, "INVALID_STATUS");
    const { timezone } = await storeContext(tx);
    const header = await tx.salesReturn.create({
      data: { returnNo: await nextDocumentNo(tx, "RET", timezone), saleId: sale.id, returnedAt: new Date(), reason: input.reason ?? null, status: "POSTED", refundCurrencyCode: "KHR", exchangeRateToKhr: D(1), createdBy: userId },
    });

    let refundKhr = ZERO;
    for (const line of input.items) {
      const item = sale.items.find((i) => i.id === line.saleItemId);
      if (!item) throw HttpError.badRequest("That item is not on this sale", "ITEM_NOT_FOUND");
      const quantityBase = D(line.quantity).mul(item.conversionToBaseSnapshot);
      if (quantityBase.gt(item.quantityBase.sub(item.quantityReturnedBase))) throw HttpError.badRequest(`You cannot return more "${item.productNameSnapshot}" than was sold`, "OVER_RETURN");
      const refund = item.lineTotal.mul(quantityBase).div(item.quantityBase).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
      refundKhr = refundKhr.add(refund);
      if (line.condition === "SELLABLE") {
        await restockSaleItem(tx, item, quantityBase, sale.warehouseId, { referenceType: "SALES_RETURN", referenceId: header.id, userId, notes: sale.saleNo });
      }
      await tx.saleItem.update({ where: { id: item.id }, data: { quantityReturnedBase: { increment: quantityBase } } });
      await tx.salesReturnItem.create({ data: { salesReturnId: header.id, saleItemId: item.id, productId: item.productId, quantityBase, refundAmount: refund, restockCondition: line.condition } });
    }

    const refunded = sale.refundedAmountKhr.add(refundKhr);
    const netTotal = sale.totalKhr.sub(refunded);
    const cashRefund = Prisma.Decimal.max(ZERO, sale.paidAmountKhr.sub(netTotal));
    const paid = sale.paidAmountKhr.sub(cashRefund);
    let cashAccountId: bigint | null = null;
    if (cashRefund.gt(0)) {
      const method = input.paymentMethodId ?? (await tx.paymentMethod.findFirst({ where: { cashAccountType: "CASH", isActive: true }, orderBy: { id: "asc" } }))?.id;
      if (!method) throw HttpError.badRequest("Add a cash payment method to refund customers", "NO_CASH_ACCOUNT");
      const { account } = await resolvePayment(tx, method, "KHR");
      cashAccountId = account.id;
      await recordCash(tx, { cashAccountId: account.id, type: "CUSTOMER_REFUND", direction: "OUT", amount: cashRefund, currencyCode: "KHR", amountKhr: cashRefund, referenceType: "SALES_RETURN", referenceId: header.id, description: `${header.returnNo} · ${sale.saleNo}`, userId });
    }
    await tx.salesReturn.update({ where: { id: header.id }, data: { refundAmount: refundKhr, refundAmountKhr: refundKhr, cashAccountId } });

    const items = await tx.saleItem.findMany({ where: { saleId: sale.id } });
    const allReturned = items.every((i) => i.quantityReturnedBase.gte(i.quantityBase));
    await tx.sale.update({
      where: { id: sale.id },
      data: { refundedAmountKhr: refunded, paidAmountKhr: paid, saleStatus: allReturned ? "RETURNED" : "PARTIALLY_RETURNED", paymentStatus: paymentStatusOf(netTotal, paid) },
    });
    await audit(tx, { userId, action: "RETURN", entityType: "sale", entityId: sale.id, newValues: { returnNo: header.returnNo, refundKhr, cashRefund, items: input.items }, ipAddress: actor.ip });
  });
  return loadSale(saleId);
}

// ─── Void ────────────────────────────────────────────────────────────────────

/** Cancels a sale entirely: restocks every item and pays back every payment from its own account. */
export async function voidSale(saleId: bigint, reason: string, actor: Actor) {
  const userId = actor.userId;
  await runInTransaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM sales WHERE id = ${saleId} FOR UPDATE`;
    const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { items: true, payments: true } });
    if (!sale) throw HttpError.notFound("Sale not found");
    if (sale.saleStatus !== "COMPLETED") throw HttpError.conflict("Only completed sales without returns can be voided. Use a return instead.", "INVALID_STATUS");

    for (const item of sale.items) {
      await restockSaleItem(tx, item, item.quantityBase, sale.warehouseId, { referenceType: "SALE_VOID", referenceId: sale.id, userId, notes: `Void ${sale.saleNo}` });
    }
    for (const payment of sale.payments) {
      await recordCash(tx, { cashAccountId: payment.cashAccountId, type: "CUSTOMER_REFUND", direction: "OUT", amount: payment.amount, currencyCode: payment.currencyCode, amountKhr: payment.amountKhr, referenceType: "SALE_VOID", referenceId: sale.id, description: `Void ${sale.saleNo}`, userId });
    }
    if (sale.changeKhr.gt(0)) {
      const cash = await tx.paymentMethod.findFirst({ where: { cashAccountType: "CASH", isActive: true }, orderBy: { id: "asc" } });
      if (cash) {
        const { account } = await resolvePayment(tx, cash.id, "KHR");
        await recordCash(tx, { cashAccountId: account.id, type: "OTHER_IN", direction: "IN", amount: sale.changeKhr, currencyCode: "KHR", amountKhr: sale.changeKhr, referenceType: "SALE_VOID", referenceId: sale.id, description: `Void ${sale.saleNo}: change returned`, userId });
      }
    }
    await tx.sale.update({ where: { id: sale.id }, data: { saleStatus: "VOIDED", voidedAt: new Date(), voidedBy: userId, voidReason: reason } });
    await audit(tx, { userId, action: "VOID", entityType: "sale", entityId: sale.id, oldValues: { status: sale.saleStatus, totalKhr: sale.totalKhr }, newValues: { reason }, ipAddress: actor.ip });
  });
  return loadSale(saleId);
}
