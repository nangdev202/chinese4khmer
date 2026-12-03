import type { CustomerOnlineAccess } from "@grocery/shared";
import { prisma } from "../../config/database.js";
import { audit, nextCode, runInTransaction, ZERO } from "../../lib/db.js";
import { hashPassword, hashToken, verifyPassword } from "../../lib/auth.js";
import { HttpError } from "../../lib/http-error.js";
import type { Actor } from "../../lib/http.js";
import { customerBalances } from "../sales/sales.service.js";
import { createShopSession } from "./shop-auth.js";
import { toShopCustomer } from "./shop.mapper.js";
import { normalizePhone, type OnlineAccessInput, type RegisterInput, type ShopLoginInput, type ShopPasswordInput, type ShopProfileInput } from "./shop.schema.js";

type ClientInfo = { ipAddress: string | null; userAgent: string | null };

/** Customers whose stored phone (any formatting) is this number. */
async function customersWithPhone(digits: string) {
  const candidates = await prisma.customer.findMany({ where: { phone: { contains: digits.slice(-6) } }, select: { id: true, phone: true } });
  return candidates.filter((c) => c.phone && normalizePhone(c.phone) === digits);
}

export async function shopCustomer(customerId: bigint) {
  const customer = await prisma.customer.findUniqueOrThrow({ where: { id: customerId }, include: { account: { select: { loginPhone: true } } } });
  const balance = (await customerBalances(prisma, [customerId])).get(customerId) ?? ZERO;
  return toShopCustomer(customer, balance, customer.account?.loginPhone ?? customer.phone ?? "");
}

/**
 * A new shopper: creates a customer record and its online account. A phone number that already
 * belongs to a store customer can't self-register (that would expose their account); staff enable it.
 */
export async function register(input: RegisterInput, client: ClientInfo) {
  if (await prisma.customerAccount.findUnique({ where: { loginPhone: input.phone } })) {
    throw HttpError.conflict("This phone number already has an account. Sign in instead.", "ACCOUNT_EXISTS");
  }
  if ((await customersWithPhone(input.phone)).length > 0) {
    throw HttpError.conflict("This phone number is already registered as a customer at the store. Ask the store to turn on online access for you.", "CUSTOMER_EXISTS");
  }
  const passwordHash = await hashPassword(input.password);
  const account = await runInTransaction(async (tx) => {
    const customer = await tx.customer.create({
      data: { customerCode: await nextCode(tx, "CUS"), customerName: input.name, phone: input.phone, email: input.email ?? null, address: input.address ?? null, notes: "Registered in the online shop" },
    });
    return tx.customerAccount.create({ data: { customerId: customer.id, loginPhone: input.phone, passwordHash, lastLoginAt: new Date() } });
  });
  const token = await createShopSession(account.id, client);
  return { customer: await shopCustomer(account.customerId), token };
}

export async function login(input: ShopLoginInput, client: ClientInfo) {
  const account = await prisma.customerAccount.findUnique({ where: { loginPhone: input.phone }, include: { customer: { select: { isActive: true } } } });
  // Same message for unknown phone and wrong password, so accounts can't be discovered.
  if (!account || !(await verifyPassword(input.password, account.passwordHash))) throw HttpError.unauthorized("Wrong phone number or password");
  if (!account.isActive || !account.customer.isActive) throw HttpError.forbidden("Online access is turned off for this account. Contact the store.");
  await prisma.customerAccount.update({ where: { id: account.id }, data: { lastLoginAt: new Date() } });
  const token = await createShopSession(account.id, client);
  return { customer: await shopCustomer(account.customerId), token };
}

export async function logout(token: string | undefined) {
  if (token) await prisma.customerSession.updateMany({ where: { tokenHash: hashToken(token), revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function updateProfile(customerId: bigint, input: ShopProfileInput) {
  await prisma.customer.update({ where: { id: customerId }, data: { customerName: input.name, email: input.email ?? null, address: input.address ?? null } });
  return shopCustomer(customerId);
}

/** Changes the password and signs out the shopper's other devices. */
export async function changePassword(accountId: bigint, input: ShopPasswordInput, currentTokenHash: string) {
  const account = await prisma.customerAccount.findUniqueOrThrow({ where: { id: accountId } });
  if (!(await verifyPassword(input.currentPassword, account.passwordHash))) throw HttpError.badRequest("Your current password is wrong", "WRONG_PASSWORD");
  await prisma.$transaction([
    prisma.customerAccount.update({ where: { id: accountId }, data: { passwordHash: await hashPassword(input.newPassword) } }),
    prisma.customerSession.updateMany({ where: { accountId, revokedAt: null, NOT: { tokenHash: currentTokenHash } }, data: { revokedAt: new Date() } }),
  ]);
}

// ─── Staff: online access for a customer ─────────────────────────────────────

export async function getOnlineAccess(customerId: bigint): Promise<CustomerOnlineAccess> {
  const [account, orderCount] = await Promise.all([prisma.customerAccount.findUnique({ where: { customerId } }), prisma.onlineOrder.count({ where: { customerId } })]);
  return {
    enabled: !!account,
    isActive: account?.isActive ?? false,
    loginPhone: account?.loginPhone ?? null,
    lastLoginAt: account?.lastLoginAt?.toISOString() ?? null,
    createdAt: account?.createdAt.toISOString() ?? null,
    orderCount,
  };
}

/** Creates the account (phone defaults to the customer's), resets the password, or turns access on/off. */
export async function setOnlineAccess(customerId: bigint, input: OnlineAccessInput, actor: Actor) {
  const customer = await prisma.customer.findUnique({ where: { id: customerId }, include: { account: true } });
  if (!customer) throw HttpError.notFound("Customer not found");
  const loginPhone = input.phone ?? customer.account?.loginPhone ?? (customer.phone ? normalizePhone(customer.phone) : "");
  if (loginPhone.length < 8) throw HttpError.badRequest("Enter the phone number the customer will sign in with", "PHONE_REQUIRED");
  const owner = await prisma.customerAccount.findUnique({ where: { loginPhone } });
  if (owner && owner.customerId !== customerId) throw HttpError.conflict("Another customer already signs in with this phone number", "PHONE_IN_USE");

  if (!customer.account) {
    if (!input.password) throw HttpError.badRequest("Set a password for the customer's first sign-in", "PASSWORD_REQUIRED");
    await prisma.customerAccount.create({ data: { customerId, loginPhone, passwordHash: await hashPassword(input.password), isActive: input.isActive ?? true } });
  } else {
    const signOut = input.password !== undefined || input.isActive === false || loginPhone !== customer.account.loginPhone;
    await prisma.$transaction([
      prisma.customerAccount.update({
        where: { id: customer.account.id },
        data: { loginPhone, isActive: input.isActive, passwordHash: input.password ? await hashPassword(input.password) : undefined },
      }),
      ...(signOut ? [prisma.customerSession.updateMany({ where: { accountId: customer.account.id, revokedAt: null }, data: { revokedAt: new Date() } })] : []),
    ]);
  }
  await audit(prisma, {
    userId: actor.userId,
    action: customer.account ? "UPDATE_ONLINE_ACCESS" : "ENABLE_ONLINE_ACCESS",
    entityType: "customer",
    entityId: customerId,
    newValues: { loginPhone, isActive: input.isActive, passwordReset: input.password !== undefined },
    ipAddress: actor.ip,
  });
  return getOnlineAccess(customerId);
}
