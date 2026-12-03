import { app } from "./app.js";
import { checkDatabase, prisma } from "./config/database.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { startScheduler, stopScheduler } from "./jobs/scheduler.js";
const server = app.listen(env.PORT, () => {
    logger.info("API server listening", { url: `http://localhost:${env.PORT}`, environment: env.NODE_ENV });
    void checkDatabase().then((result) => {
        if (result.ok) {
            logger.info("Database ready", { database: result.target });
            startScheduler();
        }
        else
            logger.warn(result.problem, result.reason ? { reason: result.reason } : {});
    });
});
let shuttingDown = false;
function shutdown(signal) {
    if (shuttingDown)
        return;
    shuttingDown = true;
    logger.info("Shutting down API server", { signal });
    stopScheduler();
    // Force exit if open connections keep the server alive too long.
    setTimeout(() => {
        logger.warn("Forced shutdown after timeout");
        process.exit(1);
    }, 10_000).unref();
    server.close(async (error) => {
        if (error) {
            logger.error("HTTP server shutdown failed", { message: error.message });
            process.exitCode = 1;
        }
        await prisma.$disconnect();
        process.exit();
    });
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled promise rejection", { reason: reason instanceof Error ? reason.message : String(reason) });
});
//# sourceMappingURL=server.js.map