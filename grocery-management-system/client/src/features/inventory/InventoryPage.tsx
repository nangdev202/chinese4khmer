import { PERMISSIONS, type InventoryMovement, type Product } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Boxes, History, PackageMinus, SlidersHorizontal } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { MovementBadge, StockBadge } from "../../components/shared/StatusBadges";
import { PageHeader, SearchInput, StatCard, Tabs, Toolbar } from "../../components/ui/Common";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { FormError, SelectField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { inventoryApi, productsApi, reportsApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDateTime, formatMoney, formatQuantity } from "../../lib/format";

function AdjustStockModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const form = useFormState({ mode: "count", quantity: "", note: "" });
  useEffect(() => {
    if (product) form.reset({ mode: "count", quantity: "", note: "" });
  }, [product]);

  const adjust = useAppMutation(inventoryApi.adjust, { invalidate: [["products"], ["inventory"], ["dashboard"]], success: "Stock updated" });

  if (!product) return <Modal open={false} onClose={onClose} title="">{null}</Modal>;

  const entered = Number(form.values.quantity);
  const valid = form.values.quantity !== "" && !Number.isNaN(entered);
  const change = !valid ? 0 : form.values.mode === "count" ? entered - product.stockQuantity : form.values.mode === "add" ? entered : -entered;
  const after = product.stockQuantity + change;
  const step = product.unit.allowsDecimal ? "0.001" : "1";

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!valid || change === 0) {
      form.setFormError("This does not change the stock level.");
      return;
    }
    try {
      await adjust.mutateAsync({
        productId: product!.id,
        type: form.values.mode === "damage" ? "DAMAGE" : "ADJUSTMENT",
        quantity: form.values.mode === "damage" ? entered : Math.round(change * 1000) / 1000,
        note: form.values.note || (form.values.mode === "count" ? "Stock count" : null),
      });
      onClose();
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <Modal open onClose={onClose} title="Adjust stock" description={`${product.name} · currently ${formatQuantity(product.stockQuantity, product.unit.shortName)}`} size="sm">
      <form className="form-stack" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <SelectField label="What happened?" {...form.bind("mode")}>
          <option value="count">I counted the shelf (set exact quantity)</option>
          <option value="add">Found extra stock (add)</option>
          <option value="remove">Correction (remove)</option>
          <option value="damage">Damaged, expired, or stolen (write off)</option>
        </SelectField>
        <TextField label={form.values.mode === "count" ? `Counted quantity (${product.unit.shortName})` : `Quantity (${product.unit.shortName})`} type="number" inputMode="decimal" min="0" step={step} required autoFocus {...form.bind("quantity")} />
        <TextField label="Note" optional maxLength={300} placeholder="e.g. Weekly count, dropped crate" {...form.bind("note")} />
        {valid && (
          <div className={`adjust-preview${after < 0 ? " negative" : ""}`}>
            <span>
              {change >= 0 ? "+" : ""}
              {formatQuantity(Math.round(change * 1000) / 1000, product.unit.shortName)}
            </span>
            <span>
              New level: <strong>{formatQuantity(Math.round(after * 1000) / 1000, product.unit.shortName)}</strong>
            </span>
          </div>
        )}
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={adjust.isPending || after < 0}>
            {adjust.isPending ? "Saving…" : "Save adjustment"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function StockLevels() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const stock = params.get("stock") ?? "all";
  const debouncedSearch = useDebouncedValue(search);
  const query = { search: debouncedSearch, stock, active: true, page, pageSize: 25, sort: stock === "all" ? "name" : "stock" };
  const list = useQuery({ queryKey: ["products", "inventory", query], queryFn: () => productsApi.list(query), placeholderData: keepPreviousData });

  const columns: Column<Product>[] = [
    {
      key: "name",
      header: "PRODUCT",
      render: (p) => (
        <div className="cell-stack">
          <strong>{p.name}</strong>
          <small>
            {p.sku} · {p.category.name}
          </small>
        </div>
      ),
    },
    { key: "stock", header: "ON HAND", align: "right", render: (p) => <strong>{formatQuantity(p.stockQuantity, p.unit.shortName)}</strong> },
    { key: "reorder", header: "REORDER AT", align: "right", render: (p) => formatQuantity(p.reorderLevel, p.unit.shortName), hideOnMobile: true },
    { key: "value", header: "STOCK VALUE", align: "right", render: (p) => formatMoney(Math.max(0, p.stockQuantity) * p.costPrice), hideOnMobile: true },
    { key: "status", header: "STATUS", render: (p) => <StockBadge status={p.stockStatus} /> },
    ...(can(PERMISSIONS.INVENTORY_ADJUST)
      ? [
          {
            key: "actions",
            header: "",
            align: "right" as const,
            render: (p: Product) => (
              <button type="button" className="button button-secondary button-sm" onClick={(e) => (e.stopPropagation(), setAdjusting(p))}>
                <SlidersHorizontal size={14} /> Adjust
              </button>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <Toolbar>
        <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Search name, SKU, or barcode" />
        <select
          className="select-input"
          value={stock}
          onChange={(e) => {
            setParams(e.target.value === "all" ? {} : { stock: e.target.value });
            setPage(1);
          }}
          aria-label="Stock level"
        >
          <option value="all">All stock levels</option>
          <option value="low_stock">Low stock</option>
          <option value="out_of_stock">Out of stock</option>
          <option value="in_stock">In stock</option>
        </select>
      </Toolbar>
      <DataTable
        columns={columns}
        rows={list.data?.data}
        rowKey={(p) => p.id}
        loading={list.isFetching}
        error={list.error ? errorMessage(list.error) : null}
        onRetry={() => void list.refetch()}
        empty={stock === "all" ? "No products yet." : "Nothing here. Stock levels look healthy."}
      />
      <Pagination meta={list.data?.meta} onPage={setPage} />
      <AdjustStockModal product={adjusting} onClose={() => setAdjusting(null)} />
    </>
  );
}

function Movements() {
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const query = { type, page, pageSize: 30 };
  const list = useQuery({ queryKey: ["inventory", "movements", query], queryFn: () => inventoryApi.movements(query), placeholderData: keepPreviousData });

  const columns: Column<InventoryMovement>[] = [
    { key: "date", header: "WHEN", render: (m) => formatDateTime(m.createdAt) },
    {
      key: "product",
      header: "PRODUCT",
      render: (m) => (
        <div className="cell-stack">
          <strong>{m.product.name}</strong>
          <small>{m.product.sku}</small>
        </div>
      ),
    },
    { key: "type", header: "TYPE", render: (m) => <MovementBadge type={m.type} /> },
    {
      key: "qty",
      header: "CHANGE",
      align: "right",
      render: (m) => (
        <strong className={m.quantity >= 0 ? "text-positive" : "text-negative"}>
          {m.quantity >= 0 ? "+" : ""}
          {formatQuantity(m.quantity, m.product.unit)}
        </strong>
      ),
    },
    { key: "balance", header: "BALANCE", align: "right", render: (m) => formatQuantity(m.balanceAfter, m.product.unit), hideOnMobile: true },
    { key: "note", header: "NOTE", render: (m) => <span className="muted">{m.note ?? "—"}</span>, hideOnMobile: true },
    { key: "user", header: "BY", render: (m) => m.user?.name ?? "—", hideOnMobile: true },
  ];

  return (
    <>
      <Toolbar>
        <select className="select-input" value={type} onChange={(e) => (setType(e.target.value), setPage(1))} aria-label="Movement type">
          <option value="">All movements</option>
          <option value="PURCHASE">Received</option>
          <option value="SALE">Sold</option>
          <option value="SALE_RETURN">Customer returns</option>
          <option value="ADJUSTMENT">Adjustments</option>
          <option value="DAMAGE">Write-offs</option>
        </select>
      </Toolbar>
      <DataTable columns={columns} rows={list.data?.data} rowKey={(m) => m.id} loading={list.isFetching} error={list.error ? errorMessage(list.error) : null} empty="No stock movements yet." />
      <Pagination meta={list.data?.meta} onPage={setPage} />
    </>
  );
}

export function InventoryPage() {
  const [tab, setTab] = useState<"levels" | "movements">("levels");
  const summary = useQuery({ queryKey: ["inventory", "report"], queryFn: reportsApi.inventory });
  const t = summary.data?.totals;

  return (
    <>
      <PageHeader eyebrow="STOCK" title="Inventory" description="Stock on hand, adjustments, and the full movement history" />
      <section className="metric-grid metric-grid-4">
        <StatCard label="Products tracked" value={t?.products ?? "—"} icon={Boxes} />
        <StatCard label="Stock value (cost)" value={t ? formatMoney(t.costValue) : "—"} icon={History} tone="purple" note={t ? `retail ${formatMoney(t.retailValue)}` : undefined} />
        <StatCard label="Low stock" value={t?.lowStock ?? "—"} icon={PackageMinus} tone="amber" />
        <StatCard label="Out of stock" value={t?.outOfStock ?? "—"} icon={PackageMinus} tone="red" />
      </section>
      <section className="panel list-panel section-gap">
        <Tabs
          tabs={[
            { value: "levels", label: "Stock levels" },
            { value: "movements", label: "Movement history" },
          ]}
          value={tab}
          onChange={setTab}
        />
        {tab === "levels" ? <StockLevels /> : <Movements />}
      </section>
    </>
  );
}
