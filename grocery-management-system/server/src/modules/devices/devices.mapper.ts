import type { Device, SyncOperationEntry } from "@grocery/shared";
import type { Prisma } from "@prisma/client";

export const deviceInclude = { _count: { select: { sales: true } } } satisfies Prisma.DeviceInclude;

export const toDevice = (row: Prisma.DeviceGetPayload<{ include: typeof deviceInclude }>, pendingIssues: number): Device => ({
  id: row.id.toString(),
  uuid: row.deviceUuid,
  name: row.deviceName,
  type: row.deviceType,
  isActive: row.isActive,
  lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
  saleCount: row._count.sales,
  pendingIssues,
});

export const syncOperationInclude = { device: { select: { deviceName: true } } } satisfies Prisma.SyncOperationInclude;

export const toSyncOperation = (row: Prisma.SyncOperationGetPayload<{ include: typeof syncOperationInclude }>, saleNo: string | null): SyncOperationEntry => ({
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
