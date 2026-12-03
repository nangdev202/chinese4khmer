import { PERMISSIONS, type Supplier, type SupplierInput } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Mail, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../app/AuthProvider";
import { ActiveBadge } from "../../components/shared/StatusBadges";
import { PageHeader, SearchInput, Toolbar } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { CheckboxField, FormError, TextAreaField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { suppliersApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";

const blank = { name: "", contactName: "", email: "", phone: "", address: "", isActive: true };

function SupplierFormModal({ open, supplier, onClose }: { open: boolean; supplier: Supplier | null; onClose: () => void }) {
  const form = useFormState(blank);
  useEffect(() => {
    if (open)
      form.reset(
        supplier
          ? { name: supplier.name, contactName: supplier.contactName ?? "", email: supplier.email ?? "", phone: supplier.phone ?? "", address: supplier.address ?? "", isActive: supplier.isActive }
          : blank,
      );
  }, [open, supplier]);

  const save = useAppMutation((input: SupplierInput) => (supplier ? suppliersApi.update(supplier.id, input) : suppliersApi.create(input)), {
    invalidate: [["suppliers"]],
    success: supplier ? "Supplier updated" : "Supplier added",
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await save.mutateAsync(form.values);
      onClose();
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={supplier ? "Edit supplier" : "New supplier"}>
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <TextField label="Company name" required maxLength={120} className="span-2" autoFocus {...form.bind("name")} />
        <TextField label="Contact person" optional maxLength={120} {...form.bind("contactName")} />
        <TextField label="Phone" optional type="tel" maxLength={40} {...form.bind("phone")} />
        <TextField label="Email" optional type="email" maxLength={160} className="span-2" {...form.bind("email")} />
        <TextAreaField label="Address" optional maxLength={300} className="span-2" {...form.bind("address")} />
        <CheckboxField label="Active" hint="Inactive suppliers are hidden when creating purchase orders" checked={form.values.isActive} onChange={(e) => form.set("isActive", e.target.checked)} />
        <div className="form-actions span-2">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function SuppliersPage() {
  const { can } = useAuth();
  const confirm = useConfirm();
  const canWrite = can(PERMISSIONS.SUPPLIERS_WRITE);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search);

  const params = { search: debouncedSearch, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["suppliers", params], queryFn: () => suppliersApi.list(params), placeholderData: keepPreviousData });
  const remove = useAppMutation((id: string) => suppliersApi.remove(id), { invalidate: [["suppliers"]], success: "Supplier deleted", toastErrors: true });

  const open = (supplier: Supplier | null) => {
    setEditing(supplier);
    setFormOpen(true);
  };

  const columns: Column<Supplier>[] = [
    {
      key: "name",
      header: "SUPPLIER",
      render: (s) => (
        <div className="cell-stack">
          <strong>{s.name}</strong>
          <small>{s.contactName ?? "No contact person"}</small>
        </div>
      ),
    },
    {
      key: "contact",
      header: "CONTACT",
      hideOnMobile: true,
      render: (s) => (
        <div className="cell-stack">
          {s.phone && (
            <small className="inline-icon">
              <Phone size={12} /> {s.phone}
            </small>
          )}
          {s.email && (
            <small className="inline-icon">
              <Mail size={12} /> <a href={`mailto:${s.email}`} onClick={(e) => e.stopPropagation()}>{s.email}</a>
            </small>
          )}
          {!s.phone && !s.email && <span className="muted">—</span>}
        </div>
      ),
    },
    { key: "purchases", header: "PURCHASES", align: "right", render: (s) => s.purchaseCount },
    { key: "status", header: "STATUS", render: (s) => <ActiveBadge active={s.isActive} /> },
    ...(canWrite
      ? [
          {
            key: "actions",
            header: "",
            align: "right" as const,
            render: (s: Supplier) => (
              <div className="row-actions">
                <button type="button" className="icon-button" aria-label={`Edit ${s.name}`} onClick={(e) => (e.stopPropagation(), open(s))}>
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="icon-button danger"
                  disabled={s.purchaseCount > 0}
                  title={s.purchaseCount > 0 ? "Suppliers with purchases can only be deactivated" : "Delete"}
                  aria-label={`Delete ${s.name}`}
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (await confirm({ title: "Delete supplier?", message: `"${s.name}" will be permanently deleted.`, confirmLabel: "Delete", danger: true })) remove.mutate(s.id);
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
        eyebrow="MANAGE"
        title="Suppliers"
        description={list.data ? `${list.data.meta.total} suppliers` : "The vendors you buy from"}
        actions={
          canWrite && (
            <button type="button" className="button button-primary" onClick={() => open(null)}>
              <Plus size={16} /> New supplier
            </button>
          )
        }
      />
      <section className="panel list-panel">
        <Toolbar>
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Search name, contact, email, or phone" />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={list.data?.data}
          rowKey={(s) => s.id}
          loading={list.isFetching}
          error={list.error ? errorMessage(list.error) : null}
          onRetry={() => void list.refetch()}
          onRowClick={canWrite ? open : undefined}
          empty={debouncedSearch ? `No suppliers match "${debouncedSearch}".` : "No suppliers yet."}
        />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
      <SupplierFormModal open={formOpen} supplier={editing} onClose={() => setFormOpen(false)} />
    </>
  );
}
