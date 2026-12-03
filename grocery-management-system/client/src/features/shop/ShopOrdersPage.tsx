import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, ClipboardList, PartyPopper, Phone } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { EmptyState, Spinner, Tabs } from "../../components/ui/Common";
import { Pagination } from "../../components/ui/DataTable";
import { useConfirm } from "../../components/ui/Confirm";
import { useToast } from "../../components/ui/Toast";
import { errorMessage } from "../../lib/api-client";
import { formatDateTime, formatKhr, formatNumber } from "../../lib/format";
import { CartSummary } from "./ShopCartPage";
import { shopApi } from "./shopApi";
import { useShopAuth } from "./ShopProviders";
import { FULFILMENT_LABEL, OrderStatusBadge, OrderTimeline, PAYMENT_LABEL } from "./shopUi";

export function ShopOrdersPage() {
  const [status, setStatus] = useState<"open" | "done">("open");
  const [page, setPage] = useState(1);
  const orders = useQuery({
    queryKey: ["shop", "orders", status, page],
    queryFn: () => shopApi.orders({ status, page, pageSize: 10 }),
    refetchInterval: status === "open" ? 30_000 : false,
  });
  return (
    <div className="shop-page">
      <div className="shop-page-head"><h1>My orders</h1></div>
      <Tabs tabs={[{ value: "open", label: "In progress" }, { value: "done", label: "Past orders" }]} value={status} onChange={(s) => { setStatus(s); setPage(1); }} />
      {orders.isPending ? (
        <Spinner />
      ) : orders.error ? (
        <div className="alert alert-error">{errorMessage(orders.error)}</div>
      ) : orders.data.data.length === 0 ? (
        <EmptyState icon={ClipboardList} title={status === "open" ? "No orders in progress" : "No past orders yet"} action={<Link to="/shop" className="button button-primary">Go shopping</Link>} />
      ) : (
        <>
          <ul className="order-list">
            {orders.data.data.map((o) => (
              <li key={o.id}>
                <Link to={`/shop/orders/${o.id}`} className="order-row panel">
                  <div>
                    <strong>{o.orderNo}</strong>
                    <small>{formatDateTime(o.placedAt)} · {o.itemCount} item{o.itemCount === 1 ? "" : "s"} · {FULFILMENT_LABEL[o.fulfilment]}</small>
                  </div>
                  <OrderStatusBadge status={o.status} />
                  <strong className="order-row-total">{formatKhr(o.totalKhr)}</strong>
                  <ChevronRight size={16} className="muted" />
                </Link>
              </li>
            ))}
          </ul>
          <Pagination meta={orders.data.meta} onPage={setPage} />
        </>
      )}
    </div>
  );
}

export function ShopOrderPage() {
  const { id = "" } = useParams();
  const location = useLocation();
  const justPlaced = (location.state as { placed?: boolean } | null)?.placed;
  const { info } = useShopAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [cancelling, setCancelling] = useState(false);
  const order = useQuery({
    queryKey: ["shop", "order", id],
    queryFn: () => shopApi.order(id),
    refetchInterval: (q) => (q.state.data && ["COMPLETED", "CANCELLED"].includes(q.state.data.status) ? false : 20_000),
  });

  if (order.isPending) return <Spinner />;
  if (order.error) return <div className="shop-page"><div className="alert alert-error">{errorMessage(order.error)}</div></div>;
  const o = order.data;

  async function cancel() {
    const ok = await confirm({ title: "Cancel this order?", message: "The items go back on the shelf for other shoppers.", confirmLabel: "Cancel order", danger: true });
    if (!ok) return;
    setCancelling(true);
    try {
      await shopApi.cancelOrder(o.id);
      await queryClient.invalidateQueries({ queryKey: ["shop"] });
      toast.success("Order cancelled");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="shop-page">
      {justPlaced && o.status === "PENDING" && (
        <div className="alert alert-success order-placed"><PartyPopper size={18} /> Thank you! Your order {o.orderNo} is in. We'll confirm it shortly.</div>
      )}
      <div className="shop-page-head">
        <div>
          <h1>Order {o.orderNo}</h1>
          <p className="muted">Placed {formatDateTime(o.placedAt)}</p>
        </div>
        <OrderStatusBadge status={o.status} />
      </div>
      <div className="shop-two-col">
        <section className="panel">
          <h2 className="section-title">Items</h2>
          <table className="statement-table order-items">
            <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Total</th></tr></thead>
            <tbody>
              {(o.items ?? []).map((item) => (
                <tr key={item.id}><td>{item.name}</td><td className="num">{formatNumber(item.quantity)} {item.unitSymbol}</td><td className="num">{formatKhr(item.unitPrice)}</td><td className="num">{formatKhr(item.lineTotal)}</td></tr>
              ))}
            </tbody>
          </table>
          <CartSummary subtotal={o.subtotal} discount={o.discount} tax={o.tax} total={o.totalKhr} usdRate={info?.usdRate ?? 0} />
          {o.sale && (
            <p className="muted small-print">
              Receipt {o.sale.saleNo}{o.sale.balanceKhr > 0 ? ` · ${formatKhr(o.sale.balanceKhr)} on your account` : " · paid"}. See <Link to="/shop/account">My account</Link> for receipts.
            </p>
          )}
        </section>
        <aside className="panel cart-side">
          <h2>Progress</h2>
          <OrderTimeline order={o} />
          <dl className="detail-list">
            <div><dt>{o.fulfilment === "DELIVERY" ? "Deliver to" : "Pickup"}</dt><dd>{o.fulfilment === "DELIVERY" ? o.deliveryAddress : info?.address || "At the store"}</dd></div>
            {o.preferredTime && <div><dt>Preferred time</dt><dd>{o.preferredTime}</dd></div>}
            <div><dt>Contact</dt><dd>{o.contactName} · {o.contactPhone}</dd></div>
            <div><dt>Payment</dt><dd>{PAYMENT_LABEL[o.paymentPreference]}</dd></div>
            {o.notes && <div><dt>Notes</dt><dd>{o.notes}</dd></div>}
          </dl>
          {o.status === "PENDING" ? (
            <button type="button" className="button button-secondary button-block" onClick={() => void cancel()} disabled={cancelling}>{cancelling ? "Cancelling…" : "Cancel order"}</button>
          ) : (
            !["COMPLETED", "CANCELLED"].includes(o.status) && info?.phone && (
              <a className="button button-secondary button-block" href={`tel:${info.phone}`}><Phone size={15} /> Call the store to change it</a>
            )
          )}
        </aside>
      </div>
    </div>
  );
}
