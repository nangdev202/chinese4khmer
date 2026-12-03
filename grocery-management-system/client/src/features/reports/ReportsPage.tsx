import { PERMISSIONS } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, CreditCard, DollarSign, Download, Percent, ShoppingBag, TrendingUp, Undo2, Wallet } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../app/AuthProvider";
import { ExpiryBadge, StockBadge } from "../../components/shared/StatusBadges";
import { BarChart, RankBars } from "../../components/ui/Charts";
import { DateRangeFilter, PageHeader, Spinner, StatCard, Tabs, Toolbar } from "../../components/ui/Common";
import { reportsApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { DailyReportView, ProfitLossView, PurchasesReportView } from "./FinancialReports";
import { daysAgo, formatDate, formatDay, formatKhr, formatMoney, formatNumber, formatQuantity, formatRate, isoDay } from "../../lib/format";

const PRESETS = [
  { label: "7 days", days: 6 },
  { label: "30 days", days: 29 },
  { label: "90 days", days: 89 },
];

const compact = (v: number) => (Math.abs(v) >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : v.toFixed(0));

function SalesReportView() {
  const [range, setRange] = useState({ from: daysAgo(29), to: isoDay() });
  const report = useQuery({ queryKey: ["reports", "sales", range], queryFn: () => reportsApi.sales(range) });
  const r = report.data;

  function exportCsv() {
    if (!r) return;
    downloadCsv(
      `sales-by-product-${range.from}-to-${range.to}.csv`,
      ["SKU", "Product", "Quantity", "Unit", "Revenue KHR", "Profit KHR"],
      r.byProduct.map((p) => [p.sku, p.name, p.quantity, p.unitSymbol, p.revenue, p.profit]),
    );
  }

  return (
    <>
      <Toolbar>
        <div className="chip-row">
          {PRESETS.map((p) => (
            <button key={p.days} type="button" className={`chip${range.from === daysAgo(p.days) && range.to === isoDay() ? " active" : ""}`} onClick={() => setRange({ from: daysAgo(p.days), to: isoDay() })}>
              {p.label}
            </button>
          ))}
        </div>
        <DateRangeFilter {...range} onChange={setRange} />
        <button type="button" className="button button-secondary" onClick={exportCsv} disabled={!r}>
          <Download size={15} /> Export products
        </button>
      </Toolbar>
      {report.isPending && <Spinner />}
      {report.error && <div className="alert alert-error">{errorMessage(report.error)}</div>}
      {r && (
        <>
          <section className="metric-grid metric-grid-4">
            <StatCard label="Net revenue" value={formatKhr(r.totals.netRevenue)} icon={DollarSign} note={r.totals.tax ? `${formatKhr(r.totals.tax)} tax included` : "after returns"} />
            <StatCard label="Gross profit" value={formatKhr(r.totals.grossProfit)} icon={TrendingUp} tone="purple" note={`cost of goods ${formatKhr(r.totals.cost)}`} />
            <StatCard label="Margin" value={formatRate(r.totals.margin)} icon={Percent} tone="blue" note={`${formatKhr(r.totals.discount)} in discounts`} />
            <StatCard label="Sales" value={formatNumber(r.totals.saleCount)} icon={ShoppingBag} tone="amber" note={`avg ${formatKhr(r.totals.averageSale)}`} />
          </section>
          <section className="panel section-gap">
            <div className="panel-header">
              <div>
                <h2>Revenue and gross profit by day</h2>
                <p>Inner bar shows gross profit</p>
              </div>
              <span className="muted inline-icon">
                {r.totals.returns > 0 && (
                  <>
                    <Undo2 size={14} /> {formatKhr(r.totals.returns)} returned ·{" "}
                  </>
                )}
                <CreditCard size={14} /> {formatKhr(r.totals.creditSales)} sold on credit
              </span>
            </div>
            <BarChart data={r.byDay.map((d) => ({ label: formatDay(d.date), value: d.revenue, secondary: d.profit }))} format={compact} primaryLabel="Revenue" secondaryLabel="Profit" height={240} />
          </section>
          <div className="report-grid section-gap">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Top products</h2>
                  <p>By revenue</p>
                </div>
              </div>
              <RankBars items={r.byProduct.slice(0, 12).map((p) => ({ label: p.name, value: p.revenue, sub: `${formatQuantity(p.quantity, p.unitSymbol)} sold · ${formatKhr(p.profit)} profit` }))} format={formatKhr} />
            </section>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>By category</h2>
                  <p>Revenue share</p>
                </div>
              </div>
              <RankBars items={r.byCategory.map((c) => ({ label: c.name, value: c.revenue, sub: `${formatKhr(c.profit)} profit` }))} format={formatKhr} />
              <h3 className="section-title">Payments received</h3>
              <RankBars items={r.byPaymentMethod.map((p) => ({ label: `${p.method} (${p.currencyCode})`, value: p.amountKhr, sub: `${formatMoney(p.amount, p.currencyCode)} · ${p.count} payments` }))} format={formatKhr} />
              <h3 className="section-title">By cashier</h3>
              <RankBars items={r.byCashier.map((c) => ({ label: c.name, value: c.revenue, sub: `${c.saleCount} sales` }))} format={formatKhr} />
            </section>
          </div>
        </>
      )}
    </>
  );
}

function InventoryReportView() {
  const report = useQuery({ queryKey: ["reports", "inventory"], queryFn: reportsApi.inventory });
  const r = report.data;
  if (report.isPending) return <Spinner />;
  if (report.error) return <div className="alert alert-error">{errorMessage(report.error)}</div>;
  if (!r) return null;
  return (
    <>
      <section className="metric-grid metric-grid-4">
        <StatCard label="Stock value at cost" value={formatKhr(r.totals.valueKhr)} icon={Wallet} />
        <StatCard label="Stock value at retail" value={formatKhr(r.totals.retailValueKhr)} icon={TrendingUp} tone="purple" note={`potential profit ${formatKhr(r.totals.retailValueKhr - r.totals.valueKhr)}`} />
        <StatCard label="Need restocking" value={r.totals.lowStock + r.totals.outOfStock} icon={AlertTriangle} tone="amber" note={`${r.totals.outOfStock} out of stock`} />
        <StatCard label="Expiring / expired" value={`${r.totals.expiringSoon} / ${r.totals.expired}`} icon={CalendarClock} tone="red" note={r.totals.damagedKhr ? `${formatKhr(r.totals.damagedKhr)} written off` : "batches"} />
      </section>
      <div className="report-grid section-gap">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Stock value by category</h2>
              <p>At cost</p>
            </div>
            <button type="button" className="button button-secondary button-sm" onClick={() => downloadCsv(`inventory-valuation-${isoDay()}.csv`, ["Category", "Products", "Value KHR"], r.byCategory.map((c) => [c.name, c.productCount, c.valueKhr]))}>
              <Download size={14} /> Export
            </button>
          </div>
          <RankBars items={r.byCategory.map((c) => ({ label: c.name, value: c.valueKhr, sub: `${c.productCount} products` }))} format={formatKhr} />
        </section>
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Low stock</h2>
              <p>At or below the reorder level</p>
            </div>
          </div>
          <ul className="plain-list">
            {r.lowStock.map((p) => (
              <li key={p.id}>
                <span>
                  {p.name} <StockBadge status={p.stockStatus} />
                </span>
                <strong>
                  {formatQuantity(p.stockOnHand, p.baseUnit.symbol)} <small className="muted">/ {formatQuantity(p.reorderLevel)}</small>
                </strong>
              </li>
            ))}
            {r.lowStock.length === 0 && <li className="muted">Everything is above its reorder level.</li>}
          </ul>
          <h3 className="section-title">Expiring soon</h3>
          <ul className="plain-list">
            {r.expiring.map((b) => (
              <li key={b.id}>
                <span>
                  {b.product.name} · {formatQuantity(b.quantityRemaining, b.product.unitSymbol)}
                  {b.expiryDate && <small className="muted"> · {formatDate(b.expiryDate)}</small>}
                </span>
                <ExpiryBadge days={b.daysToExpiry} />
              </li>
            ))}
            {r.expiring.length === 0 && <li className="muted">Nothing expiring soon.</li>}
          </ul>
        </section>
      </div>
    </>
  );
}

function ReceivablesView() {
  const report = useQuery({ queryKey: ["reports", "receivables"], queryFn: reportsApi.receivables });
  const r = report.data;
  if (report.isPending) return <Spinner />;
  if (report.error) return <div className="alert alert-error">{errorMessage(report.error)}</div>;
  if (!r) return null;
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>Customer debt: {formatKhr(r.totalKhr)}</h2>
          <p>{r.customers.length} customers owe money</p>
        </div>
        <button type="button" className="button button-secondary button-sm" onClick={() => downloadCsv(`receivables-${isoDay()}.csv`, ["Customer", "Phone", "Owed KHR", "Credit limit KHR", "Oldest unpaid"], r.customers.map((c) => [c.name, c.phone ?? "", c.balanceKhr, c.creditLimitKhr, c.oldestUnpaidAt ?? ""]))}>
          <Download size={14} /> Export
        </button>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>CUSTOMER</th>
              <th className="align-right">OWED</th>
              <th className="align-right">CREDIT LIMIT</th>
              <th>OLDEST UNPAID</th>
            </tr>
          </thead>
          <tbody>
            {r.customers.map((c) => (
              <tr key={c.id}>
                <td>
                  <div className="cell-stack">
                    <strong>{c.name}</strong>
                    <small>{c.phone ?? ""}</small>
                  </div>
                </td>
                <td className="align-right">
                  <strong className={c.creditLimitKhr && c.balanceKhr > c.creditLimitKhr ? "text-negative" : undefined}>{formatKhr(c.balanceKhr)}</strong>
                </td>
                <td className="align-right">{c.creditLimitKhr ? formatKhr(c.creditLimitKhr) : <span className="muted">—</span>}</td>
                <td>{c.oldestUnpaidAt ? formatDate(c.oldestUnpaidAt) : <span className="muted">opening balance</span>}</td>
              </tr>
            ))}
            {r.customers.length === 0 && (
              <tr>
                <td colSpan={4} className="empty-cell">
                  No one owes the store money.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ReportsPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<"sales" | "profit" | "daily" | "purchases" | "inventory" | "receivables">("sales");
  return (
    <>
      <PageHeader eyebrow="INSIGHTS" title="Reports" description="Sales, profit and loss, the end-of-day report, purchasing, stock valuation and customer debt, all in riel" />
      <Tabs
        tabs={[
          { value: "sales", label: "Sales" },
          { value: "profit", label: "Profit & loss" },
          ...(can(PERMISSIONS.FINANCE_VIEW) ? [{ value: "daily" as const, label: "End of day" }] : []),
          { value: "purchases", label: "Purchases" },
          { value: "inventory", label: "Inventory" },
          ...(can(PERMISSIONS.CUSTOMERS_VIEW) ? [{ value: "receivables" as const, label: "Customer debt" }] : []),
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="section-gap">
        {tab === "sales" && <SalesReportView />}
        {tab === "profit" && <ProfitLossView />}
        {tab === "daily" && <DailyReportView />}
        {tab === "purchases" && <PurchasesReportView />}
        {tab === "inventory" && <InventoryReportView />}
        {tab === "receivables" && <ReceivablesView />}
      </div>
    </>
  );
}
