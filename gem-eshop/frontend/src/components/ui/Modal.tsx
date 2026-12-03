import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

type ModalProps = {
  open: boolean
  onClose: () => void
  /** Accessible name and visible heading. */
  title: ReactNode
  /** Plain-text name for screen readers when `title` is not a string. */
  label?: string
  /** Extra controls next to the close button (e.g. a receipt button). */
  actions?: ReactNode
  children: ReactNode
  size?: 'medium' | 'large'
}

/**
 * Dialog over the page: Esc or a click on the backdrop closes it, the page behind stops scrolling,
 * and focus returns to whatever opened it. Full-screen sheet on phones.
 */
export function Modal({ open, onClose, title, label, actions, children, size = 'large' }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        closeRef.current()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      opener?.focus?.()
    }
  }, [open])

  if (!open) return null
  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}
      role="presentation"
    >
      <div
        aria-label={label ?? (typeof title === 'string' ? title : undefined)}
        aria-modal="true"
        className={`modal modal-${size}`}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <header className="modal-head">
          <h2>{title}</h2>
          <div className="modal-head-actions">
            {actions}
            <button aria-label="Close" className="panel-icon-button" onClick={onClose} type="button"><X size={17} /></button>
          </div>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
