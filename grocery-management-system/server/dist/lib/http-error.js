/** An error with an HTTP status and a stable machine-readable code, safe to show to clients. */
export class HttpError extends Error {
    status;
    code;
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
        this.name = "HttpError";
    }
    static badRequest(message = "Bad request", code = "BAD_REQUEST") {
        return new HttpError(400, code, message);
    }
    static unauthorized(message = "Authentication required", code = "UNAUTHORIZED") {
        return new HttpError(401, code, message);
    }
    static forbidden(message = "You do not have permission to do this", code = "FORBIDDEN") {
        return new HttpError(403, code, message);
    }
    static notFound(message = "The requested resource was not found", code = "NOT_FOUND") {
        return new HttpError(404, code, message);
    }
    static conflict(message = "The resource conflicts with existing data", code = "CONFLICT") {
        return new HttpError(409, code, message);
    }
}
//# sourceMappingURL=http-error.js.map