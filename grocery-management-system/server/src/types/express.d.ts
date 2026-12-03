import type { AuthUser } from "@grocery/shared";

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuthentication. */
      user?: AuthUser;
    }
  }
}

export {};
