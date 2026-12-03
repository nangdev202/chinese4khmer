import type { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { audit } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import type { Actor } from "../../lib/http.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { deviceInclude, syncOperationInclude, toDevice, toSyncOperation } from "./devices.mapper.js";
import type { DeviceUpdateInput, SyncOperationListQuery } from "./devices.schema.js";

/** Rejected, conflicting, or applied with a warning (stock or credit shortfall). */
const needsReview: Prisma.SyncOperationWhereInput[] = [{ syncStatus: { in: ["REJECTED", "CONFLICT"] } }, { syncStatus: "APPLIED", conflictMessage: { not: null } }];

export async function listDevices() {
  const rows = await prisma.device.findMany({ include: deviceInclude, orderBy: [{ isActive: "desc" }, { lastSeenAt: { sort: "desc", nulls: "last" } }] });
  const issues = await prisma.syncOperation.groupBy({ by: ["deviceId"], where: { OR: needsReview }, _count: { _all: true } });
  return rows.map((row) => toDevice(row, issues.find((i) => i.deviceId === row.id)?._count._all ?? 0));
}

export async function updateDevice(deviceId: bigint, input: DeviceUpdateInput, actor: Actor) {
  const before = await prisma.device.findUnique({ where: { id: deviceId } });
  if (!before) throw HttpError.notFound("Device not found");
  const row = await prisma.device.update({ where: { id: deviceId }, data: { deviceName: input.name, isActive: input.isActive } });
  await audit(prisma, { userId: actor.userId, action: "UPDATE", entityType: "device", entityId: deviceId, oldValues: { name: before.deviceName, isActive: before.isActive }, newValues: input, ipAddress: actor.ip });
  return { id: row.id.toString(), name: row.deviceName, isActive: row.isActive };
}

/** Offline-sync log, newest first. */
export async function listSyncOperations(query: SyncOperationListQuery) {
  const where: Prisma.SyncOperationWhereInput = { deviceId: query.deviceId ?? undefined, syncStatus: query.status, OR: query.issues ? needsReview : undefined };
  const [rows, total] = await Promise.all([
    prisma.syncOperation.findMany({ where, include: syncOperationInclude, orderBy: { receivedAt: "desc" }, ...toSkipTake(query) }),
    prisma.syncOperation.count({ where }),
  ]);
  const saleIds = rows.map((r) => r.serverEntityId).filter((v): v is bigint => v != null);
  const sales = saleIds.length ? await prisma.sale.findMany({ where: { id: { in: saleIds } }, select: { id: true, saleNo: true } }) : [];
  return { data: rows.map((row) => toSyncOperation(row, sales.find((s) => s.id === row.serverEntityId)?.saleNo ?? null)), meta: buildPaginationMeta(query, total) };
}
