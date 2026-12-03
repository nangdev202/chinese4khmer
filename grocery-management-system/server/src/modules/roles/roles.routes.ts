import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { auditListSchema, roleSchema, type AuditListQuery, type RoleInput } from "./roles.schema.js";
import * as roles from "./roles.service.js";

export const rolesRouter = Router();
rolesRouter.use(requirePermission(PERMISSIONS.USERS_MANAGE));

rolesRouter.get("/", asyncHandler(async (_request, response) => {
  response.json({ data: await roles.listRoles() });
}));
rolesRouter.get("/permissions", (_request, response) => {
  response.json({ data: roles.permissionCatalog() });
});
rolesRouter.post("/", validate({ body: roleSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await roles.createRole(bodyOf<RoleInput>(request), actorOf(request)) });
}));
rolesRouter.patch("/:id", validate({ params: idParams, body: roleSchema.partial() }), asyncHandler(async (request, response) => {
  response.json({ data: await roles.updateRole(idParam(request), bodyOf<Partial<RoleInput>>(request), actorOf(request)) });
}));
rolesRouter.delete("/:id", validate({ params: idParams }), asyncHandler(async (request, response) => {
  await roles.deleteRole(idParam(request), actorOf(request));
  response.status(204).end();
}));

export const auditRouter = Router();
auditRouter.use(requirePermission(PERMISSIONS.AUDIT_VIEW));

auditRouter.get("/", validate({ query: auditListSchema }), asyncHandler(async (request, response) => {
  response.json(await roles.listAuditLog(queryOf<AuditListQuery>(request)));
}));
