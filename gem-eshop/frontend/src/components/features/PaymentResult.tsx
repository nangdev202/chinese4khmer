import { CheckCircle2, XCircle } from 'lucide-react'
import { useLanguage } from '../../i18n'
import type { StoreOrder } from '../../types/store'

/** "Payment received" / "Payment failed" block shared by every payment method. */
export function PaymentResult({ status, paidAt }: { status: StoreOrder['status']; paidAt?: string }) {
  const { language, t } = useLanguage()
  if (status === 'Paid') {
    return (
      <section className="khqr-result khqr-result-paid" role="status">
        <CheckCircle2 size={28} />
        <div>
          <b>{t('paymentReceivedTitle')}</b>
          <span>{t('paymentReceivedDescription')}</span>
          {paidAt && (
            <small>
              {t('paidAtLabel')}:{' '}
              {new Intl.DateTimeFormat(language === 'km' ? 'km-KH' : 'en-US', {
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(new Date(paidAt))}
            </small>
          )}
        </div>
      </section>
    )
  }
  return (
    <section className="khqr-result khqr-result-failed" role="alert">
      <XCircle size={28} />
      <div>
        <b>{t('statusFailed')}</b>
        <span>{t('paymentFailedDescription')}</span>
      </div>
    </section>
  )
}
