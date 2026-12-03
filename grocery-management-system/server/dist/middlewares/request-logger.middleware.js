import { randomUUID } from "node:crypto";
import { logger } from "../config/logger.js";
/** Tags each request with an id (echoed in `X-Request-Id`) and logs method, path, status, and duration. */
export const requestLogger = (request, response, next) => {
    const incoming = request.header("x-request-id");
    const requestId = incoming && incoming.length <= 128 ? incoming : randomUUID();
    const startedAt = process.hrtime.bigint();
    response.setHeader("X-Request-Id", requestId);
    response.on("finish", () => {
        const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
        const log = response.statusCode >= 500 ? logger.warn : logger.info;
        log("request", {
            requestId,
            method: request.method,
            path: request.originalUrl,
            status: response.statusCode,
            durationMs: Math.round(durationMs * 10) / 10,
        });
    });
    next();
};
//# sourceMappingURL=request-logger.middleware.js.map