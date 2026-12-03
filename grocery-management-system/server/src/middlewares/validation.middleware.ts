import type { RequestHandler } from "express";
import type { ZodType } from "zod";

type Schemas = {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
};

/**
 * Validates and coerces request parts. Parsed values replace the originals, so handlers
 * receive defaults and coerced types (e.g. `?page=2` becomes the number 2).
 */
export function validate(schemas: Schemas): RequestHandler {
  return (request, _response, next) => {
    for (const part of ["params", "query", "body"] as const) {
      const schema = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(request[part]);
      if (!result.success) {
        next(result.error);
        return;
      }

      if (part === "query") {
        // req.query is a getter in newer Express versions; redefine instead of assigning.
        Object.defineProperty(request, "query", { value: result.data, writable: true, configurable: true });
      } else {
        request[part] = result.data as never;
      }
    }
    next();
  };
}

export const validateBody = (schema: ZodType) => validate({ body: schema });

/** Typed access to a query that `validate({ query })` already parsed. */
export function queryOf<T>(request: { query: unknown }): T {
  return request.query as T;
}
