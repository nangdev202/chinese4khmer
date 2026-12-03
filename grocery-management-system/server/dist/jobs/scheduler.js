import { prisma } from "../config/database.js";
import { logger } from "../config/logger.js";
import { markExpiredBatches } from "../lib/stock.js";
const HOUR = 3_600_000;
const SESSION_RETENTION_DAYS = 30;
export const jobs = [
    {
        // Batches past their expiry date are flagged EXPIRED so reports and write-offs see them.
        name: "mark-expired-batches",
        everyMs: HOUR,
        run: async () => ({ marked: await markExpiredBatches(prisma) }),
    },
    {
        // Ended sessions are kept a while for the audit trail, then removed.
        name: "purge-old-sessions",
        everyMs: 6 * HOUR,
        run: async () => {
            const cutoff = new Date(Date.now() - SESSION_RETENTION_DAYS * 24 * HOUR);
            const ended = { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] };
            const [staff, shoppers] = await Promise.all([prisma.userSession.deleteMany({ where: ended }), prisma.customerSession.deleteMany({ where: ended })]);
            return { deleted: staff.count, shopperSessionsDeleted: shoppers.count };
        },
    },
];
export async function runJob(job) {
    try {
        const result = await job.run();
        logger.debug("Job finished", { job: job.name, ...(result ?? {}) });
        return result;
    }
    catch (error) {
        logger.warn("Job failed", { job: job.name, reason: error instanceof Error ? error.message : String(error) });
        return undefined;
    }
}
const timers = [];
/** Runs each job shortly after startup, then on its interval. */
export function startScheduler() {
    for (const job of jobs) {
        timers.push(setTimeout(() => void runJob(job), 15_000).unref());
        timers.push(setInterval(() => void runJob(job), job.everyMs).unref());
    }
}
export function stopScheduler() {
    for (const timer of timers.splice(0))
        clearTimeout(timer);
}
//# sourceMappingURL=scheduler.js.map