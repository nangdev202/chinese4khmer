import type { UserSessionInfo } from "@grocery/shared";
import type { UserSession } from "@prisma/client";

/** `currentHash` marks the session making the request. */
export const toSessionInfo = (row: UserSession, currentHash?: string): UserSessionInfo => ({
  id: row.id.toString(),
  current: row.tokenHash === currentHash,
  createdAt: row.createdAt.toISOString(),
  lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  expiresAt: row.expiresAt.toISOString(),
  ipAddress: row.ipAddress,
  userAgent: row.userAgent,
});
