import { useQuery } from "@tanstack/react-query";
import { DollarSign, Download, Percent, Receipt, ShoppingBag, TrendingUp, Undo2 } from "lucide-react";
import { useState } from "react";
import { BarChart, RankBars } from "../../components/ui/Charts";
import { DateRangeFilter, PageHeader, Spinner, StatCard, Tabs, Toolbar } from "../../components/ui/Common";
import { reportsApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { daysAgo, formatDay, formatMoney, formatNumber, humanize, isoDay } from "../../lib/format";

const PRESETS = [
  { label: "7 days", days: 6 },
  { label: "30 days", days: 29 },
  { label: "90 days", days: 89 },
];

function SalesReportView() {
  const [range, setRange] = useState({ from: daysAgo(29), to: isoDay() });
  const report = useQuery({ queryKey: ["reports", "sales", range], queryFn: () => reportsApi.sales(range) });
  const r = report.data;
  const compact = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(0));

  function exportCsv() {
    if (!r) return;
    downloadCsv(`sales-report-${range.from}-to-${range.to}.csv`, ["Date", "Orders", "Revenue", "Gross profit"], r.byDay.map((d) => [d.date, d.orders, d.revenue, d.grossProfit]));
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
          <Download size={15} /> Export
        </button>
      </Toolbar>
      {report.isPending && <Spinner />}
      {report.error && <div className="alert alert-error">{errorMessage(report.error)}</div>}
      {r && (
        <>
          <section className="metric-grid metric-grid-4">
            <StatCard label="Revenue (ex. tax)" value={formatMoney(r.totals.revenue)} icon={DollarSign} note={`${formatMoney(r.totals.tax)} tax collected`} />
            <StatCard label="Gross profit" value={formatMoney(r.totals.grossProfit)} icon={TrendingUp} tone="purple" note={`cost of goods ${formatMoney(r.totals.cost)}`} />
            <StatCard label="Margin" value={`${r.totals.marginPct.toFixed(1)}%`} icon={Percent} tone="blue" note={`${formatMoney(r.totals.discount)} in discounts`} />
            <StatCard label="Orders" value={formatNumber(r.totals.orders)} icon={ShoppingBag} tone="amber" note={`avg ${formatMoney(r.totals.averageOrder)}`} />
          </section>
          <section className="panel section-gap">
            <div className="panel-header">
              <div>
                <h2>Revenue and gross profit by day</h2>
                <p>Inner bar shows gross profit</p>
              </div>
              {r.totals.refunds > 0 && (
                <span className="muted inline-icon">
                  <Undo2 size={14} /> {formatMoney(r.totals.refunds)} refunded
                </span>
              )}
            </div>
            <BarChart data={r.byDay.map((d) => ({ label: formatDay(d.date), value: d.revenue, secondary: d.grossProfit }))} format={compact} primaryLabel="Revenue" secondaryLabel="Profit" height={240} />
          </section>
          <div className="report-grid section-gap">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Top products</h2>
                  <p>By revenue</p>
                </div>
              </div>
              <RankBars items={r.topProducts.map((p) => ({ label: p.name, value: p.revenue, sub: `${formatNumber(p.quantity)} sold · ${formatMoney(p.grossProfit)} profit` }))} format={formatMoney} />
            </section>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>By category</h2>
                  <p>Revenue share</p>
                </div>
              </div>
              <RankBars items={r.byCategory.map((c) => ({ label: c.name, value: c.revenue, sub: r.totals.revenue ? `${((c.revenue / r.totals.revenue) * 100).toFixed(1)}% of revenue` : undefined }))} format={formatMoney} />
              <h3 className="section-title">Payment methods</h3>
              <RankBars items={r.byPaymentMethod.map((p) => ({ label: humanize(p.method), value: p.revenue, sub: `${p.orders} orders` }))} format={formatMoney} />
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
        <StatCard label="Stock value at cost" value={formatMoney(r.totals.costValue)} icon={DollarSign} />
        <StatCard label="Stock value at retail" value={formatMoney(r.totals.retailValue)} icon={TrendingUp} tone="purple" note={`potential profit ${formatMoney(r.totals.retailValue - r.totals.costValue)}`} />
        <StatCard label="Active products" value={r.totals.products} icon={ShoppingBag} tone="blue" />
        <StatCard label="Need restocking" value={r.totals.lowStock + r.totals.outOfStock} icon={Receipt} tone="amber" note={`${r.totals.outOfStock} out of stock`} />
      </section>
      <section className="panel section-gap">
        <div className="panel-header">
          <div>
            <h2>Stock value by category</h2>
            <p>Retail value of what is on the shelves</p>
          </div>
          <button
            type="button"
            className="button button-secondary button-sm"
            onClick={() => downloadCsv(`inventory-valuation-${isoDay()}.csv`, ["Category", "Products", "Cost value", "Retail value"], r.byCategory.map((c) => [c.name, c.products, c.costValue, c.retailValue]))}
          >
            <Download size={14} /> Export
          </button>
        </div>
        <RankBars items={r.byCategory.map((c) => ({ label: c.name, value: c.retailValue, sub: `${c.products} products · cost ${formatMoney(c.costValue)}` }))} format={formatMoney} />
      </section>
    </>
  );
}

export function ReportsPage() {
  const [tab, setTab] = useState<"sales" | "inventory">("sales");
  return (
    <>
      <PageHeader eyebrow="INSIGHTS" title="Reports" description="Sales performance, profit, and stock valuation" />
      <Tabs
        tabs={[
          { value: "sales", label: "Sales & profit" },
          { value: "inventory", label: "Inventory valuation" },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="section-gap">{tab === "sales" ? <SalesReportView /> : <InventoryReportView />}</div>
    </>
  );
}
