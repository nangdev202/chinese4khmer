import { useState } from 'react'
import type { CSSProperties } from 'react'
import {
  BadgePercent, CalendarDays, ChevronLeft, ChevronRight, CircleDollarSign, Download, Package, Printer, Receipt, ShoppingCart,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { adminApi } from '../../api'
import { CustomerCell } from '../../components/panel/CustomerCell'
import { Kpi, Trend } from '../../components/panel/Kpi'
import { MethodBadge } from '../../components/panel/MethodBadge'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { RefreshButton } from '../../components/panel/RefreshButton'
import { BarList, RevenueChart } from '../../components/panel/RevenueChart'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAsync } from '../../hooks/useAsync'
import type { ReportGroup, SalesReport } from '../../types/admin'
import { formatAmount } from '../../utils/format'
import { methodName } from './adminLabels'

// --- Dates (browser-local YYYY-MM-DD) ------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0')
const key = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
function parse(day: string) {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date)
}
function shift(day: string, days: number) {
  const date = parse(day)
  date.setDate(date.getDate() + days)
  return key(date)
}
const span = (from: string, to: string) => Math.round((parse(to).getTime() - parse(from).getTime()) / 86_400_000) + 1
const monthEnd = (year: number, month: number) => key(new Date(year, month + 1, 0))
const isDay = (value: string | null): value is string => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parse(value).getTime()))

type Preset = 'today' | 'yesterday' | 'week' | 'last-week' | 'month' | 'last-month' | '30d' | 'quarter' | 'year' | 'last-year'

const PRESETS: { key: Preset; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This week' },
  { key: 'last-week', label: 'Last week' },
  { key: 'month', label: 'This month' },
  { key: 'last-month', label: 'Last month' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'quarter', label: 'This quarter' },
  { key: 'year', label: 'This year' },
  { key: 'last-year', label: 'Last year' },
]

/** Weeks run Monday to Sunday, matching the server's weekly grouping. */
function presetRange(preset: Preset, today = new Date()): { from: string; to: string } {
  const t = key(today)
  const y = today.getFullYear()
  const m = today.getMonth()
  const monday = shift(t, -((today.getDay() + 6) % 7))
  switch (preset) {
    case 'today': return { from: t, to: t }
    case 'yesterday': return { from: shift(t, -1), to: shift(t, -1) }
    case 'week': return { from: monday, to: shift(monday, 6) }
    case 'last-week': return { from: shift(monday, -7), to: shift(monday, -1) }
    case 'month': return { from: key(new Date(y, m, 1)), to: monthEnd(y, m) }
    case 'last-month': return { from: key(new Date(y, m - 1, 1)), to: monthEnd(y, m - 1) }
    case '30d': return { from: shift(t, -29), to: t }
    case 'quarter': {
      const first = m - (m % 3)
      return { from: key(new Date(y, first, 1)), to: monthEnd(y, first + 2) }
    }
    case 'year': return { from: `${y}-01-01`, to: `${y}-12-31` }
    case 'last-year': return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }
  }
}

/** The same kind of period before or after: a calendar month/year steps by month/year, anything else by its length. */
function step(from: string, to: string, direction: 1 | -1) {
  const start = parse(from)
  const end = parse(to)
  const wholeMonths = start.getDate() === 1 && key(new Date(end.getFullYear(), end.getMonth() + 1, 0)) === to
  if (wholeMonths) {
    const months = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1
    const first = new Date(start.getFullYear(), start.getMonth() + direction * months, 1)
    return { from: key(first), to: monthEnd(first.getFullYear(), first.getMonth() + months - 1) }
  }
  const days = span(from, to) * direction
  return { from: shift(from, days), to: shift(to, days) }
}

function rangeText(from: string, to: string) {
  const a = parse(from)
  const b = parse(to)
  const long = (date: Date, withYear: boolean) =>
    date.toLocaleDateString('en-US', { weekday: from === to ? 'long' : undefined, month: 'short', day: 'numeric', year: withYear ? 'numeric' : undefined })
  if (from === to) return long(a, true)
  return `${long(a, a.getFullYear() !== b.getFullYear())} – ${long(b, true)}`
}

const GROUP_LABEL: Record<ReportGroup, string> = { day: 'day', week: 'week', month: 'month' }

// --- CSV ---------------------------------------------------------------------------------

function csvCell(value: string | number) {
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function downloadCsv(report: SalesReport) {
  const t = report.totals
  const rows: (string | number)[][] = [
    ['Sales report', report.from, report.to],
    ['Generated', new Date(report.generatedAt).toLocaleString('en-US')],
    [],
    ['Summary', 'This period', 'Previous period'],
    ...([
      ['Gross sales', 'grossSales'], ['Sale discounts', 'saleDiscounts'], ['Code / cart discounts', 'codeDiscounts'],
      ['Refunds', 'refunds'], ['Net sales', 'netSales'], ['Orders placed', 'orders'], ['Paid orders', 'paidOrders'],
      ['Awaiting payment', 'awaitingOrders'], ['Failed', 'failedOrders'], ['Average order', 'averageOrder'],
      ['Items sold', 'itemsSold'], ['Paying customers', 'customers'], ['New sign-ups', 'newCustomers'],
      ['Wallet top-ups', 'walletTopups'], ['Wallet top-up amount', 'walletTopupAmount'],
    ] as const).map(([label, field]) => [label, t[field], report.previous.totals[field]]),
    [],
    [`Per ${report.group}`, 'Orders', 'Paid orders', 'Net sales', 'Discounts', 'Items sold'],
    ...report.series.map((row) => [row.period, row.orders, row.paidOrders, row.netSales, row.discounts, row.itemsSold]),
    [],
    ['Payment method', 'Paid orders', 'Net sales'],
    ...report.paymentMethods.map((row) => [methodName(row.method), row.orders, row.netSales]),
    [],
    ['Category', 'Items sold', 'Sales'],
    ...report.categories.map((row) => [row.category, row.itemsSold, row.sales]),
    [],
    ['Product', 'Category', 'Items sold', 'Sales'],
    ...report.products.map((row) => [row.name, row.category, row.itemsSold, row.sales]),
    [],
    ['Promotion', 'Code', 'Orders', 'Discount given'],
    ...report.promotions.map((row) => [row.name, row.code ?? '', row.uses, row.discount]),
    [],
    ['Order', 'Date', 'Customer', 'Email', 'Status', 'Method', 'Items', 'Discount', 'Code', 'Total', 'Refunded'],
    ...report.transactions.map((row) => [
      row.id, new Date(row.at).toLocaleString('en-US'), row.name, row.email, row.status, methodName(row.method),
      row.itemCount, row.discount, row.promotionCode ?? '', row.total, row.refunded,
    ]),
  ]
  const text = rows.map((row) => row.map(csvCell).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `sales-report_${report.from}_${report.to}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

// --- Pieces ------------------------------------------------------------------------------

/** Z-report style statement: gross → discounts → paid → refunds → net. */
function Statement({ report }: { report: SalesReport }) {
  const t = report.totals
  const p = report.previous.totals
  const line = (label: string, value: number, before: number, kind: 'plus' | 'minus' | 'total' = 'plus') => (
    <tr className={kind === 'total' ? 'is-total' : undefined}>
      <th scope="row">{label}</th>
      <td>{kind === 'minus' && value ? '−' : ''}{formatAmount(value)}</td>
      <td className="report-prev">{kind === 'minus' && before ? '−' : ''}{formatAmount(before)}</td>
    </tr>
  )
  return (
    <table className="report-statement">
      <thead><tr><th /><th>This period</th><th className="report-prev">Previous</th></tr></thead>
      <tbody>
        {line('Gross sales', t.grossSales, p.grossSales)}
        {line('Sale discounts', t.saleDiscounts, p.saleDiscounts, 'minus')}
        {line('Code & cart discounts', t.codeDiscounts, p.codeDiscounts, 'minus')}
        {line('Collected', t.netSales + t.refunds, p.netSales + p.refunds, 'total')}
        {line('Refunds', t.refunds, p.refunds, 'minus')}
        {line('Net sales', t.netSales, p.netSales, 'total')}
      </tbody>
    </table>
  )
}

function OrderCounts({ totals }: { totals: SalesReport['totals'] }) {
  const items = [
    { label: 'Placed', value: totals.orders },
    { label: 'Paid', value: totals.paidOrders, tone: 'good' },
    { label: 'Awaiting payment', value: totals.awaitingOrders, tone: 'warn' },
    { label: 'Failed', value: totals.failedOrders, tone: 'bad' },
    { label: 'Paying customers', value: totals.customers },
    { label: 'New sign-ups', value: totals.newCustomers },
  ]
  return (
    <dl className="report-counts">
      {items.map((item) => (
        <div className={item.tone ? `is-${item.tone}` : undefined} key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value.toLocaleString('en-US')}</dd>
        </div>
      ))}
    </dl>
  )
}

/** 24 cells, darker = more net sales in that hour. */
function HourStrip({ hours }: { hours: SalesReport['hours'] }) {
  const max = Math.max(...hours.map((hour) => hour.netSales), 0)
  const busiest = max ? hours.reduce((best, hour) => hour.netSales > best.netSales ? hour : best) : undefined
  const label = (hour: number) => new Date(2000, 0, 1, hour).toLocaleTimeString('en-US', { hour: 'numeric' })
  return (
    <div className="report-hours">
      <ol aria-label="Net sales by hour of day">
        {hours.map((hour) => (
          <li
            key={hour.hour}
            style={{ '--level': max ? Math.max(0.08, hour.netSales / max) : 0 } as CSSProperties}
            title={`${label(hour.hour)}: ${formatAmount(hour.netSales)} · ${hour.paidOrders} paid order${hour.paidOrders === 1 ? '' : 's'}`}
          >
            <span className="sr-only">{label(hour.hour)}: {formatAmount(hour.netSales)}</span>
          </li>
        ))}
      </ol>
      <div className="report-hours-axis" aria-hidden="true"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span></div>
      <p className="panel-muted">
        {busiest ? <>Busiest hour: <b>{label(busiest.hour)}</b> · {formatAmount(busiest.netSales)} from {busiest.paidOrders} paid order{busiest.paidOrders === 1 ? '' : 's'}</> : 'No paid orders in this period.'}
      </p>
    </div>
  )
}

function Transactions({ report }: { report: SalesReport }) {
  const [showAll, setShowAll] = useState(false)
  const rows = report.transactions
  const LIMIT = 12
  return (
    <section className="panel-card panel-card-flush report-transactions">
      <div className="panel-card-head panel-card-head-padded">
        <div>
          <h2>Orders in this period</h2>
          <p>{rows.length.toLocaleString('en-US')}{report.transactionsTruncated ? '+' : ''} order{rows.length === 1 ? '' : 's'} · paid orders by payment time, others by order time</p>
        </div>
      </div>
      {rows.length ? (
        <>
          <div className="panel-table-wrap">
            <table className="panel-table">
              <thead>
                <tr><th>Order</th><th>Customer</th><th>Status</th><th>Method</th><th className="num">Items</th><th className="num">Discount</th><th className="num">Total</th></tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr className={!showAll && index >= LIMIT ? 'report-extra-row' : undefined} key={row.id}>
                    <td>
                      <Link className="panel-link" to={`/admin/orders/${row.id}`}><b>#{row.id}</b></Link>
                      <small>{new Date(row.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small>
                    </td>
                    <td><CustomerCell name={row.name} sub={row.email} /></td>
                    <td><StatusBadge status={row.status} /></td>
                    <td><MethodBadge method={row.method} /></td>
                    <td className="num">{row.itemCount}</td>
                    <td className="num">{row.discount ? <>−{formatAmount(row.discount)}{row.promotionCode && <small>{row.promotionCode}</small>}</> : '—'}</td>
                    <td className="num">
                      <b>{formatAmount(row.total)}</b>
                      {row.refunded > 0 && <small className="panel-error-text">−{formatAmount(row.refunded)} refunded</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > LIMIT && (
            <div className="report-more">
              <button className="panel-button" onClick={() => setShowAll((value) => !value)} type="button">
                {showAll ? 'Show fewer' : `Show all ${rows.length.toLocaleString('en-US')} orders`}
              </button>
              {report.transactionsTruncated && <small className="panel-muted">Showing the latest 500. Export CSV for a narrower range to see every order.</small>}
            </div>
          )}
        </>
      ) : <EmptyState title="No orders in this period" />}
    </section>
  )
}

// --- Page --------------------------------------------------------------------------------

/** /admin/reports: sales for today, a week, a month, a year or any range, with print and CSV. */
export function AdminReportsPage() {
  const [params, setParams] = useSearchParams()
  const [today] = useState(() => new Date())
  const preset = (PRESETS.some((item) => item.key === params.get('range')) ? params.get('range') : null) as Preset | null
  const custom = isDay(params.get('from')) && isDay(params.get('to')) && params.get('from')! <= params.get('to')!
  const range = !preset && custom ? { from: params.get('from')!, to: params.get('to')! } : presetRange(preset ?? 'today', today)
  const activePreset = preset ?? (custom ? null : 'today')
  const groupParam = params.get('group')
  const group = groupParam === 'day' || groupParam === 'week' || groupParam === 'month' ? groupParam : undefined
  const dayGroupTooLong = group === 'day' && span(range.from, range.to) > 400
  const requestedGroup = dayGroupTooLong ? undefined : group

  const { data, error, loading, reload } = useAsync(
    () => adminApi.salesReport({ from: range.from, to: range.to, group: requestedGroup }),
    `${range.from}|${range.to}|${requestedGroup ?? ''}`,
  )

  function update(patch: Record<string, string | undefined>) {
    setParams((current) => {
      const next = new URLSearchParams(current)
      for (const [name, value] of Object.entries(patch)) {
        if (value) next.set(name, value)
        else next.delete(name)
      }
      return next
    }, { replace: true })
  }
  const choosePreset = (value: Preset) => update({ range: value, from: undefined, to: undefined })
  const chooseRange = (from: string, to: string) => update({ range: undefined, from, to })
  const move = (direction: 1 | -1) => {
    const next = step(range.from, range.to, direction)
    chooseRange(next.from, next.to)
  }

  const report = data
  const t = report?.totals
  const p = report?.previous.totals
  const against = 'previous period'
  const shownGroup = report?.group ?? requestedGroup ?? 'day'
  const title = PRESETS.find((item) => item.key === activePreset)?.label ?? 'Custom range'

  return (
    <div className="dash report-page">
      <PanelHeader
        actions={
          <>
            <RefreshButton loading={loading} onRefresh={reload} />
            <button className="panel-button" disabled={!report} onClick={() => report && downloadCsv(report)} type="button">
              <Download size={14} aria-hidden="true" /> Export CSV
            </button>
            <button className="panel-button panel-button-primary" disabled={!report} onClick={() => window.print()} type="button">
              <Printer size={14} aria-hidden="true" /> Print report
            </button>
          </>
        }
        description="Sales, discounts and payments for any period. Paid orders count on the day the money arrived."
        title="Reports"
      />

      <section className="panel-card report-controls" aria-label="Report period">
        <div className="report-presets" role="group" aria-label="Quick periods">
          {PRESETS.map((item) => (
            <button aria-pressed={activePreset === item.key} key={item.key} onClick={() => choosePreset(item.key)} type="button">{item.label}</button>
          ))}
        </div>
        <div className="report-range-row">
          <div className="report-stepper">
            <button aria-label="Previous period" className="panel-icon-button" onClick={() => move(-1)} type="button"><ChevronLeft size={16} /></button>
            <span className="report-range-text"><CalendarDays size={15} aria-hidden="true" /> {rangeText(range.from, range.to)}</span>
            <button aria-label="Next period" className="panel-icon-button" onClick={() => move(1)} type="button"><ChevronRight size={16} /></button>
          </div>
          <label className="report-date">
            <span>From</span>
            <input className="panel-input" max={range.to} onChange={(event) => isDay(event.target.value) && chooseRange(event.target.value, range.to)} type="date" value={range.from} />
          </label>
          <label className="report-date">
            <span>To</span>
            <input className="panel-input" min={range.from} onChange={(event) => isDay(event.target.value) && chooseRange(range.from, event.target.value)} type="date" value={range.to} />
          </label>
          <div className="panel-segmented report-group" role="group" aria-label="Group by">
            {([['', 'Auto'], ['day', 'Day'], ['week', 'Week'], ['month', 'Month']] as const).map(([value, label]) => (
              <button aria-pressed={(group ?? '') === value} key={value || 'auto'} onClick={() => update({ group: value || undefined })} type="button">{label}</button>
            ))}
          </div>
        </div>
        {dayGroupTooLong && <p className="panel-hint">Daily grouping covers up to 400 days, so this range is grouped automatically.</p>}
      </section>

      {/* Only shown on paper. */}
      <div className="report-print-head" aria-hidden="true">
        <b>GEMCambo · Sales report</b>
        <span>{title} · {rangeText(range.from, range.to)}</span>
        {report && <small>Compared with {rangeText(report.previous.from, report.previous.to)} · generated {new Date(report.generatedAt).toLocaleString('en-US')}</small>}
      </div>

      <PanelState error={error} hasData={Boolean(report)} loading={loading} onRetry={reload}>
        {report && t && p && (
          <>
            <section className="dash-kpis" aria-label="Key figures">
              <Kpi foot={<Trend against={against} before={p.netSales} now={t.netSales} />} icon={<CircleDollarSign size={18} />} label="Net sales" tone="green" value={formatAmount(t.netSales)} />
              <Kpi foot={<Trend against={against} before={p.paidOrders} now={t.paidOrders} />} icon={<ShoppingCart size={18} />} label="Paid orders" tone="blue" value={t.paidOrders.toLocaleString('en-US')} />
              <Kpi foot={<Trend against={against} before={p.averageOrder} now={t.averageOrder} />} icon={<Receipt size={18} />} label="Average order" tone="amber" value={formatAmount(t.averageOrder)} />
              <Kpi foot={<Trend against={against} before={p.itemsSold} now={t.itemsSold} />} icon={<Package size={18} />} label="Items sold" tone="violet" value={t.itemsSold.toLocaleString('en-US')} />
            </section>

            <div className="report-grid">
              <section className="panel-card dash-chart">
                <div className="panel-card-head">
                  <div>
                    <h2>Net sales per {GROUP_LABEL[shownGroup]}</h2>
                    <p>Compared with {rangeText(report.previous.from, report.previous.to)}</p>
                  </div>
                  <dl className="dash-chart-facts">
                    <div><dt>Discounts</dt><dd>{formatAmount(t.discounts)}</dd></div>
                    <div><dt>Refunds</dt><dd>{formatAmount(t.refunds)}</dd></div>
                  </dl>
                </div>
                <RevenueChart data={report.series.map((row) => ({ day: row.period, orders: row.orders, revenue: row.netSales }))} group={shownGroup} />
              </section>
              <section className="panel-card report-summary">
                <div className="panel-card-head"><h2>Sales summary</h2></div>
                <Statement report={report} />
                <OrderCounts totals={t} />
                {t.walletTopups > 0 && (
                  <p className="panel-hint">
                    Plus {formatAmount(t.walletTopupAmount)} in {t.walletTopups} wallet top-up{t.walletTopups === 1 ? '' : 's'} (not counted as sales; spent later as orders).
                  </p>
                )}
              </section>
            </div>

            <div className="dash-row-3 report-row">
              <section className="panel-card">
                <div className="panel-card-head"><h2>Payment methods</h2></div>
                {report.paymentMethods.length ? (
                  <BarList rows={report.paymentMethods.map((row) => ({
                    key: row.method, label: methodName(row.method), value: row.netSales,
                    detail: `${row.orders} paid order${row.orders === 1 ? '' : 's'}`,
                  }))} />
                ) : <EmptyState title="No paid orders" />}
              </section>
              <section className="panel-card">
                <div className="panel-card-head"><h2>Categories</h2></div>
                {report.categories.length ? (
                  <BarList rows={report.categories.map((row) => ({
                    key: row.category, label: row.category, value: row.sales,
                    detail: `${row.itemsSold} item${row.itemsSold === 1 ? '' : 's'} sold`,
                  }))} />
                ) : <EmptyState title="Nothing sold yet" />}
              </section>
              <section className="panel-card">
                <div className="panel-card-head"><h2>Busiest hours</h2></div>
                <HourStrip hours={report.hours} />
              </section>
            </div>

            <div className="report-grid report-grid-even">
              <section className="panel-card">
                <div className="panel-card-head"><h2>Top products</h2></div>
                {report.products.length ? (
                  <ol className="dash-top">
                    {report.products.map((row, index) => (
                      <li key={row.productId}>
                        <span className="dash-rank">{index + 1}</span>
                        <span className="dash-top-name"><b>{row.name}</b><small>{row.category} · {row.itemsSold} sold</small></span>
                        <b className="dash-top-value">{formatAmount(row.sales)}</b>
                      </li>
                    ))}
                  </ol>
                ) : <EmptyState title="Nothing sold yet" />}
              </section>
              <section className="panel-card">
                <div className="panel-card-head">
                  <h2>Promotions</h2>
                  <Link className="panel-link" to="/admin/promotions"><BadgePercent size={13} aria-hidden="true" /> Manage</Link>
                </div>
                {report.promotions.length ? (
                  <ol className="dash-top">
                    {report.promotions.map((row) => (
                      <li key={row.id}>
                        <span className="dash-rank"><BadgePercent size={13} aria-hidden="true" /></span>
                        <span className="dash-top-name">
                          <b>{row.name}</b>
                          <small>{row.code ? <code className="promo-code">{row.code}</code> : 'Automatic'} · {row.uses} order{row.uses === 1 ? '' : 's'}</small>
                        </span>
                        <b className="dash-top-value">−{formatAmount(row.discount)}</b>
                      </li>
                    ))}
                  </ol>
                ) : <EmptyState title="No promotions used in this period" />}
              </section>
            </div>

            <Transactions report={report} />
          </>
        )}
      </PanelState>
    </div>
  )
}
