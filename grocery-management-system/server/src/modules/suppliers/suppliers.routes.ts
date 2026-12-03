import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import type { z } from "zod";
import { asyncHandler } from "../../lib/async-handler.js";
import { bodyOf, idParam } from "../../lib/http.js";
import { dateRangeQuery, idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { supplierStatement } from "../statements/statements.service.js";
import { supplierListSchema, supplierSchema, type SupplierInput, type SupplierListQuery } from "./suppliers.schema.js";
import * as suppliers from "./suppliers.service.js";

export const suppliersRouter = Router();
suppliersRouter.use(requirePermission(PERMISSIONS.SUPPLIERS_VIEW, PERMISSIONS.SUPPLIERS_MANAGE, PERMISSIONS.PURCHASES_VIEW, PERMISSIONS.PURCHASES_CREATE));
const canManage = requirePermission(PERMISSIONS.SUPPLIERS_MANAGE);

suppliersRouter.get("/", validate({ query: supplierListSchema }), asyncHandler(async (request, response) => {
  response.json(await suppliers.listSuppliers(queryOf<SupplierListQuery>(request)));
}));
suppliersRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await suppliers.getSupplier(idParam(request)) });
}));
suppliersRouter.post("/", canManage, validate({ body: supplierSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await suppliers.createSupplier(bodyOf<SupplierInput>(request)) });
}));
suppliersRouter.patch("/:id", canManage, validate({ params: idParams, body: supplierSchema.partial() }), asyncHandler(async (request, response) => {
  response.json({ data: await suppliers.updateSupplier(idParam(request), bodyOf<Partial<SupplierInput>>(request)) });
}));
suppliersRouter.delete("/:id", canManage, validate({ params: idParams }), asyncHandler(async (request, response) => {
  await suppliers.deleteSupplier(idParam(request));
  response.status(204).end();
}));
/** What was received, returned and paid, with a running balance owed. Defaults to the last 90 days. */
suppliersRouter.get("/:id/statement", validate({ params: idParams, query: dateRangeQuery }), asyncHandler(async (request, response) => {
  response.json({ data: await supplierStatement(idParam(request), queryOf<z.infer<typeof dateRangeQuery>>(request)) });
}));
