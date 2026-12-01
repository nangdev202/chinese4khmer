import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import type { AuthPayload } from '../types/auth.js'
import { HttpError } from '../errors/httpError.js'

export function authRequired(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.session
  if (!token) {
    next(new HttpError(401, 'Authentication required'))
    return
  }
  try {
    const payload = jwt.verify(token, env.JWT_SECRET)
    if (
      typeof payload !== 'object' ||
      payload === null ||
      typeof payload.userId !== 'string' ||
      !/^[1-9]\d*$/.test(payload.userId) ||
      !Number.isSafeInteger(Number(payload.userId))
    ) {
      throw new HttpError(401, 'Invalid or expired session')
    }
    res.locals.user = payload as AuthPayload
    next()
  } catch {
    next(new HttpError(401, 'Invalid or expired session'))
  }
}
