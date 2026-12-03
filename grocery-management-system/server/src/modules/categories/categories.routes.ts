import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { validate } from "../../middlewares/validation.middleware.js";
import {
  categoryIdParamsSchema,
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
  type ListCategoriesQuery,
} from "./categories.schema.js";
import * as categoriesService from "./categories.service.js";

// TODO: add requireAuthentication + requirePermission(PERMISSIONS.CATEGORIES_*) once auth lands.
export const categoriesRouter = Router();

categoriesRouter.get(
  "/",
  validate({ query: listCategoriesQuerySchema }),
  asyncHandler(async (request, response) => {
    response.json(await categoriesService.listCategories(request.query as unknown as ListCategoriesQuery));
  }),
);

categoriesRouter.get(
  "/:id",
  validate({ params: categoryIdParamsSchema }),
  asyncHandler(async (request, response) => {
    response.json({ data: await categoriesService.getCategory(request.params.id) });
  }),
);

categoriesRouter.post(
  "/",
  validate({ body: createCategorySchema }),
  asyncHandler(async (request, response) => {
    response.status(201).json({ data: await categoriesService.createCategory(request.body) });
  }),
);

categoriesRouter.patch(
  "/:id",
  validate({ params: categoryIdParamsSchema, body: updateCategorySchema }),
  asyncHandler(async (request, response) => {
    response.json({ data: await categoriesService.updateCategory(request.params.id, request.body) });
  }),
);

categoriesRouter.delete(
  "/:id",
  validate({ params: categoryIdParamsSchema }),
  asyncHandler(async (request, response) => {
    await categoriesService.deleteCategory(request.params.id);
    response.status(204).end();
  }),
);
