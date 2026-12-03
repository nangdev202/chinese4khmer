import { PERMISSIONS, type Price, type Product } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download, FileUp, History, Package, Pencil, Percent, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../app/AuthProvider";
import { ActiveBadge, StockBadge } from "../../components/shared/StatusBadges";
import { PageHeader, SearchInput, Toolbar } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation } from "../../hooks/useForm";
import { brandsApi, categoriesApi, productsApi } from "../../lib/api";
import { errorMessage, fetchAllPages } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { formatKhr, formatMoney, formatQuantity, isoDay } from "../../lib/format";
import { ProductFormModal } from "./ProductFormModal";
import { BulkPriceModal, ImportProductsModal, PriceHistoryModal } from "./ProductTools";

const priceText = (price: Price | null) => (price ? formatMoney(price.amount, price.currencyCode) : "—");
const baseUnitOf = (p: Product) => p.units.find((u) => u.isBaseUnit) ?? p.units[0];

export function ProductsPage() {
  const { can } = useAuth();
  const confirm = useConfirm();
  const canCreate = can(PERMISSIONS.PRODUCTS_CREATE);
  const canEdit = can(PERMISSIONS.PRODUCTS_UPDATE);
  const canDelete = can(PERMISSIONS.PRODUCTS_DELETE);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [stock, setStock] = useState("all");
  const [tool, setTool] = useState<"bulk" | "import" | null>(null);
  const [historyFor, setHistoryFor] = useState<Product | null>(null);
  const [active, setActive] = useState("true");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search);

  const params = { search: debouncedSearch, categoryId, brandId, stock, active: active === "all" ? undefined : active, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["products", params], queryFn: () => productsApi.list(params), placeholderData: keepPreviousData });
  const categories = useQuery({ queryKey: ["categories", "options"], queryFn: () => categoriesApi.list({ pageSize: 100 }) });
  const brands = useQuery({ queryKey: ["brands"], queryFn: brandsApi.list });

  const remove = useAppMutation((id: string) => productsApi.remove(id), { invalidate: [["products"]], success: "Product deleted", toastErrors: true });

  const filter = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };

  async function exportCsv() {
    const all = await fetchAllPages(productsApi.list, { ...params });
    downloadCsv(
      `products-${isoDay()}.csv`,
      ["SKU", "Barcodes", "Name", "Category", "Brand", "Base unit", "Retail", "Wholesale", "Currency", "Avg cost KHR", "Tax %", "Stock", "Reorder level", "Status", "Active"],
      all.map((p) => {
        const base = baseUnitOf(p);
        return [p.sku, p.units.flatMap((u) => u.barcodes).join(" "), p.name, p.category?.name ?? "", p.brand?.name ?? "", p.baseUnit.symbol, base?.retailPrice?.amount ?? "", base?.wholesalePrice?.amount ?? "", base?.retailPrice?.currencyCode ?? "", p.averageCostKhr, p.taxRate * 100, p.stockOnHand, p.reorderLevel, p.stockStatus, p.isActive];
      }),
    );
  }

  const openEditor = (p: Product | null) => {
    setEditing(p);
    setFormOpen(true);
  };

  const columns: Column<Product>[] = [
    {
      key: "name",
      header: "PRODUCT",
      render: (p) => (
        <div className="cell-stack">
          <strong>{p.name}</strong>
          <small>
            {p.sku}
            {p.brand ? ` · ${p.brand.name}` : ""}
            {p.trackExpiry ? " · expiry tracked" : ""}
          </small>
        </div>
      ),
    },
    { key: "category", header: "CATEGORY", render: (p) => p.category?.name ?? <span className="muted">—</span>, hideOnMobile: true },
    {
      key: "units",
      header: "UNITS",
      render: (p) => (
        <div className="cell-stack">
          {[...p.units]
            .filter((u) => u.canSell)
            .sort((a, b) => a.conversionToBase - b.conversionToBase)
            .map((u) => (
              <small key={u.id}>
                {u.unitSymbol}
                {u.conversionToBase !== 1 && ` ×${formatQuantity(u.conversionToBase)}`}: <strong>{priceText(u.retailPrice)}</strong>
                {u.wholesalePrice && <span className="muted"> / {priceText(u.wholesalePrice)}</span>}
              </small>
            ))}
        </div>
      ),
    },
    { key: "cost", header: "AVG COST", align: "right", render: (p) => (p.averageCostKhr ? formatKhr(p.averageCostKhr) : <span className="muted">—</span>), hideOnMobile: true },
    { key: "stock", header: "STOCK", align: "right", render: (p) => <span className={p.stockOnHand < 0 ? "text-negative" : undefined}>{formatQuantity(p.stockOnHand, p.baseUnit.symbol)}</span> },
    { key: "status", header: "STATUS", render: (p) => (p.isActive ? <StockBadge status={p.stockStatus} /> : <ActiveBadge active={false} />) },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (p) => (
              <div className="row-actions">
                <button type="button" className="icon-button" title="Price history" aria-label={`Price history of ${p.name}`} onClick={(e) => (e.stopPropagation(), setHistoryFor(p))}>
                  <History size={15} />
                </button>
                {canEdit && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Edit ${p.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditor(p);
                    }}
                  >
                    <Pencil size={15} />
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    className="icon-button danger"
                    aria-label={`Delete ${p.name}`}
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (await confirm({ title: "Delete product?", message: `"${p.name}" will be permanently deleted. Products with stock history can only be deactivated.`, confirmLabel: "Delete", danger: true }))
                        remove.mutate(p.id);
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
      ),
    },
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
            {canEdit && (
              <button type="button" className="button button-secondary" onClick={() => setTool("bulk")}>
                <Percent size={15} /> Change prices
              </button>
            )}
            {canCreate && (
              <button type="button" className="button button-secondary" onClick={() => setTool("import")}>
                <FileUp size={15} /> Import
              </button>
            )}
            {canCreate && (
              <button type="button" className="button button-primary" onClick={() => openEditor(null)}>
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
                {c.parentName ? `${c.parentName} › ${c.name}` : c.name}
              </option>
            ))}
          </select>
          <select className="select-input" value={brandId} onChange={(e) => filter(setBrandId)(e.target.value)} aria-label="Brand">
            <option value="">All brands</option>
            {brands.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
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
          onRowClick={canEdit ? openEditor : undefined}
          empty={
            <span>
              <Package size={16} /> {debouncedSearch ? `No products match "${debouncedSearch}".` : "No products yet."}
            </span>
          }
        />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
      <ProductFormModal open={formOpen} product={editing} onClose={() => setFormOpen(false)} />
      <PriceHistoryModal product={historyFor} onClose={() => setHistoryFor(null)} />
      <BulkPriceModal open={tool === "bulk"} defaultCategoryId={categoryId} onClose={() => setTool(null)} />
      <ImportProductsModal open={tool === "import"} onClose={() => setTool(null)} />
    </>
  );
}
