import { Banknote, CreditCard, QrCode, Send, Wallet } from 'lucide-react'
import { paymentMethodNames } from '../../utils/format'

const ICONS: Record<string, typeof QrCode> = {
  khqr: QrCode, bakong: QrCode,
  card: CreditCard, stripe: CreditCard,
  telegram: Send,
  wallet: Wallet,
  cash: Banknote,
}

/** Payment method or provider with its icon ("KHQR", "Stripe", "Telegram"...). */
export function MethodBadge({ method, label }: { method?: string; label?: string }) {
  const key = (method ?? 'khqr').toLowerCase()
  const Icon = ICONS[key] ?? CreditCard
  return (
    <span className={`method-badge method-${key}`}>
      <Icon size={13} aria-hidden="true" />
      {label ?? paymentMethodNames[key] ?? method ?? 'KHQR'}
    </span>
  )
}
