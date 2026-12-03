/**
 * Validates and coerces request parts. Parsed values replace the originals, so handlers
 * receive defaults and coerced types (e.g. `?page=2` becomes the number 2).
 */
export function validate(schemas) {
    return (request, _response, next) => {
        for (const part of ["params", "query", "body"]) {
            const schema = schemas[part];
            if (!schema)
                continue;
            const result = schema.safeParse(request[part]);
            if (!result.success) {
                next(result.error);
                return;
            }
            if (part === "query") {
                // req.query is a getter in newer Express versions; redefine instead of assigning.
                Object.defineProperty(request, "query", { value: result.data, writable: true, configurable: true });
            }
            else {
                request[part] = result.data;
            }
        }
        next();
    };
}
export const validateBody = (schema) => validate({ body: schema });
/** Typed access to a query that `validate({ query })` already parsed. */
export function queryOf(request) {
    return request.query;
}
//# sourceMappingURL=validation.middleware.js.map