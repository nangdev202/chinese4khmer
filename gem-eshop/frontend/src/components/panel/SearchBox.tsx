import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'

/** Search input that reports its text after the user stops typing (350 ms). */
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  const [text, setText] = useState(value)

  useEffect(() => {
    if (text.trim() === value) return
    const timer = window.setTimeout(() => onChange(text.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [onChange, text, value])

  return (
    <label className="panel-search">
      <Search size={15} aria-hidden="true" />
      <input aria-label={placeholder} onChange={(event) => setText(event.target.value)} placeholder={placeholder} type="search" value={text} />
    </label>
  )
}
