import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import type { AuthPayload } from '../types/auth.js'
import { HttpError } from '../errors/httpError.js'

/**
 * Returns the session in the request's cookie: the payload when valid, null when there is no
 * cookie, or 'invalid' when the cookie is present but expired, tampered with, or malformed.
 */
export function readSession(req: Request): AuthPayload | null | 'invalid' {
  const token = req.cookies?.session
  if (!token) return null
  try {
    const payload = jwt.verify(token, env.JWT_SECRET)
    if (
      typeof payload !== 'object' ||
      payload === null ||
      typeof payload.userId !== 'string' ||
      !/^[1-9]\d*$/.test(payload.userId) ||
      !Number.isSafeInteger(Number(payload.userId))
    ) {
      return 'invalid'
    }
    return payload as AuthPayload
  } catch {
    return 'invalid'
  }
}

/** Rejects the request with 401 unless it carries a valid session; sets res.locals.user. */
export function authRequired(req: Request, res: Response, next: NextFunction) {
  const session = readSession(req)
  if (session === null) return next(new HttpError(401, 'Authentication required'))
  if (session === 'invalid') return next(new HttpError(401, 'Invalid or expired session'))
  res.locals.user = session
  next()
}

/** Sets res.locals.user when a valid session is present; never rejects. */
export function authOptional(req: Request, res: Response, next: NextFunction) {
  const session = readSession(req)
  if (session && session !== 'invalid') res.locals.user = session
  next()
}
