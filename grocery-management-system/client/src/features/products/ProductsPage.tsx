import { PERMISSIONS, type Product } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../app/AuthProvider";
import { ActiveBadge, StockBadge } from "../../components/shared/StatusBadges";
import { PageHeader, SearchInput, Toolbar } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation } from "../../hooks/useForm";
import { categoriesApi, productsApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { formatMoney, formatQuantity, isoDay } from "../../lib/format";
import { ProductFormModal } from "./ProductFormModal";

export function ProductsPage() {
  const { can } = useAuth();
  const confirm = useConfirm();
  const canWrite = can(PERMISSIONS.PRODUCTS_WRITE);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [stock, setStock] = useState("all");
  const [active, setActive] = useState("true");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search);

  const params = { search: debouncedSearch, categoryId, stock, active: active === "all" ? undefined : active, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["products", params], queryFn: () => productsApi.list(params), placeholderData: keepPreviousData });
  const categories = useQuery({ queryKey: ["categories", "options"], queryFn: () => categoriesApi.list({ pageSize: 100 }) });

  const remove = useAppMutation((id: string) => productsApi.remove(id), { invalidate: [["products"]], success: "Product deleted", toastErrors: true });

  const filter = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };

  async function exportCsv() {
    const all = await productsApi.list({ ...params, page: 1, pageSize: 100 });
    downloadCsv(
      `products-${isoDay()}.csv`,
      ["SKU", "Barcode", "Name", "Category", "Unit", "Cost", "Price", "Tax %", "Stock", "Reorder level", "Status", "Active"],
      all.data.map((p) => [p.sku, p.barcode, p.name, p.category.name, p.unit.shortName, p.costPrice, p.salePrice, p.taxRate * 100, p.stockQuantity, p.reorderLevel, p.stockStatus, p.isActive]),
    );
  }

  const columns: Column<Product>[] = [
    {
      key: "name",
      header: "PRODUCT",
      render: (p) => (
        <div className="cell-stack">
          <strong>{p.name}</strong>
          <small>
            {p.sku}
            {p.barcode ? ` · ${p.barcode}` : ""}
          </small>
        </div>
      ),
    },
    { key: "category", header: "CATEGORY", render: (p) => p.category.name, hideOnMobile: true },
    { key: "cost", header: "COST", align: "right", render: (p) => formatMoney(p.costPrice), hideOnMobile: true },
    { key: "price", header: "PRICE", align: "right", render: (p) => <strong>{formatMoney(p.salePrice)}</strong> },
    { key: "stock", header: "STOCK", align: "right", render: (p) => formatQuantity(p.stockQuantity, p.unit.shortName) },
    { key: "status", header: "STATUS", render: (p) => (p.isActive ? <StockBadge status={p.stockStatus} /> : <ActiveBadge active={false} />) },
    ...(canWrite
      ? [
          {
            key: "actions",
            header: "",
            align: "right" as const,
            render: (p: Product) => (
              <div className="row-actions">
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Edit ${p.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditing(p);
                    setFormOpen(true);
                  }}
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="icon-button danger"
                  aria-label={`Delete ${p.name}`}
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (await confirm({ title: "Delete product?", message: `"${p.name}" will be permanently deleted. Products with sales or purchases can only be deactivated.`, confirmLabel: "Delete", danger: true }))
                      remove.mutate(p.id);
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
        eyebrow="CATALOG"
        title="Products"
        description={list.data ? `${list.data.meta.total} products` : "Your product catalog"}
        actions={
          <>
            <button type="button" className="button button-secondary" onClick={() => void exportCsv()}>
              <Download size={15} /> Export
            </button>
            {canWrite && (
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
              >
                <Plus size={16} /> New product
              </button>
            )}
          </>
        }
      />
      <section className="panel list-panel">
        <Toolbar>
          <SearchInput value={search} onChange={filter(setSearch)} placeholder="Search name, SKU, or barcode" />
          <select className="select-input" value={categoryId} onChange={(e) => filter(setCategoryId)(e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {categories.data?.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select className="select-input" value={stock} onChange={(e) => filter(setStock)(e.target.value)} aria-label="Stock level">
            <option value="all">Any stock level</option>
            <option value="in_stock">In stock</option>
            <option value="low_stock">Low stock</option>
            <option value="out_of_stock">Out of stock</option>
          </select>
          <select className="select-input" value={active} onChange={(e) => filter(setActive)(e.target.value)} aria-label="Status">
            <option value="true">Active</option>
            <option value="false">Inactive</option>
            <option value="all">All</option>
          </select>
        </Toolbar>
        <DataTable
          columns={columns}
          rows={list.data?.data}
          rowKey={(p) => p.id}
          loading={list.isFetching}
          error={list.error ? errorMessage(list.error) : null}
          onRetry={() => void list.refetch()}
          onRowClick={
            canWrite
              ? (p) => {
                  setEditing(p);
                  setFormOpen(true);
                }
              : undefined
          }
          empty={
            <span>
              <Package size={16} /> {debouncedSearch ? `No products match "${debouncedSearch}".` : "No products yet."}
            </span>
          }
        />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
      <ProductFormModal open={formOpen} product={editing} onClose={() => setFormOpen(false)} />
    </>
  );
}
