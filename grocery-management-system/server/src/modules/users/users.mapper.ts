import type { User } from "@grocery/shared";
import type { Prisma } from "@prisma/client";

export const userInclude = { roles: { include: { role: { select: { id: true, roleName: true } } } } } satisfies Prisma.UserInclude;

export const toUser = (row: Prisma.UserGetPayload<{ include: typeof userInclude }>): User => ({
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
