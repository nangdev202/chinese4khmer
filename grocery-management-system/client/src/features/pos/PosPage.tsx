import { PAYMENT_METHODS, PERMISSIONS, type Customer, type PaymentMethod, type Product, type Sale } from "@grocery/shared";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, CreditCard, Minus, Plus, Printer, ScanBarcode, ShoppingCart, Smartphone, Trash2, UserPlus, Wallet, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useAuth } from "../../app/AuthProvider";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { categoriesApi, customersApi, productsApi, salesApi } from "../../lib/api";
import { ApiRequestError, errorMessage } from "../../lib/api-client";
import { currencySymbol, formatMoney, formatQuantity, humanize } from "../../lib/format";
import { CustomerFormModal } from "../customers/CustomerFormModal";
import { Receipt, printElement } from "../sales/Receipt";
import { cartTotals, lineFromProduct, loadCart, saveCart, type CartLine } from "./cart";

const methodIcons: Record<PaymentMethod, typeof Banknote> = { CASH: Banknote, CARD: CreditCard, MOBILE: Smartphone, OTHER: Wallet };

function CustomerPicker({ customerName, onSelect }: { customerName: string | null; onSelect: (customer: { id: string; name: string } | null) => void }) {
  const { can } = useAuth();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const debounced = useDebouncedValue(query, 250);
  const results = useQuery({ queryKey: ["customers", "pos", debounced], queryFn: () => customersApi.list({ search: debounced, pageSize: 6 }), enabled: open && debounced.length > 0 });

  const pick = (c: Customer) => {
    onSelect({ id: c.id, name: `${c.firstName} ${c.lastName}` });
    setQuery("");
    setOpen(false);
  };

  if (customerName) {
    return (
      <div className="pos-customer selected">
        <span>
          Customer: <strong>{customerName}</strong>
        </span>
        <button type="button" className="icon-button" onClick={() => onSelect(null)} aria-label="Remove customer">
          <X size={15} />
        </button>
      </div>
    );
  }

  return (
    <div className="pos-customer">
      <div className="combo">
        <input value={query} onChange={(e) => (setQuery(e.target.value), setOpen(true))} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} placeholder="Add customer (optional)" aria-label="Find customer" />
        {open && debounced && (
          <ul className="combo-list">
            {results.data?.data.map((c) => (
              <li key={c.id}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(c)}>
                  <strong>
                    {c.firstName} {c.lastName}
                  </strong>
                  <small>{c.phone ?? c.email ?? ""}</small>
                </button>
              </li>
            ))}
            {results.data?.data.length === 0 && <li className="combo-empty">No matches</li>}
          </ul>
        )}
      </div>
      {can(PERMISSIONS.CUSTOMERS_WRITE) && (
        <button type="button" className="icon-button bordered" onClick={() => setCreateOpen(true)} aria-label="New customer" title="New customer">
          <UserPlus size={16} />
        </button>
      )}
      <CustomerFormModal open={createOpen} customer={null} onClose={() => setCreateOpen(false)} onSaved={pick} />
    </div>
  );
}

function PaymentModal({ open, total, onClose, onComplete, submitting, error }: { open: boolean; total: number; onClose: () => void; onComplete: (method: PaymentMethod, amountPaid: number) => void; submitting: boolean; error: string | null }) {
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [tendered, setTendered] = useState("");
  useEffect(() => {
    if (open) {
      setMethod("CASH");
      setTendered("");
    }
  }, [open]);

  const amount = method === "CASH" ? Number(tendered || 0) : total;
  const change = Math.max(0, amount - total);
  const enough = amount + 0.0001 >= total;
  const quick = [...new Set([total, Math.ceil(total), Math.ceil(total / 5) * 5, Math.ceil(total / 10) * 10, Math.ceil(total / 20) * 20, Math.ceil(total / 50) * 50])].filter((v) => v >= total).slice(0, 5);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (enough) onComplete(method, method === "CASH" ? Math.round(amount * 100) / 100 : total);
  }

  return (
    <Modal open={open} onClose={onClose} title="Take payment" size="sm">
      <form onSubmit={submit} className="form-stack">
        <div className="payment-total">
          <span>Amount due</span>
          <strong>{formatMoney(total)}</strong>
        </div>
        <div className="payment-methods">
          {PAYMENT_METHODS.map((m) => {
            const Icon = methodIcons[m];
            return (
              <button key={m} type="button" className={`payment-method${method === m ? " active" : ""}`} onClick={() => setMethod(m)}>
                <Icon size={18} />
                {humanize(m)}
              </button>
            );
          })}
        </div>
        {method === "CASH" && (
          <>
            <label className="field">
              <span>Cash received ({currencySymbol()})</span>
              <input type="number" inputMode="decimal" min={0} step="0.01" value={tendered} onChange={(e) => setTendered(e.target.value)} autoFocus className="input-lg" />
            </label>
            <div className="quick-cash">
              {quick.map((v) => (
                <button key={v} type="button" className="button button-secondary" onClick={() => setTendered(v.toFixed(2))}>
                  {formatMoney(v)}
                </button>
              ))}
            </div>
            <div className={`payment-change${enough ? "" : " short"}`}>
              <span>{enough ? "Change due" : "Still due"}</span>
              <strong>{formatMoney(enough ? change : total - amount)}</strong>
            </div>
          </>
        )}
        {error && <div className="alert alert-error">{error}</div>}
        <button type="submit" className="button button-primary button-block button-lg" disabled={!enough || submitting}>
          {submitting ? "Completing…" : `Complete sale · ${formatMoney(total)}`}
        </button>
      </form>
    </Modal>
  );
}

export function PosPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const initial = useMemo(loadCart, []);
  const [lines, setLines] = useState<CartLine[]>(initial.lines);
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(initial.customerId ? { id: initial.customerId, name: initial.customerName ?? "" } : null);
  const [discount, setDiscount] = useState(initial.discount ? String(initial.discount) : "");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [paying, setPaying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [completed, setCompleted] = useState<Sale | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);
  const debounced = useDebouncedValue(search, 200);

  useEffect(() => saveCart({ lines, customerId: customer?.id ?? null, customerName: customer?.name ?? null, discount: Number(discount) || 0 }), [lines, customer, discount]);

  const categories = useQuery({ queryKey: ["categories", "options", "active"], queryFn: () => categoriesApi.list({ status: "active", pageSize: 100 }) });
  const products = useQuery({
    queryKey: ["products", "pos", debounced, categoryId],
    queryFn: () => productsApi.list({ search: debounced, categoryId, active: true, pageSize: 48, sort: "name" }),
    placeholderData: keepPreviousData,
  });

  const totals = cartTotals(lines, Number(discount) || 0);

  function addProduct(product: Product, quantity = 1) {
    if (product.stockQuantity <= 0) {
      toast.error(`"${product.name}" is out of stock`);
      return;
    }
    setLines((current) => {
      const existing = current.find((l) => l.productId === product.id);
      if (existing) return current.map((l) => (l.productId === product.id ? { ...l, quantity: Math.round((l.quantity + quantity) * 1000) / 1000, stock: product.stockQuantity } : l));
      return [...current, lineFromProduct(product, quantity)];
    });
  }

  const updateLine = (productId: string, patch: Partial<CartLine>) => setLines((current) => current.map((l) => (l.productId === productId ? { ...l, ...patch } : l)));
  const removeLine = (productId: string) => setLines((current) => current.filter((l) => l.productId !== productId));

  // Enter in the search box: treat the text as a scanned barcode/SKU first, then fall back to the only/first result.
  async function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || !search.trim()) return;
    event.preventDefault();
    try {
      addProduct(await productsApi.lookup(search.trim()));
      setSearch("");
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 404) {
        const first = products.data?.data[0];
        if (first && products.data?.data.length === 1) {
          addProduct(first);
          setSearch("");
        } else if (!products.data?.data.length) toast.error(`Nothing matches "${search.trim()}"`);
      } else toast.error(errorMessage(error));
    }
  }

  function clearCart() {
    setLines([]);
    setCustomer(null);
    setDiscount("");
    searchRef.current?.focus();
  }

  async function completeSale(paymentMethod: PaymentMethod, amountPaid: number) {
    setSubmitting(true);
    setPayError(null);
    try {
      const sale = await salesApi.create({
        customerId: customer?.id ?? null,
        paymentMethod,
        amountPaid,
        discount: Number(discount) || 0,
        items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, discount: l.discount })),
      });
      setPaying(false);
      setCompleted(sale);
      clearCart();
      for (const key of ["products", "sales", "dashboard", "finance", "customers"]) void queryClient.invalidateQueries({ queryKey: [key] });
    } catch (error) {
      setPayError(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="pos">
      <section className="pos-catalog">
        <div className="pos-search">
          <ScanBarcode size={18} />
          <input ref={searchRef} value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={onSearchKey} placeholder="Scan a barcode or search products, then press Enter" autoFocus aria-label="Scan or search" />
          {search && (
            <button type="button" className="icon-button" onClick={() => setSearch("")} aria-label="Clear search">
              <X size={16} />
            </button>
          )}
        </div>
        <div className="chip-row">
          <button type="button" className={`chip${categoryId === "" ? " active" : ""}`} onClick={() => setCategoryId("")}>
            All
          </button>
          {categories.data?.data.map((c) => (
            <button key={c.id} type="button" className={`chip${categoryId === c.id ? " active" : ""}`} onClick={() => setCategoryId(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
        <div className={`product-grid${products.isFetching ? " row-loading" : ""}`}>
          {products.data?.data.map((p) => (
            <button key={p.id} type="button" className={`product-tile${p.stockQuantity <= 0 ? " disabled" : ""}`} onClick={() => addProduct(p)}>
              <span className="tile-name">{p.name}</span>
              <span className="tile-meta">
                {p.stockQuantity <= 0 ? "Out of stock" : `${formatQuantity(p.stockQuantity, p.unit.shortName)} left`}
              </span>
              <strong className="tile-price">
                {formatMoney(p.salePrice)}
                <small>/{p.unit.shortName}</small>
              </strong>
            </button>
          ))}
          {products.data?.data.length === 0 && <p className="muted-block">No products match.</p>}
        </div>
      </section>

      <aside className="pos-cart">
        <div className="pos-cart-header">
          <h2>
            <ShoppingCart size={18} /> Current sale
          </h2>
          {lines.length > 0 && (
            <button type="button" className="text-button danger" onClick={clearCart}>
              Clear
            </button>
          )}
        </div>
        <CustomerPicker customerName={customer?.name ?? null} onSelect={setCustomer} />

        <div className="cart-lines">
          {lines.length === 0 && (
            <div className="cart-empty">
              <ScanBarcode size={28} />
              <p>Scan an item or tap a product to start a sale.</p>
            </div>
          )}
          {lines.map((line) => {
            const step = line.allowsDecimal ? 0.1 : 1;
            const over = line.quantity > line.stock;
            return (
              <div key={line.productId} className={`cart-line${over ? " over" : ""}`}>
                <div className="cart-line-top">
                  <div className="cell-stack">
                    <strong>{line.name}</strong>
                    <small>
                      {formatMoney(line.unitPrice)} / {line.unit}
                      {over && ` · only ${formatQuantity(line.stock, line.unit)} in stock`}
                    </small>
                  </div>
                  <strong>{formatMoney(line.quantity * line.unitPrice - line.discount)}</strong>
                </div>
                <div className="cart-line-controls">
                  <div className="qty-stepper">
                    <button type="button" onClick={() => (line.quantity - step <= 0 ? removeLine(line.productId) : updateLine(line.productId, { quantity: Math.round((line.quantity - step) * 1000) / 1000 }))} aria-label="Decrease">
                      <Minus size={14} />
                    </button>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={step}
                      step={line.allowsDecimal ? "0.001" : "1"}
                      value={line.quantity}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        if (value > 0) updateLine(line.productId, { quantity: line.allowsDecimal ? value : Math.round(value) });
                      }}
                      aria-label={`Quantity of ${line.name}`}
                    />
                    <button type="button" onClick={() => updateLine(line.productId, { quantity: Math.round((line.quantity + step) * 1000) / 1000 })} aria-label="Increase">
                      <Plus size={14} />
                    </button>
                  </div>
                  <span className="muted">{line.unit}</span>
                  <button type="button" className="icon-button danger" onClick={() => removeLine(line.productId)} aria-label={`Remove ${line.name}`}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="cart-summary">
          <div>
            <span>Subtotal</span>
            <span>{formatMoney(totals.subtotal)}</span>
          </div>
          <div className="cart-discount">
            <label htmlFor="order-discount">Discount ({currencySymbol()})</label>
            <input id="order-discount" type="number" inputMode="decimal" min={0} step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0.00" />
          </div>
          <div>
            <span>Tax</span>
            <span>{formatMoney(totals.tax)}</span>
          </div>
          <div className="cart-total">
            <span>Total</span>
            <strong>{formatMoney(totals.total)}</strong>
          </div>
          <button
            type="button"
            className="button button-primary button-block button-lg"
            disabled={lines.length === 0}
            onClick={() => {
              setPayError(null);
              setPaying(true);
            }}
          >
            Charge {formatMoney(totals.total)}
          </button>
        </div>
      </aside>

      <PaymentModal open={paying} total={totals.total} onClose={() => setPaying(false)} onComplete={completeSale} submitting={submitting} error={payError} />

      <Modal
        open={!!completed}
        onClose={() => setCompleted(null)}
        title="Sale complete"
        description={completed && completed.changeDue > 0 ? `Give ${formatMoney(completed.changeDue)} change` : undefined}
        size="sm"
        footer={
          <>
            <button type="button" className="button button-secondary" onClick={() => printElement(receiptRef.current)}>
              <Printer size={15} /> Print receipt
            </button>
            <button
              type="button"
              className="button button-primary"
              autoFocus
              onClick={() => {
                setCompleted(null);
                searchRef.current?.focus();
              }}
            >
              New sale
            </button>
          </>
        }
      >
        {completed && <Receipt ref={receiptRef} sale={completed} />}
      </Modal>
    </div>
  );
}
