import { BASE_CURRENCY, DEFAULT_STORE_SETTINGS } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { prisma } from "../config/database.js";
import { HttpError } from "./http-error.js";
import { localDay } from "./time.js";
export const D = (value) => new Prisma.Decimal(value);
export const ZERO = D(0);
export const num = (value) => (value == null ? 0 : typeof value === "number" ? value : value.toNumber());
export const str = (value) => (value == null ? null : value.toString());
/** Base-currency amounts are stored with 2 decimals. */
export const round2 = (value) => value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
export const round4 = (value) => value.toDecimalPlaces(4, Prisma.Decimal.ROUND_HALF_UP);
/** Rounds a KHR amount to the nearest `step` riel (e.g. 100). */
export function roundKhr(value, step = 1) {
    if (step <= 1)
        return value.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
    return value.div(step).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).mul(step);
}
export const runInTransaction = (work) => prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 20_000, maxWait: 10_000 });
const STORE_SETTINGS_KEY = "store";
let cachedContext = null;
/** The single store, its default warehouse and settings. Cached for 30 s; cleared on settings changes. */
export async function storeContext(client = prisma) {
    if (cachedContext && Date.now() - cachedContext.at < 30_000)
        return cachedContext.value;
    const store = await client.store.findFirst({ where: { isActive: true }, orderBy: { id: "asc" } });
    if (!store)
        throw new HttpError(503, "STORE_NOT_CONFIGURED", "No store is set up yet. Run the database seed (npm run db:seed).");
    const warehouse = (await client.warehouse.findFirst({ where: { storeId: store.id, isDefault: true, isActive: true } })) ??
        (await client.warehouse.findFirst({ where: { storeId: store.id, isActive: true }, orderBy: { id: "asc" } }));
    if (!warehouse)
        throw new HttpError(503, "STORE_NOT_CONFIGURED", "The store has no warehouse. Run the database seed (npm run db:seed).");
    const row = await client.storeSetting.findUnique({ where: { storeId_settingKey: { storeId: store.id, settingKey: STORE_SETTINGS_KEY } } });
    const extra = { ...DEFAULT_STORE_SETTINGS, ...(row?.settingValue ?? {}) };
    const value = {
        storeId: store.id,
        warehouseId: warehouse.id,
        timezone: store.timezone,
        settings: {
            storeName: store.storeName,
            storeCode: store.storeCode,
            phone: store.phone ?? "",
            email: store.email ?? "",
            address: store.address ?? "",
            timezone: store.timezone,
            baseCurrency: store.baseCurrencyCode,
            ...extra,
        },
    };
    cachedContext = { at: Date.now(), value };
    return value;
}
export const STORE_SETTINGS = STORE_SETTINGS_KEY;
export const invalidateStoreContext = () => {
    cachedContext = null;
};
// ─── Exchange rates ──────────────────────────────────────────────────────────
/** KHR per one unit of `currency` at `at` (latest rate effective by then). KHR is always 1. */
export async function rateToKhr(client, currency, at = new Date()) {
    if (currency === BASE_CURRENCY)
        return D(1);
    const row = await client.exchangeRate.findFirst({
        where: { fromCurrencyCode: currency, toCurrencyCode: BASE_CURRENCY, effectiveAt: { lte: at } },
        orderBy: [{ effectiveAt: "desc" }, { id: "desc" }],
    });
    if (!row)
        throw HttpError.badRequest(`No ${currency}→${BASE_CURRENCY} exchange rate is set. Add one in Settings → Currency.`, "NO_EXCHANGE_RATE");
    return row.rate;
}
export async function usdRate(client = prisma) {
    try {
        return await rateToKhr(client, "USD");
    }
    catch {
        return null;
    }
}
export const toKhr = (amount, rate) => round2(D(amount).mul(rate));
// ─── Document numbers ────────────────────────────────────────────────────────
/** Next document number for the store's local day, e.g. `SAL-20261203-0001`. Runs inside the posting transaction. */
export async function nextDocumentNo(tx, prefix, timeZone, at = new Date()) {
    const key = `${prefix}-${localDay(at, timeZone).replaceAll("-", "")}`;
    // Atomic upsert-increment: concurrent tills get distinct numbers, and a rolled-back sale releases its number.
    await tx.$executeRaw `INSERT INTO document_sequences (sequence_key, last_value) VALUES (${key}, 1) ON DUPLICATE KEY UPDATE last_value = last_value + 1`;
    const row = await tx.documentSequence.findUniqueOrThrow({ where: { sequenceKey: key } });
    return `${key}-${String(row.lastValue).padStart(4, "0")}`;
}
/** Next sequential master-data code, e.g. `CUS-00042`. */
export async function nextCode(tx, prefix) {
    await tx.$executeRaw `INSERT INTO document_sequences (sequence_key, last_value) VALUES (${prefix}, 1) ON DUPLICATE KEY UPDATE last_value = last_value + 1`;
    const row = await tx.documentSequence.findUniqueOrThrow({ where: { sequenceKey: prefix } });
    return `${prefix}-${String(row.lastValue).padStart(5, "0")}`;
}
// ─── Cash ────────────────────────────────────────────────────────────────────
/** The payment method and the cash account (by the method's account type and the currency) that receives it. */
export async function resolvePayment(client, paymentMethodId, currency, cashAccountId) {
    const method = await client.paymentMethod.findUnique({ where: { id: paymentMethodId } });
    if (!method || !method.isActive)
        throw HttpError.badRequest("Choose an active payment method", "INVALID_PAYMENT_METHOD");
    if (cashAccountId) {
        const account = await client.cashAccount.findUnique({ where: { id: cashAccountId } });
        if (!account || !account.isActive)
            throw HttpError.badRequest("Choose an active cash account", "INVALID_CASH_ACCOUNT");
        return { method, account };
    }
    const account = (await client.cashAccount.findFirst({ where: { accountType: method.cashAccountType, currencyCode: currency, isActive: true }, orderBy: { id: "asc" } })) ??
        (await client.cashAccount.findFirst({ where: { accountType: method.cashAccountType, isActive: true }, orderBy: { id: "asc" } }));
    if (!account)
        throw HttpError.badRequest(`No active ${method.cashAccountType.toLowerCase().replace("_", " ")} account for ${currency}. Add one in Finance.`, "NO_CASH_ACCOUNT");
    return { method, account };
}
/** The user's open till shift, if any. Cash they handle is tagged with it. */
export function openShiftOf(client, userId) {
    return client.cashShift.findFirst({ where: { userId, status: "OPEN" }, orderBy: { id: "desc" } });
}
/**
 * Appends a cash movement. It is tagged with the acting user's open till shift (unless `shiftId` is
 * given), so the shift's expected drawer cash includes it.
 */
export async function recordCash(tx, entry) {
    if (entry.amount.lte(0))
        return null;
    const shiftId = entry.shiftId !== undefined ? entry.shiftId : ((await openShiftOf(tx, entry.userId))?.id ?? null);
    return tx.cashTransaction.create({
        data: {
            cashAccountId: entry.cashAccountId,
            transactionType: entry.type,
            direction: entry.direction,
            amount: round4(entry.amount),
            currencyCode: entry.currencyCode,
            amountKhr: round2(entry.amountKhr),
            referenceType: entry.referenceType,
            referenceId: entry.referenceId,
            description: entry.description ?? null,
            transactionAt: entry.at ?? new Date(),
            createdBy: entry.userId,
            idempotencyKey: entry.idempotencyKey,
            shiftId,
        },
    });
}
const jsonSafe = (value) => value === undefined ? undefined : JSON.parse(JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
export function audit(client, entry) {
    return client.auditLog.create({
        data: {
            userId: entry.userId == null ? null : BigInt(entry.userId),
            deviceId: entry.deviceId ?? null,
            action: entry.action,
            entityType: entry.entityType,
            entityId: entry.entityId ?? null,
            oldValues: jsonSafe(entry.oldValues),
            newValues: jsonSafe(entry.newValues),
            ipAddress: entry.ipAddress?.slice(0, 45) ?? null,
        },
    });
}
/** Derives UNPAID/PARTIAL/PAID from what is owed and what was paid. */
export function paymentStatusOf(owed, paid) {
    if (paid.gte(owed))
        return "PAID";
    return paid.gt(0) ? "PARTIAL" : "UNPAID";
}
//# sourceMappingURL=db.js.map