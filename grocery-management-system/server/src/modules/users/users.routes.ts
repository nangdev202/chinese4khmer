import { PERMISSIONS, type User } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { hashPassword } from "../../lib/auth.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, paginationQuerySchema, toSkipTake } from "../../lib/pagination.js";
import { idParams, requiredText, searchText } from "../../lib/validators.js";
import { currentUser, requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { passwordSchema } from "../auth/auth.routes.js";

export const usersRouter = Router();
usersRouter.use(requirePermission(PERMISSIONS.USERS_MANAGE));

const userSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  role: { select: { id: true, name: true } },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

const toUser = (row: UserRow): User => ({
  ...row,
  lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const baseUser = z.object({
  email: z.email("Enter a valid email address").trim().toLowerCase().max(160),
  firstName: requiredText("First name", 60),
  lastName: requiredText("Last name", 60),
  roleId: z.string().min(1, "Role is required"),
  isActive: z.boolean().optional(),
});
const createSchema = baseUser.extend({ password: passwordSchema });
const updateSchema = baseUser.partial().extend({ password: passwordSchema.optional() });
const listSchema = paginationQuerySchema.extend({ search: searchText, roleId: z.string().optional() });

usersRouter.get(
  "/",
  validate({ query: listSchema }),
  asyncHandler(async (request, response) => {
    const query = queryOf<z.infer<typeof listSchema>>(request);
    const where: Prisma.UserWhereInput = {
      ...(query.roleId ? { roleId: query.roleId } : {}),
      ...(query.search
        ? {
            OR: [
              { email: { contains: query.search, mode: "insensitive" } },
              { firstName: { contains: query.search, mode: "insensitive" } },
              { lastName: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [rows, total] = await prisma.$transaction([
      prisma.user.findMany({ where, select: userSelect, orderBy: [{ firstName: "asc" }, { lastName: "asc" }], ...toSkipTake(query) }),
      prisma.user.count({ where }),
    ]);
    response.json({ data: rows.map(toUser), meta: buildPaginationMeta(query, total) });
  }),
);

usersRouter.post(
  "/",
  validate({ body: createSchema }),
  asyncHandler(async (request, response) => {
    const { password, ...data } = request.body as z.infer<typeof createSchema>;
    const row = await prisma.user.create({ data: { ...data, passwordHash: await hashPassword(password) }, select: userSelect });
    response.status(201).json({ data: toUser(row) });
  }),
);

usersRouter.patch(
  "/:id",
  validate({ params: idParams, body: updateSchema }),
  asyncHandler(async (request, response) => {
    const { password, ...data } = request.body as z.infer<typeof updateSchema>;
    const me = currentUser(request);
    if (request.params.id === me.id && (data.isActive === false || (data.roleId && data.roleId !== (await currentRoleId(me.id))))) {
      throw HttpError.badRequest("You cannot deactivate yourself or change your own role", "SELF_LOCKOUT");
    }
    const row = await prisma.user.update({
      where: { id: request.params.id },
      data: { ...data, ...(password ? { passwordHash: await hashPassword(password) } : {}) },
      select: userSelect,
    });
    response.json({ data: toUser(row) });
  }),
);

usersRouter.delete(
  "/:id",
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    if (request.params.id === currentUser(request).id) throw HttpError.badRequest("You cannot delete your own account", "SELF_LOCKOUT");
    const activity = await prisma.user.findUnique({
      where: { id: request.params.id },
      select: { _count: { select: { sales: true, purchases: true, inventoryMovements: true, expenses: true } } },
    });
    if (!activity) throw HttpError.notFound("User not found");
    const { sales, purchases, inventoryMovements, expenses } = activity._count;
    if (sales + purchases + inventoryMovements + expenses > 0) {
      throw HttpError.conflict("This user has recorded activity. Deactivate the account instead.", "USER_HAS_ACTIVITY");
    }
    await prisma.user.delete({ where: { id: request.params.id } });
    response.status(204).end();
  }),
);

async function currentRoleId(userId: string) {
  return (await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { roleId: true } })).roleId;
}
