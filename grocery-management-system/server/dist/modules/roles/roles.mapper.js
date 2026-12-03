export const roleInclude = {
    permissions: { include: { permission: { select: { permissionKey: true } } } },
    _count: { select: { users: true } },
};
export const toRole = (row) => ({
    id: row.id.toString(),
    name: row.roleName,
    description: row.description,
    isSystem: row.isSystem,
    permissions: row.permissions.map((p) => p.permission.permissionKey),
    userCount: row._count.users,
});
export const toAuditEntry = (row) => ({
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
//# sourceMappingURL=roles.mapper.js.map