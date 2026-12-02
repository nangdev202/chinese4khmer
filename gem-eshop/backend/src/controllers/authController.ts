import type { Request, Response } from 'express'
import { z } from 'zod'
import { authService } from '../services/authService.js'
import { env } from '../config/env.js'
import { HttpError } from '../errors/httpError.js'
import { telegramAuthService } from '../services/telegramAuthService.js'

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
})

export const authController = {
  async signup(req: Request, res: Response) {
    const body = z.object({
      name: z.string().trim().min(1).max(100),
      ...credentialsSchema.shape,
    }).parse(req.body)
    const user = await authService.signup(body.name, body.email, body.password, res)
    res.status(201).json({ user })
  },

  async login(req: Request, res: Response) {
    const body = credentialsSchema.parse(req.body)
    const user = await authService.login(body.email, body.password, res)
    res.json({ user })
  },

  logout(_req: Request, res: Response) {
    res.clearCookie('session', {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
    })
    res.status(204).end()
  },

  async session(_req: Request, res: Response) {
    const userId = res.locals.user?.userId
    const user = userId ? await authService.getCurrentUser(userId).catch(() => null) : null
    res.json({ user })
  },

  async me(_req: Request, res: Response) {
    const user = await authService.getCurrentUser(res.locals.user!.userId)
    res.json({ user })
  },

  async security(_req: Request, res: Response) {
    res.json(await authService.security(res.locals.user!.userId))
  },

  async changePassword(req: Request, res: Response) {
    const body = z.object({
      currentPassword: z.string().max(200).optional(),
      newPassword: z.string().min(8, 'Use at least 8 characters').max(200),
    }).parse(req.body)
    await authService.changePassword(res.locals.user!.userId, body.currentPassword || undefined, body.newPassword)
    res.json({ ok: true })
  },

  async updateProfile(req: Request, res: Response) {
    const body = z.object({
      name: z.string().trim().min(1).max(100),
      email: z.string().trim().email().max(254),
      phone: z.string().trim().max(50).optional(),
      street: z.string().trim().max(100).optional(),
      city: z.string().trim().max(50).optional(),
      postalCode: z.string().trim().max(20).optional(),
      country: z.string().trim().max(50).optional(),
    }).parse(req.body)
    const user = await authService.updateProfile(res.locals.user!.userId, body)
    res.json({ user })
  },

  telegramConfig(_req: Request, res: Response) {
    res.json({ configured: telegramAuthService.isConfigured() })
  },

  telegramStart(_req: Request, res: Response) {
    if (!telegramAuthService.isConfigured()) {
      res.redirect(telegramAuthService.frontendUrl('unavailable'))
      return
    }
    res.redirect(telegramAuthService.createAuthorizationUrl(res))
  },

  async telegramCallback(req: Request, res: Response) {
    telegramAuthService.clearOauthCookie(res)
    if (typeof req.query.error === 'string') {
      res.redirect(telegramAuthService.frontendUrl('error'))
      return
    }
    const query = z.object({
      code: z.string().min(1).max(2048),
      state: z.string().min(1).max(256),
    }).parse(req.query)
    let identity: { telegramId: string; name: string }
    try {
      identity = await telegramAuthService.exchangeCode(
        query.code,
        query.state,
        req.cookies?.telegram_oauth,
      )
    } catch (error) {
      if (error instanceof HttpError) {
        res.redirect(telegramAuthService.frontendUrl('error'))
        return
      }
      throw error
    }

    const user = await authService.loginTelegram(identity.telegramId, res)
    if (user) {
      res.redirect(telegramAuthService.frontendUrl())
      return
    }
    telegramAuthService.setRegistrationCookie(identity, res)
    res.redirect(telegramAuthService.frontendUrl('register'))
  },

  async telegramComplete(req: Request, res: Response) {
    const { email } = z.object({
      email: z.string().trim().email().max(254),
    }).parse(req.body)
    const identity = telegramAuthService.verifyRegistrationCookie(
      req.cookies?.telegram_registration,
    )
    const user = await authService.registerTelegram(
      identity.telegramId,
      identity.name,
      email.toLowerCase(),
      res,
    )
    telegramAuthService.clearRegistrationCookie(res)
    res.status(201).json({ user })
  },
}
