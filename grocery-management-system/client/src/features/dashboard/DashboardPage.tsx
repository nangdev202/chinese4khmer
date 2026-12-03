import { PERMISSIONS } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CalendarClock, DollarSign, HandCoins, Plus, Receipt, ShoppingCart, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { ExpiryBadge, PaymentStatusBadge, SaleStatusBadge, StockBadge } from "../../components/shared/StatusBadges";
import { BarChart, RankBars } from "../../components/ui/Charts";
import { Spinner, StatCard } from "../../components/ui/Common";
import { reportsApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDay, formatKhr, formatQuantity, formatTime, formatUsd, initials } from "../../lib/format";

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const compact = (v: number) => (Math.abs(v) >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : v.toFixed(0));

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
            {greeting(now.getHours())}, {user?.fullName.split(" ")[0]}
          </h1>
          <p>
            Here&apos;s what&apos;s happening at your store today.
            {data && ` USD rate: ${formatKhr(data.usdRate)} / $1.`}
          </p>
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
            <StatCard label="Sales today" value={formatKhr(data.today.revenue)} icon={DollarSign} change={data.today.changeVsYesterday} note={`${data.today.saleCount} sales · ≈ ${formatUsd(data.today.revenue / data.usdRate)}`} />
            <StatCard label="Profit today" value={formatKhr(data.today.profit)} icon={TrendingUp} tone="purple" note={data.today.revenue ? `${((data.today.profit / data.today.revenue) * 100).toFixed(1)}% margin` : "no sales yet"} />
            <StatCard label="This month" value={formatKhr(data.month.revenue)} icon={ShoppingCart} tone="amber" change={data.month.changeVsLastMonth} note={`profit ${formatKhr(data.month.profit)} · expenses ${formatKhr(data.month.expenses)}`} />
            <StatCard label="Customers owe" value={formatKhr(data.receivablesKhr)} icon={HandCoins} tone={data.receivablesKhr > 0 ? "red" : "blue"} note={`you owe suppliers ${formatKhr(data.payablesKhr)}`} />
          </section>

          <section className="dashboard-grid">
            <article className="panel sales-panel">
              <div className="panel-header">
                <div>
                  <h2>Sales, last 14 days</h2>
                  <p>Net revenue; inner bar is gross profit</p>
                </div>
                {can(PERMISSIONS.REPORTS_VIEW) && (
                  <Link to="/reports" className="text-link">
                    Reports <ArrowUpRight size={14} />
                  </Link>
                )}
              </div>
              <div className="chart-summary">
                <strong>{formatKhr(data.trend.reduce((total, d) => total + d.revenue, 0))}</strong>
                <small>profit {formatKhr(data.trend.reduce((total, d) => total + d.profit, 0))}</small>
              </div>
              <BarChart data={data.trend.map((d) => ({ label: formatDay(d.date), value: d.revenue, secondary: d.profit }))} format={compact} primaryLabel="Revenue" secondaryLabel="Profit" />
              {data.topProducts.length > 0 && (
                <>
                  <h3 className="section-title">Best sellers this month</h3>
                  <RankBars items={data.topProducts.map((p) => ({ label: p.name, value: p.revenue, sub: `${formatQuantity(p.quantity, p.unitSymbol)} sold` }))} format={formatKhr} />
                </>
              )}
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
              {data.lowStock.length === 0 && <p className="muted-block">Everything is well stocked. 🎉</p>}
              {data.lowStock.map((item) => (
                <div className="stock-alert" key={item.id}>
                  <div className="product-thumb">{initials(item.name)}</div>
                  <div className="stock-copy">
                    <strong>{item.name}</strong>
                    <small>
                      {item.category?.name ?? "Uncategorized"} · {item.sku}
                    </small>
                  </div>
                  <div className="stock-level">
                    <strong>{formatQuantity(item.stockOnHand, item.baseUnit.symbol)}</strong>
                    <StockBadge status={item.stockStatus} />
                  </div>
                </div>
              ))}
              {data.expiringSoon.length > 0 && (
                <>
                  <div className="panel-header">
                    <div>
                      <h2>
                        <CalendarClock size={16} /> Expiring soon
                      </h2>
                    </div>
                    <Link to="/inventory?tab=batches" className="text-link">
                      Batches <ArrowUpRight size={14} />
                    </Link>
                  </div>
                  {data.expiringSoon.map((batch) => (
                    <div className="stock-alert" key={batch.id}>
                      <div className="product-thumb">{initials(batch.product.name)}</div>
                      <div className="stock-copy">
                        <strong>{batch.product.name}</strong>
                        <small>{formatQuantity(batch.quantityRemaining, batch.product.unitSymbol)} left</small>
                      </div>
                      <div className="stock-level">
                        <ExpiryBadge days={batch.daysToExpiry} />
                      </div>
                    </div>
                  ))}
                </>
              )}
              {can(PERMISSIONS.PURCHASES_CREATE) && (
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
              {can(PERMISSIONS.SALES_VIEW) && (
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
                      <th className="hide-mobile">PAYMENT</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentSales.map((sale) => (
                      <tr key={sale.id}>
                        <td className="order-id">{sale.saleNo}</td>
                        <td>{sale.customer?.name ?? <span className="muted">Walk-in</span>}</td>
                        <td className="hide-mobile">{sale.cashier}</td>
                        <td className="hide-mobile">{formatTime(sale.soldAt)}</td>
                        <td className="amount-cell align-right">{formatKhr(sale.total)}</td>
                        <td className="hide-mobile">
                          <PaymentStatusBadge status={sale.paymentStatus} />
                        </td>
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
