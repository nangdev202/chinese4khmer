import { useEffect, useRef, useState } from 'react'
import { RotateCw } from 'lucide-react'

const AUTO_MS = 30_000

function readAuto(key?: string) {
  if (!key) return false
  try { return window.localStorage.getItem(`panel-auto-refresh:${key}`) === 'on' } catch { return false }
}

/**
 * Reload button showing when the data was last loaded ("Updated 2 min ago").
 * With `autoKey`, an "Auto" switch reloads every 30 s while the tab is visible (remembered per page).
 */
export function RefreshButton({ onRefresh, loading, autoKey }: { onRefresh: () => void; loading?: boolean; autoKey?: string }) {
  const [loadedAt, setLoadedAt] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  const [auto, setAuto] = useState(() => readAuto(autoKey))
  const refresh = useRef(onRefresh)
  useEffect(() => { refresh.current = onRefresh })

  // Stamp the time whenever a load finishes.
  useEffect(() => {
    if (loading) return
    const timer = window.setTimeout(() => {
      const stamp = Date.now()
      setLoadedAt(stamp)
      setNow(stamp)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loading])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!auto) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh.current()
    }, AUTO_MS)
    return () => window.clearInterval(timer)
  }, [auto])

  function toggleAuto() {
    const next = !auto
    setAuto(next)
    try { window.localStorage.setItem(`panel-auto-refresh:${autoKey}`, next ? 'on' : 'off') } catch { /* not remembered */ }
  }

  const seconds = Math.max(0, Math.round((now - loadedAt) / 1000))
  const ago = seconds < 45 ? 'just now' : seconds < 3600 ? `${Math.round(seconds / 60)} min ago` : `${Math.round(seconds / 3600)} h ago`
  return (
    <span className="panel-refresh-group">
      <button className={`panel-button panel-refresh${loading ? ' is-loading' : ''}`} data-panel-refresh="" disabled={loading} onClick={onRefresh} title="Reload (R)" type="button">
        <RotateCw size={14} aria-hidden="true" />
        <span>{loading ? 'Refreshing…' : `Updated ${ago}`}</span>
      </button>
      {autoKey && (
        <button aria-pressed={auto} className="panel-button panel-auto-toggle" onClick={toggleAuto} title="Reload automatically every 30 seconds" type="button">
          <i aria-hidden="true" /> Auto
        </button>
      )}
    </span>
  )
}
