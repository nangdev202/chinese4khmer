import { rateLimit } from 'express-rate-limit'

const rateLimitMessage = (error: string) => ({ error })

/** Brute-force protection for credential endpoints. */
export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: rateLimitMessage('Too many sign-in attempts. Please try again later.'),
})

/** Spam protection for public, unauthenticated form submissions. */
export const supportRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: rateLimitMessage('Too many support requests. Please try again later.'),
})

/** Caps calls that fan out to the Bakong API. */
export const paymentRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: rateLimitMessage('Too many payment requests. Please slow down.'),
})
