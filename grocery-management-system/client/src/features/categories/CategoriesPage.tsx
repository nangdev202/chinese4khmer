import { PERMISSIONS, type Brand, type Category, type CategoryInput } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../app/AuthProvider";
import { ActiveBadge } from "../../components/shared/StatusBadges";
import { PageHeader, SearchInput, Toolbar } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { CheckboxField, FormError, SelectField, TextAreaField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { brandsApi, categoriesApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";

function CategoryFormModal({ open, category, onClose }: { open: boolean; category: Category | null; onClose: () => void }) {
  const form = useFormState({ name: "", description: "", parentId: "", isActive: true });
  const parents = useQuery({ queryKey: ["categories", "options"], queryFn: () => categoriesApi.list({ pageSize: 100 }), enabled: open });
  useEffect(() => {
    if (open) form.reset(category ? { name: category.name, description: category.description ?? "", parentId: category.parentId ?? "", isActive: category.isActive } : { name: "", description: "", parentId: "", isActive: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, category]);

  const save = useAppMutation((input: CategoryInput) => (category ? categoriesApi.update(category.id, input) : categoriesApi.create(input)), {
    invalidate: [["categories"]],
    success: category ? "Category updated" : "Category created",
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await save.mutateAsync({ ...form.values, description: form.values.description || null, parentId: form.values.parentId || null });
      onClose();
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={category ? "Edit category" : "New category"} size="sm">
      <form className="form-stack" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <TextField label="Name" required maxLength={80} autoFocus {...form.bind("name")} />
        <SelectField label="Parent category" optional {...form.bind("parentId")} hint="e.g. Beverages under Food & Drink">
          <option value="">None (top level)</option>
          {parents.data?.data
            .filter((c) => c.id !== category?.id)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.parentName ? `${c.parentName} › ${c.name}` : c.name}
              </option>
            ))}
        </SelectField>
        <TextAreaField label="Description" optional maxLength={255} {...form.bind("description")} />
        <CheckboxField label="Active" checked={form.values.isActive} onChange={(e) => form.set("isActive", e.target.checked)} />
        <div className="form-actions">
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

export function CategoriesPage() {
  const { can } = useAuth();
  const confirm = useConfirm();
  const canWrite = can(PERMISSIONS.PRODUCTS_UPDATE);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Category | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search);

  const params = { search: debouncedSearch, status, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["categories", params], queryFn: () => categoriesApi.list(params), placeholderData: keepPreviousData });
  const remove = useAppMutation((id: string) => categoriesApi.remove(id), { invalidate: [["categories"]], success: "Category deleted", toastErrors: true });

  const open = (category: Category | null) => {
    setEditing(category);
    setFormOpen(true);
  };

  const columns: Column<Category>[] = [
    { key: "name", header: "NAME", render: (c) => (c.parentName ? <span><span className="muted">{c.parentName} › </span><strong>{c.name}</strong></span> : <strong>{c.name}</strong>) },
    { key: "description", header: "DESCRIPTION", render: (c) => <span className="muted">{c.description ?? "—"}</span>, hideOnMobile: true },
    { key: "products", header: "PRODUCTS", align: "right", render: (c) => c.productCount },
    { key: "status", header: "STATUS", render: (c) => <ActiveBadge active={c.isActive} /> },
    ...(canWrite
      ? [
          {
            key: "actions",
            header: "",
            align: "right" as const,
            render: (c: Category) => (
              <div className="row-actions">
                <button type="button" className="icon-button" aria-label={`Edit ${c.name}`} onClick={(e) => (e.stopPropagation(), open(c))}>
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="icon-button danger"
                  disabled={c.productCount > 0}
                  title={c.productCount > 0 ? "Move its products first, or deactivate it" : "Delete"}
                  aria-label={`Delete ${c.name}`}
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (await confirm({ title: "Delete category?", message: `"${c.name}" will be permanently deleted.`, confirmLabel: "Delete", danger: true })) remove.mutate(c.id);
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
        title="Catalog"
        description="Categories and brands for grouping products"
        actions={
          canWrite && (
            <button type="button" className="button button-primary" onClick={() => open(null)}>
              <Plus size={16} /> New category
            </button>
          )
        }
      />
      <section className="panel list-panel">
        <Toolbar>
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Search categories" />
          <select className="select-input" value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} aria-label="Status">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </Toolbar>
        <DataTable
          columns={columns}
          rows={list.data?.data}
          rowKey={(c) => c.id}
          loading={list.isFetching}
          error={list.error ? errorMessage(list.error) : null}
          onRetry={() => void list.refetch()}
          onRowClick={canWrite ? open : undefined}
          empty={debouncedSearch ? `No categories match "${debouncedSearch}".` : "No categories yet."}
        />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
      <BrandsPanel canWrite={canWrite} />
      <CategoryFormModal open={formOpen} category={editing} onClose={() => setFormOpen(false)} />
    </>
  );
}

function BrandsPanel({ canWrite }: { canWrite: boolean }) {
  const confirm = useConfirm();
  const brands = useQuery({ queryKey: ["brands"], queryFn: brandsApi.list });
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const create = useAppMutation(() => brandsApi.create({ name }), { invalidate: [["brands"]], success: "Brand added" });
  const toggle = useAppMutation((b: Brand) => brandsApi.update(b.id, { isActive: !b.isActive }), { invalidate: [["brands"]], toastErrors: true });
  const remove = useAppMutation((id: string) => brandsApi.remove(id), { invalidate: [["brands"]], success: "Brand deleted", toastErrors: true });

  return (
    <section className="panel list-panel section-gap">
      <div className="panel-header">
        <div>
          <h2>Brands</h2>
          <p>{brands.data ? `${brands.data.length} brands` : "Manufacturers and labels"}</p>
        </div>
      </div>
      {canWrite && (
        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            create.mutateAsync(undefined).then(() => setName(""), (err: unknown) => setError(errorMessage(err)));
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New brand, e.g. Angkor" required maxLength={120} aria-label="Brand name" />
          <button type="submit" className="button button-primary" disabled={create.isPending}>
            <Plus size={15} /> Add
          </button>
        </form>
      )}
      <FormError message={error} />
      <DataTable
        columns={[
          { key: "name", header: "BRAND", render: (b) => <strong>{b.name}</strong> },
          { key: "products", header: "PRODUCTS", align: "right", render: (b) => b.productCount },
          { key: "status", header: "STATUS", render: (b) => <ActiveBadge active={b.isActive} /> },
          ...(canWrite
            ? [
                {
                  key: "actions",
                  header: "",
                  align: "right" as const,
                  render: (b: Brand) => (
                    <div className="row-actions">
                      <button type="button" className="text-button" onClick={() => toggle.mutate(b)}>
                        {b.isActive ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        type="button"
                        className="icon-button danger"
                        disabled={b.productCount > 0}
                        title={b.productCount > 0 ? "Brands with products can only be deactivated" : "Delete"}
                        aria-label={`Delete ${b.name}`}
                        onClick={async () => {
                          if (await confirm({ title: "Delete brand?", message: `"${b.name}" will be permanently deleted.`, confirmLabel: "Delete", danger: true })) remove.mutate(b.id);
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ),
                },
              ]
            : []),
        ]}
        rows={brands.data}
        rowKey={(b) => b.id}
        loading={brands.isFetching}
        empty="No brands yet."
      />
    </section>
  );
}
