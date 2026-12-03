import { ITEM_PROMOTION_TYPES, promotionLabel } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { D, nextDocumentNo, num, rateToKhr, runInTransaction, storeContext, ZERO } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { orderDetailInclude, orderListInclude, toOnlineOrder } from "../online-orders/online-orders.mapper.js";
import { orderable, stockAvailability } from "../online-orders/online-orders.service.js";
import { saleListInclude, toSale } from "../sales/sales.mapper.js";
import { customerBalances, loadSale, quoteSale } from "../sales/sales.service.js";
import { customerStatement } from "../statements/statements.service.js";
import { rulesFor } from "../promotions/promotions.service.js";
import { shopProductInclude, shopProductWhere, toShopProduct } from "./shop.mapper.js";
// ─── Store info ──────────────────────────────────────────────────────────────
export async function shopInfo(customerId) {
    const { settings } = await storeContext();
    const usd = await rateToKhr(prisma, "USD").catch(() => null);
    const rules = settings.onlineShopEnabled ? await rulesFor(prisma, { at: new Date(), channel: "ONLINE", customer: await promotionCustomer(customerId) }) : [];
    const banner = rules.filter((r) => !r.couponCode && (!ITEM_PROMOTION_TYPES.includes(r.type) || r.scope === "ALL"));
    return {
        storeName: settings.storeName,
        phone: settings.phone,
        email: settings.email,
        address: settings.address,
        enabled: settings.onlineShopEnabled,
        pickup: settings.onlinePickup,
        delivery: settings.onlineDelivery,
        minOrderKhr: settings.onlineMinOrderKhr,
        allowAccount: settings.onlineAllowAccount && settings.allowCreditSales,
        showStockQuantity: settings.onlineShowStockQuantity,
        notice: settings.onlineNotice,
        usdRate: usd ? num(usd) : 0,
        promotions: banner.map((r) => ({ name: r.name, label: promotionLabel(r) })),
    };
}
async function promotionCustomer(customerId) {
    if (!customerId)
        return null;
    const customer = await prisma.customer.findUnique({ where: { id: customerId }, select: { id: true, priceType: true } });
    return customer ? { id: customer.id, priceType: customer.priceType } : null;
}
/** Live online promotions for this shopper (no coupon), for "on sale" prices and badges. */
const shopRules = async (customerId) => rulesFor(prisma, { at: new Date(), channel: "ONLINE", customer: await promotionCustomer(customerId) });
export async function assertShopOpen() {
    const { settings } = await storeContext();
    if (!settings.onlineShopEnabled)
        throw new HttpError(503, "SHOP_CLOSED", "The online shop is closed right now. Please visit or call the store.");
    return settings;
}
/** Wholesale customers see wholesale prices; guests and everyone else see retail. */
async function priceTypeOf(customerId) {
    if (!customerId)
        return "RETAIL";
    return (await prisma.customer.findUnique({ where: { id: customerId }, select: { priceType: true } }))?.priceType ?? "RETAIL";
}
// ─── Catalog ─────────────────────────────────────────────────────────────────
export async function listCategories() {
    await assertShopOpen();
    const [categories, counts] = await Promise.all([
        prisma.category.findMany({ where: { isActive: true }, orderBy: { categoryName: "asc" } }),
        prisma.product.groupBy({ by: ["categoryId"], where: shopProductWhere, _count: { _all: true } }),
    ]);
    const countOf = (id) => counts.find((c) => c.categoryId === id)?._count._all ?? 0;
    return categories
        .map((c) => ({ id: c.id.toString(), name: c.categoryName, parentId: c.parentId?.toString() ?? null, productCount: countOf(c.id) + categories.filter((child) => child.parentId === c.id).reduce((sum, child) => sum + countOf(child.id), 0) }))
        .filter((c) => c.productCount > 0);
}
export async function listProducts(query, customerId) {
    const settings = await assertShopOpen();
    const categoryIds = query.categoryId ? [query.categoryId, ...(await prisma.category.findMany({ where: { parentId: query.categoryId }, select: { id: true } })).map((c) => c.id)] : undefined;
    const where = {
        ...shopProductWhere,
        categoryId: categoryIds ? { in: categoryIds } : undefined,
        OR: query.search
            ? [{ productName: { contains: query.search } }, { sku: { contains: query.search } }, { brand: { brandName: { contains: query.search } } }, { units: { some: { barcodes: { some: { barcode: query.search } } } } }]
            : undefined,
    };
    const [rows, total, saleType, usdRate, rules] = await Promise.all([
        prisma.product.findMany({ where, include: shopProductInclude, orderBy: query.sort === "newest" ? { createdAt: "desc" } : { productName: "asc" }, ...toSkipTake(query) }),
        prisma.product.count({ where }),
        priceTypeOf(customerId),
        rateToKhr(prisma, "USD").catch(() => D(0)),
        shopRules(customerId),
    ]);
    const availability = await stockAvailability(prisma, rows.map((r) => r.id));
    const data = rows.map((row) => toShopProduct(row, { saleType, usdRate, availability: availability.get(row.id), showQuantity: settings.onlineShowStockQuantity, rules }));
    return { data, meta: buildPaginationMeta(query, total) };
}
export async function getProduct(productId, customerId) {
    const settings = await assertShopOpen();
    const row = await prisma.product.findFirst({ where: { ...shopProductWhere, id: productId }, include: shopProductInclude });
    if (!row)
        throw HttpError.notFound("This product isn't available online");
    const [saleType, usdRate, availability, rules] = await Promise.all([priceTypeOf(customerId), rateToKhr(prisma, "USD").catch(() => D(0)), stockAvailability(prisma, [row.id]), shopRules(customerId)]);
    return toShopProduct(row, { saleType, usdRate, availability: availability.get(row.id), showQuantity: settings.onlineShowStockQuantity, rules });
}
// ─── Cart ────────────────────────────────────────────────────────────────────
/** Server prices plus stock checks for a cart. Used for the cart page and again when ordering. */
async function priceCart(client, items, customerId, couponCode) {
    const { settings } = await storeContext(client);
    const quote = await quoteSale(client, { customerId: customerId ?? null, items: items.map((i) => ({ ...i, discount: 0 })), discount: 0, couponCode }, { channel: "ONLINE" });
    const availability = await stockAvailability(client, [...new Set(quote.lines.map((l) => l.unit.productId))]);
    // One product can be in the cart in several units (a can and a 6-pack): check the total.
    const wanted = new Map();
    for (const line of quote.lines)
        wanted.set(line.unit.productId, (wanted.get(line.unit.productId) ?? ZERO).add(D(line.item.quantity).mul(line.unit.conversionToBase)));
    const problems = [];
    const lines = quote.lines.map((line, index) => {
        const canOrder = orderable(availability.get(line.unit.productId));
        const inUnits = canOrder === null ? null : canOrder.div(line.unit.conversionToBase).toDecimalPlaces(3, Prisma.Decimal.ROUND_DOWN);
        let problem = null;
        if (canOrder !== null && wanted.get(line.unit.productId).gt(canOrder)) {
            problem = canOrder.lte(0) ? "Sold out" : `Only ${inUnits.toString()} ${line.unit.unit.unitSymbol} left`;
            problems.push(`${line.unit.product.productName}: ${problem.toLowerCase()}`);
        }
        return {
            productUnitId: line.unit.id.toString(),
            productId: line.unit.productId.toString(),
            name: line.unit.product.productName,
            unitSymbol: line.unit.unit.unitSymbol,
            quantity: line.item.quantity,
            unitPrice: num(line.unitPriceKhr),
            lineTotal: num(quote.pricing.lines[index].lineTotal),
            available: settings.onlineShowStockQuantity && inUnits !== null ? num(inUnits) : null,
            problem,
        };
    });
    if (settings.onlineMinOrderKhr > 0 && quote.total.lt(settings.onlineMinOrderKhr))
        problems.push(`The minimum order is ${settings.onlineMinOrderKhr.toLocaleString("en-US")} ៛`);
    const result = {
        lines,
        subtotal: num(quote.pricing.subtotal),
        discount: num(quote.pricing.discount),
        tax: num(quote.pricing.tax),
        total: num(quote.total),
        minOrderKhr: settings.onlineMinOrderKhr,
        problems,
        promotions: quote.promotions,
        coupon: quote.couponCode
            ? quote.promotions.some((p) => p.couponCode)
                ? { code: quote.couponCode, applied: true, message: null }
                : { code: quote.couponCode, applied: false, message: customerId ? "This code doesn't apply to your cart" : "This code doesn't apply to your cart, or needs you to sign in" }
            : null,
    };
    return { result, quote };
}
export async function quoteCart(input, customerId) {
    await assertShopOpen();
    return (await priceCart(prisma, input.items, customerId, input.couponCode)).result;
}
// ─── Orders ──────────────────────────────────────────────────────────────────
/**
 * Places an order at today's prices. Stock is not taken yet, but it is claimed: later orders can't
 * buy what open orders already hold. Retrying with the same clientOrderId returns the same order.
 */
export async function placeOrder(input, customerId) {
    const settings = await assertShopOpen();
    if (input.fulfilment === "PICKUP" && !settings.onlinePickup)
        throw HttpError.badRequest("Pickup isn't available right now", "FULFILMENT_UNAVAILABLE");
    if (input.fulfilment === "DELIVERY" && !settings.onlineDelivery)
        throw HttpError.badRequest("Delivery isn't available right now", "FULFILMENT_UNAVAILABLE");
    const orderId = await runInTransaction(async (tx) => {
        if (input.clientOrderId) {
            const existing = await tx.onlineOrder.findUnique({ where: { clientOrderId: input.clientOrderId } });
            if (existing && existing.customerId === customerId)
                return existing.id;
        }
        // Serialize orders for the same products so two shoppers can't claim the last item twice.
        const units = await tx.productUnit.findMany({ where: { id: { in: input.items.map((i) => i.productUnitId) } }, select: { productId: true } });
        if (units.length)
            await tx.$queryRaw `SELECT id FROM products WHERE id IN (${Prisma.join([...new Set(units.map((u) => u.productId))])}) FOR UPDATE`;
        const { result, quote } = await priceCart(tx, input.items, customerId, input.couponCode);
        if (result.problems.length)
            throw HttpError.conflict(result.problems.join(". "), "CART_PROBLEM");
        if (result.coupon && !result.coupon.applied)
            throw HttpError.conflict(result.coupon.message ?? "This coupon code can't be used", "COUPON_INVALID");
        if (input.paymentPreference === "ACCOUNT") {
            if (!settings.onlineAllowAccount || !settings.allowCreditSales)
                throw HttpError.badRequest("Paying on account isn't available online", "ACCOUNT_UNAVAILABLE");
            const customer = await tx.customer.findUniqueOrThrow({ where: { id: customerId } });
            const balance = (await customerBalances(tx, [customerId])).get(customerId) ?? ZERO;
            if (balance.add(quote.total).gt(customer.creditLimitKhr))
                throw HttpError.badRequest("This order is more than your available store credit. Choose cash or transfer.", "CREDIT_LIMIT_EXCEEDED");
        }
        const { timezone } = await storeContext(tx);
        const order = await tx.onlineOrder.create({
            data: {
                orderNo: await nextDocumentNo(tx, "WEB", timezone),
                clientOrderId: input.clientOrderId ?? null,
                customerId,
                fulfilment: input.fulfilment,
                paymentPreference: input.paymentPreference,
                saleType: quote.saleType,
                contactName: input.contactName,
                contactPhone: input.contactPhone,
                deliveryAddress: input.fulfilment === "DELIVERY" ? (input.deliveryAddress ?? null) : null,
                preferredTime: input.preferredTime ?? null,
                notes: input.notes ?? null,
                subtotal: quote.pricing.subtotal,
                discountAmount: quote.pricing.discount,
                taxAmount: quote.pricing.tax,
                totalKhr: quote.total,
                couponCode: quote.couponCode,
                orderDiscount: D(quote.promotionOrderDiscount),
                appliedPromotions: quote.promotions,
                placedAt: new Date(),
                items: {
                    create: quote.lines.map((line, index) => ({
                        productId: line.unit.productId,
                        productUnitId: line.unit.id,
                        productNameSnapshot: line.unit.product.productName,
                        unitSymbolSnapshot: line.unit.unit.unitSymbol,
                        quantity: D(line.item.quantity),
                        conversionToBaseSnapshot: line.unit.conversionToBase,
                        unitPrice: line.unitPriceKhr,
                        discount: D(quote.promotionLineDiscounts[index] ?? 0),
                        lineTotal: quote.pricing.lines[index].lineTotal,
                    })),
                },
            },
        });
        return order.id;
    });
    return getMyOrder(customerId, orderId);
}
export async function listMyOrders(customerId, query) {
    const where = {
        customerId,
        status: query.status === "open" ? { in: ["PENDING", "CONFIRMED", "READY", "OUT_FOR_DELIVERY"] } : query.status === "done" ? { in: ["COMPLETED", "CANCELLED"] } : undefined,
    };
    const [rows, total] = await Promise.all([prisma.onlineOrder.findMany({ where, include: orderListInclude, orderBy: { placedAt: "desc" }, ...toSkipTake(query) }), prisma.onlineOrder.count({ where })]);
    return { data: rows.map(toOnlineOrder), meta: buildPaginationMeta(query, total) };
}
export async function getMyOrder(customerId, orderId) {
    const row = await prisma.onlineOrder.findFirst({ where: { id: orderId, customerId }, include: orderDetailInclude });
    if (!row)
        throw HttpError.notFound("Order not found");
    return toOnlineOrder(row);
}
/** Shoppers can cancel until the store confirms; after that they call the store. */
export async function cancelMyOrder(customerId, orderId, input) {
    await runInTransaction(async (tx) => {
        await tx.$queryRaw `SELECT id FROM online_orders WHERE id = ${orderId} FOR UPDATE`;
        const order = await tx.onlineOrder.findFirst({ where: { id: orderId, customerId } });
        if (!order)
            throw HttpError.notFound("Order not found");
        if (order.status !== "PENDING")
            throw HttpError.conflict("The store is already preparing this order. Please call the store to change or cancel it.", "INVALID_STATUS");
        await tx.onlineOrder.update({ where: { id: orderId }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelledByCustomer: true, cancelReason: input.reason ?? "Cancelled by customer" } });
    });
    return getMyOrder(customerId, orderId);
}
// ─── Account history ─────────────────────────────────────────────────────────
export async function myPurchases(customerId, query) {
    const where = { customerId, saleStatus: { not: "DRAFT" } };
    const [rows, total] = await Promise.all([prisma.sale.findMany({ where, include: saleListInclude, orderBy: { soldAt: "desc" }, ...toSkipTake(query) }), prisma.sale.count({ where })]);
    return { data: rows.map(toSale), meta: buildPaginationMeta(query, total) };
}
export async function myPurchase(customerId, saleId) {
    const sale = await prisma.sale.findFirst({ where: { id: saleId, customerId }, select: { id: true } });
    if (!sale)
        throw HttpError.notFound("Receipt not found");
    return loadSale(sale.id);
}
export const myStatement = (customerId, range) => customerStatement(customerId, range);
//# sourceMappingURL=shop.service.js.map