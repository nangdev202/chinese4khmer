import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { prisma } from "../../src/config/database.js";

const serverDir = fileURLToPath(new URL("../..", import.meta.url));

/** Empties every table and runs the real base seed (admin / ChangeMe123!, USD = 4100). */
export async function resetDatabase() {
  const tables = await prisma.$queryRaw<{ name: string }[]>`
    SELECT table_name AS name FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0");
  for (const { name } of tables) await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${name}\``);
  await prisma.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1");
  execFileSync("npx", ["tsx", "prisma/seed.ts"], {
    cwd: serverDir,
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL, SEED_ADMIN_USERNAME: "admin", SEED_ADMIN_PASSWORD: "ChangeMe123!" },
    stdio: "pipe",
  });
}
