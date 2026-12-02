import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import type { Response } from 'express'
import { env } from '../config/env.js'
import { HttpError } from '../errors/httpError.js'
import { userRepository } from '../repositories/userRepository.js'
import type { AuthPayload, PublicUser } from '../types/auth.js'

function setSession(res: Response, userId: string) {
  const token = jwt.sign({ userId } satisfies AuthPayload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  })
  res.cookie('session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })
}

/** Suspended accounts cannot sign in or use their session. */
async function assertActive(userId: string) {
  if (await userRepository.status(userId) === 'suspended') {
    throw new HttpError(403, 'This account is suspended. Contact support for help.')
  }
}

export const authService = {
  assertActive,

  async signup(name: string, email: string, password: string, res: Response) {
    const passwordHash = await bcrypt.hash(password, 12)
    const user = await userRepository.create(name, email.toLowerCase(), passwordHash)
    setSession(res, user.id)
    return user
  },

  async login(email: string, password: string, res: Response): Promise<PublicUser> {
    const user = await userRepository.findByEmail(email.toLowerCase())
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new HttpError(401, 'Invalid email or password')
    }
    await assertActive(user.id)
    setSession(res, user.id)
    await userRepository.touchLogin(user.id)
    return { id: user.id, name: user.name, email: user.email, isAdmin: user.isAdmin }
  },

  async loginTelegram(telegramId: string, res: Response): Promise<PublicUser | undefined> {
    const user = await userRepository.findByTelegramId(telegramId)
    if (!user) return undefined
    await assertActive(user.id)
    setSession(res, user.id)
    await userRepository.touchLogin(user.id)
    return user
  },

  async registerTelegram(
    telegramId: string,
    name: string,
    email: string,
    res: Response,
  ): Promise<PublicUser> {
    const existingTelegramUser = await userRepository.findByTelegramId(telegramId)
    if (existingTelegramUser) {
      setSession(res, existingTelegramUser.id)
      return existingTelegramUser
    }

    if (await userRepository.findByEmailAddress(email)) {
      throw new HttpError(409, 'That email is already registered. Sign in with email instead.')
    }

    let user: PublicUser
    try {
      user = await userRepository.createTelegram(name, email, telegramId)
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ER_DUP_ENTRY') {
        const concurrentTelegramUser = await userRepository.findByTelegramId(telegramId)
        if (concurrentTelegramUser) {
          setSession(res, concurrentTelegramUser.id)
          return concurrentTelegramUser
        }
        throw new HttpError(409, 'That email is already registered. Sign in with email instead.')
      }
      throw error
    }

    setSession(res, user.id)
    return user
  },

  async getCurrentUser(userId: string): Promise<PublicUser> {
    const user = await userRepository.findById(userId)
    if (!user) throw new HttpError(401, 'Session user no longer exists')
    await assertActive(userId)
    return user
  },

  /** Sign-in methods on the account, for the security settings page. */
  async security(userId: string) {
    const credentials = await userRepository.credentials(userId)
    if (!credentials) throw new HttpError(401, 'Session user no longer exists')
    return { hasPassword: Boolean(credentials.passwordHash), telegramLinked: credentials.telegramLinked }
  },

  /**
   * Changes the password. Accounts created with Telegram have none yet and can set one
   * without the current password.
   */
  async changePassword(userId: string, currentPassword: string | undefined, newPassword: string) {
    const credentials = await userRepository.credentials(userId)
    if (!credentials) throw new HttpError(401, 'Session user no longer exists')
    if (credentials.passwordHash) {
      if (!currentPassword || !(await bcrypt.compare(currentPassword, credentials.passwordHash))) {
        throw new HttpError(400, 'Current password is incorrect')
      }
    }
    await userRepository.setPassword(userId, await bcrypt.hash(newPassword, 12))
  },

  async updateProfile(
    userId: string,
    profile: Pick<PublicUser, 'name' | 'email'> & Partial<Pick<PublicUser, 'phone' | 'street' | 'city' | 'postalCode' | 'country'>>,
  ): Promise<PublicUser> {
    const user = await userRepository.updateProfile(userId, profile)
    if (!user) throw new HttpError(404, 'User not found')
    return user
  },
}
