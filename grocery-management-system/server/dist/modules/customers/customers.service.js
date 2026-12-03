import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { audit, D, nextCode, rateToKhr, recordCash, resolvePayment, round4, runInTransaction, toKhr, ZERO } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { applySalePayment, customerBalances, saleBalance } from "../sales/sales.service.js";
import { toCustomer } from "./customers.mapper.js";
async function withTotals(rows) {
    if (rows.length === 0)
        return [];
    const ids = rows.map((row) => row.id);
    const [balances, totals] = await Promise.all([
        customerBalances(prisma, ids),
        prisma.sale.groupBy({
            by: ["customerId"],
            where: { customerId: { in: ids }, saleStatus: { in: ["COMPLETED", "PARTIALLY_RETURNED", "RETURNED"] } },
            _count: { _all: true },
            _sum: { totalKhr: true, refundedAmountKhr: true },
            _max: { soldAt: true },
        }),
    ]);
    return rows.map((row) => {
        const total = totals.find((t) => t.customerId === row.id);
        return toCustomer(row, balances.get(row.id), total && { count: total._count._all, totalKhr: total._sum.totalKhr, refundedKhr: total._sum.refundedAmountKhr, lastSaleAt: total._max.soldAt });
    });
}
const one = async (row) => (await withTotals([row]))[0];
export async function listCustomers(query) {
    let owingIds;
    if (query.owing) {
        const rows = await prisma.$queryRaw `
      SELECT c.id FROM customers c WHERE c.opening_balance_khr > 0 OR EXISTS (
        SELECT 1 FROM sales s WHERE s.customer_id = c.id AND s.sale_status NOT IN ('VOIDED', 'DRAFT') AND s.total_khr - s.refunded_amount_khr - s.paid_amount_khr > 0)`;
        owingIds = rows.map((r) => r.id);
    }
    const where = {
        isActive: query.active,
        id: owingIds ? { in: owingIds } : undefined,
        OR: query.search ? [{ customerName: { contains: query.search } }, { phone: { contains: query.search } }, { customerCode: { contains: query.search } }] : undefined,
    };
    const [rows, total] = await Promise.all([prisma.customer.findMany({ where, orderBy: { customerName: "asc" }, ...toSkipTake(query) }), prisma.customer.count({ where })]);
    return { data: await withTotals(rows), meta: buildPaginationMeta(query, total) };
}
export async function getCustomer(customerId) {
    const row = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!row)
        throw HttpError.notFound("Customer not found");
    return one(row);
}
export async function createCustomer(input) {
    const row = await runInTransaction(async (tx) => tx.customer.create({
        data: {
            customerCode: input.code || (await nextCode(tx, "CUS")),
            customerName: input.name,
            phone: input.phone ?? null,
            email: input.email ?? null,
            address: input.address ?? null,
            priceType: input.priceType,
            creditLimitKhr: D(input.creditLimitKhr),
            openingBalanceKhr: D(input.openingBalanceKhr),
            notes: input.notes ?? null,
            isActive: input.isActive ?? true,
        },
    }));
    return one(row);
}
export async function updateCustomer(customerId, input, actor) {
    const before = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!before)
        throw HttpError.notFound("Customer not found");
    const row = await prisma.customer.update({
        where: { id: customerId },
        data: {
            customerCode: input.code || undefined,
            customerName: input.name,
            phone: input.phone,
            email: input.email,
            address: input.address,
            priceType: input.priceType,
            creditLimitKhr: input.creditLimitKhr === undefined ? undefined : D(input.creditLimitKhr),
            openingBalanceKhr: input.openingBalanceKhr === undefined ? undefined : D(input.openingBalanceKhr),
            notes: input.notes,
            isActive: input.isActive,
        },
    });
    if (input.creditLimitKhr !== undefined || input.openingBalanceKhr !== undefined) {
        await audit(prisma, { userId: actor.userId, action: "UPDATE_CREDIT", entityType: "customer", entityId: customerId, oldValues: { creditLimitKhr: before.creditLimitKhr, openingBalanceKhr: before.openingBalanceKhr }, newValues: { creditLimitKhr: row.creditLimitKhr, openingBalanceKhr: row.openingBalanceKhr }, ipAddress: actor.ip });
    }
    return one(row);
}
export async function deleteCustomer(customerId) {
    if ((await prisma.sale.count({ where: { customerId } })) > 0)
        throw HttpError.conflict("This customer has sales on record. Deactivate them instead.", "CUSTOMER_IN_USE");
    await prisma.customer.delete({ where: { id: customerId } });
}
/**
 * Receives a payment against what the customer owes: oldest unpaid sales first, then the opening
 * balance. Each sale gets its own sale_payments row; the cash account sees one receipt.
 */
export async function collectPayment(customerId, input, actor) {
    const userId = actor.userId;
    const allocations = await runInTransaction(async (tx) => {
        await tx.$queryRaw `SELECT id FROM customers WHERE id = ${customerId} FOR UPDATE`;
        const customer = await tx.customer.findUnique({ where: { id: customerId } });
        if (!customer)
            throw HttpError.notFound("Customer not found");
        const exchangeRate = await rateToKhr(tx, input.currencyCode);
        const amountKhr = toKhr(input.amount, exchangeRate);
        const owed = (await customerBalances(tx, [customerId])).get(customerId) ?? ZERO;
        if (owed.lte(0))
            throw HttpError.conflict(`${customer.customerName} does not owe anything`, "ALREADY_PAID");
        if (amountKhr.gt(owed.add(100)))
            throw HttpError.badRequest(`${customer.customerName} only owes ${owed.toFixed(0)} ៛`, "OVERPAYMENT");
        const { method, account } = await resolvePayment(tx, input.paymentMethodId, input.currencyCode);
        let remaining = Prisma.Decimal.min(amountKhr, owed);
        const sales = await tx.sale.findMany({ where: { customerId, saleStatus: { notIn: ["VOIDED", "DRAFT"] }, paymentStatus: { not: "PAID" } }, orderBy: { soldAt: "asc" } });
        const applied = [];
        for (const sale of sales) {
            if (remaining.lte(0))
                break;
            const due = saleBalance(sale);
            if (due.lte(0))
                continue;
            const part = Prisma.Decimal.min(due, remaining);
            const partAmount = round4(part.div(exchangeRate));
            await applySalePayment(tx, sale, { methodId: method.id, accountId: account.id, amount: partAmount, currencyCode: input.currencyCode, exchangeRate, amountKhr: part, referenceNo: input.referenceNo, notes: input.notes }, userId, false);
            applied.push({ saleNo: sale.saleNo, amountKhr: part.toFixed(0) });
            remaining = remaining.sub(part);
        }
        let openingKhr = ZERO;
        if (remaining.gt(0) && customer.openingBalanceKhr.gt(0)) {
            openingKhr = Prisma.Decimal.min(remaining, customer.openingBalanceKhr);
            await tx.customer.update({ where: { id: customerId }, data: { openingBalanceKhr: customer.openingBalanceKhr.sub(openingKhr) } });
            applied.push({ saleNo: "Opening balance", amountKhr: openingKhr.toFixed(0) });
        }
        // One receipt in the account, split so statements can tell sale payments from opening-balance payments.
        const openingAmount = round4(openingKhr.div(exchangeRate));
        const salesAmount = D(input.amount).sub(openingAmount);
        const description = `Debt payment · ${customer.customerName}`;
        if (salesAmount.gt(0)) {
            await recordCash(tx, { cashAccountId: account.id, type: "SALE_PAYMENT", direction: "IN", amount: salesAmount, currencyCode: input.currencyCode, amountKhr: amountKhr.sub(openingKhr), referenceType: "CUSTOMER", referenceId: customerId, description, userId });
        }
        if (openingKhr.gt(0)) {
            await recordCash(tx, { cashAccountId: account.id, type: "SALE_PAYMENT", direction: "IN", amount: openingAmount, currencyCode: input.currencyCode, amountKhr: openingKhr, referenceType: "CUSTOMER_OPENING", referenceId: customerId, description: `${description} (opening balance)`, userId });
        }
        await audit(tx, { userId, action: "COLLECT", entityType: "customer", entityId: customerId, newValues: { ...input, allocations: applied } });
        return applied;
    });
    const row = await prisma.customer.findUniqueOrThrow({ where: { id: customerId } });
    return { customer: await one(row), allocations };
}
//# sourceMappingURL=customers.service.js.map