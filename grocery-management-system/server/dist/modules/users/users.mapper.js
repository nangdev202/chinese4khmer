export const userInclude = { roles: { include: { role: { select: { id: true, roleName: true } } } } };
export const toUser = (row) => ({
    id: row.id.toString(),
    username: row.username,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    isActive: row.isActive,
    lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
    roles: row.roles.map(({ role }) => ({ id: role.id.toString(), name: role.roleName })),
    createdAt: row.createdAt.toISOString(),
});
//# sourceMappingURL=users.mapper.js.map