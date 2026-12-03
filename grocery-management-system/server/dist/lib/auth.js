import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { prisma } from "../config/database.js";
const BCRYPT_ROUNDS = 10;
export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);
export const verifyPassword = (password, hash) => bcrypt.compare(password, hash);
/** Session tokens are 256 random bits; only their SHA-256 hash is stored in user_sessions. */
export const hashToken = (token) => createHash("sha256").update(token).digest("hex");
export async function createSession(userId, meta) {
    const token = randomBytes(32).toString("base64url");
    await prisma.userSession.create({
        data: {
            userId,
            tokenHash: hashToken(token),
            expiresAt: new Date(Date.now() + env.SESSION_HOURS * 3_600_000),
            ipAddress: meta.ipAddress?.slice(0, 45) ?? null,
            userAgent: meta.userAgent?.slice(0, 255) ?? null,
        },
    });
    return token;
}
/** Revokes every open session of a user, optionally keeping one (the current device). */
export function revokeSessions(client, userId, exceptTokenHash) {
    return client.userSession.updateMany({
        where: { userId, revokedAt: null, ...(exceptTokenHash ? { NOT: { tokenHash: exceptTokenHash } } : {}) },
        data: { revokedAt: new Date() },
    });
}
export function sessionCookieOptions() {
    return {
        httpOnly: true,
        sameSite: "lax",
        secure: env.NODE_ENV === "production",
        path: "/",
        maxAge: env.SESSION_HOURS * 60 * 60 * 1000,
    };
}
export const userWithRoles = {
    roles: { include: { role: { include: { permissions: { include: { permission: { select: { permissionKey: true } } } } } } } },
};
/** The signed-in user with the union of their roles' permissions. */
export function toAuthUser(user) {
    const permissions = new Set();
    for (const { role } of user.roles)
        for (const { permission } of role.permissions)
            permissions.add(permission.permissionKey);
    return {
        id: user.id.toString(),
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        roles: user.roles.map(({ role }) => role.roleName),
        permissions: [...permissions],
    };
}
//# sourceMappingURL=auth.js.map