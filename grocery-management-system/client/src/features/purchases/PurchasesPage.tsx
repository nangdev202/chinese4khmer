import { PAYMENT_STATUSES, PERMISSIONS, PURCHASE_STATUSES, type PurchaseOrder } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { PaymentStatusBadge, PurchaseStatusBadge } from "../../components/shared/StatusBadges";
import { PageHeader, SearchInput, Toolbar } from "../../components/ui/Common";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { purchasesApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDate, formatKhr, formatMoney, humanize } from "../../lib/format";

export function PurchasesPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search);
  const params = { search: debouncedSearch, status, paymentStatus, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["purchases", params], queryFn: () => purchasesApi.list(params), placeholderData: keepPreviousData });

  const columns: Column<PurchaseOrder>[] = [
    { key: "ref", header: "ORDER", render: (p) => <span className="order-id">{p.purchaseNo}</span> },
    { key: "supplier", header: "SUPPLIER", render: (p) => <strong>{p.supplier.name}</strong> },
    { key: "date", header: "ORDERED", render: (p) => formatDate(p.orderDate), hideOnMobile: true },
    { key: "items", header: "LINES", align: "right", render: (p) => p.itemCount, hideOnMobile: true },
    {
      key: "total",
      header: "TOTAL",
      align: "right",
      render: (p) => (
        <div className="cell-stack align-right">
          <strong>{formatMoney(p.total, p.currencyCode)}</strong>
          {p.currencyCode !== "KHR" && <small>{formatKhr(p.totalKhr)}</small>}
        </div>
      ),
    },
    { key: "owed", header: "OWED", align: "right", render: (p) => (p.balanceKhr > 0 ? <span className="text-negative">{formatKhr(p.balanceKhr)}</span> : <span className="muted">—</span>), hideOnMobile: true },
    { key: "status", header: "STATUS", render: (p) => <PurchaseStatusBadge status={p.status} /> },
    { key: "payment", header: "PAYMENT", render: (p) => (p.receivedKhr > 0 ? <PaymentStatusBadge status={p.paymentStatus} /> : <span className="muted">—</span>), hideOnMobile: true },
  ];

  return (
    <>
      <PageHeader
        eyebrow="RESTOCKING"
        title="Purchase orders"
        description="Order from suppliers, receive deliveries into dated batches, and pay what you owe"
        actions={
          can(PERMISSIONS.PURCHASES_CREATE) && (
            <Link to="/purchases/new" className="button button-primary">
              <Plus size={16} /> New purchase order
            </Link>
          )
        }
      />
      <section className="panel list-panel">
        <Toolbar>
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Order number or supplier" />
          <select className="select-input" value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} aria-label="Status">
            <option value="">All statuses</option>
            {PURCHASE_STATUSES.map((s) => (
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
        </Toolbar>
        <DataTable columns={columns} rows={list.data?.data} rowKey={(p) => p.id} loading={list.isFetching} error={list.error ? errorMessage(list.error) : null} onRetry={() => void list.refetch()} onRowClick={(p) => navigate(`/purchases/${p.id}`)} empty="No purchase orders yet." />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
    </>
  );
}
