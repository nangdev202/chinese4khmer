import { PAYMENT_STATUSES, PERMISSIONS, RESTOCK_CONDITIONS, SALE_STATUSES, type RestockCondition, type Sale } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Ban, Download, HandCoins, Printer, RotateCcw } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useAuth } from "../../app/AuthProvider";
import { PaymentForm } from "../../components/shared/PaymentForm";
import { PaymentStatusBadge, SaleStatusBadge } from "../../components/shared/StatusBadges";
import { DateRangeFilter, PageHeader, SearchInput, Spinner, Tabs, Toolbar } from "../../components/ui/Common";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { FormError, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation } from "../../hooks/useForm";
import { salesApi } from "../../lib/api";
import { errorMessage, fetchAllPages } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { daysAgo, formatDateTime, formatKhr, formatMoney, formatQuantity, humanize, isoDay } from "../../lib/format";
import { Receipt, printElement } from "./Receipt";

const INVALIDATE = [["sales"], ["products"], ["inventory"], ["dashboard"], ["finance"], ["customers"]];
type Mode = "view" | "pay" | "return" | "void";

function ReturnForm({ sale, onDone, onCancel }: { sale: Sale; onDone: () => void; onCancel: () => void }) {
  const items = (sale.items ?? []).filter((i) => i.quantity - i.quantityReturned > 0);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [conditions, setConditions] = useState<Record<string, RestockCondition>>({});
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mutation = useAppMutation(() => salesApi.returnItems(sale.id, {
    reason: reason || null,
    items: items.filter((i) => Number(quantities[i.id]) > 0).map((i) => ({ saleItemId: i.id, quantity: Number(quantities[i.id]), condition: conditions[i.id] ?? "SELLABLE" })),
  }), { invalidate: INVALIDATE, success: "Return recorded" });

  const refund = items.reduce((s, i) => s + (Number(quantities[i.id]) || 0) * (i.lineTotal / i.quantity), 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await mutation.mutateAsync(undefined);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form className="form-stack" onSubmit={submit}>
      <p className="muted">Sellable items go back into the batches they came from. Damaged or expired items are written off.</p>
      <FormError message={error} />
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>ITEM</th>
              <th className="align-right">RETURNABLE</th>
              <th>QTY</th>
              <th>CONDITION</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  <div className="cell-stack">
                    <strong>{item.name}</strong>
                    <small>{formatKhr(item.lineTotal / item.quantity)} / {item.unitSymbol}</small>
                  </div>
                </td>
                <td className="align-right">{formatQuantity(item.quantity - item.quantityReturned, item.unitSymbol)}</td>
                <td>
                  <input type="number" min={0} max={item.quantity - item.quantityReturned} step="any" className="input-sm" value={quantities[item.id] ?? ""} onChange={(e) => setQuantities((q) => ({ ...q, [item.id]: e.target.value }))} aria-label={`Return quantity for ${item.name}`} />
                </td>
                <td>
                  <select value={conditions[item.id] ?? "SELLABLE"} onChange={(e) => setConditions((c) => ({ ...c, [item.id]: e.target.value as RestockCondition }))} aria-label="Condition">
                    {RESTOCK_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {humanize(c)}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TextField label="Reason" optional value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Damaged packaging" />
      <p>
        Refund about <strong>{formatKhr(refund)}</strong>. Anything still owed on the sale is reduced first; the rest is paid back in cash.
      </p>
      <div className="form-actions">
        <button type="button" className="button button-secondary" onClick={onCancel}>
          Back
        </button>
        <button type="submit" className="button button-danger" disabled={mutation.isPending || refund <= 0}>
          {mutation.isPending ? "Saving…" : "Record return"}
        </button>
      </div>
    </form>
  );
}

function SaleDetailModal({ saleId, onClose }: { saleId: string | null; onClose: () => void }) {
  const { can } = useAuth();
  const receiptRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("view");
  const [tab, setTab] = useState<"receipt" | "history">("receipt");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const sale = useQuery({ queryKey: ["sales", "detail", saleId], queryFn: () => salesApi.get(saleId!), enabled: !!saleId });
  const pay = useAppMutation((input: Parameters<typeof salesApi.pay>[1]) => salesApi.pay(saleId!, input), { invalidate: INVALIDATE, success: "Payment recorded" });
  const voidSale = useAppMutation(() => salesApi.void(saleId!, reason), { invalidate: INVALIDATE, success: "Sale voided; stock and money reversed" });

  const back = () => {
    setMode("view");
    setError(null);
    setReason("");
  };
  const close = () => {
    back();
    setTab("receipt");
    onClose();
  };

  const data = sale.data;
  const open = data && data.status !== "VOIDED" && data.status !== "RETURNED";
  return (
    <Modal
      open={!!saleId}
      onClose={close}
      title={data ? `Sale ${data.saleNo}` : "Sale"}
      description={data ? `${formatDateTime(data.soldAt)} · ${data.cashier}` : undefined}
      size="md"
      footer={
        data &&
        mode === "view" && (
          <>
            {open && data.balanceKhr > 0 && can(PERMISSIONS.CUSTOMERS_COLLECT) && (
              <button type="button" className="button button-secondary" onClick={() => setMode("pay")}>
                <HandCoins size={15} /> Take payment
              </button>
            )}
            {open && can(PERMISSIONS.SALES_RETURN) && (
              <button type="button" className="button button-secondary" onClick={() => setMode("return")}>
                <RotateCcw size={15} /> Return items
              </button>
            )}
            {data.status === "COMPLETED" && can(PERMISSIONS.SALES_VOID) && (
              <button type="button" className="button button-secondary danger-text" onClick={() => setMode("void")}>
                <Ban size={15} /> Void
              </button>
            )}
            <button type="button" className="button button-primary" onClick={() => printElement(receiptRef.current)}>
              <Printer size={15} /> Print
            </button>
          </>
        )
      }
    >
      {sale.isPending && <Spinner />}
      {data && mode === "view" && (
        <>
          <div className="detail-summary">
            <SaleStatusBadge status={data.status} />
            <PaymentStatusBadge status={data.paymentStatus} />
            {data.saleType === "WHOLESALE" && <span className="muted">Wholesale</span>}
            {data.balanceKhr > 0 && <strong className="text-negative">Owes {formatKhr(data.balanceKhr)}</strong>}
          </div>
          <Tabs tabs={[{ value: "receipt", label: "Receipt" }, { value: "history", label: `Payments & returns (${(data.payments?.length ?? 0) + (data.returns?.length ?? 0)})` }]} value={tab} onChange={setTab} />
          {tab === "receipt" && <Receipt ref={receiptRef} sale={data} />}
          {tab === "history" && (
            <div className="form-stack">
              <h3 className="section-title">Payments</h3>
              {data.payments?.length ? (
                <ul className="plain-list">
                  {data.payments.map((p) => (
                    <li key={p.id}>
                      <span>
                        {formatDateTime(p.paidAt)} · {p.method} · {p.by}
                        {p.referenceNo && ` · ${p.referenceNo}`}
                      </span>
                      <strong>
                        {formatMoney(p.amount, p.currencyCode)}
                        {p.currencyCode !== "KHR" && <small className="muted"> = {formatKhr(p.amountKhr)}</small>}
                      </strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No payments (credit sale).</p>
              )}
              <h3 className="section-title">Returns</h3>
              {data.returns?.length ? (
                <ul className="plain-list">
                  {data.returns.map((r) => (
                    <li key={r.id}>
                      <span>
                        {r.returnNo} · {formatDateTime(r.returnedAt)} · {r.items.map((i) => `${formatQuantity(i.quantityBase)} × ${i.name} (${humanize(i.condition)})`).join(", ")}
                        {r.reason && ` · ${r.reason}`}
                      </span>
                      <strong>−{formatKhr(r.refundAmountKhr)}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No returns.</p>
              )}
            </div>
          )}
        </>
      )}
      {data && mode === "pay" && (
        <PaymentForm
          dueKhr={data.balanceKhr}
          submitLabel="Record payment"
          pending={pay.isPending}
          error={error}
          onCancel={back}
          onSubmit={(input) =>
            pay.mutateAsync(input).then(back, (err: unknown) => setError(errorMessage(err)))
          }
        >
          <p>
            Balance owed: <strong>{formatKhr(data.balanceKhr)}</strong>
          </p>
        </PaymentForm>
      )}
      {data && mode === "return" && <ReturnForm sale={data} onDone={back} onCancel={back} />}
      {data && mode === "void" && (
        <form
          className="form-stack"
          onSubmit={(event) => {
            event.preventDefault();
            voidSale.mutateAsync(undefined).then(back, (err: unknown) => setError(errorMessage(err)));
          }}
        >
          <p>
            Voiding puts every item back in stock and reverses all {data.payments?.length ?? 0} payment(s) of <strong>{formatKhr(data.paidKhr)}</strong>. Use this for sales rung up by mistake; use a return when goods come back.
          </p>
          <FormError message={error} />
          <TextField label="Reason" required minLength={3} maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Rung up twice" autoFocus />
          <div className="form-actions">
            <button type="button" className="button button-secondary" onClick={back}>
              Back
            </button>
            <button type="submit" className="button button-danger" disabled={voidSale.isPending}>
              {voidSale.isPending ? "Voiding…" : "Void sale"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function SalesPage() {
  const { can } = useAuth();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [mine, setMine] = useState(false);
  const [range, setRange] = useState({ from: daysAgo(6), to: isoDay() });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const params = { search: debouncedSearch, status, paymentStatus, cashier: mine ? "me" : "all", ...range, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["sales", params], queryFn: () => salesApi.list(params), placeholderData: keepPreviousData });

  const columns: Column<Sale>[] = [
    { key: "ref", header: "RECEIPT", render: (s) => <span className="order-id">{s.saleNo}</span> },
    { key: "date", header: "DATE", render: (s) => formatDateTime(s.soldAt) },
    { key: "customer", header: "CUSTOMER", render: (s) => s.customer?.name ?? <span className="muted">Walk-in</span>, hideOnMobile: true },
    { key: "cashier", header: "CASHIER", render: (s) => s.cashier, hideOnMobile: true },
    { key: "items", header: "ITEMS", align: "right", render: (s) => s.itemCount, hideOnMobile: true },
    { key: "total", header: "TOTAL", align: "right", render: (s) => <strong>{formatKhr(s.total)}</strong> },
    { key: "balance", header: "OWED", align: "right", render: (s) => (s.balanceKhr > 0 ? <span className="text-negative">{formatKhr(s.balanceKhr)}</span> : <span className="muted">—</span>), hideOnMobile: true },
    { key: "payment", header: "PAYMENT", render: (s) => <PaymentStatusBadge status={s.paymentStatus} />, hideOnMobile: true },
    { key: "status", header: "STATUS", render: (s) => <SaleStatusBadge status={s.status} /> },
  ];

  const exportCsv = async () =>
    downloadCsv(
      `sales-${range.from}-to-${range.to}.csv`,
      ["Receipt", "Date", "Customer", "Cashier", "Type", "Items", "Subtotal KHR", "Discount KHR", "Tax KHR", "Total KHR", "Paid KHR", "Refunded KHR", "Owed KHR", "Payment", "Status"],
      (await fetchAllPages(salesApi.list, { ...params })).map((s) => [s.saleNo, s.soldAt, s.customer?.name ?? "", s.cashier, s.saleType, s.itemCount, s.subtotal, s.discount, s.tax, s.total, s.paidKhr, s.refundedKhr, s.balanceKhr, s.paymentStatus, s.status]),
    );

  return (
    <>
      <PageHeader
        eyebrow="TRANSACTIONS"
        title="Sales"
        description={list.data ? `${list.data.meta.total} sales in this period` : "Every sale rung up at the till"}
        actions={
          <button type="button" className="button button-secondary" onClick={() => void exportCsv()} disabled={!list.data?.data.length}>
            <Download size={15} /> Export
          </button>
        }
      />
      <section className="panel list-panel">
        <Toolbar>
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Receipt number or customer" />
          <select className="select-input" value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} aria-label="Status">
            <option value="">All statuses</option>
            {SALE_STATUSES.filter((s) => s !== "DRAFT").map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </select>
          <select className="select-input" value={paymentStatus} onChange={(e) => (setPaymentStatus(e.target.value), setPage(1))} aria-label="Payment status">
            <option value="">Any payment</option>
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </select>
          {can(PERMISSIONS.SALES_CREATE) && (
            <label className="checkbox-inline">
              <input type="checkbox" checked={mine} onChange={(e) => (setMine(e.target.checked), setPage(1))} /> My sales
            </label>
          )}
          <DateRangeFilter {...range} onChange={(r) => (setRange(r), setPage(1))} />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={list.data?.data}
          rowKey={(s) => s.id}
          loading={list.isFetching}
          error={list.error ? errorMessage(list.error) : null}
          onRetry={() => void list.refetch()}
          onRowClick={(s) => setSelected(s.id)}
          empty="No sales in this period."
        />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
      <SaleDetailModal saleId={selected} onClose={() => setSelected(null)} />
    </>
  );
}
