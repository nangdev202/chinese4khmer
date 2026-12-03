import { useQuery } from "@tanstack/react-query";
import { Banknote, CalendarDays, Clock, DollarSign, Download, PackageCheck, Percent, Receipt, ShoppingBag, TrendingDown, TrendingUp, Truck, Undo2, Wallet } from "lucide-react";
import { useState, type ReactNode } from "react";
import { BarChart, RankBars } from "../../components/ui/Charts";
import { Badge, DateRangeFilter, Spinner, StatCard, Toolbar } from "../../components/ui/Common";
import { reportsApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { daysAgo, formatDateTime, formatDay, formatKhr, formatMoney, formatNumber, formatQuantity, formatRate, isoDay } from "../../lib/format";

const compact = (v: number) => (Math.abs(v) >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : v.toFixed(0));

const PRESETS = [
  { label: "This month", from: () => isoDay(new Date(new Date().getFullYear(), new Date().getMonth(), 1)) },
  { label: "30 days", from: () => daysAgo(29) },
  { label: "90 days", from: () => daysAgo(89) },
  { label: "This year", from: () => isoDay(new Date(new Date().getFullYear(), 0, 1)) },
];

function RangeToolbar({ range, onChange, children }: { range: { from: string; to: string }; onChange: (range: { from: string; to: string }) => void; children?: ReactNode }) {
  return (
    <Toolbar>
      <div className="chip-row">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" className={`chip${range.from === p.from() && range.to === isoDay() ? " active" : ""}`} onClick={() => onChange({ from: p.from(), to: isoDay() })}>
            {p.label}
          </button>
        ))}
      </div>
      <DateRangeFilter {...range} onChange={onChange} />
      {children}
    </Toolbar>
  );
}

/** One line of a statement-style table (label left, amount right). */
function Line({ label, value, strong, negative, indent }: { label: ReactNode; value: number; strong?: boolean; negative?: boolean; indent?: boolean }) {
  const amount = negative ? `− ${formatKhr(Math.abs(value))}` : formatKhr(value);
  return (
    <tr className={strong ? "row-total" : undefined}>
      <td style={indent ? { paddingLeft: 28 } : undefined}>{strong ? <strong>{label}</strong> : label}</td>
      <td className="align-right">{strong ? <strong className={value < 0 ? "text-negative" : undefined}>{amount}</strong> : amount}</td>
    </tr>
  );
}

// ─── Profit and loss ─────────────────────────────────────────────────────────

export function ProfitLossView() {
  const [range, setRange] = useState({ from: PRESETS[0]!.from(), to: isoDay() });
  const report = useQuery({ queryKey: ["reports", "profit-loss", range], queryFn: () => reportsApi.profitLoss(range) });
  const r = report.data;

  function exportCsv() {
    if (!r) return;
    const rows: (string | number)[][] = [
      ["Gross sales", r.revenue.gross],
      ["Returns", -r.revenue.returns],
      ["Net revenue", r.revenue.net],
      ["Cost of goods sold", -r.costOfGoods],
      ["Gross profit", r.grossProfit],
      ["Damaged stock", -r.stockLosses.damaged],
      ["Expired stock", -r.stockLosses.expired],
      ["Stock count differences", -r.stockLosses.countDifferences],
      ...r.expenses.map((e) => [`Expense: ${e.category}`, -e.amountKhr]),
      ["Net profit", r.netProfit],
    ];
    downloadCsv(`profit-and-loss-${range.from}-to-${range.to}.csv`, ["Line", "Amount KHR"], rows);
  }

  return (
    <>
      <RangeToolbar range={range} onChange={setRange}>
        <button type="button" className="button button-secondary" onClick={exportCsv} disabled={!r}>
          <Download size={15} /> Export
        </button>
      </RangeToolbar>
      {report.isPending && <Spinner />}
      {report.error && <div className="alert alert-error">{errorMessage(report.error)}</div>}
      {r && (
        <>
          <section className="metric-grid metric-grid-4">
            <StatCard label="Net revenue" value={formatKhr(r.revenue.net)} icon={DollarSign} note={r.revenue.tax ? `${formatKhr(r.revenue.tax)} tax included` : "after returns"} />
            <StatCard label="Gross profit" value={formatKhr(r.grossProfit)} icon={TrendingUp} tone="purple" note={`${formatRate(r.grossMargin)} margin`} />
            <StatCard label="Expenses and losses" value={formatKhr(r.expensesTotal + r.stockLosses.total)} icon={TrendingDown} tone="amber" note={r.stockLosses.total ? `${formatKhr(r.stockLosses.total)} stock losses` : "no stock losses"} />
            <StatCard label="Net profit" value={formatKhr(r.netProfit)} icon={Percent} tone={r.netProfit >= 0 ? "green" : "red"} note={`${formatRate(r.netMargin)} of revenue`} />
          </section>
          <div className="report-grid section-gap">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Profit and loss statement</h2>
                  <p>
                    {formatDay(r.from, { month: "short", day: "numeric", year: "numeric" })} – {formatDay(r.to, { month: "short", day: "numeric", year: "numeric" })}
                  </p>
                </div>
              </div>
              <div className="table-scroll">
                <table className="statement-table">
                  <tbody>
                    <Line label="Gross sales" value={r.revenue.gross} />
                    {r.revenue.discounts > 0 && <Line label={<span className="muted">Discounts given (already deducted)</span>} value={r.revenue.discounts} indent />}
                    <Line label="Returns and refunds" value={r.revenue.returns} negative />
                    <Line label="Net revenue" value={r.revenue.net} strong />
                    <Line label="Cost of goods sold" value={r.costOfGoods} negative />
                    <Line label="Gross profit" value={r.grossProfit} strong />
                    {r.stockLosses.damaged > 0 && <Line label="Damaged stock" value={r.stockLosses.damaged} negative indent />}
                    {r.stockLosses.expired > 0 && <Line label="Expired stock" value={r.stockLosses.expired} negative indent />}
                    {r.stockLosses.countDifferences !== 0 && <Line label="Stock count differences" value={r.stockLosses.countDifferences} negative indent />}
                    {r.expenses.map((e) => (
                      <Line key={e.category} label={e.category} value={e.amountKhr} negative indent />
                    ))}
                    {r.expenses.length === 0 && r.stockLosses.total === 0 && (
                      <tr>
                        <td colSpan={2} className="muted">
                          No expenses or stock losses in this period.
                        </td>
                      </tr>
                    )}
                    <Line label="Net profit" value={r.netProfit} strong />
                  </tbody>
                </table>
              </div>
            </section>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>By month</h2>
                  <p>Revenue, with net profit as the inner bar</p>
                </div>
              </div>
              <BarChart data={r.byMonth.map((m) => ({ label: formatDay(`${m.month}-01`, { month: "short", year: "2-digit" }), value: m.revenue, secondary: Math.max(0, m.netProfit) }))} format={compact} primaryLabel="Revenue" secondaryLabel="Net profit" height={220} />
              <h3 className="section-title">Expenses by category</h3>
              <RankBars items={r.expenses.map((e) => ({ label: e.category, value: e.amountKhr }))} format={formatKhr} />
            </section>
          </div>
        </>
      )}
    </>
  );
}

// ─── Purchases ───────────────────────────────────────────────────────────────

export function PurchasesReportView() {
  const [range, setRange] = useState({ from: daysAgo(29), to: isoDay() });
  const report = useQuery({ queryKey: ["reports", "purchases", range], queryFn: () => reportsApi.purchases(range) });
  const r = report.data;

  return (
    <>
      <RangeToolbar range={range} onChange={setRange}>
        <button
          type="button"
          className="button button-secondary"
          disabled={!r}
          onClick={() => r && downloadCsv(`purchases-by-product-${range.from}-to-${range.to}.csv`, ["SKU", "Product", "Quantity", "Unit", "Cost KHR", "Average cost KHR"], r.byProduct.map((p) => [p.sku, p.name, p.quantity, p.unitSymbol, p.costKhr, p.averageCostKhr]))}
        >
          <Download size={15} /> Export products
        </button>
      </RangeToolbar>
      {report.isPending && <Spinner />}
      {report.error && <div className="alert alert-error">{errorMessage(report.error)}</div>}
      {r && (
        <>
          <section className="metric-grid metric-grid-4">
            <StatCard label="Goods received" value={formatKhr(r.totals.receivedKhr)} icon={PackageCheck} note={`${formatNumber(r.totals.orderCount)} orders · ${formatKhr(r.totals.orderedKhr)} ordered`} />
            <StatCard label="Paid to suppliers" value={formatKhr(r.totals.paidKhr)} icon={Banknote} tone="blue" />
            <StatCard label="Returned" value={formatKhr(r.totals.returnedKhr)} icon={Undo2} tone="amber" />
            <StatCard label="Owed to suppliers" value={formatKhr(r.totals.payablesKhr)} icon={Truck} tone="red" note="all time, as of today" />
          </section>
          <section className="panel section-gap">
            <div className="panel-header">
              <div>
                <h2>Received and paid by day</h2>
                <p>Inner bar shows supplier payments</p>
              </div>
            </div>
            <BarChart data={r.byDay.map((d) => ({ label: formatDay(d.date), value: d.receivedKhr, secondary: d.paidKhr }))} format={compact} primaryLabel="Received" secondaryLabel="Paid" height={220} />
          </section>
          <div className="report-grid section-gap">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>By supplier</h2>
                  <p>Received in this period</p>
                </div>
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>SUPPLIER</th>
                      <th className="align-right">RECEIVED</th>
                      <th className="align-right">PAID</th>
                      <th className="align-right">OWED NOW</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.bySupplier.map((s) => (
                      <tr key={s.supplierId}>
                        <td>
                          <div className="cell-stack">
                            <strong>{s.name}</strong>
                            <small>{s.orderCount} orders</small>
                          </div>
                        </td>
                        <td className="align-right">{formatKhr(s.receivedKhr)}</td>
                        <td className="align-right">{formatKhr(s.paidKhr)}</td>
                        <td className="align-right">{s.balanceKhr > 0 ? <strong className="text-negative">{formatKhr(s.balanceKhr)}</strong> : <span className="muted">—</span>}</td>
                      </tr>
                    ))}
                    {r.bySupplier.length === 0 && (
                      <tr>
                        <td colSpan={4} className="empty-cell">
                          Nothing was received in this period.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Top products bought</h2>
                  <p>By cost</p>
                </div>
              </div>
              <RankBars items={r.byProduct.slice(0, 12).map((p) => ({ label: p.name, value: p.costKhr, sub: `${formatQuantity(p.quantity, p.unitSymbol)} · avg ${formatKhr(p.averageCostKhr)}` }))} format={formatKhr} />
            </section>
          </div>
        </>
      )}
    </>
  );
}

// ─── End of day ──────────────────────────────────────────────────────────────

export function DailyReportView() {
  const [date, setDate] = useState(isoDay());
  const report = useQuery({ queryKey: ["reports", "daily", date], queryFn: () => reportsApi.daily(date) });
  const r = report.data;
  const shiftDays = (offset: number) => {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() + offset);
    setDate(isoDay(d));
  };

  return (
    <>
      <Toolbar>
        <div className="chip-row">
          <button type="button" className="chip" onClick={() => shiftDays(-1)}>
            ← Previous day
          </button>
          <button type="button" className={`chip${date === isoDay() ? " active" : ""}`} onClick={() => setDate(isoDay())}>
            Today
          </button>
          <button type="button" className="chip" onClick={() => shiftDays(1)} disabled={date >= isoDay()}>
            Next day →
          </button>
        </div>
        <input type="date" value={date} max={isoDay()} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Report date" />
        <button type="button" className="button button-secondary" onClick={() => window.print()} disabled={!r}>
          <Receipt size={15} /> Print
        </button>
      </Toolbar>
      {report.isPending && <Spinner />}
      {report.error && <div className="alert alert-error">{errorMessage(report.error)}</div>}
      {r && (
        <>
          <section className="metric-grid metric-grid-4">
            <StatCard label="Net sales" value={formatKhr(r.sales.netKhr)} icon={DollarSign} note={`${formatNumber(r.sales.count)} sales`} />
            <StatCard label="Gross profit" value={formatKhr(r.sales.profitKhr)} icon={TrendingUp} tone="purple" note={`cost ${formatKhr(r.sales.costKhr)}`} />
            <StatCard label="Sold on credit" value={formatKhr(r.sales.creditKhr)} icon={Wallet} tone="amber" note={r.sales.returnsKhr ? `${formatKhr(r.sales.returnsKhr)} returned` : "no returns"} />
            <StatCard label="Voided" value={formatNumber(r.sales.voidedCount)} icon={ShoppingBag} tone="red" note={r.sales.voidedKhr ? formatKhr(r.sales.voidedKhr) : "none"} />
          </section>
          <div className="report-grid section-gap">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Z report · {formatDay(r.date, { weekday: "long", month: "short", day: "numeric", year: "numeric" })}</h2>
                  <p>Everything that happened in the store day</p>
                </div>
                <CalendarDays size={18} className="muted" />
              </div>
              <div className="table-scroll">
                <table className="statement-table">
                  <tbody>
                    <Line label="Gross sales" value={r.sales.grossKhr} />
                    {r.sales.discountKhr > 0 && <Line label="Discounts" value={r.sales.discountKhr} negative indent />}
                    <Line label="Returns" value={r.sales.returnsKhr} negative />
                    <Line label="Net sales" value={r.sales.netKhr} strong />
                    {r.sales.taxKhr > 0 && <Line label={<span className="muted">Tax included</span>} value={r.sales.taxKhr} indent />}
                    <Line label="Expenses paid" value={r.expensesKhr} negative />
                    <Line label="Goods received from suppliers" value={r.purchasesReceivedKhr} />
                  </tbody>
                </table>
              </div>
              <h3 className="section-title">Payments received</h3>
              <ul className="plain-list">
                {r.payments.map((p) => (
                  <li key={`${p.method}-${p.currencyCode}`}>
                    <span>
                      {p.method} <small className="muted">· {p.count} payments</small>
                    </span>
                    <strong>
                      {formatMoney(p.amount, p.currencyCode)}
                      {p.currencyCode !== "KHR" && <small className="muted"> ({formatKhr(p.amountKhr)})</small>}
                    </strong>
                  </li>
                ))}
                {r.payments.length === 0 && <li className="muted">No payments received.</li>}
              </ul>
              <h3 className="section-title">Cash accounts</h3>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>ACCOUNT</th>
                      <th className="align-right">IN</th>
                      <th className="align-right">OUT</th>
                      <th className="align-right">NET</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.cash.map((c) => (
                      <tr key={c.account}>
                        <td>{c.account}</td>
                        <td className="align-right">{formatMoney(c.inAmount, c.currencyCode)}</td>
                        <td className="align-right">{formatMoney(c.outAmount, c.currencyCode)}</td>
                        <td className="align-right">
                          <strong>{formatMoney(c.inAmount - c.outAmount, c.currencyCode)}</strong>
                        </td>
                      </tr>
                    ))}
                    {r.cash.length === 0 && (
                      <tr>
                        <td colSpan={4} className="empty-cell">
                          No money moved.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Sales by hour</h2>
                  <p>Net sales</p>
                </div>
                <Clock size={18} className="muted" />
              </div>
              <BarChart data={r.byHour.map((h) => ({ label: `${h.hour}h`, value: h.netKhr }))} format={compact} primaryLabel="Net sales" height={180} />
              <h3 className="section-title">By cashier</h3>
              <RankBars items={r.byCashier.map((c) => ({ label: c.name, value: c.netKhr, sub: `${c.saleCount} sales` }))} format={formatKhr} />
              <h3 className="section-title">Till shifts</h3>
              <ul className="plain-list">
                {r.shifts.map((s) => (
                  <li key={s.id}>
                    <span>
                      {s.shiftNo} · {s.cashier.name}
                      <small className="muted">
                        {" "}
                        · {formatDateTime(s.openedAt)}
                        {s.closedAt ? ` – ${formatDateTime(s.closedAt)}` : ""}
                      </small>
                    </span>
                    {s.status === "OPEN" ? (
                      <Badge tone="blue">Open</Badge>
                    ) : s.differenceKhr ? (
                      <Badge tone={s.differenceKhr > 0 ? "amber" : "red"}>
                        {s.differenceKhr > 0 ? "Over" : "Short"} {formatKhr(Math.abs(s.differenceKhr))}
                      </Badge>
                    ) : (
                      <Badge tone="green">Balanced</Badge>
                    )}
                  </li>
                ))}
                {r.shifts.length === 0 && <li className="muted">No shifts this day.</li>}
              </ul>
            </section>
          </div>
        </>
      )}
    </>
  );
}

