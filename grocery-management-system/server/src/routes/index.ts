import { Router } from "express";
import { API_PREFIX } from "@grocery/shared";
import { categoriesRouter } from "../modules/categories/categories.routes.js";
import { healthRouter } from "../modules/health/health.routes.js";

export const apiRouter = Router();

apiRouter.use(`${API_PREFIX}/health`, healthRouter);
apiRouter.use(`${API_PREFIX}/categories`, categoriesRouter);
