/**
 * Decides when to ask Bakong whether KHQR payments arrived, within the daily request budget.
 *
 * - One request covers every open QR (check_transaction_by_md5_list, up to 50), so ten customers
 *   paying at once cost the same as one.
 * - A person asking gets an immediate check: the customer returning from the banking app, tapping
 *   "Check payment status", or the cashier pressing "Check now". Those use the reserve.
 * - In the background, a QR whose customer is on the payment page is re-checked every
 *   BAKONG_MIN_CHECK_INTERVAL_SECONDS while budget is plentiful, then 2× and 4× slower as it gets
 *   tight; QRs nobody is watching are re-checked 3× less often.
 * - Every QR gets a check right after it expires and a last one before it is closed, so a payment
 *   made at the last second is still found even if nobody is watching.
 * - Customer page polls never call Bakong themselves; they only read the order.
 */
import { env } from '../../config/env.js'
import { HttpError } from '../../errors/httpError.js'
import { paymentRepository } from '../../repositories/paymentRepository.js'
import type { PaymentAttempt } from '../../repositories/paymentRepository.js'
import {
  BAKONG_BULK_LIMIT,
  BakongBulkUnsupportedError,
  BakongQuotaError,
  bakongClient,
} from './bakongClient.js'
import type { TransactionLookup } from './bakongClient.js'
import { bakongBudget, markBakongBudgetExhausted, spendBakongRequest } from './bakongBudget.js'
import type { CheckKind } from './bakongBudget.js'
import { getBakongConfiguration, isBakongConfigured, khqrPayments, SETTLEMENT_GRACE_MS } from './khqrPayments.js'
import type { AttemptCheck } from './types.js'

/** Who asked for an immediate check. */
export type CheckTrigger = 'manual' | 'return' | 'staff'

const TICK_MS = 10_000
/** Customers rarely pay within this long of the QR appearing. */
const FIRST_CHECK_AFTER_MS = 40_000
/** An order counts as watched while its payment page polled within this window. */
const WATCH_WINDOW_MS = 3 * 60_000
const UNWATCHED_FACTOR = 3
/** The last check runs this long before the reconciler closes the attempt. */
const FINAL_CHECK_LEAD_MS = 60_000
/** Immediate checks for one QR are at least this far apart. */
const PRIORITY_MIN_GAP_MS = 20_000
/** Customer-triggered immediate checks per order in PRIORITY_WINDOW_MS (cashiers are not capped). */
const PRIORITY_PER_ORDER = 6
const PRIORITY_WINDOW_MS = 15 * 60_000

const watchedAt = new Map<string, number>()
const priorityLog = new Map<string, number[]>()
/** Turned off for this process if Bakong does not understand the batched lookup. */
let bulkSupported = true
let chain: Promise<unknown> = Promise.resolve()

/** Bakong requests run one at a time, so two triggers never ask about the same QR at once. */
function serialized<T>(work: () => Promise<T>) {
  const run = chain.then(work, work)
  chain = run.catch(() => undefined)
  return run
}

const lastChecked = (attempt: PaymentAttempt) => attempt.lastCheckedAt?.getTime() ?? 0
const issuedAt = (attempt: PaymentAttempt) =>
  (attempt.expiresAt?.getTime() ?? Date.now()) - env.BAKONG_QR_EXPIRY_SECONDS * 1000
const openCutoff = (now: number) => new Date(now - SETTLEMENT_GRACE_MS)

/** Whether a background check of this attempt is due now, and how important it is. */
function dueKind(attempt: PaymentAttempt, now: number, intervalMs: number | null): CheckKind | undefined {
  const expires = attempt.expiresAt?.getTime()
  if (!expires) return undefined
  const last = lastChecked(attempt)
  if (now >= expires && last < expires) return 'essential'
  const final = expires + SETTLEMENT_GRACE_MS - FINAL_CHECK_LEAD_MS
  if (now >= final && last < final) return 'essential'
  if (now >= expires || intervalMs === null) return undefined
  const issued = issuedAt(attempt)
  if (now - issued < FIRST_CHECK_AFTER_MS) return undefined
  const watched = now - (watchedAt.get(attempt.orderId) ?? 0) < WATCH_WINDOW_MS
  const gap = watched ? intervalMs : intervalMs * UNWATCHED_FACTOR
  return now - Math.max(last, issued) >= gap ? 'scheduled' : undefined
}

/**
 * Asks Bakong about `due` (in order of importance) plus, for free when batching works, `extra`.
 * Returns what was learnt per attempt id; attempts not asked about are left out.
 */
async function lookUp(kind: CheckKind, due: PaymentAttempt[], extra: PaymentAttempt[]) {
  const token = getBakongConfiguration().apiToken
  const asked = new Map<number, TransactionLookup>()
  const all = [...due, ...extra.filter((attempt) => !due.some((item) => item.id === attempt.id))]
    .slice(0, BAKONG_BULK_LIMIT)
  if (bulkSupported && all.length > 1) {
    if (!(await spendBakongRequest(kind))) return asked
    try {
      const lookups = await bakongClient.checkTransactionsByMd5List(all.map((attempt) => attempt.md5!), token)
      for (const attempt of all) asked.set(attempt.id, lookups.get(attempt.md5!.toLowerCase()) ?? { kind: 'not_found' })
      return asked
    } catch (error) {
      if (!(error instanceof BakongBulkUnsupportedError)) throw error
      bulkSupported = false
      console.warn(`Bakong: batched lookup unavailable (${error.message}); checking QRs one at a time.`)
    }
  }
  for (const attempt of due) {
    if (!(await spendBakongRequest(kind))) break
    asked.set(attempt.id, await bakongClient.checkTransactionByMd5(attempt.md5!, token))
  }
  return asked
}

/** Runs one Bakong round and applies the answers. Errors for single attempts are collected. */
async function runRound(kind: CheckKind, due: PaymentAttempt[], extra: PaymentAttempt[], source: 'customer' | 'reconciler') {
  const results = new Map<number, AttemptCheck>()
  const errors = new Map<number, unknown>()
  let asked: Map<number, TransactionLookup>
  try {
    asked = await lookUp(kind, due, extra)
  } catch (error) {
    if (error instanceof BakongQuotaError) {
      await markBakongBudgetExhausted()
      for (const attempt of due) results.set(attempt.id, { kind: 'paused' })
      return { results, errors }
    }
    throw error
  }
  const attempts = [...due, ...extra]
  await paymentRepository.touchAttempts([...asked.keys()])
  for (const [attemptId, lookup] of asked) {
    const attempt = attempts.find((item) => item.id === attemptId)!
    try {
      const result = await khqrPayments.applyLookup(attempt, lookup, source)
      if (result.kind === 'paid') console.log(`Payment confirmed for order ${attempt.orderId} (Bakong, ${kind} check)`)
      results.set(attemptId, result)
    } catch (error) {
      console.error(`Bakong result for order ${attempt.orderId} could not be applied:`, error instanceof Error ? error.message : error)
      results.set(attemptId, { kind: 'failed' })
      errors.set(attemptId, error)
    }
  }
  return { results, errors }
}

async function tick() {
  if (!isBakongConfigured()) return
  const now = Date.now()
  for (const [orderId, at] of watchedAt) if (now - at > WATCH_WINDOW_MS) watchedAt.delete(orderId)
  for (const [orderId, log] of priorityLog) if (log.every((at) => now - at > PRIORITY_WINDOW_MS)) priorityLog.delete(orderId)

  await serialized(async () => {
    const at = Date.now()
    const open = await paymentRepository.listOpenBakongAttempts(openCutoff(at), BAKONG_BULK_LIMIT)
    if (open.length === 0) return
    const budget = await bakongBudget(at)
    if (budget.exhausted) return
    const intervalMs = budget.intervalSeconds === null ? null : budget.intervalSeconds * 1000
    const due = open
      .map((attempt) => ({ attempt, kind: dueKind(attempt, at, intervalMs) }))
      .filter((item): item is { attempt: PaymentAttempt; kind: CheckKind } => Boolean(item.kind))
      .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'essential' ? -1 : 1))
    if (due.length === 0) return
    await runRound(due[0].kind, due.map((item) => item.attempt), open, 'reconciler')
  })
}

export const bakongChecker = {
  /** The order's payment page (or the POS screen) is open: check its QR more often. */
  watch(orderId: string) {
    watchedAt.set(orderId, Date.now())
  },

  /**
   * Checks an order's open QRs now because a person asked. Other open QRs ride along in the same
   * request. Returns per-attempt results; empty when the QR was checked moments ago or the
   * customer has asked too often (background checks continue either way).
   */
  async checkNow(orderId: string, trigger: CheckTrigger, source: 'customer' | 'reconciler'): Promise<AttemptCheck[]> {
    if (!isBakongConfigured()) return []
    const now = Date.now()
    const log = (priorityLog.get(orderId) ?? []).filter((at) => now - at < PRIORITY_WINDOW_MS)
    if (trigger !== 'staff' && log.length >= PRIORITY_PER_ORDER) return []

    return serialized(async () => {
      // Re-read after waiting: a round that just ran may have checked or settled these already.
      const open = await paymentRepository.listOpenBakongAttempts(openCutoff(Date.now()), BAKONG_BULK_LIMIT)
      const mine = open.filter((attempt) => attempt.orderId === orderId && Date.now() - lastChecked(attempt) >= PRIORITY_MIN_GAP_MS)
      if (mine.length === 0) return []
      log.push(Date.now())
      priorityLog.set(orderId, log)
      const { results, errors } = await runRound('priority', mine, open, source)
      const mismatch = mine.map((attempt) => errors.get(attempt.id)).find((error) => error instanceof HttpError)
      if (mismatch) throw mismatch
      return mine.map((attempt) => results.get(attempt.id)).filter((result): result is AttemptCheck => Boolean(result))
    })
  },

  /** Today's request budget, for the admin panel. */
  budget: () => bakongBudget(),

  /** True when no automatic confirmation is possible until the budget resets. */
  async paused() {
    return (await bakongBudget()).exhausted
  },
}

/** Background loop; returns a function that stops it. */
export function startBakongChecker() {
  if (!isBakongConfigured()) return () => {}
  let running = false
  const timer = setInterval(() => {
    if (running) return
    running = true
    tick()
      .catch((error) => console.error('Bakong check round failed:', error instanceof Error ? error.message : error))
      .finally(() => { running = false })
  }, TICK_MS)
  timer.unref()
  void bakongBudget().then((budget) => {
    console.log(`Bakong checks: ${budget.used}/${budget.limit} requests used today (${budget.day}, Cambodia time)`)
  }).catch(() => undefined)
  return () => clearInterval(timer)
}
