export type AuthPayload = {
  userId: string
}

/** Complete user record from the database (includes password hash for auth) */
export type UserRecord = {
  id: number
  name: string
  email: string
  phone?: string | null
  street?: string | null
  city?: string | null
  postalCode?: string | null
  country?: string | null
  passwordHash: string
  isAdmin: boolean
  telegramId?: string | null
  status: 'active' | 'suspended'
  lastLoginAt?: string | null
  createdAt: string
  updatedAt: string
}

/** Public-facing user info - never includes sensitive data like passwordHash */
export type PublicUser = {
  id: string
  name: string
  email: string
  phone?: string | null
  street?: string | null
  city?: string | null
  postalCode?: string | null
  country?: string | null
  isAdmin: boolean
}

/** Simplified user for list views and summaries */
export type UserSummary = {
  id: string
  name: string
  email: string
  isAdmin: boolean
  status: 'active' | 'suspended'
}

/** Authentication session token payload */
export type SessionPayload = AuthPayload & {
  iat?: number
  exp?: number
}

/** Token response from auth login */
export type TokenResponse = {
  accessToken: string
  refreshToken?: string
  expiresIn: number
  user: PublicUser
}

/** Login attempt result */
export type LoginResult = {
  success: boolean
  user?: PublicUser
  error?: string
  requires2fa?: boolean
}

/** Password strength result */
export type PasswordStrength = 'very-weak' | 'weak' | 'medium' | 'strong' | 'very-strong'

/** User role for permission checks */
export type UserRole = 'customer' | 'staff' | 'admin' | 'superadmin'

/** Permission level for API endpoints */
export type PermissionLevel = 'read' | 'write' | 'admin'

/** API response for user profile endpoint */
export type UserProfileResponse = {
  user: PublicUser
  settings?: {
    receiveEmailNotifications: boolean
    receiveSMSNotifications: boolean
    theme: 'light' | 'dark' | 'auto'
  }
}
