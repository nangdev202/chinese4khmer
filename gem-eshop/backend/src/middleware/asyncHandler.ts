import type { NextFunction, Request, RequestHandler, Response } from 'express'
import { AppError } from '../middleware/errorHandler.js'

/**
 * Wraps an async route handler to catch rejected promises and forward errors
 * to Express error middleware, preserving the resolved value and error context.
 *
 * Optionally accepts a `timeoutMs` value; if the handler runs longer than the
 * timeout, the promise is rejected with a timeout error that gets forwarded.
 */
export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
  options?: { timeoutMs?: number }
): RequestHandler {
  return (req, res, next) => {
    const timeout = options?.timeoutMs
    let timedOut = false

    const timeoutId = timeout
      ? setTimeout(() => {
          timedOut = true
          next(new AppError(`Request handler timed out after ${timeout}ms`, {
            statusCode: 500,
            exposeStack: false,
          }))
        }, timeout)
      : undefined

    void Promise.resolve(handler(req, res, next)).then((result) => {
      clearTimeout(timeoutId as NodeJS.Timeout)
      if (!timedOut) res.json(result)
    }).catch((error) => {
      clearTimeout(timeoutId as NodeJS.Timeout)
      if (!timedOut) next(error)
    })
  }
}
