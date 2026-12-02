import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Printer, ReceiptText, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { ordersApi } from '../../api'
import { useAsync } from '../../hooks/useAsync'
import { useLanguage } from '../../i18n'
import type { StoreOrder } from '../../types/store'
import { formatPrice } from '../../utils/formatPrice'
import { invoiceNumber } from '../../utils/format'
import '../../styles/receipt.css'

export type ReceiptOrder = Pick<StoreOrder,
  'id' | 'createdAt' | 'name' | 'email' | 'status' | 'total' | 'paymentMethod' | 'paymentReference' | 'paidAt'
  | 'paymentCurrency' | 'paymentAmount' | 'subtotal' | 'discount' | 'promotionCode'>

export type ReceiptLine = { id: string; productName: string; unitPrice: number; listPrice?: number; playerId?: string }

type Paper = 'thermal' | 'a4'

const STORE_NAME = 'GEMCambo'
const METHOD_NAMES: Record<string, string> = { khqr: 'KHQR · Bakong', card: 'Card', telegram: 'Telegram Stars', wallet: 'GEMCambo wallet', cash: 'Cash' }


/** Identical lines (same product, price and player ID) print as one row with a quantity. */
function groupLines(lines: ReceiptLine[]) {
  const rows = new Map<string, ReceiptLine & { qty: number }>()
  for (const line of lines) {
    const key = [line.productName, line.unitPrice, line.listPrice ?? '', line.playerId ?? ''].join('|')
    const row = rows.get(key)
    if (row) row.qty += 1
    else rows.set(key, { ...line, qty: 1 })
  }
  return [...rows.values()]
}

/** The printable receipt / invoice itself. Same markup for the 80 mm roll and A4. */
function ReceiptPaper({ order, lines, paper }: { order: ReceiptOrder; lines: ReceiptLine[]; paper: Paper }) {
  const { t, language } = useLanguage()
  const locale = language === 'km' ? 'km-KH' : 'en-US'
  const when = (value?: string) => value
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
    : '—'
  const rows = groupLines(lines)
  const listSubtotal = lines.reduce((sum, line) => sum + (line.listPrice ?? line.unitPrice), 0)
  const itemsTotal = lines.reduce((sum, line) => sum + line.unitPrice, 0)
  const saleSavings = Math.max(0, Math.round((listSubtotal - itemsTotal) * 100) / 100)
  const discount = order.discount ?? 0
  const orderUrl = `${window.location.origin}/account/orders/${encodeURIComponent(order.id)}`
  const stamp = order.status === 'Paid' ? 'paid' : order.status === 'Failed' ? 'failed' : 'unpaid'
  const stampText = order.status === 'Paid' ? t('receiptPaid') : order.status === 'Failed' ? t('receiptCancelled') : t('receiptUnpaid')
  const khr = order.paymentCurrency === 'KHR' && order.paymentAmount ? order.paymentAmount : undefined

  return (
    <article className={`receipt-paper is-${paper}`} lang={language}>
      <header className="receipt-head">
        <div className="receipt-brand">
          <span className="receipt-logo" aria-hidden="true">◆</span>
          <div>
            <b>{STORE_NAME}</b>
            <small>{t('receiptTagline')}</small>
            <small>{window.location.host}</small>
          </div>
        </div>
        <div className="receipt-title">
          <h2>{paper === 'a4' ? t('receiptInvoice') : t('receiptTitle')}</h2>
          <span className={`receipt-stamp is-${stamp}`}>{stampText}</span>
        </div>
      </header>

      <dl className="receipt-meta">
        <div><dt>{t('receiptNumber')}</dt><dd>{invoiceNumber(order.id)}</dd></div>
        <div><dt>{t('orderNumber')}</dt><dd>#{order.id}</dd></div>
        <div><dt>{t('receiptDate')}</dt><dd>{when(order.createdAt)}</dd></div>
        {order.paidAt && <div><dt>{t('receiptPaidAt')}</dt><dd>{when(order.paidAt)}</dd></div>}
        <div><dt>{t('receiptCustomer')}</dt><dd>{order.name}{order.email && <small>{order.email}</small>}</dd></div>
        <div><dt>{t('paymentMethod')}</dt><dd>{METHOD_NAMES[order.paymentMethod ?? 'khqr'] ?? order.paymentMethod}</dd></div>
        {order.paymentReference && <div><dt>{t('receiptReference')}</dt><dd className="receipt-mono">{order.paymentReference}</dd></div>}
      </dl>

      <table className="receipt-items">
        <thead>
          <tr><th>{t('receiptItem')}</th><th className="num">{t('receiptQty')}</th><th className="num">{t('receiptPrice')}</th><th className="num">{t('receiptAmount')}</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <b>{row.productName}</b>
                {row.playerId && <small>{t('playerIdLabel')}: {row.playerId}</small>}
              </td>
              <td className="num">{row.qty}</td>
              <td className="num">
                {formatPrice(row.unitPrice)}
                {row.listPrice !== undefined && row.listPrice > row.unitPrice && <s>{formatPrice(row.listPrice)}</s>}
              </td>
              <td className="num">{formatPrice(row.unitPrice * row.qty)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="receipt-totals">
        <div><dt>{t('receiptSubtotal')}</dt><dd>{formatPrice(listSubtotal)}</dd></div>
        {saleSavings > 0 && <div className="is-saving"><dt>{t('saleSavings')}</dt><dd>−{formatPrice(saleSavings)}</dd></div>}
        {discount > 0 && (
          <div className="is-saving"><dt>{t('discountLine')}{order.promotionCode ? ` (${order.promotionCode})` : ''}</dt><dd>−{formatPrice(discount)}</dd></div>
        )}
        <div className="is-total"><dt>{t('orderTotal')} (USD)</dt><dd>{formatPrice(order.total)}</dd></div>
        {khr && <div><dt>{t('receiptPaidKhr')}</dt><dd>៛{Math.round(khr).toLocaleString('en-US')}</dd></div>}
      </dl>
      {saleSavings + discount > 0 && <p className="receipt-saved">{t('youSave', { amount: formatPrice(saleSavings + discount) })}</p>}

      <footer className="receipt-foot">
        <QRCodeSVG className="receipt-qr" level="M" marginSize={0} size={paper === 'a4' ? 92 : 104} value={orderUrl} />
        <div>
          <b>{t('receiptThanks')}</b>
          <small>{t('receiptScan')}</small>
          <small>{t('receiptKeep')}</small>
        </div>
      </footer>
    </article>
  )
}

/** The paper once the lines are known, otherwise a loading or error line. */
function ReceiptBody({ order, lines, error, paper }: { order: ReceiptOrder; lines?: ReceiptLine[]; error?: string; paper: Paper }) {
  const { t } = useLanguage()
  if (lines) return <ReceiptPaper lines={lines} order={order} paper={paper} />
  if (error) return <p className="receipt-status" role="alert">{error}</p>
  return <p className="receipt-status">{t('receiptLoading')}</p>
}

/**
 * Length of the 80 mm roll needed for the receipt. Browsers ignore `size: 80mm auto` and fall
 * back to A4/Letter, so the print copy is measured at the roll's printable width (72 mm).
 */
function rollLengthMm() {
  const root = document.querySelector<HTMLElement>('.receipt-print-root')
  const paper = root?.querySelector<HTMLElement>('.receipt-paper')
  if (!root || !paper) return 200
  root.classList.add('is-measuring')
  const heightPx = paper.getBoundingClientRect().height
  root.classList.remove('is-measuring')
  // px → mm at 96 dpi, plus the 3 mm top and bottom margins and a little slack.
  return Math.max(60, Math.ceil((heightPx * 25.4) / 96) + 6 + 4)
}

function ReceiptDialog({ order: given, lines: givenLines, onClose, initialPaper, autoPrint = false }: {
  order: ReceiptOrder
  lines?: ReceiptLine[]
  onClose: () => void
  initialPaper?: Paper
  /** Open the print window as soon as the receipt is ready ("Download PDF"). */
  autoPrint?: boolean
}) {
  const { t } = useLanguage()
  // Checkout only has the order summary: load the lines (and paid time/reference) once.
  const detail = useAsync(() => givenLines ? Promise.resolve(undefined) : ordersApi.detail(given.id), `${given.id}|${givenLines ? 'given' : 'load'}`)
  const order = detail.data?.order ? { ...given, ...detail.data.order } : given
  const lines = givenLines ?? detail.data?.items
  const body = (paper: Paper) => <ReceiptBody error={detail.error} lines={lines} order={order} paper={paper} />
  // Receipts print on the 80 mm POS roll by default; A4 is a choice in the preview.
  const [paper, setPaper] = useState<Paper>(initialPaper ?? 'thermal')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function choose(next: Paper) {
    setPaper(next)
  }

  function print() {
    // Only the print copy is printed, at the chosen paper size. The page title becomes the
    // file name when the customer picks "Save as PDF".
    const title = document.title
    document.title = `${paper === 'a4' ? t('receiptInvoice') : t('receiptTitle')} ${invoiceNumber(order.id)}`
    const style = document.createElement('style')
    style.textContent = paper === 'a4' ? '@page { size: A4; margin: 14mm; }' : `@page { size: 80mm ${rollLengthMm()}mm; margin: 3mm 4mm; }`
    document.head.append(style)
    document.body.classList.add('is-printing-receipt')
    const cleanup = () => {
      document.body.classList.remove('is-printing-receipt')
      style.remove()
      document.title = title
      window.removeEventListener('afterprint', cleanup)
    }
    window.addEventListener('afterprint', cleanup)
    window.print()
    // Browsers that print without blocking fire afterprint; this covers the ones that block.
    window.setTimeout(cleanup, 1000)
  }

  const printRef = useRef(print)
  useEffect(() => { printRef.current = print })
  const printed = useRef(false)
  useEffect(() => {
    if (!autoPrint || !lines || printed.current) return
    // Let the print copy render first. The flag is set when it fires, so a re-run effect
    // (StrictMode) that cleared the timer still prints once.
    const timer = window.setTimeout(() => {
      printed.current = true
      printRef.current()
    }, 80)
    return () => window.clearTimeout(timer)
  }, [autoPrint, lines])

  return (
    <>
      <div className="receipt-overlay" onClick={onClose} role="presentation">
        <div aria-label={t('receiptTitle')} aria-modal="true" className="receipt-dialog" onClick={(event) => event.stopPropagation()} role="dialog">
          <div className="receipt-toolbar">
            <div className="receipt-paper-switch" role="group" aria-label={t('receiptPaperSize')}>
              <button aria-pressed={paper === 'thermal'} onClick={() => choose('thermal')} type="button">{t('receiptThermal')}</button>
              <button aria-pressed={paper === 'a4'} onClick={() => choose('a4')} type="button">{t('receiptA4')}</button>
            </div>
            <button className="receipt-print-button" disabled={!lines} onClick={print} type="button"><Printer size={15} aria-hidden="true" /> {t('receiptPrint')}</button>
            <button aria-label={t('receiptClose')} className="receipt-close" onClick={onClose} type="button"><X size={17} /></button>
          </div>
          <div className="receipt-preview">
            {body(paper)}
          </div>
          <div className="receipt-footer">
            <span>{paper === 'a4' ? t('receiptPdfHint') : t('receiptThermalHint')}</span>
            <button className="receipt-close-button" onClick={onClose} type="button">{t('receiptClose')}</button>
            <button className="receipt-print-button is-large" disabled={!lines} onClick={print} type="button">
              <Printer size={17} aria-hidden="true" /> {paper === 'a4' ? t('receiptPrintInvoice') : t('printReceipt')}
            </button>
          </div>
        </div>
      </div>
      {createPortal(
        <div className="receipt-print-root">{body(paper)}</div>,
        document.body,
      )}
    </>
  )
}

/**
 * Button that opens the receipt preview (80 mm POS roll or A4 invoice). With `paper="a4"` and
 * `autoPrint` it goes straight to the print window, where "Save as PDF" downloads the invoice.
 */
export function ReceiptButton({ order, lines, className = 'panel-button', autoOpen = false, paper, autoPrint = false, label, icon }: {
  order: ReceiptOrder
  lines?: ReceiptLine[]
  className?: string
  /** Open the preview right away (e.g. after a POS sale). */
  autoOpen?: boolean
  paper?: Paper
  autoPrint?: boolean
  label?: string
  icon?: ReactNode
}) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(autoOpen)
  return (
    <>
      <button className={className} onClick={() => setOpen(true)} type="button">
        {icon ?? <ReceiptText size={15} aria-hidden="true" />} {label ?? t('printReceipt')}
      </button>
      {open && <ReceiptDialog autoPrint={autoPrint} initialPaper={paper} lines={lines} onClose={() => setOpen(false)} order={order} />}
    </>
  )
}
