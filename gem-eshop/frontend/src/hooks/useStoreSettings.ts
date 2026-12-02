import { useEffect, useState } from 'react'
import { storeApi, type PublicStoreSettings } from '../api/store'

const MAX_AGE_MS = 60_000
let cached: { value: PublicStoreSettings; at: number } | undefined
let request: Promise<PublicStoreSettings | null> | undefined

/** Fetches store settings at most once a minute and shares them across components. */
export function loadStoreSettings(): Promise<PublicStoreSettings | null> {
  if (cached && Date.now() - cached.at < MAX_AGE_MS) return Promise.resolve(cached.value)
  request ??= storeApi.settings()
    .then((value) => {
      cached = { value, at: Date.now() }
      return value
    })
    .catch(() => null)
    .finally(() => { request = undefined })
  return request
}

/** Announcement banner and ordering status for the storefront; null until loaded (or if the API is down). */
export function useStoreSettings() {
  const [settings, setSettings] = useState<PublicStoreSettings | null>(cached?.value ?? null)
  useEffect(() => {
    let active = true
    void loadStoreSettings().then((value) => {
      if (active && value) setSettings(value)
    })
    return () => { active = false }
  }, [])
  return settings
}
