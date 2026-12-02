import type { StoreCustomer } from '../types/store'
import { apiRequest, apiUrl, jsonBody } from './client'

type UserResponse = { user: StoreCustomer }

/** /api/auth: session, email/password and Telegram login. */
export const authApi = {
  /** The signed-in customer, or null for visitors (no 401 noise in the console). */
  async session() {
    return (await apiRequest<{ user: StoreCustomer | null }>('/auth/session')).user
  },
  async me() {
    return (await apiRequest<UserResponse>('/auth/me')).user
  },
  async updateProfile(profile: { name: string; email: string; phone?: string; street?: string; city?: string; postalCode?: string; country?: string }) {
    return (await apiRequest<UserResponse>('/auth/me', jsonBody('PATCH', profile))).user
  },
  security() {
    return apiRequest<{ hasPassword: boolean; telegramLinked: boolean }>('/auth/me/security')
  },
  async changePassword(newPassword: string, currentPassword?: string) {
    await apiRequest('/auth/me/password', jsonBody('PUT', { currentPassword, newPassword }))
  },
  async signup(account: { name: string; email: string; password: string }) {
    return (await apiRequest<UserResponse>('/auth/signup', jsonBody('POST', account))).user
  },
  async login(credentials: { email: string; password: string }) {
    return (await apiRequest<UserResponse>('/auth/login', jsonBody('POST', credentials))).user
  },
  async logout() {
    await apiRequest<null>('/auth/logout', { method: 'POST' })
  },
  async telegramConfigured() {
    return (await apiRequest<{ configured: boolean }>('/auth/telegram/config')).configured
  },
  /** Starts Telegram OIDC login (full-page redirect through the API). */
  telegramStartUrl() {
    return apiUrl('/auth/telegram/start')
  },
  async completeTelegramSignup(email: string) {
    return (await apiRequest<UserResponse>('/auth/telegram/complete', jsonBody('POST', { email }))).user
  },
}
