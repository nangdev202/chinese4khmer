import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { z } from "zod";
// The .env file lives at the monorepo root; this path works from both src/ and dist/.
const envFile = fileURLToPath(new URL("../../../.env", import.meta.url));
config({ path: envFile, quiet: true });
const envSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    CLIENT_ORIGIN: z.url().default("http://localhost:5173"),
    DATABASE_URL: z
        .string({ error: "DATABASE_URL is required, e.g. mysql://user:password@localhost:3306/grocery_management" })
        .regex(/^mysql:\/\//, "DATABASE_URL must be a MySQL/MariaDB URL starting with mysql://"),
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).optional(),
    SESSION_HOURS: z.coerce.number().int().positive().max(24 * 30).default(12),
});
// Blank lines like `LOG_LEVEL=` in .env mean "use the default", not "empty string".
const values = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== undefined && value.trim() !== ""));
const parsed = envSchema.safeParse(values);
if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`).join("\n");
    const hint = existsSync(envFile) ? `Fix these in ${envFile}` : "No .env file found. Create one with: cp .env.example .env";
    const message = `Invalid environment configuration:\n${problems}\n${hint}`;
    if (process.env.NODE_ENV === "test")
        throw new Error(message);
    console.error(`\n${message}\n`);
    process.exit(1);
}
export const env = parsed.data;
//# sourceMappingURL=env.js.map