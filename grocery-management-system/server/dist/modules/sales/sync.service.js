import { createHash } from "node:crypto";
import { prisma } from "../../config/database.js";
import { runInTransaction } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { createSale } from "./sales.service.js";
const hashPayload = (payload) => createHash("sha256").update(JSON.stringify(payload, (_k, v) => (typeof v === "bigint" ? v.toString() : v))).digest("hex");
/**
 * Applies sales a till recorded while offline. Each operation is applied at most once per device
 * (sync_operations), and the sale itself is idempotent on clientTransactionId. Because these sales
 * already happened at the counter, stock may go negative; such sales are applied and flagged.
 */
export async function syncSales(input, actor) {
    const device = await prisma.device.upsert({
        where: { deviceUuid: input.deviceUuid },
        create: { deviceUuid: input.deviceUuid, deviceName: input.deviceName, deviceType: "POS", lastSeenAt: new Date() },
        update: { lastSeenAt: new Date(), deviceName: input.deviceName },
    });
    if (!device.isActive)
        throw HttpError.forbidden("This device has been disabled", "DEVICE_DISABLED");
    const results = [];
    for (const operation of input.operations) {
        const payload = { ...operation.payload, clientTransactionId: operation.payload.clientTransactionId ?? operation.clientOperationId };
        const payloadHash = hashPayload(payload);
        const existing = await prisma.syncOperation.findUnique({ where: { deviceId_clientOperationId: { deviceId: device.id, clientOperationId: operation.clientOperationId } } });
        if (existing && existing.syncStatus !== "RECEIVED") {
            const sale = existing.serverEntityId ? await prisma.sale.findUnique({ where: { id: existing.serverEntityId }, select: { saleNo: true } }) : null;
            const status = existing.payloadHash !== payloadHash ? "CONFLICT" : existing.syncStatus === "REJECTED" ? "REJECTED" : "APPLIED";
            results.push({ clientOperationId: operation.clientOperationId, status, saleId: existing.serverEntityId?.toString() ?? null, saleNo: sale?.saleNo ?? null, message: status === "CONFLICT" ? "Already synced with different contents" : existing.conflictMessage });
            continue;
        }
        const record = existing ?? (await prisma.syncOperation.create({ data: { deviceId: device.id, clientOperationId: operation.clientOperationId, operationType: "CREATE", entityType: "sale", entityClientId: payload.clientTransactionId, payloadHash } }));
        try {
            let flagged = null;
            let saleId;
            try {
                ({ saleId } = await runInTransaction((tx) => createSale(tx, payload, actor.userId, { deviceId: device.id, offline: true })));
            }
            catch (error) {
                if (!(error instanceof HttpError) || (error.code !== "INSUFFICIENT_STOCK" && error.code !== "CREDIT_LIMIT_EXCEEDED"))
                    throw error;
                flagged = `${error.message}. Applied anyway because it was sold offline; review stock.`;
                ({ saleId } = await runInTransaction((tx) => createSale(tx, payload, actor.userId, { deviceId: device.id, allowNegative: true, offline: true })));
            }
            const sale = await prisma.sale.findUniqueOrThrow({ where: { id: saleId }, select: { saleNo: true } });
            await prisma.syncOperation.update({ where: { id: record.id }, data: { syncStatus: "APPLIED", serverEntityId: saleId, conflictMessage: flagged, processedAt: new Date() } });
            results.push({ clientOperationId: operation.clientOperationId, status: "APPLIED", saleId: saleId.toString(), saleNo: sale.saleNo, message: flagged });
        }
        catch (error) {
            const message = error instanceof HttpError ? error.message : "Could not apply this sale";
            await prisma.syncOperation.update({ where: { id: record.id }, data: { syncStatus: "REJECTED", conflictMessage: message, processedAt: new Date() } });
            results.push({ clientOperationId: operation.clientOperationId, status: "REJECTED", saleId: null, saleNo: null, message });
        }
    }
    return results;
}
//# sourceMappingURL=sync.service.js.map