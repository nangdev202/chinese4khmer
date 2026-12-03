import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { brandSchema, categoryListSchema, categorySchema, unitSchema, type BrandInput, type CategoryInput, type CategoryListQuery, type UnitInput } from "./catalog.schema.js";
import * as catalog from "./catalog.service.js";

const canRead = requirePermission(PERMISSIONS.PRODUCTS_VIEW, PERMISSIONS.SALES_CREATE, PERMISSIONS.PURCHASES_CREATE);
const canWrite = requirePermission(PERMISSIONS.PRODUCTS_UPDATE, PERMISSIONS.PRODUCTS_CREATE);

export const categoriesRouter = Router();

categoriesRouter.get("/", canRead, validate({ query: categoryListSchema }), asyncHandler(async (request, response) => {
  response.json(await catalog.listCategories(queryOf<CategoryListQuery>(request)));
}));
categoriesRouter.post("/", canWrite, validate({ body: categorySchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await catalog.createCategory(bodyOf<CategoryInput>(request)) });
}));
categoriesRouter.patch("/:id", canWrite, validate({ params: idParams, body: categorySchema.partial() }), asyncHandler(async (request, response) => {
  response.json({ data: await catalog.updateCategory(idParam(request), bodyOf<Partial<CategoryInput>>(request)) });
}));
categoriesRouter.delete("/:id", canWrite, validate({ params: idParams }), asyncHandler(async (request, response) => {
  await catalog.deleteCategory(idParam(request));
  response.status(204).end();
}));

export const brandsRouter = Router();

brandsRouter.get("/", canRead, asyncHandler(async (_request, response) => {
  response.json({ data: await catalog.listBrands() });
}));
brandsRouter.post("/", canWrite, validate({ body: brandSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await catalog.createBrand(bodyOf<BrandInput>(request)) });
}));
brandsRouter.patch("/:id", canWrite, validate({ params: idParams, body: brandSchema.partial() }), asyncHandler(async (request, response) => {
  response.json({ data: await catalog.updateBrand(idParam(request), bodyOf<Partial<BrandInput>>(request)) });
}));
brandsRouter.delete("/:id", canWrite, validate({ params: idParams }), asyncHandler(async (request, response) => {
  await catalog.deleteBrand(idParam(request));
  response.status(204).end();
}));

export const unitsRouter = Router();

unitsRouter.get("/", canRead, asyncHandler(async (_request, response) => {
  response.json({ data: await catalog.listUnits() });
}));
unitsRouter.post("/", canWrite, validate({ body: unitSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await catalog.createUnit(bodyOf<UnitInput>(request)) });
}));
unitsRouter.patch("/:id", canWrite, validate({ params: idParams, body: unitSchema.partial() }), asyncHandler(async (request, response) => {
  response.json({ data: await catalog.updateUnit(idParam(request), bodyOf<Partial<UnitInput>>(request)) });
}));
unitsRouter.delete("/:id", canWrite, validate({ params: idParams }), asyncHandler(async (request, response) => {
  await catalog.deleteUnit(idParam(request));
  response.status(204).end();
}));
