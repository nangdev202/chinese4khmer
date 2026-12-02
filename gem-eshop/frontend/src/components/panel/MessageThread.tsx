import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Send } from 'lucide-react'
import type { SupportMessage } from '../../types/admin'
import { formatDateTime } from '../../utils/format'

/** Support conversation; `viewer` decides which side is "mine". */
export function MessageThread({
  messages,
  viewer,
  locale,
}: {
  messages: SupportMessage[]
  viewer: 'customer' | 'staff'
  locale?: string
}) {
  return (
    <ol aria-live="polite" aria-relevant="additions text" className="message-thread" role="log">
      {messages.map((message) => (
        <li className={`message ${message.author === viewer ? 'message-mine' : 'message-theirs'}`} key={message.id}>
          <div className="message-meta">
            <b>{message.authorName}</b>
            <time dateTime={message.createdAt}>{formatDateTime(message.createdAt, locale)}</time>
          </div>
          <p>{message.body}</p>
        </li>
      ))}
    </ol>
  )
}

/** Reply box. Resolves `onSend` with true to clear the text. */
export function ReplyBox({
  onSend,
  placeholder,
  sendLabel,
  pending,
  error,
  extraActions,
}: {
  onSend: (body: string) => Promise<boolean>
  placeholder: string
  sendLabel: string
  pending: boolean
  error?: string
  extraActions?: (body: string, clear: () => void) => ReactNode
}) {
  const [body, setBody] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!body.trim()) return
    if (await onSend(body.trim())) setBody('')
  }

  return (
    <form className="reply-box" onSubmit={(event) => void submit(event)}>
      <textarea
        aria-label={placeholder}
        maxLength={5000}
        onChange={(event) => setBody(event.target.value)}
        placeholder={placeholder}
        rows={4}
        value={body}
      />
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="reply-box-actions">
        {extraActions?.(body.trim(), () => setBody(''))}
        <button className="panel-button panel-button-primary" disabled={pending || !body.trim()} type="submit">
          <Send size={14} aria-hidden="true" /> {sendLabel}
        </button>
      </div>
    </form>
  )
}
