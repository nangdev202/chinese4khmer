import { HttpError } from '../errors/httpError.js'
import { storeSettingsRepository } from '../repositories/storeSettingsRepository.js'

/** Store switches managed in the admin panel. Defaults apply until an admin saves them. */
export type StoreSettings = {
  announcementEnabled: boolean
  announcementEn: string
  announcementKm: string
  orderingEnabled: boolean
  orderingPausedMessage: string
}

const DEFAULTS: StoreSettings = {
  announcementEnabled: false,
  announcementEn: '',
  announcementKm: '',
  orderingEnabled: true,
  orderingPausedMessage: 'Ordering is paused for a short while. Please check back soon.',
}

const CACHE_MS = 15_000
let cache: { value: StoreSettings; updatedAt?: string; loadedAt: number } | undefined

async function load() {
  if (cache && Date.now() - cache.loadedAt < CACHE_MS) return cache
  const rows = await storeSettingsRepository.all()
  const value: StoreSettings = { ...DEFAULTS }
  let updatedAt: string | undefined
  for (const row of rows) {
    if (!(row.settingKey in DEFAULTS)) continue
    const key = row.settingKey as keyof StoreSettings
    ;(value as Record<string, unknown>)[key] = typeof DEFAULTS[key] === 'boolean' ? row.value === 'true' : row.value
    const time = new Date(row.updatedAt).toISOString()
    if (!updatedAt || time > updatedAt) updatedAt = time
  }
  cache = { value, updatedAt, loadedAt: Date.now() }
  return cache
}

export const storeSettings = {
  async get() {
    const { value, updatedAt } = await load()
    return { ...value, updatedAt }
  },

  /** What the storefront needs (no admin-only fields). */
  async publicView() {
    const { value } = await load()
    return {
      announcement: value.announcementEnabled && (value.announcementEn || value.announcementKm)
        ? { en: value.announcementEn || value.announcementKm, km: value.announcementKm || value.announcementEn }
        : null,
      ordering: { enabled: value.orderingEnabled, message: value.orderingEnabled ? undefined : value.orderingPausedMessage },
    }
  },

  async update(changes: Partial<StoreSettings>, userId: string) {
    const values = Object.fromEntries(
      Object.entries(changes)
        .filter(([key, value]) => key in DEFAULTS && value !== undefined)
        .map(([key, value]) => [key, String(value)]),
    )
    await storeSettingsRepository.save(values, userId)
    cache = undefined
    return this.get()
  },

  /** Throws 409 with the admin's message while ordering is paused. */
  async assertOrderingOpen() {
    const { value } = await load()
    if (!value.orderingEnabled) throw new HttpError(409, value.orderingPausedMessage)
  },
}
