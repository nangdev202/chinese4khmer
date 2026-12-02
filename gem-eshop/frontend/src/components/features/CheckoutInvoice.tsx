import { useEffect, useState } from 'react'
import { ArrowRight, Check, Copy, Download, LifeBuoy, Printer, Share2, ShieldCheck, Tag } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ordersApi } from '../../api'
import { useAsync } from '../../hooks/useAsync'
import { useLanguage } from '../../i18n'
import type { StoreOrder } from '../../types/store'
import { formatPrice } from '../../utils/formatPrice'
import { invoiceNumber, paymentMethodNames } from '../../utils/format'
import { ReceiptButton } from './OrderReceipt'

/**
 * The invoice card beside the payment panel after an order is placed: invoice number, live
 * status, items, totals, and print / PDF / copy / share actions.
 */
export function CheckoutInvoice({ order: placed, signedIn }: { order: StoreOrder; signedIn: boolean }) {
  const { t, language } = useLanguage()
  const [copied, setCopied] = useState(false)
  // Reload when the status changes so paidAt and the payment reference show up.
  const detail = useAsync(
    () => (signedIn ? ordersApi.detail(placed.id) : Promise.resolve(null)),
    `${placed.id}:${placed.status}:${signedIn}`,
  )
  const order: StoreOrder = { ...placed, ...detail.data?.order, status: placed.status }
  const lines = detail.data?.items
  const number = invoiceNumber(order.id)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1600)
    return () => window.clearTimeout(timer)
  }, [copied])

  const locale = language === 'km' ? 'km-KH' : 'en-US'
  const when = (value?: string) => value
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
    : '—'
  const listSubtotal = lines?.reduce((sum, line) => sum + (line.listPrice ?? line.unitPrice), 0)
  const itemsTotal = lines?.reduce((sum, line) => sum + line.unitPrice, 0)
  const saleSavings = listSubtotal !== undefined && itemsTotal !== undefined
    ? Math.max(0, Math.round((listSubtotal - itemsTotal) * 100) / 100)
    : 0
  const discount = order.discount ?? 0
  const subtotal = listSubtotal ?? order.subtotal ?? order.total + discount
  const status = order.status === 'Paid' ? 'paid' : order.status === 'Failed' ? 'failed' : 'unpaid'
  const statusText = order.status === 'Paid' ? t('receiptPaid') : order.status === 'Failed' ? t('receiptCancelled') : t('receiptUnpaid')
  const shareUrl = `${window.location.origin}/account/orders/${encodeURIComponent(order.id)}`
  const canShare = typeof navigator.share === 'function'

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${number} · #${order.id} · ${formatPrice(order.total)}`)
      setCopied(true)
    } catch {
      // Clipboard blocked (insecure origin or denied): nothing to do.
    }
  }

  async function share() {
    try {
      await navigator.share({ title: `${t('receiptInvoice')} ${number}`, text: `${t('orderNumber')} #${order.id} · ${formatPrice(order.total)}`, url: shareUrl })
    } catch {
      // Cancelled by the customer.
    }
  }

  return (
    <aside className="account-card checkout-summary checkout-invoice">
      <header className="checkout-invoice-head">
        <div>
          <span className="checkout-invoice-label">{t('receiptInvoice')}</span>
          <h2>{number}</h2>
          <small>{t('orderNumber')} #{order.id} · {when(order.createdAt)}</small>
        </div>
        <span className={`checkout-invoice-status is-${status}`}>
          {status === 'paid' && <Check size={13} aria-hidden="true" />}{statusText}
        </span>
      </header>

      <dl className="checkout-invoice-meta">
        <div><dt>{t('receiptCustomer')}</dt><dd>{order.name}<small>{order.email}</small></dd></div>
        <div><dt>{t('paymentMethod')}</dt><dd>{paymentMethodNames[order.paymentMethod ?? 'khqr'] ?? order.paymentMethod}</dd></div>
        {order.paidAt && <div><dt>{t('receiptPaidAt')}</dt><dd>{when(order.paidAt)}</dd></div>}
      </dl>

      {lines ? (
        <ul className="checkout-invoice-items">
          {lines.map((line) => (
            <li key={line.id}>
              <span>
                <b>{line.productName}</b>
                {line.playerId && <small>{t('playerIdLabel')}: {line.playerId}</small>}
              </span>
              <strong>
                {line.listPrice !== undefined && line.listPrice > line.unitPrice && <s>{formatPrice(line.listPrice)}</s>}
                {formatPrice(line.unitPrice)}
              </strong>
            </li>
          ))}
        </ul>
      ) : signedIn && detail.loading ? (
        <p className="checkout-invoice-loading">{t('receiptLoading')}</p>
      ) : (
        <p className="checkout-invoice-loading">{t('invoiceItemCount', { count: order.itemCount })}</p>
      )}

      <dl className="checkout-invoice-totals">
        <div><dt>{t('receiptSubtotal')}</dt><dd>{formatPrice(subtotal)}</dd></div>
        {saleSavings > 0 && <div className="is-saving"><dt>{t('saleSavings')}</dt><dd>−{formatPrice(saleSavings)}</dd></div>}
        {discount > 0 && (
          <div className="is-saving">
            <dt><Tag size={13} aria-hidden="true" /> {order.promotionCode ?? t('discountLine')}</dt>
            <dd>−{formatPrice(discount)}</dd>
          </div>
        )}
        <div className="is-total"><dt>{t('orderTotal')}</dt><dd>{formatPrice(order.total)}</dd></div>
        {order.paymentCurrency === 'KHR' && order.paymentAmount ? (
          <div className="is-khr"><dt>{t('receiptPaidKhr')}</dt><dd>៛{Math.round(order.paymentAmount).toLocaleString('en-US')}</dd></div>
        ) : null}
      </dl>
      {saleSavings + discount > 0 && <p className="checkout-you-save">{t('youSave', { amount: formatPrice(saleSavings + discount) })}</p>}

      <div className="checkout-invoice-actions">
        <ReceiptButton
          className="button button-dark"
          icon={<Printer size={15} aria-hidden="true" />}
          label={t('printReceipt')}
          lines={lines}
          order={order}
          paper="thermal"
        />
        <ReceiptButton
          autoPrint
          className="button button-light"
          icon={<Download size={15} aria-hidden="true" />}
          label={t('downloadPdf')}
          lines={lines}
          order={order}
          paper="thermal"
        />
        <button className="button button-light" onClick={copy} type="button">
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {copied ? t('copied') : t('copyOrderNumber')}
        </button>
        {canShare && (
          <button className="button button-light" onClick={share} type="button">
            <Share2 size={15} aria-hidden="true" /> {t('shareInvoice')}
          </button>
        )}
      </div>
      <p className="checkout-invoice-note">{t('receiptKeep')}</p>

      <p className="checkout-security"><ShieldCheck size={15} /> {t('secureCheckout')}</p>
      <nav className="checkout-invoice-links">
        <Link to={`/account/orders?created=${encodeURIComponent(order.id)}`}>{t('orderHistory')} <ArrowRight size={14} /></Link>
        <Link to={`/account/support?order=${encodeURIComponent(order.id)}`}><LifeBuoy size={14} /> {t('invoiceHelp')}</Link>
      </nav>
    </aside>
  )
}
