import type { AuthPayload } from './auth'

declare global {
  namespace Express {
    interface Locals {
      user?: AuthPayload
    }
  }
}

export {}
