import { PERMISSIONS, type OnlineOrder, type OnlineOrderStatus, type PaymentInput } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Bike, Check, ExternalLink, PackageCheck, Phone, X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../app/AuthProvider";
import { useStoreSettings } from "../../app/SettingsProvider";
import { PaymentForm } from "../../components/shared/PaymentForm";
import { PageHeader, SearchInput, Spinner, Tabs, Toolbar } from "../../components/ui/Common";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { TextAreaField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation } from "../../hooks/useForm";
import { onlineOrdersApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDateTime, formatKhr, formatNumber, formatTime } from "../../lib/format";
import { FULFILMENT_LABEL, OrderStatusBadge, OrderTimeline, PAYMENT_LABEL } from "../shop/shopUi";
import { ONLINE_ORDER_COUNTS_KEY, useOnlineOrderCounts } from "./useOpenOrderCount";

type View = "open" | OnlineOrderStatus | "all";
const BOARD: { status: OnlineOrderStatus; label: string }[] = [
  { status: "PENDING", label: "New" },
  { status: "CONFIRMED", label: "Preparing" },
  { status: "READY", label: "Ready" },
  { status: "OUT_FOR_DELIVERY", label: "Out for delivery" },
];
const INVALIDATE = [["online-orders"], ONLINE_ORDER_COUNTS_KEY, ["dashboard"], ["sales"], ["products"], ["customers"]];

function CompleteDialog({ order, onClose, onDone }: { order: OnlineOrder | null; onClose: () => void; onDone: () => void }) {
  const complete = useAppMutation((payments: PaymentInput[]) => onlineOrdersApi.complete(order!.id, { payments }), { invalidate: INVALIDATE, success: (o) => `Order ${o.orderNo} completed · receipt ${o.sale?.saleNo ?? ""}` });
  const finish = (payments: PaymentInput[]) => complete.mutate(payments, { onSuccess: () => { onDone(); onClose(); } });
  if (!order) return null;
  return (
    <Modal open={!!order} onClose={onClose} title={`Complete ${order.orderNo}`} description={`${order.customer.name} · ${formatKhr(order.totalKhr)} · prefers ${PAYMENT_LABEL[order.paymentPreference].toLowerCase()}`} size="md">
      <p className="muted" style={{ marginBottom: 12 }}>This records the sale, takes the stock and prints like any till receipt. Take the payment now, or leave it on the customer's account.</p>
      <PaymentForm dueKhr={order.totalKhr} submitLabel="Take payment & complete" pending={complete.isPending} error={complete.error ? errorMessage(complete.error) : null} onSubmit={(p) => finish([p])} onCancel={onClose}>
        {order.paymentPreference === "ACCOUNT" && <div className="alert alert-info">The customer asked to pay on account. Use “Complete on account” below.</div>}
      </PaymentForm>
      <div className="form-actions" style={{ marginTop: 12 }}>
        <button type="button" className="button button-secondary" disabled={complete.isPending} onClick={() => finish([])}>Complete on account (unpaid)</button>
      </div>
    </Modal>
  );
}

function OrderDetail({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can } = useAuth();
  const order = useQuery({ queryKey: ["online-orders", "detail", id], queryFn: () => onlineOrdersApi.get(id!), enabled: !!id });
  const [completing, setCompleting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const status = useAppMutation((next: "CONFIRMED" | "READY" | "OUT_FOR_DELIVERY") => onlineOrdersApi.setStatus(id!, next), { invalidate: INVALIDATE, toastErrors: true, success: "Order updated" });
  const cancel = useAppMutation(() => onlineOrdersApi.cancel(id!, reason), { invalidate: INVALIDATE, toastErrors: true, success: "Order cancelled" });
  const o = order.data;
  const open = !!o && !["COMPLETED", "CANCELLED"].includes(o.status);

  const footer = o && open && (
    <>
      <button type="button" className="button button-secondary" onClick={() => setCancelling(true)}><X size={15} /> Cancel order</button>
      <div className="spacer" />
      {o.status === "PENDING" && <button type="button" className="button button-primary" disabled={status.isPending} onClick={() => status.mutate("CONFIRMED")}><Check size={15} /> Confirm & prepare</button>}
      {o.status === "CONFIRMED" && o.fulfilment === "PICKUP" && <button type="button" className="button button-primary" disabled={status.isPending} onClick={() => status.mutate("READY")}><PackageCheck size={15} /> Ready for pickup</button>}
      {o.status === "CONFIRMED" && o.fulfilment === "DELIVERY" && <button type="button" className="button button-secondary" disabled={status.isPending} onClick={() => status.mutate("READY")}><PackageCheck size={15} /> Packed</button>}
      {(o.status === "CONFIRMED" || o.status === "READY") && o.fulfilment === "DELIVERY" && <button type="button" className="button button-primary" disabled={status.isPending} onClick={() => status.mutate("OUT_FOR_DELIVERY")}><Bike size={15} /> Out for delivery</button>}
      {o.status !== "PENDING" && can(PERMISSIONS.SALES_CREATE) && <button type="button" className="button button-primary" onClick={() => setCompleting(true)}><Check size={15} /> Complete & take payment</button>}
    </>
  );

  return (
    <>
      <Modal open={!!id} onClose={onClose} title={o ? `Order ${o.orderNo}` : "Order"} description={o ? `Placed ${formatDateTime(o.placedAt)} · ${FULFILMENT_LABEL[o.fulfilment]}` : undefined} size="lg" footer={footer || undefined}>
        {order.isPending && <Spinner />}
        {order.error && <div className="alert alert-error">{errorMessage(order.error)}</div>}
        {o && (
          <div className="two-col">
            <div className="form-stack">
              <div><OrderStatusBadge status={o.status} staff /></div>
              <table className="statement-table">
                <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Total</th></tr></thead>
                <tbody>
                  {(o.items ?? []).map((i) => <tr key={i.id}><td>{i.name}</td><td className="num">{formatNumber(i.quantity)} {i.unitSymbol}</td><td className="num">{formatKhr(i.unitPrice)}</td><td className="num">{formatKhr(i.lineTotal)}</td></tr>)}
                </tbody>
                <tfoot>
                  {o.discount > 0 && <tr><td colSpan={3}>Discount</td><td className="num">−{formatKhr(o.discount)}</td></tr>}
                  {o.tax > 0 && <tr><td colSpan={3}>Tax</td><td className="num">{formatKhr(o.tax)}</td></tr>}
                  <tr><th colSpan={3}>Total</th><th className="num">{formatKhr(o.totalKhr)}</th></tr>
                </tfoot>
              </table>
              {o.sale && <div className="alert alert-success"><span>Receipt <strong>{o.sale.saleNo}</strong>{o.sale.balanceKhr > 0 ? ` · ${formatKhr(o.sale.balanceKhr)} still owed` : " · paid"}</span></div>}
              {o.notes && <div className="alert alert-info"><span><strong>Customer note:</strong> {o.notes}</span></div>}
            </div>
            <div className="form-stack">
              <dl className="detail-list">
                <div><dt>Customer</dt><dd>{o.customer.name} <span className="muted">({o.customer.code})</span></dd></div>
                <div><dt>Contact</dt><dd>{o.contactName} · <a href={`tel:${o.contactPhone}`} className="inline-icon"><Phone size={13} />{o.contactPhone}</a></dd></div>
                {o.fulfilment === "DELIVERY" && <div><dt>Deliver to</dt><dd>{o.deliveryAddress}</dd></div>}
                {o.preferredTime && <div><dt>Wanted</dt><dd>{o.preferredTime}</dd></div>}
                <div><dt>Will pay</dt><dd>{PAYMENT_LABEL[o.paymentPreference]}</dd></div>
                {o.handledBy && <div><dt>Handled by</dt><dd>{o.handledBy}</dd></div>}
              </dl>
              <OrderTimeline order={o} />
            </div>
          </div>
        )}
      </Modal>
      <Modal open={cancelling} onClose={() => setCancelling(false)} title="Cancel this order?" description="The customer sees the reason in their order history." size="sm"
        footer={<><button type="button" className="button button-secondary" onClick={() => setCancelling(false)}>Keep order</button><button type="button" className="button button-danger" disabled={!reason.trim() || cancel.isPending} onClick={() => cancel.mutate(undefined, { onSuccess: () => { setCancelling(false); setReason(""); } })}>Cancel order</button></>}>
        <TextAreaField label="Reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Out of stock, customer unreachable" required />
      </Modal>
      <CompleteDialog order={completing ? (o ?? null) : null} onClose={() => setCompleting(false)} onDone={() => void order.refetch()} />
    </>
  );
}

export function OnlineOrdersPage() {
  const settings = useStoreSettings();
  const counts = useOnlineOrderCounts();
  const [view, setView] = useState<View>("open");
  const [fulfilment, setFulfilment] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const debounced = useDebouncedValue(search.trim(), 300);
  const orders = useQuery({
    queryKey: ["online-orders", "list", { view, fulfilment, debounced, page }],
    queryFn: () => onlineOrdersApi.list({ status: view === "all" ? undefined : view, fulfilment, search: debounced, page, pageSize: 20 }),
    placeholderData: keepPreviousData,
    refetchInterval: 45_000,
  });
  const pick = (v: View) => { setView(v); setPage(1); };

  const columns: Column<OnlineOrder>[] = [
    { key: "no", header: "Order", render: (o) => <div className="cell-stack"><strong>{o.orderNo}</strong><small>{formatDateTime(o.placedAt)}</small></div> },
    { key: "customer", header: "Customer", render: (o) => <div className="cell-stack"><span>{o.contactName}</span><small>{o.contactPhone}</small></div> },
    { key: "how", header: "Fulfilment", hideOnMobile: true, render: (o) => <div className="cell-stack"><span>{o.fulfilment === "DELIVERY" ? "Delivery" : "Pickup"}</span><small>{o.preferredTime ?? ""}</small></div> },
    { key: "items", header: "Items", align: "right", hideOnMobile: true, render: (o) => o.itemCount },
    { key: "total", header: "Total", align: "right", render: (o) => formatKhr(o.totalKhr) },
    { key: "pay", header: "Pays by", hideOnMobile: true, render: (o) => PAYMENT_LABEL[o.paymentPreference] },
    { key: "status", header: "Status", render: (o) => <OrderStatusBadge status={o.status} staff /> },
  ];

  return (
    <>
      <PageHeader
        eyebrow="ONLINE SHOP"
        title="Online orders"
        description={settings.onlineShopEnabled ? "Orders customers placed on the online shop. Confirm, prepare, then complete to record the sale." : "The online shop is switched off (Settings → Online shop). Existing orders still show here."}
        actions={<a className="button button-secondary" href="/shop" target="_blank" rel="noreferrer"><ExternalLink size={15} /> Open the shop</a>}
      />
      <section className="order-board" aria-label="Orders by stage">
        {BOARD.map((b) => (
          <button key={b.status} type="button" className={view === b.status ? "active" : ""} onClick={() => pick(view === b.status ? "open" : b.status)}>
            <strong>{counts.data?.[b.status] ?? "—"}</strong>
            <span>{b.label}</span>
          </button>
        ))}
      </section>
      <div className="section-gap">
        <Tabs tabs={[{ value: "open", label: "Open" }, { value: "COMPLETED", label: "Completed" }, { value: "CANCELLED", label: "Cancelled" }, { value: "all", label: "All" }]} value={(["open", "COMPLETED", "CANCELLED", "all"] as View[]).includes(view) ? view : "open"} onChange={pick} />
      </div>
      <section className="panel section-gap">
        <Toolbar>
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Order no., name or phone" />
          <select className="select-input" value={fulfilment} onChange={(e) => { setFulfilment(e.target.value); setPage(1); }} aria-label="Fulfilment">
            <option value="">Pickup & delivery</option>
            <option value="PICKUP">Pickup</option>
            <option value="DELIVERY">Delivery</option>
          </select>
          {counts.dataUpdatedAt > 0 && <span className="muted">Updated {formatTime(new Date(counts.dataUpdatedAt))}</span>}
        </Toolbar>
        <DataTable columns={columns} rows={orders.data?.data} rowKey={(o) => o.id} loading={orders.isPending} error={orders.error ? errorMessage(orders.error) : null} onRetry={() => void orders.refetch()} empty={view === "open" ? "No open orders. New ones appear here automatically." : "No orders."} onRowClick={(o) => setOpenId(o.id)} />
        <Pagination meta={orders.data?.meta} onPage={setPage} />
      </section>
      <OrderDetail id={openId} onClose={() => setOpenId(null)} />
    </>
  );
}
