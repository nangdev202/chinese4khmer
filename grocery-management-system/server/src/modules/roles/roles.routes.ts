import { ALL_PERMISSIONS, PERMISSIONS, type Permission, type Role } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { HttpError } from "../../lib/http-error.js";
import { idParams, optionalText, requiredText } from "../../lib/validators.js";
import { currentUser, requirePermission } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validation.middleware.js";

export const rolesRouter = Router();

const roleInclude = { _count: { select: { users: true } } } satisfies Prisma.RoleInclude;
type RoleRow = Prisma.RoleGetPayload<{ include: typeof roleInclude }>;

const toRole = ({ _count, createdAt, updatedAt, permissions, ...rest }: RoleRow): Role => ({
  ...rest,
  permissions: permissions as Permission[],
  userCount: _count.users,
  createdAt: createdAt.toISOString(),
  updatedAt: updatedAt.toISOString(),
});

const roleSchema = z.object({
  name: requiredText("Name", 40),
  description: optionalText(200),
  permissions: z.array(z.enum(ALL_PERMISSIONS as [Permission, ...Permission[]])).transform((list) => [...new Set(list)]),
});

// Listing roles is needed by the users screen; changing them requires users:manage.
rolesRouter.get(
  "/",
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (_request, response) => {
    const rows = await prisma.role.findMany({ include: roleInclude, orderBy: { name: "asc" } });
    response.json({ data: rows.map(toRole) });
  }),
);

rolesRouter.post(
  "/",
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ body: roleSchema }),
  asyncHandler(async (request, response) => {
    const row = await prisma.role.create({ data: request.body, include: roleInclude });
    response.status(201).json({ data: toRole(row) });
  }),
);

rolesRouter.patch(
  "/:id",
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ params: idParams, body: roleSchema.partial() }),
  asyncHandler(async (request, response) => {
    const body = request.body as Partial<z.infer<typeof roleSchema>>;
    // Guard against locking everyone out: the editor's own role must keep users:manage.
    const me = await prisma.user.findUniqueOrThrow({ where: { id: currentUser(request).id }, select: { roleId: true } });
    if (me.roleId === request.params.id && body.permissions && !body.permissions.includes(PERMISSIONS.USERS_MANAGE)) {
      throw HttpError.badRequest("You cannot remove user management from your own role", "SELF_LOCKOUT");
    }
    const row = await prisma.role.update({ where: { id: request.params.id }, data: body, include: roleInclude });
    response.json({ data: toRole(row) });
  }),
);

rolesRouter.delete(
  "/:id",
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    const count = await prisma.user.count({ where: { roleId: request.params.id } });
    if (count > 0) throw HttpError.conflict(`This role is assigned to ${count} user(s). Reassign them first.`, "ROLE_IN_USE");
    await prisma.role.delete({ where: { id: request.params.id } });
    response.status(204).end();
  }),
);
