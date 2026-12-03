import { Router } from "express";
import type { ApiResponse, HealthStatus, ReadinessStatus } from "@grocery/shared";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";

export const healthRouter = Router();

/** Liveness: the HTTP process is up. Does not touch the database. */
healthRouter.get("/", (_request, response) => {
  const body: ApiResponse<HealthStatus> = { data: { status: "ok", timestamp: new Date().toISOString() } };
  response.json(body);
});

/** Readiness: the API can reach the database. Returns 503 when it cannot. */
healthRouter.get(
  "/ready",
  asyncHandler(async (_request, response) => {
    let databaseUp = true;
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      databaseUp = false;
    }

    const body: ApiResponse<ReadinessStatus> = {
      data: {
        status: databaseUp ? "ready" : "unavailable",
        database: databaseUp ? "up" : "down",
        timestamp: new Date().toISOString(),
      },
    };
    response.status(databaseUp ? 200 : 503).json(body);
  }),
);
