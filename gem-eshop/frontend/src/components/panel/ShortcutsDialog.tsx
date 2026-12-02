import { X } from 'lucide-react'
import { GO_TO } from './shortcuts'

const GENERAL = [
  ['⌘ K', 'Search everything'],
  ['/', 'Focus the filter search'],
  ['R', 'Refresh the current list'],
  ['?', 'Show this help'],
  ['Esc', 'Close dialogs, clear search'],
]

/** "?" help listing the admin keyboard shortcuts. */
export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null
  return (
    <div className="palette-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }} role="presentation">
      <div aria-label="Keyboard shortcuts" aria-modal="true" className="palette shortcuts" onKeyDown={(event) => { if (event.key === 'Escape') onClose() }} role="dialog">
        <div className="shortcuts-head">
          <h2>Keyboard shortcuts</h2>
          <button aria-label="Close" autoFocus className="panel-icon-button" onClick={onClose} type="button"><X size={16} /></button>
        </div>
        <div className="shortcuts-body">
          <section>
            <h3>General</h3>
            <dl>
              {GENERAL.map(([keys, label]) => (
                <div key={keys}><dt>{keys.split(' ').map((key) => <kbd key={key}>{key}</kbd>)}</dt><dd>{label}</dd></div>
              ))}
            </dl>
          </section>
          <section>
            <h3>Go to (press G, then)</h3>
            <dl>
              {Object.entries(GO_TO).map(([key, item]) => (
                <div key={key}><dt><kbd>G</kbd><kbd>{key.toUpperCase()}</kbd></dt><dd>{item.label}</dd></div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  )
}
