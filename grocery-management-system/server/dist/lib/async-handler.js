/**
 * Express 4 does not catch rejected promises from async handlers; without this a failed
 * database call leaves the request hanging. Wrap every async route handler with it.
 */
export function asyncHandler(handler) {
    return (request, response, next) => {
        handler(request, response, next).catch(next);
    };
}
//# sourceMappingURL=async-handler.js.map