import type { AuditLogEntry, Permission, Role } from "@grocery/shared";
import type { Prisma } from "@prisma/client";

export const roleInclude = {
  permissions: { include: { permission: { select: { permissionKey: true } } } },
  _count: { select: { users: true } },
} satisfies Prisma.RoleInclude;

export const toRole = (row: Prisma.RoleGetPayload<{ include: typeof roleInclude }>): Role => ({
  id: row.id.toString(),
  name: row.roleName,
  description: row.description,
  isSystem: row.isSystem,
  permissions: row.permissions.map((p) => p.permission.permissionKey as Permission),
  userCount: row._count.users,
});

export const toAuditEntry = (row: Prisma.AuditLogGetPayload<{ include: { user: { select: { fullName: true } } } }>): AuditLogEntry => ({
  id: row.id.toString(),
  action: row.action,
  entityType: row.entityType,
  entityId: row.entityId?.toString() ?? null,
  user: row.user?.fullName ?? null,
  oldValues: row.oldValues,
  newValues: row.newValues,
  ipAddress: row.ipAddress,
  createdAt: row.createdAt.toISOString(),
});
