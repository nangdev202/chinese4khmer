import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { z } from "zod";

// The .env file lives at the monorepo root; this path works from both src/ and dist/.
config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true });

const DEV_JWT_SECRET = "dev-only-insecure-secret-change-me-0123456789";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    CLIENT_ORIGIN: z.url().default("http://localhost:5173"),
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).optional(),
    JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters").default(DEV_JWT_SECRET),
    SESSION_HOURS: z.coerce.number().int().positive().max(24 * 30).default(12),
  })
  .refine((value) => value.NODE_ENV !== "production" || value.JWT_SECRET !== DEV_JWT_SECRET, {
    path: ["JWT_SECRET"],
    message: "Set a unique JWT_SECRET in production",
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`).join("\n");
  throw new Error(`Invalid environment configuration (check your .env file):\n${problems}`);
}

export const env = parsed.data;
