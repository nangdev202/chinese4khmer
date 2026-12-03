import type { AuthUser } from "@grocery/shared";

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuthentication. */
      user?: AuthUser;
      /** Hash of the current session token (to keep it when revoking the others). */
      sessionTokenHash?: string;
      /** Set by the shop's customer-session middleware (online shop only). */
      shopAccount?: { accountId: bigint; customerId: bigint; tokenHash: string };
    }
  }
}

export {};
