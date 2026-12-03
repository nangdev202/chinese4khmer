/** `currentHash` marks the session making the request. */
export const toSessionInfo = (row, currentHash) => ({
    id: row.id.toString(),
    current: row.tokenHash === currentHash,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt.toISOString(),
    ipAddress: row.ipAddress,
    userAgent: row.userAgent,
});
//# sourceMappingURL=auth.mapper.js.map