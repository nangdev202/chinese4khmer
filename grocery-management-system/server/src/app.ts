import { Prisma } from "@prisma/client";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorMiddleware, notFoundMiddleware } from "./middlewares/error.middleware.js";
import { requestLogger } from "./middlewares/request-logger.middleware.js";
import { apiRouter } from "./routes/index.js";

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);

// Prisma Decimals serialize to strings by default; send money and quantities as JSON numbers.
// `this[key]` is the value before toJSON() ran, so we can still detect the Decimal instance.
app.set("json replacer", function (this: Record<string, unknown>, key: string, value: unknown) {
  const raw = this[key];
  return raw instanceof Prisma.Decimal ? raw.toNumber() : value;
});

app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
if (env.NODE_ENV !== "test") app.use(requestLogger);

app.use(apiRouter);

app.use(notFoundMiddleware);
app.use(errorMiddleware);
