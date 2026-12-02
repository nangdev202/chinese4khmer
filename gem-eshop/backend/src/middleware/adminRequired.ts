import type { NextFunction, Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'
import { userRepository } from '../repositories/userRepository.js'

export async function adminRequired(_req: Request, res: Response, next: NextFunction) {
  try {
    if (!await userRepository.isAdmin(res.locals.user!.userId)) {
      throw new HttpError(403, 'Administrator access required')
    }
    next()
  } catch (error) {
    next(error)
  }
}
