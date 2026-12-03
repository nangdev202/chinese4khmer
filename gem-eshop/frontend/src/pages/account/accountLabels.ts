import type { TimelineEntry } from '../../components/panel/Timeline'
import type { TranslationKey } from '../../i18n/translations'
import type { OrderEvent, TicketStatus } from '../../types/admin'
import type { OrderPaymentMethod, StoreOrder } from '../../types/store'

type Translate = (key: TranslationKey, replacements?: Record<string, string | number>) => string

export const orderStatusKey: Record<StoreOrder['status'], TranslationKey> = {
  'Awaiting payment': 'statusPending',
  Paid: 'statusPaid',
  Failed: 'statusFailed',
}

export const methodKey: Record<OrderPaymentMethod, TranslationKey> = {
  khqr: 'khqrPayment',
  card: 'cardPayment',
  telegram: 'telegramPayment',
  wallet: 'walletPayment',
  cash: 'cashPayment',
}

export const ticketStatusKey: Record<TicketStatus, TranslationKey> = {
  Open: 'ticketStatusOpen',
  Answered: 'ticketStatusAnswered',
  Closed: 'ticketStatusClosed',
}

/** Customer wording for the events the API exposes on their order. */
export function describeCustomerEvent(event: OrderEvent, t: Translate): TimelineEntry {
  switch (event.type) {
    case 'order.created': return { title: t('evtCreated') }
    case 'payment.started': return { title: t('evtPaymentStarted') }
    case 'payment.paid': return { title: t('evtPaid') }
    case 'payment.failed': return { title: t('evtPaymentFailed') }
    case 'payment.expired': return { title: t('evtPaymentExpired') }
    case 'payment.refunded': return { title: t('evtRefunded') }
    case 'order.status_changed': {
      const status = event.toStatus as StoreOrder['status'] | undefined
      return {
        title: t('evtStatusChanged', { status: status && orderStatusKey[status] ? t(orderStatusKey[status]) : event.toStatus ?? '' }),
        tone: status === 'Paid' ? 'good' : status === 'Failed' ? 'critical' : 'neutral',
      }
    }
    case 'order.delivered': return { title: t('evtDelivered', { item: event.message ?? '' }) }
    default: return { title: event.type }
  }
}
