import path from 'node:path'
import { config as loadDotenv } from 'dotenv'
import { z } from 'zod'

// Load backend/.env whether the process starts in backend/ (npm workspace scripts) or in the
// repository root. Variables already set in the environment (e.g. by the host) always win.
loadDotenv({
  path: [path.resolve(process.cwd(), '.env'), path.resolve(process.cwd(), 'backend/.env')],
  quiet: true,
})

/** Optional env string: blank values are treated as unset. */
function optionalString(maxLength?: number) {
  const base = z.string().trim().min(1)
  return z.preprocess(
    (value) => value === '' ? undefined : value,
    (maxLength ? base.max(maxLength) : base).optional(),
  )
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('7d'),
  APP_URL: z.string().url().default('http://localhost:5173'),
  // Hosts such as Render set PORT; API_PORT wins when both are set.
  API_PORT: z.preprocess(
    (value) => value === undefined || value === '' ? process.env.PORT : value,
    z.coerce.number().int().positive().default(3001),
  ),
  // Behind reverse proxies, so rate limits see real client IPs: true = one proxy (nginx, Render),
  // or the number of proxies in front (e.g. 2 for Vercel rewrite -> Render).
  TRUST_PROXY: z.preprocess(
    (value) => typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value,
    z.union([z.number().int().min(0).max(5), z.stringbool()]).default(false),
  ),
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
  // Bakong KHQR. Production: https://api-bakong.nbc.gov.kh  Sandbox (SIT): https://sit-api-bakong.nbc.gov.kh
  BAKONG_API_URL: z.string().url().default('https://api-bakong.nbc.gov.kh'),
  // 'individual' = personal Bakong account (e.g. yourname@aclb). 'merchant' = bank-issued merchant account.
  // Leave unset to auto-detect: 'merchant' when BAKONG_MERCHANT_ID and BAKONG_ACQUIRING_BANK are set.
  BAKONG_ACCOUNT_TYPE: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.enum(['individual', 'merchant']).optional(),
  ),
  // Catalog prices are in USD. Customers may pay in any of BAKONG_PAYMENT_CURRENCIES;
  // riel amounts are converted with BAKONG_KHR_PER_USD and rounded up to BAKONG_KHR_ROUNDING.
  BAKONG_CURRENCY: z.literal('USD').default('USD'),
  BAKONG_PAYMENT_CURRENCIES: z.string().default('USD,KHR').transform((value, ctx) => {
    const list = [...new Set(value.split(',').map((item) => item.trim().toUpperCase()).filter(Boolean))]
    const invalid = list.filter((item) => item !== 'USD' && item !== 'KHR')
    if (invalid.length > 0 || list.length === 0) {
      ctx.addIssue({ code: 'custom', message: 'Use USD, KHR, or USD,KHR' })
      return z.NEVER
    }
    return list as Array<'USD' | 'KHR'>
  }),
  BAKONG_KHR_PER_USD: z.coerce.number().int().min(3000).max(6000).default(4100),
  BAKONG_KHR_ROUNDING: z.coerce.number().int().refine((value) => [1, 10, 100, 1000].includes(value), 'Use 1, 10, 100 or 1000').default(100),
  BAKONG_ACCOUNT_ID: optionalString(32),
  BAKONG_MERCHANT_NAME: optionalString(25),
  BAKONG_MERCHANT_CITY: z.string().trim().min(1).max(15).default('Phnom Penh'),
  BAKONG_MERCHANT_ID: optionalString(32),
  BAKONG_ACQUIRING_BANK: optionalString(32),
  BAKONG_MOBILE_NUMBER: optionalString(25),
  BAKONG_STORE_LABEL: z.string().trim().min(1).max(25).default('GEMCambo'),
  BAKONG_API_TOKEN: optionalString(),
  BAKONG_QR_EXPIRY_SECONDS: z.coerce.number().int().min(60).max(600).default(600),
  // How often the server re-checks unpaid QR payments in the background. 0 disables it.
  BAKONG_RECONCILE_INTERVAL_SECONDS: z.coerce.number().int().min(0).max(3600).default(30),
  // Bakong caps API checks per token per day (100 for most accounts). The server batches every open
  // QR into one request and paces requests across the Cambodian day so the cap is never hit early.
  // Unpaid orders with no open payment attempt are marked Failed this many hours after they were
  // placed, which frees the coupon uses they hold. The customer can still retry payment. 0 disables.
  ORDER_UNPAID_CANCEL_HOURS: z.coerce.number().int().min(0).max(24 * 90).default(24),
  BAKONG_DAILY_REQUEST_LIMIT: z.coerce.number().int().min(10).max(100_000).default(100),
  // Fastest background re-check of one QR while its customer is watching (when budget allows).
  BAKONG_MIN_CHECK_INTERVAL_SECONDS: z.coerce.number().int().min(5).max(600).default(30),
  // Stripe card payments (Checkout). Hidden at checkout until STRIPE_SECRET_KEY is set.
  STRIPE_SECRET_KEY: optionalString(),
  // Signing secret of the webhook endpoint (whsec_...). Optional: without it the store still
  // confirms card payments by polling Stripe, but webhooks make confirmation instant.
  STRIPE_WEBHOOK_SECRET: optionalString(),
  // Telegram bot (from @BotFather): used for Telegram payments and admin payment alerts.
  TELEGRAM_BOT_TOKEN: optionalString(),
  // Chat or group ID that receives payment alerts (e.g. 123456789 or -1001234567890).
  TELEGRAM_ADMIN_CHAT_ID: optionalString(64),
  // Comma-separated event types to alert on; see services/notifications/alertMessages.ts.
  TELEGRAM_ALERT_EVENTS: z.string().default('order.created,payment.paid,payment.failed,payment.mismatch,payment.refunded,order.status_changed,support.created,support.reply,stock.low'),
  // Telegram payments: Stars (XTR) by default, which Telegram requires for digital goods.
  // Set a provider token from @BotFather > Payments to charge USD through a card provider instead.
  TELEGRAM_PAYMENTS_ENABLED: z.stringbool().default(true),
  TELEGRAM_PAYMENT_PROVIDER_TOKEN: optionalString(),
  TELEGRAM_STARS_PER_USD: z.coerce.number().int().min(1).max(1000).default(77),
  // How the bot receives updates: 'polling' (works on localhost), 'webhook' (public https), or 'off'.
  TELEGRAM_BOT_UPDATES: z.enum(['polling', 'webhook', 'off']).default('polling'),
  TELEGRAM_WEBHOOK_SECRET: optionalString(256),
  MYSQL_HOST: z.string().default('localhost'),
  MYSQL_PORT: z.coerce.number().int().positive().default(3306),
  MYSQL_DATABASE: z.string().regex(/^[A-Za-z0-9_]{1,64}$/).default('gem_eshop'),
  MYSQL_USER: z.string().default('root'),
  MYSQL_PASSWORD: z.string().default(''),
  // TLS to the database (required by hosted MySQL such as Aiven). MYSQL_SSL_CA is the provider's
  // CA certificate (PEM; "\n" escapes allowed). With a CA the server certificate is verified.
  MYSQL_SSL: z.stringbool().default(false),
  MYSQL_SSL_CA: optionalString(),
})

/**
 * Alternative names used by Bakong tutorials and the official samples.
 * The canonical name wins when both are set.
 */
const envAliases: Record<string, string> = {
  BAKONG_ACCOUNT_USERNAME: 'BAKONG_ACCOUNT_ID',
  BAKONG_ACCOUNT_NAME: 'BAKONG_MERCHANT_NAME',
  BAKONG_ACCESS_TOKEN: 'BAKONG_API_TOKEN',
  BAKONG_PROD_BASE_API_URL: 'BAKONG_API_URL',
}

function withAliases(source: NodeJS.ProcessEnv) {
  const resolved: NodeJS.ProcessEnv = { ...source }
  for (const [alias, canonical] of Object.entries(envAliases)) {
    if (!resolved[canonical] && resolved[alias]) resolved[canonical] = resolved[alias]
  }
  return resolved
}

const parsedEnv = envSchema.parse(withAliases(process.env))

export const env = {
  ...parsedEnv,
  BAKONG_ACCOUNT_TYPE: parsedEnv.BAKONG_ACCOUNT_TYPE ??
    (parsedEnv.BAKONG_MERCHANT_ID && parsedEnv.BAKONG_ACQUIRING_BANK ? 'merchant' : 'individual'),
}
