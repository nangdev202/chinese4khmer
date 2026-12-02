/**
 * Daily budget for Bakong API checks (BAKONG_DAILY_REQUEST_LIMIT, 100 for most tokens).
 *
 * The day runs midnight to midnight in Cambodia (UTC+7), like Bakong's own counter. Usage is
 * stored in bakong_api_usage so a restart does not hand out the same requests twice.
 *
 * Requests are paced across the whole day instead of first come, first served: background checks
 * may only use the share of the day that has passed (plus a small burst), so a busy morning cannot
 * leave the evening without automatic confirmation. Quiet hours bank their share for later.
 * Checks a person asked for (returning from the banking app, "Check payment status", the cashier)
 * and the last check of each QR may run ahead of that pace by a reserve (10% of the cap), and
 * only people asking can use the very last requests of the day.
 */
import type { RowDataPacket } from 'mysql2/promise'
import { env } from '../../config/env.js'
import { getMySQLPool } from '../../database/pool.js'
import { bakongChecksPaused } from './bakongClient.js'

/**
 * Why Bakong is being asked, most important first:
 * - priority: a person asked (customer back from the banking app, "Check status", cashier)
 * - essential: the check right after a QR expires and the last one before it is closed
 * - scheduled: background re-checks while a QR can still be paid
 */
export type CheckKind = 'priority' | 'essential' | 'scheduled'

const DAY_MS = 24 * 60 * 60 * 1000
const CAMBODIA_OFFSET_MS = 7 * 60 * 60 * 1000

export function cambodiaDay(now = Date.now()) {
  const start = Math.floor((now + CAMBODIA_OFFSET_MS) / DAY_MS) * DAY_MS - CAMBODIA_OFFSET_MS
  return { key: new Date(start + CAMBODIA_OFFSET_MS).toISOString().slice(0, 10), start, end: start + DAY_MS }
}

let usage = { day: '', used: 0 }

async function load(now: number) {
  const day = cambodiaDay(now)
  if (usage.day !== day.key) {
    usage = { day: day.key, used: 0 }
    try {
      const pool = await getMySQLPool()
      const [rows] = await pool.execute<Array<RowDataPacket & { requests: number }>>(
        'SELECT requests FROM bakong_api_usage WHERE day = ?',
        [day.key],
      )
      if (usage.day === day.key) usage.used = Math.max(usage.used, Number(rows[0]?.requests ?? 0))
    } catch (error) {
      console.error('Bakong budget: could not load today\'s usage:', error instanceof Error ? error.message : error)
    }
  }
  return day
}

async function save() {
  const { day, used } = usage
  try {
    const pool = await getMySQLPool()
    await pool.execute(
      `INSERT INTO bakong_api_usage (day, requests) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE requests = GREATEST(requests, VALUES(requests))`,
      [day, used],
    )
  } catch (error) {
    console.error('Bakong budget: could not save usage:', error instanceof Error ? error.message : error)
  }
}

export type BakongBudget = {
  day: string
  used: number
  limit: number
  /** Most requests background checks may have used by now. */
  paced: number
  /** How far background checks are under their pace (negative: ahead of it). */
  headroom: number
  /** Kept for people asking and for last checks. */
  reserve: number
  exhausted: boolean
  resetsAt: string
  /** Background re-check interval for a watched QR right now; null when only essential checks run. */
  intervalSeconds: number | null
}

/** Background interval for a watched QR: faster while there is spare budget, slower when tight. */
function intervalFor(headroom: number) {
  const base = env.BAKONG_MIN_CHECK_INTERVAL_SECONDS
  if (headroom >= 15) return base
  if (headroom >= 6) return base * 2
  if (headroom >= 1) return base * 4
  return null
}

export async function bakongBudget(now = Date.now()): Promise<BakongBudget> {
  const day = await load(now)
  const limit = env.BAKONG_DAILY_REQUEST_LIMIT
  const reserve = Math.max(3, Math.round(limit * 0.1))
  const burst = Math.max(4, Math.round(limit * 0.12))
  const fraction = Math.min(1, Math.max(0, (now - day.start) / DAY_MS))
  const paced = Math.min(limit - reserve, Math.floor((limit - reserve) * fraction) + burst)
  const headroom = paced - usage.used
  return {
    day: day.key,
    used: usage.used,
    limit,
    paced,
    headroom,
    reserve,
    exhausted: usage.used >= limit || bakongChecksPaused(),
    resetsAt: new Date(day.end).toISOString(),
    intervalSeconds: intervalFor(headroom),
  }
}

/** Takes one request from today's budget if `kind` may still spend; false means "not now". */
export async function spendBakongRequest(kind: CheckKind, now = Date.now()) {
  const budget = await bakongBudget(now)
  if (budget.exhausted) return false
  // Last checks and people asking may run ahead of the pace, but only by the reserve, so even
  // they cannot use up the evening's budget in the morning.
  const cap = kind === 'priority'
    ? Math.min(budget.limit, budget.paced + budget.reserve * 2)
    : kind === 'essential'
      ? Math.min(budget.limit - Math.ceil(budget.reserve / 2), budget.paced + budget.reserve)
      : budget.paced
  if (budget.used >= cap) return false
  usage.used += 1
  await save()
  return true
}

/** Bakong said the cap is reached: count today as used up so nothing else is sent. */
export async function markBakongBudgetExhausted(now = Date.now()) {
  await load(now)
  usage.used = Math.max(usage.used, env.BAKONG_DAILY_REQUEST_LIMIT)
  await save()
}
