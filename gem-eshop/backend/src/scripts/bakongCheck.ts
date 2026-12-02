/**
 * Verifies the Bakong KHQR setup end to end without touching the database:
 *   npm run bakong:check
 * Exits non-zero when a required step fails.
 */
import { decodeJwt } from 'jose'
import { env } from '../config/env.js'
import { HttpError } from '../errors/httpError.js'
import { bakongClient, bakongEndpoint } from '../services/payments/bakongClient.js'
import { convertFromUsd } from '../services/payments/currency.js'
import { buildKhqr, getBakongConfiguration } from '../services/payments/khqrPayments.js'

let failures = 0
const ok = (message: string) => console.log(`  ✔ ${message}`)
const warn = (message: string) => console.log(`  ! ${message}`)
const fail = (message: string) => {
  failures += 1
  console.log(`  ✘ ${message}`)
}
const errorMessage = (error: unknown) =>
  error instanceof HttpError || error instanceof Error ? error.message : String(error)

console.log('\nBakong KHQR setup check\n')

// 1. Configuration
console.log('1. Configuration')
let configuration: ReturnType<typeof getBakongConfiguration>
try {
  configuration = getBakongConfiguration()
  ok(`Account type: ${configuration.accountType}`)
  ok(`Account ID: ${configuration.accountId}`)
  ok(`Merchant name / city: ${configuration.merchantName} / ${configuration.merchantCity}`)
  ok(`API: ${bakongEndpoint('')}`)
  if (/sit-api/i.test(env.BAKONG_API_URL)) warn('Using the SIT (sandbox) API: payments here are not real.')
} catch (error) {
  fail(errorMessage(error))
  process.exit(1)
}

// 2. Token expiry (Bakong tokens are JWTs)
console.log('\n2. API token')
try {
  const { exp } = decodeJwt(configuration.apiToken)
  if (!exp) {
    warn('Token has no expiry claim.')
  } else {
    const daysLeft = Math.floor((exp * 1000 - Date.now()) / 86_400_000)
    if (daysLeft < 0) fail(`Token expired ${-daysLeft} day(s) ago. Renew it at https://api-bakong.nbc.gov.kh`)
    else if (daysLeft < 14) warn(`Token expires in ${daysLeft} day(s). Renew it soon at https://api-bakong.nbc.gov.kh`)
    else ok(`Token valid for ${daysLeft} more day(s)`)
  }
} catch {
  warn('Token is not a JWT; expiry cannot be checked locally.')
}

// 3. Local KHQR generation
console.log('\n3. KHQR generation')
let testQr: { qr: string; md5: string } | undefined
try {
  testQr = buildKhqr(configuration, {
    amount: 0.01,
    currency: 'USD',
    billNumber: 'SETUP-CHECK',
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
  })
  ok(`Generated and verified a $0.01 KHQR (md5 ${testQr.md5})`)
} catch (error) {
  fail(errorMessage(error))
}
if (env.BAKONG_PAYMENT_CURRENCIES.includes('KHR')) {
  try {
    const riel = convertFromUsd(1, 'KHR')
    buildKhqr(configuration, {
      amount: riel,
      currency: 'KHR',
      billNumber: 'SETUP-CHECK',
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    })
    ok(`Generated and verified a ៛${riel.toLocaleString('en-US')} KHQR ($1 at ${env.BAKONG_KHR_PER_USD}៛/$, rounded to ${env.BAKONG_KHR_ROUNDING}៛)`)
  } catch (error) {
    fail(`KHR: ${errorMessage(error)}`)
  }
}

// 4. Bakong API reachability, account, and token
console.log('\n4. Bakong API')
try {
  const exists = await bakongClient.checkAccount(configuration.accountId)
  if (exists) ok(`Account ${configuration.accountId} exists on Bakong`)
  else fail(`Account ${configuration.accountId} was not found on Bakong. Check BAKONG_ACCOUNT_ID.`)
} catch (error) {
  fail(`Account lookup failed: ${errorMessage(error)}`)
}
if (testQr) {
  try {
    const lookup = await bakongClient.checkTransactionByMd5(testQr.md5, configuration.apiToken)
    ok(`Token accepted by check_transaction_by_md5 (test QR: ${lookup.kind.replace('_', ' ')})`)
  } catch (error) {
    fail(`Transaction lookup failed: ${errorMessage(error)}`)
  }
  const deeplink = await bakongClient.generateDeeplink(testQr.qr)
  if (deeplink) ok(`Deeplink generation works (${deeplink})`)
  else warn('Deeplink generation is unavailable; checkout will show the QR only.')
}

console.log(failures === 0 ? '\nAll required checks passed.\n' : `\n${failures} check(s) failed.\n`)
process.exitCode = failures === 0 ? 0 : 1
