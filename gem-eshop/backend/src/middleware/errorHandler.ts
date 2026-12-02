import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'
import { HttpError } from '../errors/httpError.js'

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: error.issues[0]?.message ?? 'Invalid request' })
    return
  }
  if (error instanceof HttpError) {
    res.status(error.statusCode).json({ error: error.message })
    return
  }
  if ((error as { code?: number | string }).code === 'ER_DUP_ENTRY') {
    res.status(409).json({ error: 'An account with that email already exists' })
    return
  }
  console.error(error)
  res.status(500).json({ error: 'Internal server error' })
}
