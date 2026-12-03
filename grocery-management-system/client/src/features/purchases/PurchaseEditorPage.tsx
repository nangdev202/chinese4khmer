import { PERMISSIONS, type Product, type Purchase, type PurchaseInput } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Ban, PackageCheck, Send, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { PurchaseStatusBadge } from "../../components/shared/StatusBadges";
import { Spinner } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { CheckboxField, FormError, SelectField, TextAreaField } from "../../components/ui/Form";
import { useToast } from "../../components/ui/Toast";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation } from "../../hooks/useForm";
import { productsApi, purchasesApi, suppliersApi } from "../../lib/api";
import { ApiRequestError, errorMessage } from "../../lib/api-client";
import { currencySymbol, formatDate, formatMoney, formatQuantity } from "../../lib/format";

type Line = { productId: string; name: string; sku: string; unit: string; allowsDecimal: boolean; stock: number; quantity: string; unitCost: string };

/** Suggest enough to get comfortably above the reorder level. */
const suggestedQuantity = (p: Product) => Math.max(1, Math.ceil(p.reorderLevel * 2 - p.stockQuantity));

const lineFromProduct = (p: Product): Line => ({
  productId: p.id,
  name: p.name,
  sku: p.sku,
  unit: p.unit.shortName,
  allowsDecimal: p.unit.allowsDecimal,
  stock: p.stockQuantity,
  quantity: String(suggestedQuantity(p)),
  unitCost: p.costPrice.toFixed(2),
});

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
                  {p.sku} · {formatQuantity(p.stockQuantity, p.unit.shortName)} in stock · cost {formatMoney(p.costPrice)}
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

export function PurchaseEditorPage() {
  const { id } = useParams();
  const isNew = !id || id === "new";
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const canWrite = can(PERMISSIONS.PURCHASES_WRITE);

  const existing = useQuery({ queryKey: ["purchases", "detail", id], queryFn: () => purchasesApi.get(id!), enabled: !isNew });
  const suppliers = useQuery({ queryKey: ["suppliers", "options"], queryFn: () => suppliersApi.list({ active: true, pageSize: 100 }) });

  const [supplierId, setSupplierId] = useState("");
  const [note, setNote] = useState("");
  const [tax, setTax] = useState("0");
  const [lines, setLines] = useState<Line[]>([]);
  const [updateCosts, setUpdateCosts] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const p = existing.data;
    if (!p) return;
    setSupplierId(p.supplier.id);
    setNote(p.note ?? "");
    setTax(String(p.tax));
    setLines(
      (p.items ?? []).map((i) => ({ productId: i.product.id, name: i.product.name, sku: i.product.sku, unit: i.product.unit, allowsDecimal: true, stock: 0, quantity: String(i.quantity), unitCost: i.unitCost.toFixed(2) })),
    );
  }, [existing.data]);

  const purchase: Purchase | undefined = existing.data;
  const editable = canWrite && (isNew || purchase?.status === "DRAFT" || purchase?.status === "ORDERED");
  const invalidate = [["purchases"], ["products"], ["inventory"], ["dashboard"], ["finance"]];

  const save = useAppMutation((input: PurchaseInput) => (isNew ? purchasesApi.create(input) : purchasesApi.update(id!, input)), { invalidate });
  const order = useAppMutation(purchasesApi.order, { invalidate, success: "Marked as ordered", toastErrors: true });
  const receive = useAppMutation((vars: { id: string; update: boolean }) => purchasesApi.receive(vars.id, vars.update), { invalidate, success: "Delivery received. Stock updated.", toastErrors: true });
  const cancel = useAppMutation(purchasesApi.cancel, { invalidate, success: "Purchase order cancelled", toastErrors: true });
  const remove = useAppMutation(purchasesApi.remove, { invalidate, success: "Draft deleted", toastErrors: true });

  const subtotal = lines.reduce((sum, l) => sum + Math.round((Number(l.quantity) || 0) * (Number(l.unitCost) || 0) * 100) / 100, 0);
  const total = subtotal + (Number(tax) || 0);

  function addProduct(p: Product) {
    if (lines.some((l) => l.productId === p.id)) {
      toast.error(`${p.name} is already on this order`);
      return;
    }
    setLines((current) => [...current, lineFromProduct(p)]);
  }

  async function addLowStock() {
    const [low, out] = await Promise.all([productsApi.list({ stock: "low_stock", active: true, pageSize: 100 }), productsApi.list({ stock: "out_of_stock", active: true, pageSize: 100 })]);
    const toAdd = [...out.data, ...low.data].filter((p) => !lines.some((l) => l.productId === p.id));
    if (toAdd.length === 0) toast.success("No low-stock products to add");
    else setLines((current) => [...current, ...toAdd.map(lineFromProduct)]);
  }

  const update = (productId: string, patch: Partial<Line>) => setLines((current) => current.map((l) => (l.productId === productId ? { ...l, ...patch } : l)));

  function buildInput(): PurchaseInput {
    return { supplierId, note: note || null, tax: Number(tax) || 0, items: lines.map((l) => ({ productId: l.productId, quantity: Number(l.quantity), unitCost: Number(l.unitCost) })) };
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
    const ok = await confirm({
      title: "Receive this delivery?",
      message: `All ${lines.length} line(s) will be added to stock and ${formatMoney(total)} recorded as an expense.`,
      confirmLabel: "Receive into stock",
    });
    if (!ok) return;
    const saved = await persist();
    if (saved) await receive.mutateAsync({ id: saved.id, update: updateCosts }).catch(() => undefined);
  }

  if (!isNew && existing.isPending) return <Spinner />;
  if (!isNew && existing.error) return <div className="alert alert-error">{errorMessage(existing.error)}</div>;

  const busy = save.isPending || order.isPending || receive.isPending || cancel.isPending;

  return (
    <>
      <div className="page-heading">
        <div>
          <Link to="/purchases" className="back-link">
            <ArrowLeft size={14} /> Purchase orders
          </Link>
          <h1>
            {isNew ? "New purchase order" : purchase?.reference} {purchase && <PurchaseStatusBadge status={purchase.status} />}
          </h1>
          {purchase && (
            <p>
              Created {formatDate(purchase.createdAt)}
              {purchase.createdBy ? ` by ${purchase.createdBy.name}` : ""}
              {purchase.orderedAt ? ` · ordered ${formatDate(purchase.orderedAt)}` : ""}
              {purchase.receivedAt ? ` · received ${formatDate(purchase.receivedAt)}` : ""}
            </p>
          )}
        </div>
        {editable && (
          <div className="page-actions">
            {!isNew && purchase?.status === "DRAFT" && (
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
            {!isNew && (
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
            <button type="button" className="button button-secondary" onClick={() => void handleSave()} disabled={busy}>
              Save {isNew || purchase?.status === "DRAFT" ? "draft" : "changes"}
            </button>
            {(isNew || purchase?.status === "DRAFT") && (
              <button type="button" className="button button-secondary" onClick={() => void handleOrder()} disabled={busy || lines.length === 0}>
                <Send size={15} /> Mark ordered
              </button>
            )}
            <button type="button" className="button button-primary" onClick={() => void handleReceive()} disabled={busy || lines.length === 0}>
              <PackageCheck size={15} /> Receive
            </button>
          </div>
        )}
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
                  <th className="align-right">UNIT COST ({currencySymbol()})</th>
                  <th className="align-right">LINE TOTAL</th>
                  {editable && <th />}
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 && (
                  <tr>
                    <td colSpan={5} className="empty-cell">
                      No items yet. Search above or add everything that is running low.
                    </td>
                  </tr>
                )}
                {lines.map((l) => (
                  <tr key={l.productId}>
                    <td>
                      <div className="cell-stack">
                        <strong>{l.name}</strong>
                        <small>
                          {l.sku}
                          {editable && isNew ? ` · ${formatQuantity(l.stock, l.unit)} in stock` : ""}
                        </small>
                      </div>
                    </td>
                    <td className="align-right">
                      {editable ? (
                        <span className="input-with-unit">
                          <input type="number" min="0" step={l.allowsDecimal ? "0.001" : "1"} value={l.quantity} onChange={(e) => update(l.productId, { quantity: e.target.value })} aria-label={`Quantity of ${l.name}`} />
                          <small>{l.unit}</small>
                        </span>
                      ) : (
                        formatQuantity(Number(l.quantity), l.unit)
                      )}
                    </td>
                    <td className="align-right">
                      {editable ? <input type="number" min="0" step="0.01" value={l.unitCost} onChange={(e) => update(l.productId, { unitCost: e.target.value })} aria-label={`Unit cost of ${l.name}`} /> : formatMoney(Number(l.unitCost))}
                    </td>
                    <td className="align-right">
                      <strong>{formatMoney((Number(l.quantity) || 0) * (Number(l.unitCost) || 0))}</strong>
                    </td>
                    {editable && (
                      <td className="align-right">
                        <button type="button" className="icon-button danger" onClick={() => setLines((c) => c.filter((x) => x.productId !== l.productId))} aria-label={`Remove ${l.name}`}>
                          <Trash2 size={15} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
          <TextAreaField label="Note" optional value={note} onChange={(e) => setNote(e.target.value)} disabled={!editable} maxLength={500} placeholder="Delivery window, invoice number…" />
          <div className="totals-box">
            <div>
              <span>Subtotal</span>
              <span>{formatMoney(subtotal)}</span>
            </div>
            <div>
              <span>Tax / fees</span>
              {editable ? <input type="number" min="0" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} aria-label="Tax" /> : <span>{formatMoney(Number(tax))}</span>}
            </div>
            <div className="totals-grand">
              <span>Total</span>
              <strong>{formatMoney(total)}</strong>
            </div>
          </div>
          {editable && <CheckboxField label="Update product cost prices" hint="Use these unit costs as each product's new cost when received" checked={updateCosts} onChange={(e) => setUpdateCosts(e.target.checked)} />}
        </aside>
      </div>
    </>
  );
}
