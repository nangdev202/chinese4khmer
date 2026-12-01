import 'dotenv/config'
import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('7d'),
  APP_URL: z.string().url().default('http://localhost:5173'),
  API_PORT: z.coerce.number().int().positive().default(3001),
  TELEGRAM_CLIENT_ID: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().regex(/^\d+$/).optional(),
  ),
  TELEGRAM_CLIENT_SECRET: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().min(1).optional(),
  ),
  TELEGRAM_REDIRECT_URI: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().url().optional(),
  ),
  BAKONG_API_URL: z.string().url().optional(),
  BAKONG_CURRENCY: z.enum(['KHR', 'USD']).default('USD'),
  BAKONG_MERCHANT_ID: z.string().optional(),
  BAKONG_API_TOKEN: z.string().optional(),
  BAKONG_WEBHOOK_SECRET: z.string().optional(),
  MYSQL_HOST: z.string().default('localhost'),
  MYSQL_PORT: z.coerce.number().int().positive().default(3306),
  MYSQL_DATABASE: z.string().regex(/^[A-Za-z0-9_]{1,64}$/).default('gem_eshop'),
  MYSQL_USER: z.string().default('root'),
  MYSQL_PASSWORD: z.string().default(''),
})

export const env = envSchema.parse(process.env)
