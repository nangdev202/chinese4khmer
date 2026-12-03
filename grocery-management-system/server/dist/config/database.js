import { PrismaClient } from "@prisma/client";
import { env } from "./env.js";
// Query errors are not logged here: the error middleware maps expected ones (duplicates, missing
// records, database down) to API responses and logs anything unexpected once, with the request id.
export const prisma = new PrismaClient({
    log: env.NODE_ENV === "development" ? ["warn"] : [],
});
/** Startup check that says what to fix instead of failing on the first request. */
export async function checkDatabase() {
    const target = describeDatabaseUrl(env.DATABASE_URL);
    try {
        await prisma.$queryRaw `SELECT 1`;
    }
    catch (error) {
        const reason = error instanceof Error ? error.message.split("\n").filter(Boolean).pop() : String(error);
        return { ok: false, target, problem: `Cannot connect to MySQL at ${target}. Check DATABASE_URL in .env and that the server is running.`, reason };
    }
    const [row] = await prisma.$queryRaw `SELECT COUNT(*) AS found FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'users'`;
    if (!row || Number(row.found) === 0)
        return { ok: false, target, problem: `Connected to ${target}, but the tables are missing. Run: npm run db:deploy && npm run db:seed:demo` };
    if ((await prisma.user.count()) === 0)
        return { ok: false, target, problem: `Connected to ${target}, but there are no users yet. Run: npm run db:seed (or db:seed:demo)` };
    return { ok: true, target };
}
function describeDatabaseUrl(url) {
    try {
        const parsed = new URL(url);
        return `${parsed.hostname}:${parsed.port || 3306}${parsed.pathname}`;
    }
    catch {
        return "(unparseable DATABASE_URL)";
    }
}
//# sourceMappingURL=database.js.map