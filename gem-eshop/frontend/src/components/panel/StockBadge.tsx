import type { StockLevel } from '../../types/admin'
import { StatusBadge } from './StatusBadge'

/** Stock level pill; text always states the level so color is never the only signal. */
export function StockBadge({ level, stock }: { level: StockLevel; stock: number }) {
  if (level === 'unlimited') return <StatusBadge label="Unlimited" status="unlimited" tone="neutral" />
  if (level === 'out') return <StatusBadge label={stock < 0 ? `Oversold by ${-stock}` : 'Out of stock'} status="out" tone="critical" />
  if (level === 'low') return <StatusBadge label={`Low · ${stock}`} status="low" tone="warning" />
  return <StatusBadge label={`In stock · ${stock}`} status="ok" tone="good" />
}
