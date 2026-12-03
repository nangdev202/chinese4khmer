import { PERMISSIONS, type Customer } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../app/AuthProvider";
import { SaleStatusBadge } from "../../components/shared/StatusBadges";
import { PageHeader, SearchInput, Toolbar } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation } from "../../hooks/useForm";
import { customersApi, salesApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDate, formatDateTime, formatMoney, initials } from "../../lib/format";
import { CustomerFormModal } from "./CustomerFormModal";

function CustomerDetailModal({ customer, onClose, onEdit }: { customer: Customer | null; onClose: () => void; onEdit?: () => void }) {
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ["sales", { customerId: customer?.id, page }],
    queryFn: () => salesApi.list({ customerId: customer!.id, page, pageSize: 10 }),
    enabled: !!customer && can(PERMISSIONS.SALES_READ),
  });

  return (
    <Modal open={!!customer} onClose={onClose} title={customer ? `${customer.firstName} ${customer.lastName}` : ""} size="lg">
      {customer && (
        <>
          <div className="detail-grid">
            <div>
              <span>Phone</span>
              <strong>{customer.phone ?? "—"}</strong>
            </div>
            <div>
              <span>Email</span>
              <strong>{customer.email ?? "—"}</strong>
            </div>
            <div>
              <span>Lifetime spend</span>
              <strong>{formatMoney(customer.totalSpent)}</strong>
            </div>
            <div>
              <span>Visits</span>
              <strong>{customer.saleCount}</strong>
            </div>
            <div className="span-2">
              <span>Address</span>
              <strong>{customer.address ?? "—"}</strong>
            </div>
            <div className="span-2">
              <span>Notes</span>
              <strong>{customer.notes ?? "—"}</strong>
            </div>
            <div className="span-2">
              <span>Customer since</span>
              <strong>{formatDate(customer.createdAt)}</strong>
            </div>
          </div>
          {can(PERMISSIONS.SALES_READ) && (
            <>
              <h3 className="section-title">Purchase history</h3>
              <DataTable
                columns={[
                  { key: "ref", header: "RECEIPT", render: (s) => <span className="order-id">{s.reference}</span> },
                  { key: "date", header: "DATE", render: (s) => formatDateTime(s.soldAt) },
                  { key: "items", header: "ITEMS", align: "right", render: (s) => s.itemCount, hideOnMobile: true },
                  { key: "total", header: "TOTAL", align: "right", render: (s) => <strong>{formatMoney(s.total)}</strong> },
                  { key: "status", header: "STATUS", render: (s) => <SaleStatusBadge status={s.status} /> },
                ]}
                rows={history.data?.data}
                rowKey={(s) => s.id}
                loading={history.isFetching}
                empty="No purchases yet."
              />
              <Pagination meta={history.data?.meta} onPage={setPage} />
            </>
          )}
          {onEdit && (
            <div className="form-actions">
              <button type="button" className="button button-secondary" onClick={onEdit}>
                <Pencil size={15} /> Edit customer
              </button>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}

export function CustomersPage() {
  const { can } = useAuth();
  const confirm = useConfirm();
  const canWrite = can(PERMISSIONS.CUSTOMERS_WRITE);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [viewing, setViewing] = useState<Customer | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const params = { search: debouncedSearch, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["customers", params], queryFn: () => customersApi.list(params), placeholderData: keepPreviousData });
  const remove = useAppMutation((id: string) => customersApi.remove(id), { invalidate: [["customers"]], success: "Customer deleted", toastErrors: true });

  const edit = (customer: Customer | null) => {
    setViewing(null);
    setEditing(customer);
    setFormOpen(true);
  };

  const columns: Column<Customer>[] = [
    {
      key: "name",
      header: "CUSTOMER",
      render: (c) => (
        <div className="customer-cell">
          <span className="customer-avatar avatar-mint">{initials(`${c.firstName} ${c.lastName}`)}</span>
          <div className="cell-stack">
            <strong>
              {c.firstName} {c.lastName}
            </strong>
            <small>{c.phone ?? c.email ?? "No contact info"}</small>
          </div>
        </div>
      ),
    },
    { key: "email", header: "EMAIL", render: (c) => c.email ?? <span className="muted">—</span>, hideOnMobile: true },
    { key: "visits", header: "VISITS", align: "right", render: (c) => c.saleCount },
    { key: "spent", header: "TOTAL SPENT", align: "right", render: (c) => <strong>{formatMoney(c.totalSpent)}</strong> },
    ...(canWrite
      ? [
          {
            key: "actions",
            header: "",
            align: "right" as const,
            render: (c: Customer) => (
              <div className="row-actions">
                <button type="button" className="icon-button" aria-label="Edit" onClick={(e) => (e.stopPropagation(), edit(c))}>
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="icon-button danger"
                  disabled={c.saleCount > 0}
                  title={c.saleCount > 0 ? "Customers with sales cannot be deleted" : "Delete"}
                  aria-label="Delete"
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (await confirm({ title: "Delete customer?", message: `${c.firstName} ${c.lastName} will be permanently deleted.`, confirmLabel: "Delete", danger: true })) remove.mutate(c.id);
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        eyebrow="RELATIONSHIPS"
        title="Customers"
        description={list.data ? `${list.data.meta.total} customers` : "Your regulars"}
        actions={
          canWrite && (
            <button type="button" className="button button-primary" onClick={() => edit(null)}>
              <Plus size={16} /> New customer
            </button>
          )
        }
      />
      <section className="panel list-panel">
        <Toolbar>
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Search name, phone, or email" />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={list.data?.data}
          rowKey={(c) => c.id}
          loading={list.isFetching}
          error={list.error ? errorMessage(list.error) : null}
          onRetry={() => void list.refetch()}
          onRowClick={setViewing}
          empty={debouncedSearch ? `No customers match "${debouncedSearch}".` : "No customers yet."}
        />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
      <CustomerDetailModal customer={viewing} onClose={() => setViewing(null)} onEdit={canWrite && viewing ? () => edit(viewing) : undefined} />
      <CustomerFormModal open={formOpen} customer={editing} onClose={() => setFormOpen(false)} />
    </>
  );
}
