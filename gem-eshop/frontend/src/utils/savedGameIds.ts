/**
 * Game account IDs the customer used before, per product, kept in this browser so top-ups are
 * one tap next time. Stored as the order line's player ID ("12345" or "12345(678)" for MLBB).
 */
const STORAGE_KEY = 'gem-saved-game-ids'

function readAll(): Record<string, string> {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}')
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved as Record<string, string> : {}
  } catch {
    return {}
  }
}

export function savedGameId(productId: string): string | undefined {
  const value = readAll()[productId]
  return typeof value === 'string' && value ? value : undefined
}

/** Splits a saved ID into player and zone (MLBB uses "player(zone)"). */
export function splitGameId(value?: string) {
  const match = value?.match(/^(\d+)\((\d+)\)$/)
  return match ? { playerId: match[1], zoneId: match[2] } : { playerId: value ?? '', zoneId: '' }
}

export function saveGameIds(entries: Array<{ productId: string; playerId?: string }>) {
  const all = readAll()
  for (const { productId, playerId } of entries) if (playerId?.trim()) all[productId] = playerId.trim()
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    // Storage blocked: nothing to remember.
  }
}
