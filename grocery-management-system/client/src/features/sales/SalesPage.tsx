import { PAYMENT_METHODS, PERMISSIONS, type Sale } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download, Printer, RotateCcw } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useAuth } from "../../app/AuthProvider";
import { SaleStatusBadge } from "../../components/shared/StatusBadges";
import { DateRangeFilter, PageHeader, SearchInput, Spinner, Toolbar } from "../../components/ui/Common";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { FormError, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation } from "../../hooks/useForm";
import { salesApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { daysAgo, formatDateTime, formatMoney, humanize, isoDay } from "../../lib/format";
import { Receipt, printElement } from "./Receipt";

function SaleDetailModal({ saleId, onClose }: { saleId: string | null; onClose: () => void }) {
  const { can } = useAuth();
  const receiptRef = useRef<HTMLDivElement>(null);
  const [refunding, setRefunding] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const sale = useQuery({ queryKey: ["sales", "detail", saleId], queryFn: () => salesApi.get(saleId!), enabled: !!saleId });
  const refund = useAppMutation((vars: { id: string; reason: string }) => salesApi.refund(vars.id, vars.reason), {
    invalidate: [["sales"], ["products"], ["dashboard"], ["finance"], ["customers"]],
    success: "Sale refunded and items returned to stock",
  });

  const close = () => {
    setRefunding(false);
    setReason("");
    setError(null);
    onClose();
  };

  async function submitRefund(event: FormEvent) {
    event.preventDefault();
    try {
      await refund.mutateAsync({ id: saleId!, reason });
      setRefunding(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const data = sale.data;
  return (
    <Modal
      open={!!saleId}
      onClose={close}
      title={data ? `Sale ${data.reference}` : "Sale"}
      size="sm"
      footer={
        data &&
        !refunding && (
          <>
            {data.status === "COMPLETED" && can(PERMISSIONS.SALES_REFUND) && (
              <button type="button" className="button button-secondary danger-text" onClick={() => setRefunding(true)}>
                <RotateCcw size={15} /> Refund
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
      {data && !refunding && <Receipt ref={receiptRef} sale={data} />}
      {data && refunding && (
        <form className="form-stack" onSubmit={submitRefund}>
          <p>
            Refund <strong>{formatMoney(data.total)}</strong> to the customer and return all {data.itemCount} item(s) to stock. This cannot be undone.
          </p>
          <FormError message={error} />
          <TextField label="Reason" required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Damaged packaging" autoFocus />
          <div className="form-actions">
            <button type="button" className="button button-secondary" onClick={() => setRefunding(false)}>
              Back
            </button>
            <button type="submit" className="button button-danger" disabled={refund.isPending}>
              {refund.isPending ? "Refunding…" : `Refund ${formatMoney(data.total)}`}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function SalesPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [range, setRange] = useState({ from: daysAgo(6), to: isoDay() });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const params = { search: debouncedSearch, status, paymentMethod, ...range, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["sales", params], queryFn: () => salesApi.list(params), placeholderData: keepPreviousData });

  const columns: Column<Sale>[] = [
    { key: "ref", header: "RECEIPT", render: (s) => <span className="order-id">{s.reference}</span> },
    { key: "date", header: "DATE", render: (s) => formatDateTime(s.soldAt) },
    { key: "customer", header: "CUSTOMER", render: (s) => s.customer?.name ?? <span className="muted">Walk-in</span>, hideOnMobile: true },
    { key: "cashier", header: "CASHIER", render: (s) => s.cashier?.name ?? "—", hideOnMobile: true },
    { key: "payment", header: "PAYMENT", render: (s) => humanize(s.paymentMethod), hideOnMobile: true },
    { key: "items", header: "ITEMS", align: "right", render: (s) => s.itemCount, hideOnMobile: true },
    { key: "total", header: "TOTAL", align: "right", render: (s) => <strong>{formatMoney(s.total)}</strong> },
    { key: "status", header: "STATUS", render: (s) => <SaleStatusBadge status={s.status} /> },
  ];

  const exportCsv = () =>
    downloadCsv(
      `sales-${range.from}-to-${range.to}.csv`,
      ["Receipt", "Date", "Customer", "Cashier", "Payment", "Items", "Subtotal", "Discount", "Tax", "Total", "Status"],
      (list.data?.data ?? []).map((s) => [s.reference, s.soldAt, s.customer?.name ?? "", s.cashier?.name ?? "", s.paymentMethod, s.itemCount, s.subtotal, s.discount, s.tax, s.total, s.status]),
    );

  return (
    <>
      <PageHeader
        eyebrow="TRANSACTIONS"
        title="Sales"
        description={list.data ? `${list.data.meta.total} sales in this period` : "Every sale rung up at the till"}
        actions={
          <button type="button" className="button button-secondary" onClick={exportCsv} disabled={!list.data?.data.length}>
            <Download size={15} /> Export page
          </button>
        }
      />
      <section className="panel list-panel">
        <Toolbar>
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Receipt number or customer" />
          <select className="select-input" value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} aria-label="Status">
            <option value="">All statuses</option>
            <option value="COMPLETED">Completed</option>
            <option value="REFUNDED">Refunded</option>
          </select>
          <select className="select-input" value={paymentMethod} onChange={(e) => (setPaymentMethod(e.target.value), setPage(1))} aria-label="Payment method">
            <option value="">All payments</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {humanize(m)}
              </option>
            ))}
          </select>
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
