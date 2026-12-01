import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { Response as ExpressResponse } from 'express'
import jwt from 'jsonwebtoken'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { z } from 'zod'
import { env } from '../config/env.js'
import { HttpError } from '../errors/httpError.js'

const TELEGRAM_AUTH_URL = 'https://oauth.telegram.org/auth'
const TELEGRAM_TOKEN_URL = 'https://oauth.telegram.org/token'
const TELEGRAM_ISSUER = 'https://oauth.telegram.org'
const OAUTH_COOKIE = 'telegram_oauth'
const REGISTRATION_COOKIE = 'telegram_registration'
const OAUTH_COOKIE_PATH = '/api/auth/telegram/callback'
const REGISTRATION_COOKIE_PATH = '/api/auth/telegram/complete'
const telegramJwks = createRemoteJWKSet(
  new URL('https://oauth.telegram.org/.well-known/jwks.json'),
)

const oauthStateSchema = z.object({
  kind: z.literal('telegram_oauth'),
  state: z.string().min(32),
  nonce: z.string().min(32),
  codeVerifier: z.string().min(43),
})

const registrationSchema = z.object({
  kind: z.literal('telegram_registration'),
  telegramId: z.string().regex(/^\d+$/).max(64),
  name: z.string().trim().min(1).max(100),
})

const tokenResponseSchema = z.object({
  id_token: z.string().min(1),
})

const identitySchema = z.object({
  sub: z.string().regex(/^\d+$/).max(64),
  name: z.string().optional(),
  given_name: z.string().optional(),
  family_name: z.string().optional(),
  preferred_username: z.string().optional(),
})

type TelegramIdentity = {
  telegramId: string
  name: string
}

function isConfigured() {
  return Boolean(
    env.TELEGRAM_CLIENT_ID &&
    env.TELEGRAM_CLIENT_SECRET &&
    env.TELEGRAM_REDIRECT_URI,
  )
}

function getClientConfig() {
  if (
    !env.TELEGRAM_CLIENT_ID ||
    !env.TELEGRAM_CLIENT_SECRET ||
    !env.TELEGRAM_REDIRECT_URI
  ) {
    throw new HttpError(503, 'Telegram login is not configured')
  }
  return {
    clientId: env.TELEGRAM_CLIENT_ID,
    clientSecret: env.TELEGRAM_CLIENT_SECRET,
    redirectUri: env.TELEGRAM_REDIRECT_URI,
  }
}

function frontendUrl(status?: string) {
  const url = new URL('/', env.APP_URL)
  if (status) url.searchParams.set('telegram', status)
  return url.toString()
}

function oauthCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.NODE_ENV === 'production',
    maxAge: 5 * 60 * 1000,
    path: OAUTH_COOKIE_PATH,
  }
}

function registrationCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.NODE_ENV === 'production',
    maxAge: 10 * 60 * 1000,
    path: REGISTRATION_COOKIE_PATH,
  }
}

function clearOauthCookie(res: ExpressResponse) {
  res.clearCookie(OAUTH_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: OAUTH_COOKIE_PATH,
  })
}

function clearRegistrationCookie(res: ExpressResponse) {
  res.clearCookie(REGISTRATION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: REGISTRATION_COOKIE_PATH,
  })
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left)
  const rightBuffer = Buffer.from(right)
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
}

export const telegramAuthService = {
  isConfigured,
  frontendUrl,

  createAuthorizationUrl(res: ExpressResponse) {
    const { clientId, redirectUri } = getClientConfig()
    const state = randomBytes(32).toString('base64url')
    const nonce = randomBytes(32).toString('base64url')
    const codeVerifier = randomBytes(32).toString('base64url')
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
    const signedState = jwt.sign(
      { kind: 'telegram_oauth', state, nonce, codeVerifier },
      env.JWT_SECRET,
      { expiresIn: '5m', audience: 'telegram-oauth', issuer: 'gemcambo' },
    )
    res.cookie(OAUTH_COOKIE, signedState, oauthCookieOptions())

    const url = new URL(TELEGRAM_AUTH_URL)
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid profile',
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    }).toString()
    return url.toString()
  },

  async exchangeCode(
    code: string,
    returnedState: string,
    signedState: string | undefined,
  ): Promise<TelegramIdentity> {
    const { clientId, clientSecret, redirectUri } = getClientConfig()
    if (!signedState) throw new HttpError(400, 'Telegram sign-in session expired. Please try again.')

    let decodedState: unknown
    try {
      decodedState = jwt.verify(signedState, env.JWT_SECRET, {
        audience: 'telegram-oauth',
        issuer: 'gemcambo',
      })
    } catch {
      throw new HttpError(400, 'Telegram sign-in session expired. Please try again.')
    }
    const stateResult = oauthStateSchema.safeParse(decodedState)
    if (!stateResult.success || !safeEqual(returnedState, stateResult.data.state)) {
      throw new HttpError(400, 'Telegram sign-in could not be verified. Please try again.')
    }

    let tokenResponse: globalThis.Response
    try {
      tokenResponse = await fetch(TELEGRAM_TOKEN_URL, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
          client_id: clientId,
          code_verifier: stateResult.data.codeVerifier,
        }),
        signal: AbortSignal.timeout(10_000),
      })
    } catch {
      throw new HttpError(502, 'Telegram login could not reach the authorization service. Please try again.')
    }
    if (!tokenResponse.ok) {
      throw new HttpError(401, 'Telegram could not complete sign-in. Please try again.')
    }

    let tokenBody: unknown
    try {
      tokenBody = await tokenResponse.json()
    } catch {
      throw new HttpError(502, 'Telegram returned an invalid sign-in response.')
    }
    const tokenResult = tokenResponseSchema.safeParse(tokenBody)
    if (!tokenResult.success) {
      throw new HttpError(502, 'Telegram returned an invalid sign-in response.')
    }

    let claims: unknown
    try {
      const verified = await jwtVerify(tokenResult.data.id_token, telegramJwks, {
        issuer: TELEGRAM_ISSUER,
        audience: clientId,
      })
      if (
        typeof verified.payload.nonce !== 'string' ||
        !safeEqual(verified.payload.nonce, stateResult.data.nonce)
      ) {
        throw new Error('Telegram ID token nonce does not match')
      }
      claims = verified.payload
    } catch {
      throw new HttpError(401, 'Telegram account verification failed. Please try again.')
    }

    const identityResult = identitySchema.safeParse(claims)
    if (!identityResult.success) {
      throw new HttpError(401, 'Telegram account details are incomplete.')
    }
    const profileName = [
      identityResult.data.given_name,
      identityResult.data.family_name,
    ].filter(Boolean).join(' ')
    const name = (
      identityResult.data.name?.trim() ||
      profileName.trim() ||
      identityResult.data.preferred_username?.trim() ||
      'Telegram user'
    ).slice(0, 100)

    return { telegramId: identityResult.data.sub, name }
  },

  setRegistrationCookie(identity: TelegramIdentity, res: ExpressResponse) {
    const token = jwt.sign(
      { kind: 'telegram_registration', ...identity },
      env.JWT_SECRET,
      { expiresIn: '10m', audience: 'telegram-registration', issuer: 'gemcambo' },
    )
    res.cookie(REGISTRATION_COOKIE, token, registrationCookieOptions())
  },

  verifyRegistrationCookie(token: string | undefined): TelegramIdentity {
    if (!token) throw new HttpError(401, 'Your Telegram sign-in expired. Please try again.')
    let decoded: unknown
    try {
      decoded = jwt.verify(token, env.JWT_SECRET, {
        audience: 'telegram-registration',
        issuer: 'gemcambo',
      })
    } catch {
      throw new HttpError(401, 'Your Telegram sign-in expired. Please try again.')
    }
    const result = registrationSchema.safeParse(decoded)
    if (!result.success) throw new HttpError(401, 'Your Telegram sign-in expired. Please try again.')
    return { telegramId: result.data.telegramId, name: result.data.name }
  },

  clearOauthCookie,
  clearRegistrationCookie,
}
