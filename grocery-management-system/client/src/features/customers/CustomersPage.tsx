import { PERMISSIONS, type Customer } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { HandCoins, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../app/AuthProvider";
import { PaymentForm } from "../../components/shared/PaymentForm";
import { StatementView } from "../../components/shared/StatementView";
import { ActiveBadge, PaymentStatusBadge, SaleStatusBadge } from "../../components/shared/StatusBadges";
import { Badge, PageHeader, SearchInput, Tabs, Toolbar } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation } from "../../hooks/useForm";
import { customersApi, salesApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDate, formatDateTime, formatKhr, initials } from "../../lib/format";
import { CustomerFormModal } from "./CustomerFormModal";
import { OnlineAccessPanel } from "./OnlineAccessPanel";

function CollectModal({ customer, onClose }: { customer: Customer | null; onClose: () => void }) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const collect = useAppMutation((input: Parameters<typeof customersApi.collect>[1]) => customersApi.collect(customer!.id, input), { invalidate: [["customers"], ["sales"], ["finance"], ["dashboard"], ["reports"]] });
  return (
    <Modal open={!!customer} onClose={onClose} title="Collect payment" description={customer ? `${customer.name} owes ${formatKhr(customer.balanceKhr)}` : undefined} size="md">
      {customer && (
        <PaymentForm
          dueKhr={customer.balanceKhr}
          submitLabel="Record payment"
          pending={collect.isPending}
          error={error}
          onCancel={onClose}
          onSubmit={(input) =>
            collect.mutateAsync(input).then(
              (result) => {
                toast.success(`Payment applied to ${result.allocations.length} item(s); ${formatKhr(result.customer.balanceKhr)} still owed`);
                onClose();
              },
              (err: unknown) => setError(errorMessage(err)),
            )
          }
        >
          <p className="muted">Applied to the oldest unpaid sales first, then any opening balance.</p>
        </PaymentForm>
      )}
    </Modal>
  );
}

function CustomerDetailModal({ customer, onClose, onEdit, onCollect }: { customer: Customer | null; onClose: () => void; onEdit?: () => void; onCollect?: () => void }) {
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<"history" | "statement" | "online">("history");
  const canManageAccess = can(PERMISSIONS.CUSTOMERS_MANAGE, PERMISSIONS.ONLINE_ORDERS_MANAGE);
  const history = useQuery({
    queryKey: ["sales", { customerId: customer?.id, page }],
    queryFn: () => salesApi.list({ customerId: customer!.id, page, pageSize: 10, from: "2000-01-01" }),
    enabled: !!customer && can(PERMISSIONS.SALES_VIEW),
  });

  return (
    <Modal open={!!customer} onClose={onClose} title={customer ? customer.name : ""} description={customer ? `${customer.code} · customer since ${formatDate(customer.createdAt)}` : undefined} size="lg">
      {customer && (
        <>
          <div className="detail-grid">
            <div>
              <span>Owes</span>
              <strong className={customer.balanceKhr > 0 ? "text-negative" : undefined}>{formatKhr(customer.balanceKhr)}</strong>
            </div>
            <div>
              <span>Credit limit</span>
              <strong>{customer.creditLimitKhr ? formatKhr(customer.creditLimitKhr) : "No limit"}</strong>
            </div>
            <div>
              <span>Lifetime spend</span>
              <strong>{formatKhr(customer.totalSpentKhr)}</strong>
            </div>
            <div>
              <span>Visits</span>
              <strong>
                {customer.saleCount}
                {customer.lastSaleAt && <small className="muted"> · last {formatDate(customer.lastSaleAt)}</small>}
              </strong>
            </div>
            <div>
              <span>Phone</span>
              <strong>{customer.phone ?? "—"}</strong>
            </div>
            <div>
              <span>Price list</span>
              <strong>{customer.priceType === "WHOLESALE" ? "Wholesale" : "Retail"}</strong>
            </div>
            {customer.address && (
              <div className="span-2">
                <span>Address</span>
                <strong>{customer.address}</strong>
              </div>
            )}
            {customer.notes && (
              <div className="span-2">
                <span>Notes</span>
                <strong>{customer.notes}</strong>
              </div>
            )}
          </div>
          <div className="section-gap">
            <Tabs
              tabs={[
                ...(can(PERMISSIONS.SALES_VIEW) ? [{ value: "history" as const, label: "Purchase history" }] : []),
                { value: "statement", label: "Account statement" },
                ...(canManageAccess ? [{ value: "online" as const, label: "Online access" }] : []),
              ]}
              value={can(PERMISSIONS.SALES_VIEW) || tab === "online" ? tab : "statement"}
              onChange={setTab}
            />
          </div>
          {tab === "online" && canManageAccess && <OnlineAccessPanel customer={customer} />}
          {(tab === "statement" || (!can(PERMISSIONS.SALES_VIEW) && tab !== "online")) && (
            <StatementView queryKey={["customers", customer.id, "statement"]} load={(range) => customersApi.statement(customer.id, range)} debitLabel="Charged" creditLabel="Paid" balanceLabel="Owes" />
          )}
          {can(PERMISSIONS.SALES_VIEW) && tab === "history" && (
            <>
              <DataTable
                columns={[
                  { key: "no", header: "RECEIPT", render: (s) => <span className="order-id">{s.saleNo}</span> },
                  { key: "date", header: "DATE", render: (s) => formatDateTime(s.soldAt) },
                  { key: "total", header: "TOTAL", align: "right", render: (s) => <strong>{formatKhr(s.total)}</strong> },
                  { key: "owed", header: "OWED", align: "right", render: (s) => (s.balanceKhr > 0 ? <span className="text-negative">{formatKhr(s.balanceKhr)}</span> : <span className="muted">—</span>) },
                  { key: "pay", header: "PAYMENT", render: (s) => <PaymentStatusBadge status={s.paymentStatus} />, hideOnMobile: true },
                  { key: "status", header: "STATUS", render: (s) => <SaleStatusBadge status={s.status} />, hideOnMobile: true },
                ]}
                rows={history.data?.data}
                rowKey={(s) => s.id}
                loading={history.isFetching}
                empty="No purchases yet."
              />
              <Pagination meta={history.data?.meta} onPage={setPage} />
            </>
          )}
          <div className="form-actions">
            {onEdit && (
              <button type="button" className="button button-secondary" onClick={onEdit}>
                <Pencil size={15} /> Edit customer
              </button>
            )}
            {onCollect && customer.balanceKhr > 0 && (
              <button type="button" className="button button-primary" onClick={onCollect}>
                <HandCoins size={15} /> Collect payment
              </button>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}

export function CustomersPage() {
  const { can } = useAuth();
  const confirm = useConfirm();
  const canManage = can(PERMISSIONS.CUSTOMERS_MANAGE);
  const canCollect = can(PERMISSIONS.CUSTOMERS_COLLECT);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"active" | "owing" | "all">("active");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [viewing, setViewing] = useState<Customer | null>(null);
  const [collecting, setCollecting] = useState<Customer | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const params = { search: debouncedSearch, active: filter === "all" ? undefined : true, owing: filter === "owing" ? true : undefined, page, pageSize: 25 };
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
          <span className="customer-avatar avatar-mint">{initials(c.name)}</span>
          <div className="cell-stack">
            <strong>
              {c.name} {c.priceType === "WHOLESALE" && <Badge tone="blue" dot={false}>Wholesale</Badge>} {!c.isActive && <ActiveBadge active={false} />}
            </strong>
            <small>
              {c.code}
              {c.phone ? ` · ${c.phone}` : ""}
            </small>
          </div>
        </div>
      ),
    },
    { key: "visits", header: "VISITS", align: "right", render: (c) => c.saleCount, hideOnMobile: true },
    { key: "spent", header: "TOTAL SPENT", align: "right", render: (c) => formatKhr(c.totalSpentKhr), hideOnMobile: true },
    {
      key: "owes",
      header: "OWES",
      align: "right",
      render: (c) =>
        c.balanceKhr > 0 ? (
          <div className="cell-stack align-right">
            <strong className="text-negative">{formatKhr(c.balanceKhr)}</strong>
            {c.creditLimitKhr > 0 && <small>limit {formatKhr(c.creditLimitKhr)}</small>}
          </div>
        ) : (
          <span className="muted">—</span>
        ),
    },
    {
      key: "actions",
      header: "",
      align: "right" as const,
      render: (c: Customer) => (
        <div className="row-actions">
          {canCollect && c.balanceKhr > 0 && (
            <button type="button" className="icon-button" aria-label="Collect payment" title="Collect payment" onClick={(e) => (e.stopPropagation(), setCollecting(c))}>
              <HandCoins size={15} />
            </button>
          )}
          {canManage && (
            <>
              <button type="button" className="icon-button" aria-label="Edit" onClick={(e) => (e.stopPropagation(), edit(c))}>
                <Pencil size={15} />
              </button>
              <button
                type="button"
                className="icon-button danger"
                disabled={c.saleCount > 0}
                title={c.saleCount > 0 ? "Customers with sales can only be deactivated" : "Delete"}
                aria-label="Delete"
                onClick={async (e) => {
                  e.stopPropagation();
                  if (await confirm({ title: "Delete customer?", message: `${c.name} will be permanently deleted.`, confirmLabel: "Delete", danger: true })) remove.mutate(c.id);
                }}
              >
                <Trash2 size={15} />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="RELATIONSHIPS"
        title="Customers"
        description={list.data ? `${list.data.meta.total} customers` : "Regulars, wholesale buyers and credit accounts"}
        actions={
          canManage && (
            <button type="button" className="button button-primary" onClick={() => edit(null)}>
              <Plus size={16} /> New customer
            </button>
          )
        }
      />
      <section className="panel list-panel">
        <Toolbar>
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Search name, code, phone, or email" />
          <select className="select-input" value={filter} onChange={(e) => (setFilter(e.target.value as typeof filter), setPage(1))} aria-label="Filter">
            <option value="active">Active</option>
            <option value="owing">Owing money</option>
            <option value="all">All, including inactive</option>
          </select>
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
      <CustomerDetailModal
        customer={viewing}
        onClose={() => setViewing(null)}
        onEdit={canManage && viewing ? () => edit(viewing) : undefined}
        onCollect={canCollect && viewing ? () => (setCollecting(viewing), setViewing(null)) : undefined}
      />
      <CustomerFormModal open={formOpen} customer={editing} onClose={() => setFormOpen(false)} />
      <CollectModal customer={collecting} onClose={() => setCollecting(null)} />
    </>
  );
}
