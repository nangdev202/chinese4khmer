import { prisma } from "../../config/database.js";
import { audit, num, storeContext } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { resolveRange, todayIn } from "../../lib/time.js";
const ONLINE_WINDOW_MS = 15 * 60 * 1000;
const OPEN_ORDER = ["PENDING", "CONFIRMED", "READY", "OUT_FOR_DELIVERY"];
/** Who is using the system right now, and the health of the store's moving parts. */
export async function adminOverview(currentTokenHash) {
    const now = new Date();
    const since = new Date(now.getTime() - ONLINE_WINDOW_MS);
    const { timezone, settings } = await storeContext();
    const today = todayIn(timezone);
    const todayRange = resolveRange({ from: today, to: today }, timezone);
    const openSession = { revokedAt: null, expiresAt: { gt: now } };
    const [recentSessions, openSessions, usersTotal, usersActive, customersTotal, onlineAccounts, shoppersOnline, ordersOpen, ordersToday, tillsTotal, tillsActive, syncIssues, openShifts, database] = await Promise.all([
        prisma.userSession.findMany({
            where: { ...openSession, lastUsedAt: { gte: since }, user: { isActive: true } },
            include: { user: { select: { id: true, fullName: true, username: true, roles: { select: { role: { select: { roleName: true } } } }, shifts: { where: { status: "OPEN" }, select: { shiftNo: true }, take: 1 } } } },
            orderBy: { lastUsedAt: "desc" },
        }),
        prisma.userSession.count({ where: openSession }),
        prisma.user.count(),
        prisma.user.count({ where: { isActive: true } }),
        prisma.customer.count(),
        prisma.customerAccount.count({ where: { isActive: true } }),
        prisma.customerSession.count({ where: { revokedAt: null, expiresAt: { gt: now }, lastUsedAt: { gte: since } } }),
        prisma.onlineOrder.count({ where: { status: { in: [...OPEN_ORDER] } } }),
        prisma.onlineOrder.aggregate({ where: { placedAt: { gte: todayRange.start, lt: todayRange.endExclusive }, status: { not: "CANCELLED" } }, _count: { _all: true }, _sum: { totalKhr: true } }),
        prisma.device.count(),
        prisma.device.count({ where: { isActive: true } }),
        prisma.syncOperation.count({ where: { syncStatus: { in: ["CONFLICT", "REJECTED"] }, receivedAt: { gte: new Date(now.getTime() - 7 * 24 * 3_600_000) } } }),
        prisma.cashShift.count({ where: { status: "OPEN" } }),
        prisma.$queryRaw `SELECT 1`.then(() => "up").catch(() => "down"),
    ]);
    return {
        staffOnline: recentSessions.map((s) => ({
            sessionId: s.id.toString(),
            user: { id: s.user.id.toString(), name: s.user.fullName, username: s.user.username, roles: s.user.roles.map((r) => r.role.roleName) },
            lastUsedAt: s.lastUsedAt?.toISOString() ?? null,
            signedInAt: s.createdAt.toISOString(),
            ipAddress: s.ipAddress,
            userAgent: s.userAgent,
            openShift: s.user.shifts[0]?.shiftNo ?? null,
            current: s.tokenHash === currentTokenHash,
        })),
        openSessions,
        users: { total: usersTotal, active: usersActive },
        customers: { total: customersTotal, onlineAccounts, shoppersOnline },
        onlineOrders: { open: ordersOpen, today: ordersToday._count._all, todayKhr: Math.round(num(ordersToday._sum.totalKhr ?? 0)) },
        shop: { enabled: settings.onlineShopEnabled },
        tills: { total: tillsTotal, active: tillsActive, syncIssues },
        openShifts,
        database,
        serverTime: now.toISOString(),
    };
}
/** Signs out any staff session (for example a shared till left signed in). */
export async function revokeSession(sessionId, actor) {
    const session = await prisma.userSession.findUnique({ where: { id: sessionId } });
    if (!session || session.revokedAt)
        throw HttpError.notFound("Session not found");
    await prisma.userSession.update({ where: { id: sessionId }, data: { revokedAt: new Date() } });
    await audit(prisma, { userId: actor.userId, action: "REVOKE_SESSION", entityType: "user", entityId: session.userId, ipAddress: actor.ip });
}
//# sourceMappingURL=admin.service.js.map