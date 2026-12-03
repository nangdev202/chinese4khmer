import { PERMISSIONS, type Sale } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { Banknote, Clock, Globe, HandCoins, Receipt, ScanBarcode, ShoppingCart, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { PaymentStatusBadge, SaleStatusBadge } from "../../components/shared/StatusBadges";
import { Spinner, StatCard } from "../../components/ui/Common";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { myDayApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatKhr, formatTime, formatUsd } from "../../lib/format";

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** A staff member's home: their own sales today, their till shift and shortcuts to their work. */
export function MyDayPage() {
  const { user, can } = useAuth();
  const { data, isPending, error, refetch } = useQuery({ queryKey: ["dashboard", "me"], queryFn: myDayApi.get, refetchInterval: 60_000 });
  const now = new Date();
  const today = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(now).toUpperCase();

  const actions = [
    can(PERMISSIONS.SALES_CREATE) && { to: "/pos", icon: ScanBarcode, label: "New sale", note: "Open the till", tone: "green" },
    can(PERMISSIONS.ONLINE_ORDERS_MANAGE) && { to: "/online-orders", icon: Globe, label: "Online orders", note: data?.openOnlineOrders ? `${data.openOnlineOrders} waiting` : "Nothing waiting", tone: "amber" },
    can(PERMISSIONS.SALES_CREATE, PERMISSIONS.FINANCE_VIEW) && { to: "/shifts", icon: Clock, label: "My shift", note: data?.openShift ? `Open since ${formatTime(data.openShift.openedAt)}` : "No open shift", tone: "blue" },
    can(PERMISSIONS.SALES_VIEW) && { to: "/sales", icon: Receipt, label: "Receipts", note: "Find, reprint, return", tone: "purple" },
    can(PERMISSIONS.CUSTOMERS_VIEW) && { to: "/customers", icon: Users, label: "Customers", note: "Balances and payments", tone: "gray" },
  ].filter(Boolean) as { to: string; icon: typeof ScanBarcode; label: string; note: string; tone: string }[];

  const columns: Column<Sale>[] = [
    { key: "no", header: "Receipt", render: (s) => <strong>{s.saleNo}</strong> },
    { key: "time", header: "Time", render: (s) => formatTime(s.soldAt) },
    { key: "customer", header: "Customer", hideOnMobile: true, render: (s) => s.customer?.name ?? <span className="muted">Walk-in</span> },
    { key: "total", header: "Total", align: "right", render: (s) => formatKhr(s.total) },
    { key: "pay", header: "Payment", hideOnMobile: true, render: (s) => <PaymentStatusBadge status={s.paymentStatus} /> },
    { key: "status", header: "Status", render: (s) => <SaleStatusBadge status={s.status} /> },
  ];

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{today}</div>
          <h1>{greeting(now.getHours())}, {user?.fullName.split(" ")[0]}</h1>
          <p>Your sales, your till and your shortcuts for today.</p>
        </div>
        {can(PERMISSIONS.SALES_CREATE) && (
          <Link to="/pos" className="button button-primary"><ScanBarcode size={17} /> New sale</Link>
        )}
      </div>

      {isPending && <Spinner />}
      {error && (
        <div className="alert alert-error">
          <span>{errorMessage(error)}</span>
          <button type="button" onClick={() => void refetch()}>Try again</button>
        </div>
      )}
      {data && (
        <>
          <section className="metric-grid metric-grid-4" aria-label="My numbers">
            <StatCard label="My sales today" value={formatKhr(data.today.netKhr)} icon={ShoppingCart} note={`${data.today.saleCount} sale${data.today.saleCount === 1 ? "" : "s"}`} />
            <StatCard label="Cash I took today" value={formatKhr(data.today.cashKhr)} icon={Banknote} tone="blue" note="Cash payments, KHR value" />
            <StatCard label="Sold on credit today" value={formatKhr(data.today.creditKhr)} icon={HandCoins} tone="amber" note="Still owed by customers" />
            <StatCard label="My sales this month" value={formatKhr(data.month.netKhr)} icon={Receipt} tone="purple" note={`${data.month.saleCount} sales`} />
          </section>

          {data.openShift ? (
            <div className="alert alert-success section-gap">
              <span>
                Till shift <strong>{data.openShift.shiftNo}</strong> open since {formatTime(data.openShift.openedAt)} · expected in drawer {formatKhr(data.openShift.expected.khr)}
                {data.openShift.expected.usd > 0 && ` + ${formatUsd(data.openShift.expected.usd)}`}
              </span>
              <Link to="/shifts">Manage shift</Link>
            </div>
          ) : (
            can(PERMISSIONS.SALES_CREATE) && (
              <div className="alert alert-info section-gap">
                <span>You don't have a till shift open. Open one with your float before you start selling.</span>
                <Link to="/shifts">Open a shift</Link>
              </div>
            )
          )}

          {actions.length > 0 && (
            <section className="quick-actions section-gap" aria-label="Shortcuts">
              {actions.map((a) => (
                <Link key={a.to} to={a.to} className="quick-action">
                  <span className={`metric-icon tone-${a.tone}`}><a.icon size={16} /></span>
                  <span>{a.label}<small>{a.note}</small></span>
                </Link>
              ))}
            </section>
          )}

          <section className="panel section-gap">
            <div className="panel-header">
              <div>
                <h2>My recent sales</h2>
                <p>The last receipts you rang up</p>
              </div>
              {can(PERMISSIONS.SALES_VIEW) && <Link to="/sales" className="button button-secondary button-sm">All sales</Link>}
            </div>
            <DataTable columns={columns} rows={data.recentSales} rowKey={(s) => s.id} empty="No sales yet. Your receipts will show up here." />
          </section>
        </>
      )}
    </>
  );
}
