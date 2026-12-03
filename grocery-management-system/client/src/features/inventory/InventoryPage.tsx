import { ADJUSTMENT_REASONS, MOVEMENT_TYPES, PERMISSIONS, type AdjustmentReason, type InventoryMovement, type Product, type StockAdjustment, type StockBatch } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, PackageMinus, PackageX, Pencil, ShieldAlert, ShieldCheck, SlidersHorizontal, Wallet } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { ExpiryBadge, MovementBadge, StockBadge } from "../../components/shared/StatusBadges";
import { DateRangeFilter, PageHeader, SearchInput, Spinner, StatCard, Tabs, Toolbar } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { FormError, SelectField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { toNumberOrUndefined, useAppMutation, useFormState } from "../../hooks/useForm";
import { inventoryApi, productsApi, reportsApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { daysAgo, formatDate, formatDateTime, formatKhr, formatQuantity, humanize, isoDay } from "../../lib/format";

const INVALIDATE = [["products"], ["inventory"], ["dashboard"], ["reports"]];

// What the user is doing → adjustment reason and the sign of the change.
const MODES = {
  count: { label: "I counted the shelf (set exact quantity)", reason: "COUNT_CORRECTION" },
  found: { label: "Found extra stock (add)", reason: "FOUND" },
  lost: { label: "Lost / stolen (remove)", reason: "LOST" },
  damaged: { label: "Damaged (write off)", reason: "DAMAGED" },
  expired: { label: "Expired (write off)", reason: "EXPIRED" },
} satisfies Record<string, { label: string; reason: AdjustmentReason }>;
type Mode = keyof typeof MODES;

function AdjustStockModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const form = useFormState({ mode: "count" as Mode, quantity: "", batchId: "", unitCost: "", expiryDate: "", notes: "" });
  useEffect(() => {
    if (product) form.reset({ mode: "count", quantity: "", batchId: "", unitCost: product.averageCostKhr ? String(Math.round(product.averageCostKhr)) : "", expiryDate: "", notes: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product]);

  const batches = useQuery({ queryKey: ["inventory", "batches", "product", product?.id], queryFn: () => inventoryApi.batches({ productId: product!.id, view: "in_stock", pageSize: 50 }), enabled: !!product?.trackExpiry });
  const adjust = useAppMutation(inventoryApi.adjust, { invalidate: INVALIDATE, success: "Stock updated" });

  if (!product) return null;

  const v = form.values;
  const entered = Number(v.quantity);
  const valid = v.quantity !== "" && !Number.isNaN(entered) && entered >= 0;
  const change = !valid ? 0 : v.mode === "count" ? entered - product.stockOnHand : v.mode === "found" ? entered : -entered;
  const step = product.baseUnit.allowsDecimal ? "0.001" : "1";
  const unit = product.baseUnit.symbol;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!valid || change === 0) return form.setFormError("This does not change the stock level.");
    try {
      await adjust.mutateAsync({
        reason: v.mode === "count" ? "COUNT_CORRECTION" : MODES[v.mode].reason,
        notes: v.notes || null,
        items: [
          {
            productId: product!.id,
            quantity: Math.round(change * 1000) / 1000,
            batchId: change < 0 && v.batchId ? v.batchId : null,
            unitCostKhr: change > 0 ? toNumberOrUndefined(v.unitCost) : undefined,
            expiryDate: change > 0 && v.expiryDate ? v.expiryDate : null,
          },
        ],
      });
      onClose();
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <Modal open onClose={onClose} title="Adjust stock" description={`${product.name} · on hand ${formatQuantity(product.stockOnHand, unit)}`} size="sm">
      <form className="form-stack" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <SelectField label="What happened?" {...form.bind("mode")}>
          {(Object.keys(MODES) as Mode[]).map((m) => (
            <option key={m} value={m}>
              {MODES[m].label}
            </option>
          ))}
        </SelectField>
        <TextField label={v.mode === "count" ? `Counted quantity (${unit})` : `Quantity (${unit})`} type="number" min={0} step={step} required autoFocus {...form.bind("quantity")} hint={valid && change !== 0 ? `${change > 0 ? "+" : ""}${formatQuantity(change, unit)} → ${formatQuantity(product.stockOnHand + change, unit)}` : undefined} />
        {change < 0 && product.trackExpiry && (
          <SelectField label="From batch" optional {...form.bind("batchId")} hint="Leave blank to take from the earliest-expiring batches">
            <option value="">Earliest expiry first</option>
            {batches.data?.data.map((b) => (
              <option key={b.id} value={b.id}>
                {b.batchNo ?? "No batch no."} · {b.expiryDate ? `exp ${formatDate(b.expiryDate)}` : "no expiry"} · {formatQuantity(b.quantityRemaining, unit)}
              </option>
            ))}
          </SelectField>
        )}
        {change > 0 && (
          <div className="form-row-2">
            <TextField label="Unit cost (៛)" type="number" min={0} step="1" {...form.bind("unitCost")} hint="Defaults to the average cost" />
            {product.trackExpiry && <TextField label="Expiry date" type="date" {...form.bind("expiryDate")} />}
          </div>
        )}
        <TextField label="Note" optional maxLength={1000} {...form.bind("notes")} placeholder="e.g. Weekly count, shelf 4" />
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={adjust.isPending}>
            {adjust.isPending ? "Saving…" : "Save adjustment"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function StockTab({ onAdjust, canAdjust }: { onAdjust: (p: Product) => void; canAdjust: boolean }) {
  const [params, setParams] = useSearchParams();
  const stock = params.get("stock") ?? "all";
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const debounced = useDebouncedValue(search);
  const query = { search: debounced, stock, active: true, sort: "stock", page, pageSize: 25 };
  const list = useQuery({ queryKey: ["products", "stock", query], queryFn: () => productsApi.list(query), placeholderData: keepPreviousData });

  const columns: Column<Product>[] = [
    {
      key: "product",
      header: "PRODUCT",
      render: (p) => (
        <div className="cell-stack">
          <strong>{p.name}</strong>
          <small>{p.sku}</small>
        </div>
      ),
    },
    { key: "stock", header: "ON HAND", align: "right", render: (p) => <strong className={p.stockOnHand < 0 ? "text-negative" : undefined}>{formatQuantity(p.stockOnHand, p.baseUnit.symbol)}</strong> },
    { key: "reorder", header: "REORDER AT", align: "right", render: (p) => formatQuantity(p.reorderLevel, p.baseUnit.symbol), hideOnMobile: true },
    { key: "cost", header: "AVG COST", align: "right", render: (p) => formatKhr(p.averageCostKhr), hideOnMobile: true },
    { key: "value", header: "VALUE", align: "right", render: (p) => formatKhr(Math.max(0, p.stockOnHand) * p.averageCostKhr), hideOnMobile: true },
    { key: "status", header: "STATUS", render: (p) => <StockBadge status={p.stockStatus} /> },
    ...(canAdjust
      ? [
          {
            key: "adjust",
            header: "",
            align: "right" as const,
            render: (p: Product) => (
              <button type="button" className="button button-secondary button-sm" onClick={(e) => (e.stopPropagation(), onAdjust(p))}>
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
        <SearchInput value={search} onChange={(value) => (setSearch(value), setPage(1))} placeholder="Search products" />
        <select
          className="select-input"
          value={stock}
          onChange={(e) => {
            setPage(1);
            setParams(e.target.value === "all" ? {} : { stock: e.target.value }, { replace: true });
          }}
          aria-label="Stock level"
        >
          <option value="all">Any stock level</option>
          <option value="low_stock">Low stock</option>
          <option value="out_of_stock">Out of stock</option>
          <option value="in_stock">In stock</option>
        </select>
      </Toolbar>
      <DataTable columns={columns} rows={list.data?.data} rowKey={(p) => p.id} loading={list.isFetching} error={list.error ? errorMessage(list.error) : null} onRetry={() => void list.refetch()} onRowClick={canAdjust ? onAdjust : undefined} empty="No products match." />
      <Pagination meta={list.data?.meta} onPage={setPage} />
    </>
  );
}

/** Correct a batch's number or expiry date, or hold it back from sale (quarantine) and release it. */
function BatchEditModal({ batch, mode, onClose }: { batch: StockBatch | null; mode: "edit" | "quarantine" | "release"; onClose: () => void }) {
  const [batchNo, setBatchNo] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mutation = useAppMutation((input: { id: string; status?: "ACTIVE" | "QUARANTINED"; batchNo?: string | null; expiryDate?: string | null; reason: string }) => inventoryApi.updateBatch(input.id, input), {
    invalidate: INVALIDATE,
    success: mode === "quarantine" ? "Batch quarantined" : mode === "release" ? "Batch released for sale" : "Batch updated",
  });

  useEffect(() => {
    if (!batch) return;
    setBatchNo(batch.batchNo ?? "");
    setExpiryDate(batch.expiryDate ?? "");
    setReason("");
    setError(null);
  }, [batch]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      if (mode === "edit") {
        await mutation.mutateAsync({
          id: batch!.id,
          batchNo: batchNo.trim() === (batch!.batchNo ?? "") ? undefined : batchNo.trim() || null,
          expiryDate: expiryDate === (batch!.expiryDate ?? "") ? undefined : expiryDate || null,
          reason,
        });
      } else await mutation.mutateAsync({ id: batch!.id, status: mode === "quarantine" ? "QUARANTINED" : "ACTIVE", reason });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const title = mode === "quarantine" ? "Quarantine batch" : mode === "release" ? "Release batch" : "Correct batch";
  const description =
    mode === "quarantine" ? "A quarantined batch can't be sold (recall, suspected damage) until it is released." : mode === "release" ? "The batch goes back on sale." : "Fix a batch number or expiry date entered wrongly at receiving.";
  return (
    <Modal open={!!batch} onClose={onClose} title={title} description={description} size="sm">
      {batch && (
        <form className="form-stack" onSubmit={submit}>
          <FormError message={error} />
          <div className="detail-grid">
            <div className="span-2">
              <span>Product</span>
              <strong>{batch.product.name}</strong>
            </div>
            <div>
              <span>Remaining</span>
              <strong>{formatQuantity(batch.quantityRemaining, batch.product.unitSymbol)}</strong>
            </div>
            <div>
              <span>Received</span>
              <strong>{formatDate(batch.receivedAt)}</strong>
            </div>
          </div>
          {mode === "edit" && (
            <div className="form-grid">
              <TextField label="Batch no." optional maxLength={80} value={batchNo} onChange={(e) => setBatchNo(e.target.value)} />
              <TextField label="Expiry date" type="date" optional value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
            </div>
          )}
          <TextField label="Reason" required minLength={3} maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={mode === "quarantine" ? "e.g. Supplier recall notice" : mode === "release" ? "e.g. Checked, packaging fine" : "e.g. Typo at receiving"} autoFocus />
          <div className="form-actions">
            <button type="button" className="button button-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={`button ${mode === "quarantine" ? "button-danger" : "button-primary"}`} disabled={mutation.isPending}>
              {mode === "quarantine" ? "Quarantine" : mode === "release" ? "Release" : "Save"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function BatchesTab({ canAdjust }: { canAdjust: boolean }) {
  const confirm = useConfirm();
  const [view, setView] = useState<"in_stock" | "expiring" | "expired" | "quarantined" | "all">("expiring");
  const [editing, setEditing] = useState<{ batch: StockBatch; mode: "edit" | "quarantine" | "release" } | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const debounced = useDebouncedValue(search);
  const query = { view, search: debounced, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["inventory", "batches", query], queryFn: () => inventoryApi.batches(query), placeholderData: keepPreviousData });
  const writeOff = useAppMutation(() => inventoryApi.writeOffExpired(), { invalidate: INVALIDATE, success: (a) => `Wrote off ${a.itemCount} expired batch(es) worth ${formatKhr(a.valueKhr)}`, toastErrors: true });

  const columns: Column<StockBatch>[] = [
    {
      key: "product",
      header: "PRODUCT",
      render: (b) => (
        <div className="cell-stack">
          <strong>{b.product.name}</strong>
          <small>
            {b.product.sku}
            {b.batchNo ? ` · batch ${b.batchNo}` : ""}
          </small>
        </div>
      ),
    },
    { key: "received", header: "RECEIVED", render: (b) => formatDate(b.receivedAt), hideOnMobile: true },
    { key: "expiry", header: "EXPIRY", render: (b) => (b.expiryDate ? formatDate(b.expiryDate) : <span className="muted">—</span>) },
    { key: "left", header: "REMAINING", align: "right", render: (b) => <strong>{formatQuantity(b.quantityRemaining, b.product.unitSymbol)}</strong> },
    { key: "of", header: "OF", align: "right", render: (b) => formatQuantity(b.quantityReceived, b.product.unitSymbol), hideOnMobile: true },
    { key: "cost", header: "VALUE", align: "right", render: (b) => formatKhr(b.quantityRemaining * b.unitCostKhr), hideOnMobile: true },
    { key: "status", header: "STATUS", render: (b) => <ExpiryBadge days={b.daysToExpiry} status={b.status} /> },
    ...(canAdjust
      ? [
          {
            key: "actions",
            header: "",
            align: "right" as const,
            render: (b: StockBatch) =>
              b.status === "DEPLETED" ? null : (
                <div className="row-actions">
                  <button type="button" className="icon-button" title="Correct batch no. or expiry" aria-label="Edit batch" onClick={() => setEditing({ batch: b, mode: "edit" })}>
                    <Pencil size={15} />
                  </button>
                  {b.status === "QUARANTINED" ? (
                    <button type="button" className="icon-button" title="Release for sale" aria-label="Release batch" onClick={() => setEditing({ batch: b, mode: "release" })}>
                      <ShieldCheck size={15} />
                    </button>
                  ) : (
                    <button type="button" className="icon-button danger" title="Quarantine (stop selling)" aria-label="Quarantine batch" onClick={() => setEditing({ batch: b, mode: "quarantine" })}>
                      <ShieldAlert size={15} />
                    </button>
                  )}
                </div>
              ),
          },
        ]
      : []),
  ];

  return (
    <>
      <Toolbar>
        <Tabs
          tabs={[
            { value: "expiring", label: "Expiring soon" },
            { value: "expired", label: "Expired" },
            { value: "quarantined", label: "Quarantined" },
            { value: "in_stock", label: "All in stock" },
            { value: "all", label: "History" },
          ]}
          value={view}
          onChange={(value) => (setView(value), setPage(1))}
        />
        <SearchInput value={search} onChange={(value) => (setSearch(value), setPage(1))} placeholder="Product or batch no." />
        {view === "expired" && canAdjust && !!list.data?.data.length && (
          <button
            type="button"
            className="button button-danger"
            disabled={writeOff.isPending}
            onClick={async () => {
              if (await confirm({ title: "Write off expired stock?", message: "Every expired batch with stock left is removed from inventory and recorded as an expiry loss.", confirmLabel: "Write off", danger: true })) writeOff.mutate(undefined);
            }}
          >
            <PackageX size={15} /> Write off all expired
          </button>
        )}
      </Toolbar>
      <DataTable
        columns={columns}
        rows={list.data?.data}
        rowKey={(b) => b.id}
        loading={list.isFetching}
        error={list.error ? errorMessage(list.error) : null}
        onRetry={() => void list.refetch()}
        empty={view === "expired" ? "Nothing has expired. 🎉" : view === "quarantined" ? "No batches are held back from sale." : "No batches here."}
      />
      <Pagination meta={list.data?.meta} onPage={setPage} />
      <BatchEditModal batch={editing?.batch ?? null} mode={editing?.mode ?? "edit"} onClose={() => setEditing(null)} />
    </>
  );
}

function MovementsTab() {
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [range, setRange] = useState({ from: daysAgo(6), to: isoDay() });
  const [page, setPage] = useState(1);
  const debounced = useDebouncedValue(search);
  const query = { type, search: debounced, ...range, page, pageSize: 30 };
  const list = useQuery({ queryKey: ["inventory", "movements", query], queryFn: () => inventoryApi.movements(query), placeholderData: keepPreviousData });

  const columns: Column<InventoryMovement>[] = [
    { key: "date", header: "WHEN", render: (m) => formatDateTime(m.movementAt) },
    {
      key: "product",
      header: "PRODUCT",
      render: (m) => (
        <div className="cell-stack">
          <strong>{m.product.name}</strong>
          <small>{[m.batchNo && `batch ${m.batchNo}`, m.notes].filter(Boolean).join(" · ") || m.product.sku}</small>
        </div>
      ),
    },
    { key: "type", header: "TYPE", render: (m) => <MovementBadge type={m.type} /> },
    { key: "qty", header: "CHANGE", align: "right", render: (m) => <strong className={m.quantity < 0 ? "text-negative" : "text-positive"}>{`${m.quantity > 0 ? "+" : ""}${formatQuantity(m.quantity, m.product.unitSymbol)}`}</strong> },
    { key: "balance", header: "BALANCE", align: "right", render: (m) => formatQuantity(m.balanceAfter, m.product.unitSymbol), hideOnMobile: true },
    { key: "cost", header: "UNIT COST", align: "right", render: (m) => formatKhr(m.unitCostKhr), hideOnMobile: true },
    { key: "by", header: "BY", render: (m) => m.createdBy, hideOnMobile: true },
  ];

  return (
    <>
      <Toolbar>
        <SearchInput value={search} onChange={(value) => (setSearch(value), setPage(1))} placeholder="Product name or SKU" />
        <select className="select-input" value={type} onChange={(e) => (setType(e.target.value), setPage(1))} aria-label="Movement type">
          <option value="">All movements</option>
          {MOVEMENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {humanize(t)}
            </option>
          ))}
        </select>
        <DateRangeFilter {...range} onChange={(r) => (setRange(r), setPage(1))} />
      </Toolbar>
      <DataTable columns={columns} rows={list.data?.data} rowKey={(m) => m.id} loading={list.isFetching} error={list.error ? errorMessage(list.error) : null} onRetry={() => void list.refetch()} empty="No stock movements in this period." />
      <Pagination meta={list.data?.meta} onPage={setPage} />
    </>
  );
}

function AdjustmentsTab() {
  const [reason, setReason] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const query = { reason, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["inventory", "adjustments", query], queryFn: () => inventoryApi.adjustments(query), placeholderData: keepPreviousData });
  const detail = useQuery({ queryKey: ["inventory", "adjustment", selected], queryFn: () => inventoryApi.adjustment(selected!), enabled: !!selected });

  const columns: Column<StockAdjustment>[] = [
    { key: "no", header: "NUMBER", render: (a) => <span className="order-id">{a.adjustmentNo}</span> },
    { key: "date", header: "DATE", render: (a) => formatDateTime(a.adjustmentDate) },
    { key: "reason", header: "REASON", render: (a) => humanize(a.reason) },
    { key: "items", header: "ITEMS", align: "right", render: (a) => a.itemCount },
    { key: "value", header: "VALUE", align: "right", render: (a) => <span className={a.valueKhr < 0 ? "text-negative" : undefined}>{formatKhr(a.valueKhr)}</span> },
    { key: "by", header: "BY", render: (a) => a.createdBy, hideOnMobile: true },
    { key: "notes", header: "NOTE", render: (a) => a.notes ?? <span className="muted">—</span>, hideOnMobile: true },
  ];

  return (
    <>
      <Toolbar>
        <select className="select-input" value={reason} onChange={(e) => (setReason(e.target.value), setPage(1))} aria-label="Reason">
          <option value="">All reasons</option>
          {ADJUSTMENT_REASONS.map((r) => (
            <option key={r} value={r}>
              {humanize(r)}
            </option>
          ))}
        </select>
      </Toolbar>
      <DataTable columns={columns} rows={list.data?.data} rowKey={(a) => a.id} loading={list.isFetching} error={list.error ? errorMessage(list.error) : null} onRetry={() => void list.refetch()} onRowClick={(a) => setSelected(a.id)} empty="No adjustments yet." />
      <Pagination meta={list.data?.meta} onPage={setPage} />
      <Modal open={!!selected} onClose={() => setSelected(null)} title={detail.data ? `Adjustment ${detail.data.adjustmentNo}` : "Adjustment"} description={detail.data ? `${humanize(detail.data.reason)} · ${formatDateTime(detail.data.adjustmentDate)} · ${detail.data.createdBy}` : undefined} size="md">
        {detail.isPending && <Spinner />}
        {detail.data && (
          <ul className="plain-list">
            {detail.data.items?.map((item) => (
              <li key={item.id}>
                <span>
                  {item.product.name}
                  {item.batchNo && <small className="muted"> · batch {item.batchNo}</small>}
                </span>
                <strong className={item.quantityDelta < 0 ? "text-negative" : "text-positive"}>
                  {item.quantityDelta > 0 ? "+" : ""}
                  {formatQuantity(item.quantityDelta, item.product.unitSymbol)} · {formatKhr(item.quantityDelta * item.unitCostKhr)}
                </strong>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}

type Tab = "stock" | "batches" | "movements" | "adjustments";

export function InventoryPage() {
  const { can } = useAuth();
  const canAdjust = can(PERMISSIONS.INVENTORY_ADJUST);
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get("tab") === "batches" ? "batches" : "stock");
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const report = useQuery({ queryKey: ["reports", "inventory"], queryFn: reportsApi.inventory, enabled: can(PERMISSIONS.REPORTS_VIEW, PERMISSIONS.INVENTORY_VIEW) });
  const t = report.data?.totals;

  return (
    <>
      <PageHeader eyebrow="STOCK" title="Inventory" description="Stock on hand, expiry batches and every stock movement" />
      {t && (
        <section className="metric-grid metric-grid-4">
          <StatCard label="Stock value (cost)" value={formatKhr(t.valueKhr)} icon={Wallet} note={`${t.productCount} products · retail ${formatKhr(t.retailValueKhr)}`} />
          <StatCard label="Low / out of stock" value={`${t.lowStock} / ${t.outOfStock}`} icon={AlertTriangle} tone="amber" />
          <StatCard label="Expiring soon" value={t.expiringSoon} icon={CalendarClock} tone="amber" note="batches" />
          <StatCard label="Expired on shelf" value={t.expired} icon={PackageMinus} tone="red" note={t.damagedKhr ? `${formatKhr(t.damagedKhr)} written off this month` : "batches"} />
        </section>
      )}
      <section className="panel list-panel">
        <div className="panel-tabs">
          <Tabs
            tabs={[
              { value: "stock", label: "Stock levels" },
              { value: "batches", label: "Batches & expiry" },
              { value: "movements", label: "Movements" },
              { value: "adjustments", label: "Adjustments" },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>
        {tab === "stock" && <StockTab onAdjust={setAdjusting} canAdjust={canAdjust} />}
        {tab === "batches" && <BatchesTab canAdjust={canAdjust} />}
        {tab === "movements" && <MovementsTab />}
        {tab === "adjustments" && <AdjustmentsTab />}
      </section>
      <AdjustStockModal product={adjusting} onClose={() => setAdjusting(null)} />
    </>
  );
}
