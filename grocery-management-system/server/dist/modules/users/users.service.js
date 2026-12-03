import { PERMISSIONS } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { hashPassword, revokeSessions } from "../../lib/auth.js";
import { audit, storeContext } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { toUser, userInclude } from "./users.mapper.js";
export async function listUsers(query) {
    const where = query.search
        ? { OR: [{ fullName: { contains: query.search } }, { username: { contains: query.search } }, { email: { contains: query.search } }] }
        : {};
    const [rows, total] = await Promise.all([
        prisma.user.findMany({ where, include: userInclude, orderBy: [{ isActive: "desc" }, { fullName: "asc" }], ...toSkipTake(query) }),
        prisma.user.count({ where }),
    ]);
    return { data: rows.map(toUser), meta: buildPaginationMeta(query, total) };
}
async function adminRoleIds() {
    const roles = await prisma.role.findMany({ where: { permissions: { some: { permission: { permissionKey: PERMISSIONS.USERS_MANAGE } } } }, select: { id: true } });
    return roles.map((role) => role.id);
}
export async function createUser(input, actor) {
    const { storeId } = await storeContext();
    const row = await prisma.user.create({
        data: {
            storeId,
            username: input.username,
            fullName: input.fullName,
            email: input.email ?? null,
            phone: input.phone ?? null,
            passwordHash: await hashPassword(input.password),
            isActive: input.isActive ?? true,
            roles: { create: input.roleIds.map((roleId) => ({ roleId })) },
        },
        include: userInclude,
    });
    await audit(prisma, { userId: actor.userId, action: "CREATE", entityType: "user", entityId: row.id, newValues: toUser(row), ipAddress: actor.ip });
    return toUser(row);
}
export async function updateUser(userId, input, actor) {
    const before = await prisma.user.findUnique({ where: { id: userId }, include: userInclude });
    if (!before)
        throw HttpError.notFound("User not found");
    if (userId === actor.userId) {
        if (input.isActive === false)
            throw HttpError.badRequest("You cannot deactivate your own account", "SELF_LOCKOUT");
        if (input.roleIds) {
            const admins = await adminRoleIds();
            if (!input.roleIds.some((roleId) => admins.includes(roleId)))
                throw HttpError.badRequest("You cannot remove your own access to manage users", "SELF_LOCKOUT");
        }
    }
    const row = await prisma.$transaction(async (tx) => {
        if (input.roleIds) {
            await tx.userRole.deleteMany({ where: { userId } });
            await tx.userRole.createMany({ data: input.roleIds.map((roleId) => ({ userId, roleId })) });
        }
        const updated = await tx.user.update({
            where: { id: userId },
            data: {
                username: input.username,
                fullName: input.fullName,
                email: input.email,
                phone: input.phone,
                isActive: input.isActive,
                passwordHash: input.password ? await hashPassword(input.password) : undefined,
            },
            include: userInclude,
        });
        // A password reset or deactivation signs the user out everywhere.
        if (input.password || input.isActive === false)
            await revokeSessions(tx, userId);
        return updated;
    });
    await audit(prisma, { userId: actor.userId, action: input.password ? "RESET_PASSWORD" : "UPDATE", entityType: "user", entityId: userId, oldValues: toUser(before), newValues: toUser(row), ipAddress: actor.ip });
    return toUser(row);
}
/** Users with history (sales, documents) cannot be deleted; deactivate them instead. */
export async function deleteUser(userId, actor) {
    if (userId === actor.userId)
        throw HttpError.badRequest("You cannot delete your own account", "SELF_LOCKOUT");
    try {
        await prisma.$transaction([prisma.auditLog.updateMany({ where: { userId }, data: { userId: null } }), prisma.user.delete({ where: { id: userId } })]);
    }
    catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
            throw HttpError.conflict("This user has sales or documents on record. Deactivate the account instead.", "USER_HAS_ACTIVITY");
        }
        throw error;
    }
    await audit(prisma, { userId: actor.userId, action: "DELETE", entityType: "user", entityId: userId, ipAddress: actor.ip });
}
/** Signs a user out everywhere (keeps the caller's own current session). */
export async function signOutEverywhere(userId, actor, currentTokenHash) {
    if (!(await prisma.user.findUnique({ where: { id: userId }, select: { id: true } })))
        throw HttpError.notFound("User not found");
    const result = await revokeSessions(prisma, userId, userId === actor.userId ? currentTokenHash : undefined);
    await audit(prisma, { userId: actor.userId, action: "REVOKE_SESSIONS", entityType: "user", entityId: userId, newValues: { revoked: result.count }, ipAddress: actor.ip });
    return { revoked: result.count };
}
//# sourceMappingURL=users.service.js.map