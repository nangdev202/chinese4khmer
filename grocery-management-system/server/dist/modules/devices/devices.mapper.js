export const deviceInclude = { _count: { select: { sales: true } } };
export const toDevice = (row, pendingIssues) => ({
    id: row.id.toString(),
    uuid: row.deviceUuid,
    name: row.deviceName,
    type: row.deviceType,
    isActive: row.isActive,
    lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
    saleCount: row._count.sales,
    pendingIssues,
});
export const syncOperationInclude = { device: { select: { deviceName: true } } };
export const toSyncOperation = (row, saleNo) => ({
    id: row.id.toString(),
    device: row.device.deviceName,
    clientOperationId: row.clientOperationId,
    status: row.syncStatus,
    saleId: row.serverEntityId?.toString() ?? null,
    saleNo,
    message: row.conflictMessage,
    receivedAt: row.receivedAt.toISOString(),
    processedAt: row.processedAt?.toISOString() ?? null,
});
//# sourceMappingURL=devices.mapper.js.map