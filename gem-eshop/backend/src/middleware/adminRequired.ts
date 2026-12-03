import type { NextFunction, Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'
import { userRepository } from '../repositories/userRepository.js'
import { env } from '../config/env.js'

/**
 * Ensures the request carries a valid admin session.
 * Throws HttpError(403) when the user is not an admin.
 *
 * Audit note: The admin check itself does not log here – the controller or
 * service layer should call `userRepository.auditAdminAction()` after a
 * successful check if they need an explicit audit trail.
 */
export async function adminRequired(req: Request, res: Response, next: NextFunction) {
  try {
    if (!res.locals.user) {
      throw new HttpError(401, 'Authentication required')
    }

    const isAdmin = await userRepository.isAdmin(res.locals.user.userId)
    if (!isAdmin) {
      throw new HttpError(403, 'Administrator access required')
    }

    next()
  } catch (error) {
    next(error)
  }
}

/**
 * Convenience: throws if the user is NOT the admin (use in admin-only routes).
 * Unlike `adminRequired`, this does NOT require a prior session – it just
 * checks the isAdmin flag and returns 403 when the user is not an admin.
 */
export function adminRequiredDirect(req: Request, res: Response, next: NextFunction) {
  try {
    if (!res.locals?.user?.isAdmin) {
      throw new HttpError(403, 'Administrator access required')
    }
    next()
  } catch (error) {
    next(error)
  }
}
