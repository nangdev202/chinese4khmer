import { PERMISSIONS, type CurrencyCode, type Product, type PurchaseInput, type PurchaseOrder } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Ban, HandCoins, PackageCheck, Send, Sparkles, Trash2, Undo2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { useStoreSettings } from "../../app/SettingsProvider";
import { PaymentForm } from "../../components/shared/PaymentForm";
import { PaymentStatusBadge, PurchaseStatusBadge } from "../../components/shared/StatusBadges";
import { Spinner } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { FormError, SelectField, TextAreaField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation } from "../../hooks/useForm";
import { productsApi, purchasesApi, suppliersApi } from "../../lib/api";
import { ApiRequestError, errorMessage } from "../../lib/api-client";
import { formatDate, formatDateTime, formatKhr, formatMoney, formatQuantity, isoDay } from "../../lib/format";

type Line = { key: string; productUnitId: string; productName: string; sku: string; unitSymbol: string; conversion: number; allowsDecimal: boolean; stockBase: number; baseSymbol: string; quantity: string; unitCost: string };

const INVALIDATE = [["purchases"], ["products"], ["inventory"], ["dashboard"], ["finance"], ["suppliers"]];

/** The largest purchasable unit (e.g. the carton) with a suggested quantity to get above the reorder level. */
function lineFromProduct(p: Product, currency: CurrencyCode, rate: number): Line | null {
  const unit = [...p.units].filter((u) => u.canPurchase).sort((a, b) => b.conversionToBase - a.conversionToBase)[0];
  if (!unit) return null;
  const neededBase = Math.max(unit.conversionToBase, p.reorderLevel * 2 - p.stockOnHand);
  const costKhr = p.averageCostKhr * unit.conversionToBase;
  return {
    key: unit.id,
    productUnitId: unit.id,
    productName: p.name,
    sku: p.sku,
    unitSymbol: unit.unitSymbol,
    conversion: unit.conversionToBase,
    allowsDecimal: unit.allowsDecimal,
    stockBase: p.stockOnHand,
    baseSymbol: p.baseUnit.symbol,
    quantity: String(Math.max(1, Math.ceil(neededBase / unit.conversionToBase))),
    unitCost: costKhr ? (currency === "USD" ? (costKhr / rate).toFixed(2) : String(Math.round(costKhr))) : "",
  };
}

function ProductAdder({ onAdd }: { onAdd: (p: Product) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const debounced = useDebouncedValue(query, 250);
  const results = useQuery({ queryKey: ["products", "picker", debounced], queryFn: () => productsApi.list({ search: debounced, active: true, pageSize: 8 }), enabled: open && debounced.length > 0 });
  return (
    <div className="combo combo-wide">
      <input value={query} onChange={(e) => (setQuery(e.target.value), setOpen(true))} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} placeholder="Add a product: search by name, SKU, or barcode" aria-label="Add product" />
      {open && debounced && (
        <ul className="combo-list">
          {results.data?.data.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onAdd(p);
                  setQuery("");
                }}
              >
                <strong>{p.name}</strong>
                <small>
                  {p.sku} · {formatQuantity(p.stockOnHand, p.baseUnit.symbol)} in stock · avg cost {formatKhr(p.averageCostKhr)}
                </small>
              </button>
            </li>
          ))}
          {results.data?.data.length === 0 && <li className="combo-empty">No matches</li>}
        </ul>
      )}
    </div>
  );
}

// ─── Receive / pay / return dialogs ──────────────────────────────────────────

function ReceiveModal({ purchase, open, onClose }: { purchase: PurchaseOrder; open: boolean; onClose: () => void }) {
  const items = (purchase.items ?? []).filter((i) => i.quantity - i.quantityReceived > 0);
  const [rows, setRows] = useState<Record<string, { quantity: string; batchNo: string; expiryDate: string }>>({});
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) setRows(Object.fromEntries(items.map((i) => [i.id, { quantity: String(i.quantity - i.quantityReceived), batchNo: "", expiryDate: "" }])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, purchase]);
  const receive = useAppMutation(() => purchasesApi.receive(purchase.id, { items: items.filter((i) => Number(rows[i.id]?.quantity) > 0).map((i) => ({ purchaseItemId: i.id, quantity: Number(rows[i.id]!.quantity), batchNo: rows[i.id]!.batchNo || null, expiryDate: rows[i.id]!.expiryDate || null })) }), {
    invalidate: INVALIDATE,
    success: "Delivery received into stock",
  });
  const set = (id: string, patch: Partial<{ quantity: string; batchNo: string; expiryDate: string }>) => setRows((r) => ({ ...r, [id]: { ...r[id]!, ...patch } }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await receive.mutateAsync(undefined);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Receive delivery" description="Enter what actually arrived. Each line becomes a stock batch; expiry dates drive first-expiry-first-out selling." size="xl">
      <form className="form-stack" onSubmit={submit}>
        <FormError message={error} />
        <div className="table-scroll">
          <table className="editor-table">
            <thead>
              <tr>
                <th>PRODUCT</th>
                <th className="align-right">OUTSTANDING</th>
                <th>RECEIVED NOW</th>
                <th>BATCH NO.</th>
                <th>EXPIRY</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td>
                    <div className="cell-stack">
                      <strong>{i.product.name}</strong>
                      <small>
                        {i.product.sku} · {formatMoney(i.unitCost, purchase.currencyCode)} / {i.unitSymbol}
                      </small>
                    </div>
                  </td>
                  <td className="align-right">{formatQuantity(i.quantity - i.quantityReceived, i.unitSymbol)}</td>
                  <td>
                    <input type="number" min={0} max={i.quantity - i.quantityReceived} step="any" className="input-sm" value={rows[i.id]?.quantity ?? ""} onChange={(e) => set(i.id, { quantity: e.target.value })} aria-label={`Received quantity of ${i.product.name}`} />
                  </td>
                  <td>
                    <input value={rows[i.id]?.batchNo ?? ""} onChange={(e) => set(i.id, { batchNo: e.target.value })} placeholder="Optional" aria-label="Batch number" />
                  </td>
                  <td>
                    <input type="date" min={isoDay()} value={rows[i.id]?.expiryDate ?? ""} onChange={(e) => set(i.id, { expiryDate: e.target.value })} required={i.product.trackExpiry && Number(rows[i.id]?.quantity) > 0} aria-label="Expiry date" />
                    {i.product.trackExpiry && <small className="muted"> required</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={receive.isPending}>
            <PackageCheck size={15} /> {receive.isPending ? "Receiving…" : "Receive into stock"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ReturnModal({ purchase, open, onClose }: { purchase: PurchaseOrder; open: boolean; onClose: () => void }) {
  const lines = (purchase.receipts ?? []).flatMap((r) => r.items.filter((i) => i.returnableBase > 0).map((i) => ({ ...i, receiptNo: r.receiptNo })));
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mutation = useAppMutation(() => purchasesApi.returnGoods(purchase.id, { reason: reason || null, items: lines.filter((l) => Number(quantities[l.id]) > 0).map((l) => ({ goodsReceiptItemId: l.id, quantityBase: Number(quantities[l.id]) })) }), {
    invalidate: INVALIDATE,
    success: "Goods returned to supplier",
  });
  const value = lines.reduce((s, l) => s + (Number(quantities[l.id]) || 0) * l.unitCostKhr, 0);

  return (
    <Modal open={open} onClose={onClose} title="Return to supplier" description="Stock leaves the exact batch it arrived in. The amount owed to the supplier goes down." size="lg">
      <form
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutateAsync(undefined).then(onClose, (err: unknown) => setError(errorMessage(err)));
        }}
      >
        <FormError message={error} />
        {lines.length === 0 && <p className="muted">Nothing received on this order can be returned.</p>}
        <ul className="plain-list">
          {lines.map((l) => (
            <li key={l.id}>
              <span>
                <strong>{l.productName}</strong> · {l.receiptNo}
                {l.batchNo && ` · batch ${l.batchNo}`}
                {l.expiryDate && ` · exp ${formatDate(l.expiryDate)}`}
                <br />
                <small className="muted">
                  up to {formatQuantity(l.returnableBase)} base units at {formatKhr(l.unitCostKhr)}
                </small>
              </span>
              <input type="number" min={0} max={l.returnableBase} step="any" className="input-sm" value={quantities[l.id] ?? ""} onChange={(e) => setQuantities((q) => ({ ...q, [l.id]: e.target.value }))} aria-label={`Return quantity of ${l.productName}`} />
            </li>
          ))}
        </ul>
        <TextField label="Reason" optional value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Damaged in transit" />
        <div className="form-actions">
          <span className="muted">Credit {formatKhr(value)}</span>
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-danger" disabled={mutation.isPending || value <= 0}>
            {mutation.isPending ? "Saving…" : "Return goods"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Editor ──────────────────────────────────────────────────────────────────

export function PurchaseEditorPage() {
  const { id } = useParams();
  const isNew = !id || id === "new";
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const { usdRate } = useStoreSettings();
  const canWrite = can(PERMISSIONS.PURCHASES_CREATE);

  const existing = useQuery({ queryKey: ["purchases", "detail", id], queryFn: () => purchasesApi.get(id!), enabled: !isNew });
  const suppliers = useQuery({ queryKey: ["suppliers", "options"], queryFn: () => suppliersApi.list({ active: true, pageSize: 100 }) });

  const [supplierId, setSupplierId] = useState("");
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>("KHR");
  const [exchangeRate, setExchangeRate] = useState(String(usdRate));
  const [orderDate, setOrderDate] = useState(isoDay());
  const [expectedAt, setExpectedAt] = useState("");
  const [notes, setNotes] = useState("");
  const [discount, setDiscount] = useState("0");
  const [tax, setTax] = useState("0");
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"receive" | "pay" | "return" | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  useEffect(() => {
    const p = existing.data;
    if (!p) return;
    setSupplierId(p.supplier.id);
    setCurrencyCode(p.currencyCode);
    setExchangeRate(String(p.exchangeRate));
    setOrderDate(p.orderDate.slice(0, 10));
    setExpectedAt(p.expectedAt?.slice(0, 10) ?? "");
    setNotes(p.notes ?? "");
    setDiscount(String(p.discount));
    setTax(String(p.tax));
    setLines(
      (p.items ?? []).map((i) => ({
        key: i.id,
        productUnitId: i.productUnitId,
        productName: i.product.name,
        sku: i.product.sku,
        unitSymbol: i.unitSymbol,
        conversion: i.conversionToBase,
        allowsDecimal: true,
        stockBase: 0,
        baseSymbol: "",
        quantity: String(i.quantity),
        unitCost: String(i.unitCost),
      })),
    );
  }, [existing.data]);

  const purchase = existing.data;
  const editable = canWrite && (isNew || purchase?.status === "DRAFT" || purchase?.status === "ORDERED");
  const receivable = can(PERMISSIONS.PURCHASES_RECEIVE) && purchase && ["DRAFT", "ORDERED", "PARTIALLY_RECEIVED"].includes(purchase.status);

  const save = useAppMutation((input: PurchaseInput) => (isNew ? purchasesApi.create(input) : purchasesApi.update(id!, input)), { invalidate: INVALIDATE });
  const order = useAppMutation(purchasesApi.order, { invalidate: INVALIDATE, success: "Marked as ordered", toastErrors: true });
  const cancel = useAppMutation(purchasesApi.cancel, { invalidate: INVALIDATE, success: "Purchase order cancelled", toastErrors: true });
  const remove = useAppMutation(purchasesApi.remove, { invalidate: INVALIDATE, success: "Draft deleted", toastErrors: true });
  const pay = useAppMutation((input: Parameters<typeof purchasesApi.pay>[1]) => purchasesApi.pay(id!, input), { invalidate: INVALIDATE, success: "Supplier payment recorded" });

  const rate = currencyCode === "USD" ? Number(exchangeRate) || usdRate : 1;
  const money = (value: number) => formatMoney(value, currencyCode);
  const subtotal = lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0);
  const total = Math.max(0, subtotal - (Number(discount) || 0) + (Number(tax) || 0));

  function addProduct(p: Product) {
    const line = lineFromProduct(p, currencyCode, rate);
    if (!line) return toast.error(`${p.name} has no purchasable unit`);
    if (lines.some((l) => l.productUnitId === line.productUnitId)) return toast.error(`${p.name} is already on this order`);
    setLines((current) => [...current, line]);
  }

  async function addLowStock() {
    const [low, out] = await Promise.all([productsApi.list({ stock: "low_stock", active: true, pageSize: 100 }), productsApi.list({ stock: "out_of_stock", active: true, pageSize: 100 })]);
    const toAdd = [...out.data, ...low.data].map((p) => lineFromProduct(p, currencyCode, rate)).filter((l): l is Line => !!l && !lines.some((x) => x.productUnitId === l.productUnitId));
    if (toAdd.length === 0) toast.success("No low-stock products to add");
    else setLines((current) => [...current, ...toAdd]);
  }

  const update = (key: string, patch: Partial<Line>) => setLines((current) => current.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  function buildInput(): PurchaseInput {
    return {
      supplierId,
      orderDate,
      expectedAt: expectedAt || null,
      currencyCode,
      exchangeRate: currencyCode === "USD" ? Number(exchangeRate) || undefined : undefined,
      discount: Number(discount) || 0,
      tax: Number(tax) || 0,
      notes: notes || null,
      items: lines.map((l) => ({ productUnitId: l.productUnitId, quantity: Number(l.quantity), unitCost: Number(l.unitCost) })),
    };
  }

  async function persist() {
    setError(null);
    try {
      const saved = await save.mutateAsync(buildInput());
      if (isNew) navigate(`/purchases/${saved.id}`, { replace: true });
      return saved;
    } catch (err) {
      setError(err instanceof ApiRequestError && err.details?.length ? `${err.details[0]!.path.join(" › ")}: ${err.details[0]!.message}` : errorMessage(err));
      return null;
    }
  }

  async function handleSave() {
    if (await persist()) toast.success(isNew ? "Purchase order created" : "Changes saved");
  }

  async function handleOrder() {
    const saved = await persist();
    if (saved) await order.mutateAsync(saved.id).catch(() => undefined);
  }

  async function handleReceive() {
    if (editable && !(await persist())) return;
    setDialog("receive");
  }

  if (!isNew && existing.isPending) return <Spinner />;
  if (!isNew && existing.error) return <div className="alert alert-error">{errorMessage(existing.error)}</div>;

  const busy = save.isPending || order.isPending || cancel.isPending;

  return (
    <>
      <div className="page-heading">
        <div>
          <Link to="/purchases" className="back-link">
            <ArrowLeft size={14} /> Purchase orders
          </Link>
          <h1>
            {isNew ? "New purchase order" : purchase?.purchaseNo} {purchase && <PurchaseStatusBadge status={purchase.status} />} {purchase && purchase.receivedKhr > 0 && <PaymentStatusBadge status={purchase.paymentStatus} />}
          </h1>
          {purchase && (
            <p>
              Ordered {formatDate(purchase.orderDate)} by {purchase.createdBy}
              {purchase.expectedAt ? ` · expected ${formatDate(purchase.expectedAt)}` : ""}
            </p>
          )}
        </div>
        <div className="page-actions">
          {editable && !isNew && purchase?.status === "DRAFT" && (
            <button
              type="button"
              className="button button-secondary danger-text"
              onClick={async () => {
                if (await confirm({ title: "Delete draft?", message: "This draft purchase order will be permanently deleted.", confirmLabel: "Delete", danger: true })) {
                  await remove.mutateAsync(id!);
                  navigate("/purchases");
                }
              }}
            >
              <Trash2 size={15} /> Delete
            </button>
          )}
          {editable && !isNew && (
            <button
              type="button"
              className="button button-secondary"
              onClick={async () => {
                if (await confirm({ title: "Cancel purchase order?", message: "It will be kept for your records but can no longer be received.", confirmLabel: "Cancel order", danger: true })) cancel.mutate(id!);
              }}
            >
              <Ban size={15} /> Cancel order
            </button>
          )}
          {editable && (
            <button type="button" className="button button-secondary" onClick={() => void handleSave()} disabled={busy}>
              Save {isNew || purchase?.status === "DRAFT" ? "draft" : "changes"}
            </button>
          )}
          {editable && (isNew || purchase?.status === "DRAFT") && (
            <button type="button" className="button button-secondary" onClick={() => void handleOrder()} disabled={busy || lines.length === 0}>
              <Send size={15} /> Mark ordered
            </button>
          )}
          {purchase && purchase.receivedKhr > 0 && can(PERMISSIONS.PURCHASES_RECEIVE) && (
            <button type="button" className="button button-secondary" onClick={() => setDialog("return")}>
              <Undo2 size={15} /> Return
            </button>
          )}
          {purchase && purchase.balanceKhr > 0 && can(PERMISSIONS.PURCHASES_PAY) && (
            <button type="button" className="button button-secondary" onClick={() => (setPayError(null), setDialog("pay"))}>
              <HandCoins size={15} /> Pay supplier
            </button>
          )}
          {receivable && (
            <button type="button" className="button button-primary" onClick={() => void handleReceive()} disabled={busy || lines.length === 0}>
              <PackageCheck size={15} /> Receive
            </button>
          )}
        </div>
      </div>

      <FormError message={error} />

      <div className="editor-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Items</h2>
              <p>{lines.length} line(s)</p>
            </div>
            {editable && (
              <button type="button" className="button button-secondary button-sm" onClick={() => void addLowStock()}>
                <Sparkles size={14} /> Add low-stock items
              </button>
            )}
          </div>
          {editable && <ProductAdder onAdd={addProduct} />}
          <div className="table-scroll">
            <table className="editor-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th className="align-right">QUANTITY</th>
                  {purchase && <th className="align-right">RECEIVED</th>}
                  <th className="align-right">UNIT COST ({currencyCode === "USD" ? "$" : "៛"})</th>
                  <th className="align-right">LINE TOTAL</th>
                  {editable && <th />}
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 && (
                  <tr>
                    <td colSpan={6} className="empty-cell">
                      No items yet. Search above or add everything that is running low.
                    </td>
                  </tr>
                )}
                {lines.map((l) => {
                  const item = purchase?.items?.find((i) => i.id === l.key);
                  return (
                    <tr key={l.key}>
                      <td>
                        <div className="cell-stack">
                          <strong>{l.productName}</strong>
                          <small>
                            {l.sku}
                            {l.conversion !== 1 && ` · ${l.unitSymbol} = ${formatQuantity(l.conversion)} base units`}
                            {isNew && l.baseSymbol ? ` · ${formatQuantity(l.stockBase, l.baseSymbol)} in stock` : ""}
                          </small>
                        </div>
                      </td>
                      <td className="align-right">
                        {editable ? (
                          <span className="input-with-unit">
                            <input type="number" min="0" step={l.allowsDecimal ? "0.001" : "1"} value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} aria-label={`Quantity of ${l.productName}`} />
                            <small>{l.unitSymbol}</small>
                          </span>
                        ) : (
                          formatQuantity(Number(l.quantity), l.unitSymbol)
                        )}
                      </td>
                      {purchase && <td className="align-right">{item ? formatQuantity(item.quantityReceived, l.unitSymbol) : "—"}</td>}
                      <td className="align-right">
                        {editable ? <input type="number" min="0" step={currencyCode === "USD" ? "0.01" : "1"} value={l.unitCost} onChange={(e) => update(l.key, { unitCost: e.target.value })} aria-label={`Unit cost of ${l.productName}`} /> : money(Number(l.unitCost))}
                      </td>
                      <td className="align-right">
                        <strong>{money((Number(l.quantity) || 0) * (Number(l.unitCost) || 0))}</strong>
                      </td>
                      {editable && (
                        <td className="align-right">
                          <button type="button" className="icon-button danger" onClick={() => setLines((c) => c.filter((x) => x.key !== l.key))} aria-label={`Remove ${l.productName}`}>
                            <Trash2 size={15} />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {purchase && (purchase.receipts?.length || purchase.payments?.length || purchase.returns?.length) ? (
            <div className="form-stack history-block">
              {!!purchase.receipts?.length && (
                <>
                  <h3 className="section-title">Deliveries</h3>
                  <ul className="plain-list">
                    {purchase.receipts.map((r) => (
                      <li key={r.id}>
                        <span>
                          {r.receiptNo} · {formatDateTime(r.receivedAt)} · {r.receivedBy}
                          <br />
                          <small className="muted">{r.items.map((i) => `${formatQuantity(i.quantity, i.unitSymbol)} ${i.productName}${i.expiryDate ? ` (exp ${formatDate(i.expiryDate)})` : ""}`).join(", ")}</small>
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {!!purchase.payments?.length && (
                <>
                  <h3 className="section-title">Payments</h3>
                  <ul className="plain-list">
                    {purchase.payments.map((p) => (
                      <li key={p.id}>
                        <span>
                          {formatDateTime(p.paidAt)} · {p.method} ({p.account}) · {p.by}
                          {p.referenceNo && ` · ${p.referenceNo}`}
                        </span>
                        <strong>{formatMoney(p.amount, p.currencyCode)}</strong>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {!!purchase.returns?.length && (
                <>
                  <h3 className="section-title">Returns</h3>
                  <ul className="plain-list">
                    {purchase.returns.map((r) => (
                      <li key={r.id}>
                        <span>
                          {r.returnNo} · {formatDateTime(r.returnedAt)}
                          {r.reason && ` · ${r.reason}`}
                        </span>
                        <strong>−{formatKhr(r.totalKhr)}</strong>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          ) : null}
        </section>

        <aside className="panel form-stack">
          <SelectField label="Supplier" required value={supplierId} onChange={(e) => setSupplierId(e.target.value)} disabled={!editable}>
            <option value="">Choose a supplier</option>
            {purchase && !suppliers.data?.data.some((s) => s.id === purchase.supplier.id) && <option value={purchase.supplier.id}>{purchase.supplier.name}</option>}
            {suppliers.data?.data.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </SelectField>
          <div className="form-row-2">
            <SelectField label="Currency" value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)} disabled={!editable}>
              <option value="KHR">Riel (៛)</option>
              <option value="USD">US dollar ($)</option>
            </SelectField>
            {currencyCode === "USD" && <TextField label="Rate (៛ per $)" type="number" min={1} step="1" value={exchangeRate} onChange={(e) => setExchangeRate(e.target.value)} disabled={!editable} />}
          </div>
          <div className="form-row-2">
            <TextField label="Order date" type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} disabled={!editable} />
            <TextField label="Expected" optional type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} disabled={!editable} />
          </div>
          <TextAreaField label="Notes" optional value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!editable} maxLength={1000} placeholder="Delivery window, invoice number…" />
          <div className="totals-box">
            <div>
              <span>Subtotal</span>
              <span>{money(subtotal)}</span>
            </div>
            <div>
              <span>Discount</span>
              {editable ? <input type="number" min="0" step="any" value={discount} onChange={(e) => setDiscount(e.target.value)} aria-label="Discount" /> : <span>−{money(Number(discount))}</span>}
            </div>
            <div>
              <span>Tax / fees</span>
              {editable ? <input type="number" min="0" step="any" value={tax} onChange={(e) => setTax(e.target.value)} aria-label="Tax" /> : <span>{money(Number(tax))}</span>}
            </div>
            <div className="totals-grand">
              <span>Total</span>
              <strong>{money(total)}</strong>
            </div>
            {currencyCode === "USD" && (
              <div className="muted">
                <span>In riel</span>
                <span>{formatKhr(total * rate)}</span>
              </div>
            )}
          </div>
          {purchase && (
            <div className="totals-box">
              <div>
                <span>Received value</span>
                <span>{formatKhr(purchase.receivedKhr)}</span>
              </div>
              {purchase.returnedKhr > 0 && (
                <div>
                  <span>Returned</span>
                  <span>−{formatKhr(purchase.returnedKhr)}</span>
                </div>
              )}
              <div>
                <span>Paid</span>
                <span>−{formatKhr(purchase.paidKhr)}</span>
              </div>
              <div className="totals-grand">
                <span>Owed to supplier</span>
                <strong className={purchase.balanceKhr > 0 ? "text-negative" : undefined}>{formatKhr(purchase.balanceKhr)}</strong>
              </div>
            </div>
          )}
        </aside>
      </div>

      {purchase && <ReceiveModal purchase={purchase} open={dialog === "receive"} onClose={() => setDialog(null)} />}
      {purchase && <ReturnModal purchase={purchase} open={dialog === "return"} onClose={() => setDialog(null)} />}
      {purchase && (
        <Modal open={dialog === "pay"} onClose={() => setDialog(null)} title="Pay supplier" description={`${purchase.supplier.name} · owed ${formatKhr(purchase.balanceKhr)}`} size="md">
          <PaymentForm dueKhr={purchase.balanceKhr} submitLabel="Record payment" pending={pay.isPending} error={payError} onCancel={() => setDialog(null)} onSubmit={(input) => pay.mutateAsync(input).then(() => setDialog(null), (err: unknown) => setPayError(errorMessage(err)))} />
        </Modal>
      )}
    </>
  );
}
