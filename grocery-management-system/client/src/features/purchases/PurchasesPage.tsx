import { PERMISSIONS, type Purchase } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { PurchaseStatusBadge } from "../../components/shared/StatusBadges";
import { PageHeader, SearchInput, Toolbar } from "../../components/ui/Common";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { purchasesApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDate, formatMoney } from "../../lib/format";

export function PurchasesPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search);
  const params = { search: debouncedSearch, status, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["purchases", params], queryFn: () => purchasesApi.list(params), placeholderData: keepPreviousData });

  const columns: Column<Purchase>[] = [
    { key: "ref", header: "ORDER", render: (p) => <span className="order-id">{p.reference}</span> },
    { key: "supplier", header: "SUPPLIER", render: (p) => <strong>{p.supplier.name}</strong> },
    { key: "date", header: "CREATED", render: (p) => formatDate(p.createdAt), hideOnMobile: true },
    { key: "received", header: "RECEIVED", render: (p) => (p.receivedAt ? formatDate(p.receivedAt) : <span className="muted">—</span>), hideOnMobile: true },
    { key: "items", header: "LINES", align: "right", render: (p) => p.itemCount, hideOnMobile: true },
    { key: "total", header: "TOTAL", align: "right", render: (p) => <strong>{formatMoney(p.total)}</strong> },
    { key: "status", header: "STATUS", render: (p) => <PurchaseStatusBadge status={p.status} /> },
  ];

  return (
    <>
      <PageHeader
        eyebrow="RESTOCKING"
        title="Purchase orders"
        description="Order from suppliers and receive deliveries into stock"
        actions={
          can(PERMISSIONS.PURCHASES_WRITE) && (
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
            <option value="DRAFT">Draft</option>
            <option value="ORDERED">Ordered</option>
            <option value="RECEIVED">Received</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </Toolbar>
        <DataTable
          columns={columns}
          rows={list.data?.data}
          rowKey={(p) => p.id}
          loading={list.isFetching}
          error={list.error ? errorMessage(list.error) : null}
          onRetry={() => void list.refetch()}
          onRowClick={(p) => navigate(`/purchases/${p.id}`)}
          empty="No purchase orders yet."
        />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
    </>
  );
}
