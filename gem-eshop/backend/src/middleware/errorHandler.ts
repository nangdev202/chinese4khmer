import type { ErrorRequestHandler, Request, Response } from 'express'
import { ZodError } from 'zod'
import { HttpError } from '../errors/httpError.js'
import { env } from '../config/env.js'

/** Unique request ID for tracing through logs and error responses. */
function reqId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let id = ''
  for (let i = 0; i < 12; i++) id += chars[Math.floor(Math.random() * chars.length)]
  return id
}

interface AppErrorOptions {
  statusCode?: number
  /** When true, includes stack trace in response (only in non-production) */
  exposeStack?: boolean
}

/** Base application error class with consistent formatting. */
export class AppError extends Error {
  public readonly statusCode: number
  public readonly exposeStack: boolean

  constructor(message: string, options: AppErrorOptions = {}) {
    super(message)
    this.statusCode = options.statusCode ?? 500
    this.exposeStack = options.exposeStack ?? env.NODE_ENV !== 'production'
    Object.setPrototypeOf(this, AppError.prototype)
    Error.captureStackTrace(this, this.constructor)
  }
}

/** Zod validation error – formatted as a user-friendly message. */
export class ValidationError extends AppError {
  constructor(message: string = 'Validation error') {
    super(message, { statusCode: 400 })
    Object.setPrototypeOf(this, ValidationError.prototype)
  }
}

/** Resource not found (404). */
export class NotFoundError extends AppError {
  constructor(resource: string = 'Resource') {
    super(`${resource} not found`, { statusCode: 404 })
    Object.setPrototypeOf(this, NotFoundError.prototype)
  }
}

/** Conflict error (409 – duplicate entry, etc.). */
export class ConflictError extends AppError {
  constructor(message: string = 'Conflict') {
    super(message, { statusCode: 409 })
    Object.setPrototypeOf(this, ConflictError.prototype)
  }
}

/** Unauthorized error (401). */
export class UnauthorizedError extends AppError {
  constructor(message: string = 'Unauthorized') {
    super(message, { statusCode: 401 })
    Object.setPrototypeOf(this, UnauthorizedError.prototype)
  }
}

/** Forbidden error (403). */
export class ForbiddenError extends AppError {
  constructor(message: string = 'Forbidden') {
    super(message, { statusCode: 403 })
    Object.setPrototypeOf(this, ForbiddenError.prototype)
  }
}

/** Wraps any error into a consistent AppError, preserving status code when available. */
export function wrapError(error: unknown): AppError {
  if (error instanceof AppError) return error
  if (error instanceof ZodError) {
    const issue = error.issues[0]
    return new ValidationError(issue?.message ?? 'Invalid request')
  }
  if (error instanceof HttpError) return new AppError(error.message, { statusCode: error.statusCode })
  if ((error as { code?: string })?.code === 'ER_DUP_ENTRY') return new ConflictError('An account with that email already exists')
  if ((error as { message?: string })?.message?.includes('JWT')) return new UnauthorizedError('Invalid or expired session')
  return new AppError(error instanceof Error ? error.message : 'Internal server error', {
    statusCode: 500,
    exposeStack: false,
  })
}

/** Improved error handler with request ID, structured responses, and environment awareness. */
export const errorHandler: ErrorRequestHandler = (error, _req, _res, _next) => {
  const requestId = reqId()
  const appError = wrapError(error)

  // Log with request context for tracing
  const logData = {
    requestId,
    message: appError.message,
    statusCode: appError.statusCode,
    path: _req?.path,
    method: _req?.method,
    user: (_req as any)?.locals?.user?.userId ?? 'anonymous',
  }

  // In production, don't leak stack traces to the client
  const exposeStack = appError.exposeStack && env.NODE_ENV !== 'production'

  console.error('[Error Handler]', logData, error.stack || '')

  // Consistent JSON error response
  const response: Record<string, unknown> = {
    requestId,
    error: appError.message,
  }

  if (exposeStack) response.stack = error.stack

  _res.status(appError.statusCode).json(response)
}
