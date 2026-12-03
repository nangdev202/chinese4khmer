import { prisma } from "../../config/database.js";
import { createSession, hashPassword, hashToken, revokeSessions, toAuthUser, userWithRoles, verifyPassword } from "../../lib/auth.js";
import { audit, storeContext } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { toSessionInfo } from "./auth.mapper.js";
import type { ChangePasswordInput, LoginInput, ProfileInput } from "./auth.schema.js";
import type { UserProfile } from "@grocery/shared";

// Compared against for unknown usernames, so they take as long as wrong passwords.
const DUMMY_HASH = await hashPassword("not-a-real-password");

type ClientInfo = { ipAddress: string | null; userAgent: string | null };

/** Checks the credentials and opens a session. Returns the user and the raw session token for the cookie. */
export async function login({ login, password }: LoginInput, client: ClientInfo) {
  const { storeId } = await storeContext();
  const user = login.includes("@")
    ? await prisma.user.findUnique({ where: { email: login }, include: userWithRoles })
    : await prisma.user.findUnique({ where: { storeId_username: { storeId, username: login } }, include: userWithRoles });

  // Same error for unknown user and wrong password, so accounts cannot be enumerated.
  const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) throw HttpError.unauthorized("Incorrect username or password", "INVALID_CREDENTIALS");
  if (!user.isActive) throw HttpError.forbidden("This account has been deactivated", "ACCOUNT_DISABLED");

  const token = await createSession(user.id, client);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit(prisma, { userId: user.id, action: "LOGIN", entityType: "user", entityId: user.id, ipAddress: client.ipAddress });
  return { user: toAuthUser(user), token };
}

export async function logout(token: string | undefined) {
  if (token) await prisma.userSession.updateMany({ where: { tokenHash: hashToken(token), revokedAt: null }, data: { revokedAt: new Date() } });
}

/** Changes the password and signs out every other device that knew the old one. */
export async function changePassword(userId: bigint, input: ChangePasswordInput, currentTokenHash: string | undefined, ip: string | null) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(input.currentPassword, user.passwordHash))) throw HttpError.badRequest("Current password is incorrect", "INVALID_PASSWORD");
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(input.newPassword) } });
  await revokeSessions(prisma, userId, currentTokenHash);
  await audit(prisma, { userId, action: "CHANGE_PASSWORD", entityType: "user", entityId: userId, ipAddress: ip });
}

/** Open (not revoked, not expired) sessions of a user, most recently used first. */
export async function openSessions(userId: bigint, currentTokenHash?: string) {
  const rows = await prisma.userSession.findMany({ where: { userId, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: [{ lastUsedAt: "desc" }, { id: "desc" }] });
  return rows.map((row) => toSessionInfo(row, currentTokenHash));
}

export async function revokeOwnSession(userId: bigint, sessionId: bigint) {
  const result = await prisma.userSession.updateMany({ where: { id: sessionId, userId, revokedAt: null }, data: { revokedAt: new Date() } });
  if (result.count === 0) throw HttpError.notFound("Session not found");
}

const profileInclude = { roles: { include: { role: { select: { roleName: true } } } } } as const;
type ProfileRow = Awaited<ReturnType<typeof loadProfileRow>>;
const loadProfileRow = (userId: bigint) => prisma.user.findUniqueOrThrow({ where: { id: userId }, include: profileInclude });
const toProfile = (row: ProfileRow): UserProfile => ({
  id: row.id.toString(),
  username: row.username,
  fullName: row.fullName,
  email: row.email,
  phone: row.phone,
  roles: row.roles.map((r) => r.role.roleName),
  lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
});

export async function getProfile(userId: bigint) {
  return toProfile(await loadProfileRow(userId));
}

/** Your own name and contact details. Username and roles are changed by an admin. */
export async function updateProfile(userId: bigint, input: ProfileInput, ip: string | null) {
  await prisma.user.update({ where: { id: userId }, data: { fullName: input.fullName, email: input.email ?? null, phone: input.phone ?? null } });
  await audit(prisma, { userId, action: "UPDATE_PROFILE", entityType: "user", entityId: userId, ipAddress: ip });
  return getProfile(userId);
}
