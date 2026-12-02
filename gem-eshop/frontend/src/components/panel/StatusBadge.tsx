type Tone = 'good' | 'warning' | 'critical' | 'neutral' | 'info'

const tones: Record<string, Tone> = {
  Paid: 'good',
  Delivered: 'good',
  Sent: 'good',
  active: 'good',
  Answered: 'info',
  'Awaiting payment': 'warning',
  Pending: 'warning',
  Open: 'warning',
  Failed: 'critical',
  suspended: 'critical',
  Expired: 'neutral',
  Closed: 'neutral',
}

/** Status pill. The text carries the meaning; color only reinforces it. */
export function StatusBadge({ status, label, tone }: { status: string; label?: string; tone?: Tone }) {
  return (
    <span className={`status-badge status-${tone ?? tones[status] ?? 'neutral'}`}>
      <i aria-hidden="true" />
      {label ?? status}
    </span>
  )
}
