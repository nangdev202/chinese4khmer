import type { NextFunction, Request, RequestHandler, Response } from "express";

/**
 * Express 4 does not catch rejected promises from async handlers; without this a failed
 * database call leaves the request hanging. Wrap every async route handler with it.
 */
export function asyncHandler<Req extends Request = Request>(
  handler: (request: Req, response: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (request, response, next) => {
    handler(request as Req, response, next).catch(next);
  };
}
