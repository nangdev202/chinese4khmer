import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { importProducts } from "./products.import.js";
import {
  bulkPriceSchema,
  importSchema,
  lookupParams,
  productListSchema,
  productSchema,
  productUpdateSchema,
  type BulkPriceInput,
  type ImportInput,
  type ProductInput,
  type ProductListQuery,
  type ProductUpdateInput,
} from "./products.schema.js";
import * as products from "./products.service.js";

export const productsRouter = Router();
const canRead = requirePermission(PERMISSIONS.PRODUCTS_VIEW, PERMISSIONS.SALES_CREATE, PERMISSIONS.PURCHASES_CREATE, PERMISSIONS.INVENTORY_VIEW);

productsRouter.get("/", canRead, validate({ query: productListSchema }), asyncHandler(async (request, response) => {
  response.json(await products.listProducts(queryOf<ProductListQuery>(request)));
}));
productsRouter.get("/catalog", requirePermission(PERMISSIONS.SALES_CREATE), asyncHandler(async (_request, response) => {
  response.json({ data: await products.posCatalog() });
}));
productsRouter.get("/lookup/:code", canRead, validate({ params: lookupParams }), asyncHandler(async (request, response) => {
  response.json({ data: await products.lookupProduct((request.params as { code: string }).code) });
}));
productsRouter.post("/bulk-prices", requirePermission(PERMISSIONS.PRODUCTS_UPDATE), validate({ body: bulkPriceSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await products.bulkChangePrices(bodyOf<BulkPriceInput>(request), actorOf(request)) });
}));
productsRouter.post("/import", requirePermission(PERMISSIONS.PRODUCTS_CREATE), validate({ body: importSchema }), asyncHandler(async (request, response) => {
  const input = bodyOf<ImportInput>(request);
  response.status(input.dryRun ? 200 : 201).json({ data: await importProducts(input, actorOf(request)) });
}));
productsRouter.get("/:id", canRead, validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await products.getProduct(idParam(request)) });
}));
productsRouter.get("/:id/prices", canRead, validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await products.priceHistory(idParam(request)) });
}));
productsRouter.post("/", requirePermission(PERMISSIONS.PRODUCTS_CREATE), validate({ body: productSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await products.createProduct(bodyOf<ProductInput>(request), actorOf(request)) });
}));
productsRouter.patch("/:id", requirePermission(PERMISSIONS.PRODUCTS_UPDATE), validate({ params: idParams, body: productUpdateSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await products.updateProduct(idParam(request), bodyOf<ProductUpdateInput>(request), actorOf(request)) });
}));
productsRouter.delete("/:id", requirePermission(PERMISSIONS.PRODUCTS_DELETE), validate({ params: idParams }), asyncHandler(async (request, response) => {
  await products.deleteProduct(idParam(request), actorOf(request));
  response.status(204).end();
}));
