import { PERMISSIONS } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Boxes, DollarSign, Plus, Receipt, ShoppingCart, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { SaleStatusBadge, StockBadge } from "../../components/shared/StatusBadges";
import { BarChart } from "../../components/ui/Charts";
import { Spinner, StatCard } from "../../components/ui/Common";
import { reportsApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDay, formatMoney, formatQuantity, formatTime, initials, percentChange } from "../../lib/format";

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const compactMoney = (value: number) => (value >= 1000 ? `${formatMoney(value / 1000).replace(/\.00(?=\D*$)/, "")}k` : formatMoney(value));

export function DashboardPage() {
  const { user, can } = useAuth();
  const { data, isPending, error, refetch } = useQuery({ queryKey: ["dashboard"], queryFn: reportsApi.dashboard, refetchInterval: 60_000 });
  const now = new Date();
  const today = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(now).toUpperCase();

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{today}</div>
          <h1>
            {greeting(now.getHours())}, {user?.firstName}
          </h1>
          <p>Here&apos;s what&apos;s happening at your store today.</p>
        </div>
        {can(PERMISSIONS.SALES_CREATE) && (
          <Link to="/pos" className="button button-primary">
            <Plus size={17} /> New sale
          </Link>
        )}
      </div>

      {isPending && <Spinner />}
      {error && (
        <div className="alert alert-error">
          <span>{errorMessage(error)}</span>
          <button type="button" onClick={() => void refetch()}>
            Try again
          </button>
        </div>
      )}

      {data && (
        <>
          <section className="metric-grid metric-grid-4" aria-label="Store metrics">
            <StatCard label="Revenue today" value={formatMoney(data.today.revenue)} icon={DollarSign} change={percentChange(data.today.revenue, data.yesterday.revenue)} note="vs. yesterday" />
            <StatCard label="Orders today" value={data.today.orders} icon={ShoppingCart} tone="amber" change={percentChange(data.today.orders, data.yesterday.orders)} note={`avg ${formatMoney(data.today.averageOrder)}`} />
            <StatCard
              label="Revenue this month"
              value={formatMoney(data.month.revenue)}
              icon={TrendingUp}
              tone="purple"
              change={percentChange(data.month.revenue, data.lastMonth.revenue)}
              note={`gross profit ${formatMoney(data.month.grossProfit)}`}
            />
            <StatCard
              label="Stock alerts"
              value={data.stock.lowStock + data.stock.outOfStock}
              icon={Boxes}
              tone={data.stock.outOfStock ? "red" : "blue"}
              note={`${data.stock.outOfStock} out · ${data.stock.lowStock} low · ${data.stock.products} products`}
            />
          </section>

          <section className="dashboard-grid">
            <article className="panel sales-panel">
              <div className="panel-header">
                <div>
                  <h2>Sales, last 14 days</h2>
                  <p>Revenue excluding tax, completed sales</p>
                </div>
                {can(PERMISSIONS.REPORTS_VIEW) && (
                  <Link to="/reports" className="text-link">
                    Reports <ArrowUpRight size={14} />
                  </Link>
                )}
              </div>
              <div className="chart-summary">
                <strong>{formatMoney(data.salesByDay.reduce((s, d) => s + d.revenue, 0))}</strong>
                <small>{data.salesByDay.reduce((s, d) => s + d.orders, 0)} orders</small>
              </div>
              <BarChart data={data.salesByDay.map((d) => ({ label: formatDay(d.date), value: d.revenue }))} format={compactMoney} primaryLabel="Revenue" />
            </article>

            <article className="panel stock-panel">
              <div className="panel-header">
                <div>
                  <h2>Stock alerts</h2>
                  <p>At or below reorder level</p>
                </div>
                <Link to="/inventory?stock=low_stock" className="text-link">
                  View all <ArrowUpRight size={14} />
                </Link>
              </div>
              {data.lowStockProducts.length === 0 && <p className="muted-block">Everything is well stocked. 🎉</p>}
              {data.lowStockProducts.map((item) => (
                <div className="stock-alert" key={item.id}>
                  <div className="product-thumb">{initials(item.name)}</div>
                  <div className="stock-copy">
                    <strong>{item.name}</strong>
                    <small>
                      {item.category} · {item.sku}
                    </small>
                  </div>
                  <div className="stock-level">
                    <strong>{formatQuantity(item.stockQuantity, item.unit)}</strong>
                    <StockBadge status={item.stockStatus} />
                  </div>
                </div>
              ))}
              {can(PERMISSIONS.PURCHASES_WRITE) && (
                <Link to="/purchases/new" className="restock-button">
                  <Plus size={15} /> Create purchase order
                </Link>
              )}
            </article>
          </section>

          <section className="panel orders-panel">
            <div className="panel-header orders-header">
              <div>
                <h2>Recent sales</h2>
                <p>Latest transactions</p>
              </div>
              {can(PERMISSIONS.SALES_READ) && (
                <Link to="/sales" className="text-link">
                  All sales <ArrowUpRight size={14} />
                </Link>
              )}
            </div>
            {data.recentSales.length === 0 ? (
              <p className="muted-block">
                <Receipt size={16} /> No sales yet. Ring one up from the point of sale.
              </p>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>RECEIPT</th>
                      <th>CUSTOMER</th>
                      <th className="hide-mobile">CASHIER</th>
                      <th className="hide-mobile">TIME</th>
                      <th className="align-right">TOTAL</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentSales.map((sale) => (
                      <tr key={sale.id}>
                        <td className="order-id">{sale.reference}</td>
                        <td>{sale.customer?.name ?? <span className="muted">Walk-in</span>}</td>
                        <td className="hide-mobile">{sale.cashier?.name ?? "—"}</td>
                        <td className="hide-mobile">{formatTime(sale.soldAt)}</td>
                        <td className="amount-cell align-right">{formatMoney(sale.total)}</td>
                        <td>
                          <SaleStatusBadge status={sale.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
