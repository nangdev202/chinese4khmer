import type { OrderEvent } from '../../types/admin'
import { formatDateTime } from '../../utils/format'

type Tone = 'good' | 'warning' | 'critical' | 'neutral'

export type TimelineEntry = { title: string; detail?: string; tone?: Tone }

const toneByType: Record<string, Tone> = {
  'payment.paid': 'good',
  'order.delivered': 'good',
  'payment.failed': 'critical',
  'payment.mismatch': 'critical',
  'payment.expired': 'neutral',
  'payment.refunded': 'warning',
}

/** Vertical list of order events, oldest first. `describe` turns each event into text. */
export function Timeline({
  events,
  describe,
  locale,
}: {
  events: OrderEvent[]
  describe: (event: OrderEvent) => TimelineEntry
  locale?: string
}) {
  return (
    <ol className="timeline">
      {events.map((event) => {
        const entry = describe(event)
        return (
          <li className={`timeline-item timeline-${entry.tone ?? toneByType[event.type] ?? 'neutral'}`} key={event.id}>
            <i aria-hidden="true" />
            <div>
              <b>{entry.title}</b>
              {entry.detail && <p>{entry.detail}</p>}
              <time dateTime={event.createdAt}>{formatDateTime(event.createdAt, locale)}</time>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
