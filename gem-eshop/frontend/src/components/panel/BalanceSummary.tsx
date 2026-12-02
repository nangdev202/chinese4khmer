import { Wallet } from 'lucide-react'
import type { BalanceOverview } from '../../types/admin'
import { formatAmount } from '../../utils/format'

export function BalanceSummary({
  balances,
  loading,
  error,
}: {
  balances?: BalanceOverview
  loading: boolean
  error?: string
}) {
  if (loading && !balances) return <p className="panel-muted">Loading balances…</p>
  if (error && !balances) return <p className="form-error" role="alert">{error}</p>
  if (!balances) return null

  const stripe = balances.providers.stripe
  return (
    <section className="balance-summary" aria-label="Sales and provider balances">
      <article className="panel-card balance-summary-sales">
        <span><Wallet size={16} aria-hidden="true" /> Net sales balance</span>
        <strong>{formatAmount(balances.sales.amount, balances.sales.currency)}</strong>
        <small>Paid sales less recorded refunds; excludes wallet top-ups.</small>
      </article>
      <article className="panel-card balance-summary-provider">
        <h3>Stripe provider balance</h3>
        {stripe.status === 'available' ? stripe.currencies.length ? (
          <ul>
            {stripe.currencies.map((entry) => (
              <li key={entry.currency}>
                <b>{entry.currency}</b>
                <span>Available {formatAmount(entry.available, entry.currency)}</span>
                <span>Pending {formatAmount(entry.pending, entry.currency)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="panel-muted">No provider balance reported.</p> : (
          <p className="panel-muted">
            {stripe.status === 'unconfigured' ? 'Stripe is not configured.' : stripe.message}
          </p>
        )}
      </article>
      <article className="panel-card balance-summary-provider">
        <h3>Bakong KHQR</h3>
        <p className="panel-muted">Provider balance is not available from its supported API.</p>
      </article>
      <article className="panel-card balance-summary-provider">
        <h3>Telegram</h3>
        <p className="panel-muted">Provider balance is not available from its supported API.</p>
      </article>
    </section>
  )
}
