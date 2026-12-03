/**
 * Decides when to ask Bakong whether KHQR payments arrived, within the daily request budget.
 *
 * - When the token may use it, one request covers every open QR (check_transaction_by_md5_list,
 *   up to 50). Tokens that get 403 there fall back to one request per QR; that answer is stored
 *   (bakong_api_requests) so restarts do not probe again.
 * - A person asking gets an immediate check: the customer returning from the banking app, tapping
 *   "Check payment status", or the cashier pressing "Check now". Those use the reserve.
 * - In the background a QR is checked a few times early in its life, when customers actually pay
 *   (WATCHED_SCHEDULE while its payment page is open, UNWATCHED_SCHEDULE otherwise), then once
 *   after it expires so a last-second transfer is still found. Not every 30 s for 10 minutes.
 * - A request that fails (network, gateway, Bakong error) is not retried on the next 10 s tick:
 *   background checks back off 1, 2, 4, 8, then 15 minutes. A rejected token pauses them for 30.
 * - Every request is logged with why it was sent and what came back (admin panel).
 * - Customer page polls never call Bakong themselves; they only read the order.
 */
import { HttpError } from '../../errors/httpError.js'
import { bakongRequestRepository, type BakongRequestOutcome } from '../../repositories/bakongRequestRepository.js'
import { paymentRepository } from '../../repositories/paymentRepository.js'
import type { PaymentAttempt } from '../../repositories/paymentRepository.js'
import { env } from '../../config/env.js'
import {
  BAKONG_BULK_LIMIT,
  BakongBulkUnsupportedError,
  BakongHttpError,
  BakongQuotaError,
  BakongTokenError,
  bakongClient,
} from './bakongClient.js'
import type { TransactionLookup } from './bakongClient.js'
import { bakongBudget, cambodiaDay, markBakongBudgetExhausted, spendBakongRequest } from './bakongBudget.js'
import type { CheckKind } from './bakongBudget.js'
import { getBakongConfiguration, isBakongConfigured, khqrPayments, SETTLEMENT_GRACE_MS } from './khqrPayments.js'
import type { AttemptCheck } from './types.js'

/** Who asked for an immediate check. */
export type CheckTrigger = 'manual' | 'return' | 'staff'

const TICK_MS = 10_000
/** Seconds after a QR is issued at which a background check is due while its page is open. */
const WATCHED_SCHEDULE_S = [45, 90, 150, 240, 360, 480]
/** The same while nobody is watching (page closed, or the payer is in their banking app). */
const UNWATCHED_SCHEDULE_S = [120, 300]
/** The after-expiry check waits this long for Bakong to report a last-second transfer. */
const AFTER_EXPIRY_DELAY_MS = 20_000
/** An order counts as watched while its payment page polled within this window. */
const WATCH_WINDOW_MS = 3 * 60_000
/** Immediate checks for one QR are at least this far apart. */
const PRIORITY_MIN_GAP_MS = 30_000
/** Customer-triggered immediate checks per order in PRIORITY_WINDOW_MS (cashiers are not capped). */
const PRIORITY_PER_ORDER = 5
const PRIORITY_WINDOW_MS = 15 * 60_000
/** Without batching, one immediate check asks about at most this many of the order's QRs. */
const PRIORITY_SINGLE_LIMIT = 2
const BACKOFF_STEPS_MS = [60_000, 120_000, 240_000, 480_000, 900_000]
const TOKEN_PAUSE_MS = 30 * 60_000

const watchedAt = new Map<string, number>()
const priorityLog = new Map<string, number[]>()
/** undefined until read from the request log; false once Bakong refused the batched lookup. */
let bulkSupported: boolean | undefined
let failures = 0
let backoffUntil = 0
let backoffReason = ''
let chain: Promise<unknown> = Promise.resolve()

/** Bakong requests run one at a time, so two triggers never ask about the same QR at once. */
function serialized<T>(work: () => Promise<T>) {
  const run = chain.then(work, work)
  chain = run.catch(() => undefined)
  return run
}

async function batchingAllowed() {
  if (bulkSupported === undefined) bulkSupported = !(await bakongRequestRepository.bulkRefusedRecently())
  return bulkSupported
}

function noteSuccess() {
  failures = 0
  backoffUntil = 0
  backoffReason = ''
}

function noteFailure(error: unknown) {
  if (error instanceof BakongTokenError) {
    backoffUntil = Date.now() + TOKEN_PAUSE_MS
    backoffReason = 'Bakong rejected the API token'
    return
  }
  failures += 1
  backoffUntil = Date.now() + BACKOFF_STEPS_MS[Math.min(failures, BACKOFF_STEPS_MS.length) - 1]
  backoffReason = error instanceof Error ? error.message : String(error)
}

function outcomeOf(error: unknown): BakongRequestOutcome {
  if (error instanceof BakongQuotaError) return 'quota'
  if (error instanceof BakongTokenError) return 'token'
  if (error instanceof BakongBulkUnsupportedError) return 'unsupported'
  return 'error'
}

function statusOf(error: unknown) {
  if (error instanceof BakongHttpError || error instanceof BakongTokenError || error instanceof BakongBulkUnsupportedError) {
    return error.httpStatus
  }
  return undefined
}

/** Sends one budgeted Bakong request and logs it, whatever the result. */
async function send<T>(
  kind: CheckKind,
  endpoint: 'check_transaction_by_md5' | 'check_transaction_by_md5_list',
  attempts: PaymentAttempt[],
  request: () => Promise<T>,
): Promise<T> {
  const entry = { day: cambodiaDay().key, kind, endpoint, qrCount: attempts.length, orderIds: attempts.map((item) => item.orderId) }
  try {
    const result = await request()
    void bakongRequestRepository.record({ ...entry, outcome: 'ok' })
    return result
  } catch (error) {
    void bakongRequestRepository.record({
      ...entry,
      outcome: outcomeOf(error),
      httpStatus: statusOf(error),
      message: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}

const lastChecked = (attempt: PaymentAttempt) => attempt.lastCheckedAt?.getTime() ?? 0
const issuedAt = (attempt: PaymentAttempt) =>
  (attempt.expiresAt?.getTime() ?? Date.now()) - env.BAKONG_QR_EXPIRY_SECONDS * 1000
const openCutoff = (now: number) => new Date(now - SETTLEMENT_GRACE_MS)

/**
 * Whether a background check of this attempt is due now, and how important it is.
 * `relaxed`: budget is getting tight, so only the sparse schedule applies.
 */
function dueKind(attempt: PaymentAttempt, now: number, relaxed: boolean | null): CheckKind | undefined {
  const expires = attempt.expiresAt?.getTime()
  if (!expires) return undefined
  const last = lastChecked(attempt)
  // Once after expiry: a transfer made in the last seconds may take a moment to show up.
  if (now >= expires + AFTER_EXPIRY_DELAY_MS) return last < expires ? 'essential' : undefined
  if (now >= expires || relaxed === null) return undefined
  const issued = issuedAt(attempt)
  const watched = !relaxed && now - (watchedAt.get(attempt.orderId) ?? 0) < WATCH_WINDOW_MS
  const schedule = watched ? WATCHED_SCHEDULE_S : UNWATCHED_SCHEDULE_S
  // Due when a schedule point has passed since the last check.
  const point = schedule.map((seconds) => issued + seconds * 1000).filter((at) => at <= now && at < expires).pop()
  return point !== undefined && last < point ? 'scheduled' : undefined
}

/**
 * Asks Bakong about `due` (in order of importance) plus, for free when batching works, `extra`.
 * Returns what was learnt per attempt id; attempts not asked about are left out.
 */
async function lookUp(kind: CheckKind, due: PaymentAttempt[], extra: PaymentAttempt[], singleLimit = due.length) {
  const token = getBakongConfiguration().apiToken
  const asked = new Map<number, TransactionLookup>()
  const all = [...due, ...extra.filter((attempt) => !due.some((item) => item.id === attempt.id))]
    .slice(0, BAKONG_BULK_LIMIT)
  if (all.length > 1 && await batchingAllowed()) {
    if (!(await spendBakongRequest(kind))) return asked
    try {
      const lookups = await send(kind, 'check_transaction_by_md5_list', all, () =>
        bakongClient.checkTransactionsByMd5List(all.map((attempt) => attempt.md5!), token))
      for (const attempt of all) asked.set(attempt.id, lookups.get(attempt.md5!.toLowerCase()) ?? { kind: 'not_found' })
      return asked
    } catch (error) {
      if (!(error instanceof BakongBulkUnsupportedError)) throw error
      bulkSupported = false
      console.warn(`Bakong: batched lookup refused (${error.message}); checking QRs one at a time from now on.`)
    }
  }
  for (const attempt of due.slice(0, singleLimit)) {
    if (!(await spendBakongRequest(kind))) break
    asked.set(attempt.id, await send(kind, 'check_transaction_by_md5', [attempt], () =>
      bakongClient.checkTransactionByMd5(attempt.md5!, token)))
  }
  return asked
}

/** Runs one Bakong round and applies the answers. Errors for single attempts are collected. */
async function runRound(
  kind: CheckKind,
  due: PaymentAttempt[],
  extra: PaymentAttempt[],
  source: 'customer' | 'reconciler',
  singleLimit?: number,
) {
  const results = new Map<number, AttemptCheck>()
  const errors = new Map<number, unknown>()
  let asked: Map<number, TransactionLookup>
  try {
    asked = await lookUp(kind, due, extra, singleLimit)
    if (asked.size > 0) noteSuccess()
  } catch (error) {
    if (error instanceof BakongQuotaError) {
      await markBakongBudgetExhausted()
      for (const attempt of due) results.set(attempt.id, { kind: 'paused' })
      return { results, errors }
    }
    noteFailure(error)
    console.warn(`Bakong ${kind} check failed; background checks pause until ${new Date(backoffUntil).toISOString()}:`,
      error instanceof Error ? error.message : error)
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
  if (now < backoffUntil) return

  await serialized(async () => {
    const at = Date.now()
    const open = await paymentRepository.listOpenBakongAttempts(openCutoff(at), BAKONG_BULK_LIMIT)
    if (open.length === 0) return
    const budget = await bakongBudget(at)
    if (budget.exhausted) return
    // Plenty of budget: full schedule. Getting tight: sparse schedule. Ahead of pace: expiry checks only.
    const relaxed = budget.intervalSeconds === null ? null : budget.headroom < 6
    const due = open
      .map((attempt) => ({ attempt, kind: dueKind(attempt, at, relaxed) }))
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
   * request when batching works. Returns per-attempt results; empty when the QR was checked
   * moments ago or the customer has asked too often (background checks continue either way).
   */
  async checkNow(orderId: string, trigger: CheckTrigger, source: 'customer' | 'reconciler'): Promise<AttemptCheck[]> {
    if (!isBakongConfigured()) return []
    const now = Date.now()
    const log = (priorityLog.get(orderId) ?? []).filter((at) => now - at < PRIORITY_WINDOW_MS)
    if (trigger !== 'staff' && log.length >= PRIORITY_PER_ORDER) return []
    // After a token rejection nothing will work until it is renewed; don't spend on retries.
    if (trigger !== 'staff' && now < backoffUntil && backoffReason === 'Bakong rejected the API token') return []

    return serialized(async () => {
      // Re-read after waiting: a round that just ran may have checked or settled these already.
      const open = await paymentRepository.listOpenBakongAttempts(openCutoff(Date.now()), BAKONG_BULK_LIMIT)
      // Newest QR first: it is the one on the customer's screen.
      const mine = open
        .filter((attempt) => attempt.orderId === orderId && Date.now() - lastChecked(attempt) >= PRIORITY_MIN_GAP_MS)
        .sort((a, b) => (b.expiresAt?.getTime() ?? 0) - (a.expiresAt?.getTime() ?? 0))
      if (mine.length === 0) return []
      log.push(Date.now())
      priorityLog.set(orderId, log)
      const { results, errors } = await runRound('priority', mine, open, source, PRIORITY_SINGLE_LIMIT)
      const mismatch = mine.map((attempt) => errors.get(attempt.id)).find((error) => error instanceof HttpError)
      if (mismatch) throw mismatch
      return mine.map((attempt) => results.get(attempt.id)).filter((result): result is AttemptCheck => Boolean(result))
    })
  },

  /** Today's request budget, for the admin panel. */
  budget: () => bakongBudget(),

  /** How checks are running right now, for the admin panel. */
  async status() {
    const day = cambodiaDay().key
    return {
      batchLookup: bulkSupported === undefined ? 'unknown' as const : bulkSupported ? 'available' as const : 'unavailable' as const,
      ...(Date.now() < backoffUntil ? { pausedUntil: new Date(backoffUntil).toISOString(), pauseReason: backoffReason } : {}),
      requests: await bakongRequestRepository.listDay(day, 60).catch(() => []),
    }
  },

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
      .catch(() => undefined) // runRound already logged it and set the backoff
      .finally(() => { running = false })
  }, TICK_MS)
  timer.unref()
  void Promise.all([bakongBudget(), batchingAllowed()]).then(([budget, batching]) => {
    console.log(`Bakong checks: ${budget.used}/${budget.limit} requests used today (${budget.day}, Cambodia time); `
      + `batched lookup ${batching ? 'enabled' : 'unavailable for this token (one request per QR)'}`)
  }).catch(() => undefined)
  return () => clearInterval(timer)
}
