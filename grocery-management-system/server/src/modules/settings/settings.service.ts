import { BASE_CURRENCY, type CashAccount, type CurrencyCode, type StoreSettings } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { audit, D, invalidateStoreContext, num, STORE_SETTINGS, storeContext, usdRate } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import type { Actor } from "../../lib/http.js";
import { rateInclude, toCurrency, toMethod, toRate, toWarehouse } from "./settings.mapper.js";
import type { AccountInput, AccountUpdateInput, MethodInput, RateInput, SettingsInput } from "./settings.schema.js";

// ─── Store settings ──────────────────────────────────────────────────────────

export async function getStoreSettings(): Promise<StoreSettings> {
  const { settings } = await storeContext();
  return { ...settings, usdRate: num(await usdRate()) };
}

/** Store columns go to `stores`; everything else is merged into the JSON settings row. */
export async function updateStoreSettings(input: SettingsInput, actor: Actor) {
  const before = await getStoreSettings();
  const { storeId } = await storeContext();
  const { storeName, storeCode, phone, email, address, timezone, ...changes } = input;
  // Merge so fields an older client omits keep their value.
  const previous = await prisma.storeSetting.findUnique({ where: { storeId_settingKey: { storeId, settingKey: STORE_SETTINGS } } });
  const extra = { ...((previous?.settingValue as Record<string, unknown> | null) ?? {}), ...Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)) } as Prisma.InputJsonObject;
  await prisma.$transaction([
    prisma.store.update({ where: { id: storeId }, data: { storeName, storeCode, phone: phone || null, email: email || null, address: address || null, timezone } }),
    prisma.storeSetting.upsert({
      where: { storeId_settingKey: { storeId, settingKey: STORE_SETTINGS } },
      create: { storeId, settingKey: STORE_SETTINGS, settingValue: extra, updatedBy: actor.userId },
      update: { settingValue: extra, updatedBy: actor.userId },
    }),
  ]);
  invalidateStoreContext();
  const after = await getStoreSettings();
  await audit(prisma, { userId: actor.userId, action: "UPDATE", entityType: "store_settings", oldValues: before, newValues: after, ipAddress: actor.ip });
  return after;
}

// ─── Currencies and exchange rates ───────────────────────────────────────────

export async function listCurrencies() {
  return (await prisma.currency.findMany({ where: { isActive: true }, orderBy: { currencyCode: "asc" } })).map(toCurrency);
}

export async function listExchangeRates() {
  return (await prisma.exchangeRate.findMany({ orderBy: [{ effectiveAt: "desc" }, { id: "desc" }], take: 50, include: rateInclude })).map(toRate);
}

/** Rates are history: a new rate applies from its effective time; old documents keep their own rate. */
export async function addExchangeRate(input: RateInput, actor: Actor) {
  const row = await prisma.exchangeRate.create({
    data: { fromCurrencyCode: input.from, toCurrencyCode: BASE_CURRENCY, rate: D(input.rate), effectiveAt: input.effectiveAt ? new Date(input.effectiveAt) : new Date(), source: input.source || "Manual", createdBy: actor.userId },
    include: rateInclude,
  });
  await audit(prisma, { userId: actor.userId, action: "CREATE", entityType: "exchange_rate", entityId: row.id, newValues: { from: input.from, rate: input.rate }, ipAddress: actor.ip });
  return toRate(row);
}

// ─── Payment methods ─────────────────────────────────────────────────────────

export async function listPaymentMethods() {
  return (await prisma.paymentMethod.findMany({ orderBy: { id: "asc" } })).map(toMethod);
}

export async function createPaymentMethod(input: MethodInput) {
  return toMethod(await prisma.paymentMethod.create({ data: { methodCode: input.code, methodName: input.name, cashAccountType: input.accountType, isActive: input.isActive } }));
}

export async function updatePaymentMethod(id: bigint, input: Partial<MethodInput>) {
  return toMethod(await prisma.paymentMethod.update({ where: { id }, data: { methodCode: input.code, methodName: input.name, cashAccountType: input.accountType, isActive: input.isActive } }));
}

// ─── Cash accounts ───────────────────────────────────────────────────────────

/** Balances in each account's own currency: money in minus money out. */
export async function cashAccountsWithBalances(includeInactive = false): Promise<CashAccount[]> {
  const accounts = await prisma.cashAccount.findMany({ where: includeInactive ? {} : { isActive: true }, orderBy: { id: "asc" } });
  const sums = await prisma.cashTransaction.groupBy({ by: ["cashAccountId", "direction", "currencyCode"], _sum: { amount: true, amountKhr: true } });
  return accounts.map((account) => {
    let balance = D(0);
    for (const sum of sums.filter((s) => s.cashAccountId === account.id)) {
      // Same currency: use the amount. Otherwise convert through KHR at the transaction-time rate.
      const value = sum.currencyCode === account.currencyCode ? D(sum._sum.amount ?? 0) : account.currencyCode === BASE_CURRENCY ? D(sum._sum.amountKhr ?? 0) : D(0);
      balance = sum.direction === "IN" ? balance.add(value) : balance.sub(value);
    }
    return { id: account.id.toString(), name: account.accountName, type: account.accountType, currencyCode: account.currencyCode as CurrencyCode, isActive: account.isActive, balance: num(balance) };
  });
}

export async function createCashAccount(input: AccountInput): Promise<CashAccount> {
  const row = await prisma.cashAccount.create({ data: { accountName: input.name, accountType: input.type, currencyCode: input.currencyCode, isActive: input.isActive } });
  return { id: row.id.toString(), name: row.accountName, type: row.accountType, currencyCode: row.currencyCode as CurrencyCode, isActive: row.isActive, balance: 0 };
}

export async function updateCashAccount(id: bigint, input: AccountUpdateInput) {
  await prisma.cashAccount.update({ where: { id }, data: { accountName: input.name, isActive: input.isActive } });
  const account = (await cashAccountsWithBalances(true)).find((a) => a.id === id.toString());
  if (!account) throw HttpError.notFound();
  return account;
}

// ─── Warehouses ──────────────────────────────────────────────────────────────

export async function listWarehouses() {
  return (await prisma.warehouse.findMany({ where: { isActive: true }, orderBy: [{ isDefault: "desc" }, { id: "asc" }] })).map(toWarehouse);
}
