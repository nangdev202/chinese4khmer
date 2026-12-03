import { Prisma } from "@prisma/client";
import type { ApiError } from "@grocery/shared";
import type { ErrorRequestHandler, RequestHandler, Response } from "express";
import { ZodError } from "zod";
import { logger } from "../config/logger.js";
import { HttpError } from "../lib/http-error.js";

function sendError(response: Response, status: number, error: ApiError["error"]) {
  response.status(status).json({ error } satisfies ApiError);
}

export const notFoundMiddleware: RequestHandler = (_request, response) => {
  sendError(response, 404, { code: "NOT_FOUND", message: "The requested resource was not found" });
};

/** Body-parser errors carry a `type` and `status`, e.g. malformed JSON or an oversized body. */
function isBodyParserError(error: unknown): error is { type: string; status: number } {
  return typeof error === "object" && error !== null && "type" in error && "status" in error;
}

export const errorMiddleware: ErrorRequestHandler = (error, request, response, _next) => {
  if (response.headersSent) {
    response.end();
    return;
  }

  if (error instanceof HttpError) {
    sendError(response, error.status, { code: error.code, message: error.message });
    return;
  }

  if (error instanceof ZodError) {
    sendError(response, 400, {
      code: "VALIDATION_ERROR",
      message: "Request validation failed",
      details: error.issues.map(({ path, message }) => ({ path: path.map((part) => (typeof part === "symbol" ? String(part) : part)), message })),
    });
    return;
  }

  if (isBodyParserError(error)) {
    if (error.type === "entity.parse.failed") {
      sendError(response, 400, { code: "INVALID_JSON", message: "Request body is not valid JSON" });
      return;
    }
    if (error.type === "entity.too.large") {
      sendError(response, 413, { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large" });
      return;
    }
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const target = (error.meta?.target as string[] | undefined)?.join(", ");
      sendError(response, 409, {
        code: "DUPLICATE",
        message: target ? `A record with this ${target} already exists` : "A record with these values already exists",
      });
      return;
    }
    if (error.code === "P2025") {
      sendError(response, 404, { code: "NOT_FOUND", message: "The requested resource was not found" });
      return;
    }
    if (error.code === "P2003") {
      sendError(response, 409, { code: "IN_USE", message: "This record is referenced by other records" });
      return;
    }
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    logger.error("Database unavailable", { message: error.message });
    sendError(response, 503, { code: "DATABASE_UNAVAILABLE", message: "The database is unavailable. Please try again shortly." });
    return;
  }

  logger.error("Unhandled request error", {
    method: request.method,
    path: request.originalUrl,
    message: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });
  sendError(response, 500, { code: "INTERNAL_SERVER_ERROR", message: "An unexpected error occurred" });
};
