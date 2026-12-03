import { ALL_PERMISSIONS, PERMISSION_INFO, PERMISSIONS, permissionModule, type Permission } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { audit, storeContext } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import type { Actor } from "../../lib/http.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { roleInclude, toAuditEntry, toRole } from "./roles.mapper.js";
import type { AuditListQuery, RoleInput } from "./roles.schema.js";

export async function listRoles() {
  return (await prisma.role.findMany({ include: roleInclude, orderBy: { id: "asc" } })).map(toRole);
}

/** The permission catalog, grouped by module, for the role editor. */
export const permissionCatalog = () => ALL_PERMISSIONS.map((key) => ({ key, module: permissionModule(key), description: PERMISSION_INFO[key] }));

async function permissionIds(keys: Permission[]) {
  const rows = await prisma.permission.findMany({ where: { permissionKey: { in: keys } }, select: { id: true } });
  return rows.map((row) => ({ permissionId: row.id }));
}

export async function createRole(input: RoleInput, actor: Actor) {
  const { storeId } = await storeContext();
  const row = await prisma.role.create({
    data: { storeId, roleName: input.name, description: input.description ?? null, permissions: { create: await permissionIds(input.permissions) } },
    include: roleInclude,
  });
  await audit(prisma, { userId: actor.userId, action: "CREATE", entityType: "role", entityId: row.id, newValues: toRole(row), ipAddress: actor.ip });
  return toRole(row);
}

export async function updateRole(id: bigint, input: Partial<RoleInput>, actor: Actor) {
  const before = await prisma.role.findUnique({ where: { id }, include: roleInclude });
  if (!before) throw HttpError.notFound("Role not found");

  if (input.permissions && !input.permissions.includes(PERMISSIONS.USERS_MANAGE)) {
    // Do not let an admin remove their own way back in.
    const mine = await prisma.userRole.findMany({ where: { userId: actor.userId }, include: { role: { include: roleInclude } } });
    const stillAdmin = mine.some(({ role }) => role.id !== id && toRole(role).permissions.includes(PERMISSIONS.USERS_MANAGE));
    if (mine.some(({ roleId }) => roleId === id) && !stillAdmin) throw HttpError.badRequest("This would remove your own access to manage users", "SELF_LOCKOUT");
  }

  const row = await prisma.$transaction(async (tx) => {
    if (input.permissions) {
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      await tx.rolePermission.createMany({ data: (await permissionIds(input.permissions)).map((p) => ({ roleId: id, ...p })) });
    }
    return tx.role.update({ where: { id }, data: { roleName: input.name, description: input.description }, include: roleInclude });
  });
  await audit(prisma, { userId: actor.userId, action: "UPDATE", entityType: "role", entityId: id, oldValues: toRole(before), newValues: toRole(row), ipAddress: actor.ip });
  return toRole(row);
}

export async function deleteRole(id: bigint, actor: Actor) {
  const role = await prisma.role.findUnique({ where: { id }, include: roleInclude });
  if (!role) throw HttpError.notFound("Role not found");
  if (role.isSystem) throw HttpError.conflict("Built-in roles cannot be deleted", "ROLE_IN_USE");
  if (role._count.users > 0) throw HttpError.conflict(`${role._count.users} user(s) still have this role`, "ROLE_IN_USE");
  await prisma.role.delete({ where: { id } });
  await audit(prisma, { userId: actor.userId, action: "DELETE", entityType: "role", entityId: id, oldValues: toRole(role), ipAddress: actor.ip });
}

export async function listAuditLog(query: AuditListQuery) {
  const where: Prisma.AuditLogWhereInput = { entityType: query.entityType || undefined, action: query.action || undefined };
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({ where, include: { user: { select: { fullName: true } } }, orderBy: { id: "desc" }, ...toSkipTake(query) }),
    prisma.auditLog.count({ where }),
  ]);
  return { data: rows.map(toAuditEntry), meta: buildPaginationMeta(query, total) };
}
