import { ArrowDownRight, ArrowUpRight, ChevronDown, CreditCard, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { APP_NAME } from "@grocery/shared";
import { metrics, recentOrders, salesChart, stockAlerts } from "./dashboard.demo-data";

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function MetricCards() {
  return (
    <section className="metric-grid" aria-label="Store metrics">
      {metrics.map((metric, index) => (
        <article className="metric-card" key={metric.label}>
          <div className="metric-topline"><span>{metric.label}</span><span className={`metric-icon metric-icon-${index}`}><CreditCard size={16} /></span></div>
          <div className="metric-amount">{metric.amount}</div>
          <div className="metric-foot">
            <span className={`change-pill ${metric.positive ? "positive" : "negative"}`}>
              {metric.positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{metric.change}
            </span>
            <span className="metric-note">{metric.note}</span>
          </div>
          <div className={`metric-sparkline sparkline-${index}`} aria-hidden="true">
            <svg viewBox="0 0 170 40" preserveAspectRatio="none"><path d={metric.sparkline} /></svg>
          </div>
        </article>
      ))}
    </section>
  );
}

function SalesOverview() {
  return (
    <article className="panel sales-panel">
      <div className="panel-header">
        <div><h2>Sales overview</h2><p>Revenue performance over time</p></div>
        <button type="button" className="select-button">Weekly <ChevronDown size={14} /></button>
      </div>
      <div className="chart-summary"><strong>$8,249.00</strong><span className="change-pill positive"><ArrowUpRight size={13} /> 8.4%</span><small>vs. previous period</small></div>
      <div className="chart">
        <div className="chart-y-labels"><span>$3k</span><span>$2k</span><span>$1k</span><span>$0</span></div>
        <div className="chart-area">
          <div className="chart-grid-lines"><i /><i /><i /><i /></div>
          <svg className="chart-svg" viewBox="0 0 600 190" preserveAspectRatio="none" role="img" aria-label="Sales increase through the week">
            <defs><linearGradient id="salesFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#4c956c" stopOpacity=".19" /><stop offset="100%" stopColor="#4c956c" stopOpacity="0" /></linearGradient></defs>
            <path className="chart-fill" d={`${salesChart.line} L600 190 L0 190 Z`} />
            <path className="chart-line" d={salesChart.line} />
            <circle cx="600" cy="22" r="5" className="chart-point" />
          </svg>
          <div className="chart-x-labels">{salesChart.days.map((day) => <span key={day}>{day}</span>)}</div>
        </div>
      </div>
    </article>
  );
}

function StockAlerts() {
  return (
    <article className="panel stock-panel">
      <div className="panel-header"><div><h2>Stock alerts</h2><p>Items that need your attention</p></div><Link to="/inventory" className="text-link">View all <ArrowUpRight size={14} /></Link></div>
      {stockAlerts.map((item) => (
        <div className="stock-alert" key={item.sku}>
          <div className={`product-thumb thumb-${item.thumb}`}>{item.emoji}</div>
          <div className="stock-copy"><strong>{item.name}</strong><small>{item.category} · SKU {item.sku}</small></div>
          <div className="stock-level">
            <strong>{item.left} left</strong>
            <span className={`level-${item.level}`}>{item.level === "out" ? "Almost out" : "Low stock"}</span>
          </div>
        </div>
      ))}
      <Link to="/purchases" className="restock-button"><Plus size={15} /> Create purchase order</Link>
    </article>
  );
}

function RecentOrders() {
  return (
    <section className="panel orders-panel">
      <div className="panel-header orders-header">
        <div><h2>Recent orders</h2><p>Your latest store transactions</p></div>
        <Link to="/sales" className="text-link">See all orders <ArrowUpRight size={14} /></Link>
      </div>
      <div className="table-scroll">
        <table>
          <thead><tr><th>ORDER</th><th>CUSTOMER</th><th>ITEMS</th><th>AMOUNT</th><th>STATUS</th><th aria-label="Actions" /></tr></thead>
          <tbody>
            {recentOrders.map((order) => (
              <tr key={order.id}>
                <td className="order-id">{order.id}</td>
                <td><div className="customer-cell"><span className={`customer-avatar avatar-${order.color}`}>{order.initials}</span><span>{order.customer}</span></div></td>
                <td className="items-cell">{order.item}</td>
                <td className="amount-cell">{order.amount}</td>
                <td><span className={`status-pill status-${order.status.toLowerCase()}`}><i />{order.status}</span></td>
                <td><button type="button" className="row-menu" aria-label={`More options for ${order.id}`}>···</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function DashboardPage() {
  const now = new Date();
  const today = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(now).toUpperCase();

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{today} · DEMO DATA</div>
          <h1>{greeting(now.getHours())}, Jamie <span className="wave">✳</span></h1>
          <p>Here&apos;s what&apos;s happening at your store today.</p>
        </div>
        <Link to="/sales" className="button button-primary"><Plus size={17} /> New sale</Link>
      </div>

      <MetricCards />
      <section className="dashboard-grid">
        <SalesOverview />
        <StockAlerts />
      </section>
      <RecentOrders />

      <footer className="page-footer"><span>{APP_NAME} <span className="footer-dot">·</span> Store overview</span><span>Need a hand? <button type="button">Talk to support</button></span></footer>
    </>
  );
}
