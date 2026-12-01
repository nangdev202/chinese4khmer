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
  BAKONG_API_URL: z.string().url().default('https://api-bakong.nbc.gov.kh'),
  BAKONG_CURRENCY: z.literal('USD').default('USD'),
  BAKONG_ACCOUNT_ID: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().trim().min(1).max(32).optional(),
  ),
  BAKONG_MERCHANT_NAME: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().trim().min(1).max(25).optional(),
  ),
  BAKONG_MERCHANT_CITY: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().trim().min(1).max(15).optional(),
  ),
  BAKONG_MERCHANT_ID: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().trim().min(1).max(32).optional(),
  ),
  BAKONG_ACQUIRING_BANK: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().trim().min(1).max(32).optional(),
  ),
  BAKONG_API_TOKEN: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().trim().min(1).optional(),
  ),
  BAKONG_QR_EXPIRY_SECONDS: z.coerce.number().int().min(60).max(600).default(600),
  MYSQL_HOST: z.string().default('localhost'),
  MYSQL_PORT: z.coerce.number().int().positive().default(3306),
  MYSQL_DATABASE: z.string().regex(/^[A-Za-z0-9_]{1,64}$/).default('gem_eshop'),
  MYSQL_USER: z.string().default('root'),
  MYSQL_PASSWORD: z.string().default(''),
})

export const env = envSchema.parse(process.env)
