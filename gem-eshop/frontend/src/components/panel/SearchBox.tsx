import { useEffect, useState } from 'react'
import { Search, X } from 'lucide-react'

/**
 * Search input that reports its text after the user stops typing (350 ms).
 * Follows outside changes to `value` (e.g. a "clear filter" chip). Press "/" anywhere in the admin to focus it.
 */
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  const [text, setText] = useState(value)
  const [synced, setSynced] = useState(value)
  if (value !== synced) {
    setSynced(value)
    if (value !== text.trim()) setText(value)
  }

  useEffect(() => {
    if (text.trim() === value) return
    const timer = window.setTimeout(() => onChange(text.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [onChange, text, value])

  return (
    <label className="panel-search">
      <Search size={15} aria-hidden="true" />
      <input
        aria-label={placeholder}
        data-panel-search=""
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && text) { event.stopPropagation(); setText(''); onChange('') }
          if (event.key === 'Enter') onChange(text.trim())
        }}
        placeholder={placeholder}
        type="text"
        value={text}
      />
      {text ? (
        <button aria-label="Clear search" className="panel-search-clear" onClick={() => { setText(''); onChange('') }} type="button"><X size={14} /></button>
      ) : <kbd className="panel-search-hint" aria-hidden="true">/</kbd>}
    </label>
  )
}
