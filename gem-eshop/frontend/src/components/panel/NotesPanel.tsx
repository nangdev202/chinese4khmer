import { useState } from 'react'
import type { FormEvent } from 'react'
import { Lock, Trash2 } from 'lucide-react'
import { adminApi } from '../../api'
import { useSession } from '../../app/sessionContext'
import { useAction, useAsync } from '../../hooks/useAsync'
import { timeAgo } from '../../utils/format'

/** Private staff notes on an order or customer. Only the author can delete a note. */
export function NotesPanel({ entityType, entityId }: { entityType: 'order' | 'user'; entityId: string }) {
  const { customer } = useSession()
  const { data, setData, reload } = useAsync(() => adminApi.notes(entityType, entityId), `${entityType}:${entityId}`)
  const [body, setBody] = useState('')
  const action = useAction()

  async function add(event: FormEvent) {
    event.preventDefault()
    if (!body.trim()) return
    const notes = await action.run(() => adminApi.addNote(entityType, entityId, body.trim()))
    if (notes) {
      setData(notes)
      setBody('')
    }
  }

  async function remove(noteId: string) {
    if (!window.confirm('Delete this note?')) return
    if (await action.run(() => adminApi.deleteNote(noteId).then(() => true))) reload()
  }

  return (
    <section className="panel-card">
      <h2><Lock size={15} aria-hidden="true" /> Internal notes</h2>
      <form className="notes-form" onSubmit={(event) => void add(event)}>
        <textarea
          aria-label="New internal note"
          maxLength={2000}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Visible to admins only"
          rows={2}
          value={body}
        />
        <button className="panel-button panel-button-small" disabled={action.pending || !body.trim()} type="submit">Add note</button>
      </form>
      {action.error && <p className="form-error" role="alert">{action.error}</p>}
      {data && data.length > 0 && (
        <ul className="notes-list">
          {data.map((note) => (
            <li key={note.id}>
              <p>{note.body}</p>
              <div>
                <small>{note.authorName} · {timeAgo(note.createdAt)}</small>
                {note.authorId === customer?.id && (
                  <button aria-label="Delete note" className="panel-icon-button" onClick={() => void remove(note.id)} type="button">
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
