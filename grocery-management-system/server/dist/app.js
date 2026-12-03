import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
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
app.set("json replacer", function (key, value) {
    const raw = this[key];
    // Decimals become numbers; BIGINT ids become strings (JSON has no 64-bit integers).
    if (raw instanceof Prisma.Decimal)
        return raw.toNumber();
    return typeof value === "bigint" ? value.toString() : value;
});
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
if (env.NODE_ENV !== "test")
    app.use(requestLogger);
app.use(apiRouter);
// In production the API also serves the built web app, so everything runs on one origin.
const clientDist = fileURLToPath(new URL("../../client/dist", import.meta.url));
if (env.NODE_ENV === "production" && existsSync(clientDist)) {
    app.use(express.static(clientDist, { index: false, maxAge: "7d", immutable: true }));
    app.get(/^(?!\/api(\/|$)).*/, (_request, response) => {
        response.setHeader("Cache-Control", "no-cache");
        response.sendFile(`${clientDist}/index.html`);
    });
}
app.use(notFoundMiddleware);
app.use(errorMiddleware);
//# sourceMappingURL=app.js.map