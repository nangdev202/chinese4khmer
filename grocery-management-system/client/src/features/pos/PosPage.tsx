import { PERMISSIONS, type CurrencyCode, type Customer, type PaymentInput, type PaymentMethod, type PriceType, type Product, type ProductUnit, type Sale, type SaleInput } from "@grocery/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, CloudOff, Minus, Plus, Printer, RefreshCw, ScanBarcode, ShoppingCart, Trash2, UserPlus, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useAuth } from "../../app/AuthProvider";
import { useStoreSettings } from "../../app/SettingsProvider";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { customersApi, productsApi, salesApi, settingsApi, shiftsApi } from "../../lib/api";
import { ApiRequestError, errorMessage } from "../../lib/api-client";
import { formatKhr, formatQuantity, formatTime, formatUsd, humanize } from "../../lib/format";
import { Link } from "react-router-dom";
import { CustomerFormModal } from "../customers/CustomerFormModal";
import { Receipt, printElement } from "../sales/Receipt";
import { CloseShiftModal, OpenShiftModal, ShiftCashModal } from "../shifts/ShiftDialogs";
import { cartBaseQuantity, cartTotals, deviceUuid, lineFor, loadCart, loadQueue, saveCart, saveQueue, sellableUnits, type CartLine, type QueuedSale, type SavedCart } from "./cart";

type PickedCustomer = NonNullable<SavedCart["customer"]>;
const roundQty = (value: number) => Math.round(value * 1000) / 1000;

// ─── Customer ────────────────────────────────────────────────────────────────

function CustomerPicker({ customer, onSelect }: { customer: PickedCustomer | null; onSelect: (customer: PickedCustomer | null) => void }) {
  const { can } = useAuth();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const debounced = useDebouncedValue(query, 250);
  const results = useQuery({ queryKey: ["customers", "pos", debounced], queryFn: () => customersApi.list({ search: debounced, active: true, pageSize: 6 }), enabled: open && debounced.length > 0 });

  const pick = (c: Customer) => {
    onSelect({ id: c.id, name: c.name, priceType: c.priceType });
    setQuery("");
    setOpen(false);
  };

  if (customer) {
    return (
      <div className="pos-customer selected">
        <span>
          Customer: <strong>{customer.name}</strong>
          {customer.priceType === "WHOLESALE" && <small className="muted"> · wholesale</small>}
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
        <input value={query} onChange={(e) => (setQuery(e.target.value), setOpen(true))} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} placeholder="Walk-in customer · search to add" aria-label="Find customer" />
        {open && debounced && (
          <ul className="combo-list">
            {results.data?.data.map((c) => (
              <li key={c.id}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(c)}>
                  <strong>{c.name}</strong>
                  <small>
                    {[c.phone, c.priceType === "WHOLESALE" ? "Wholesale" : null, c.balanceKhr > 0 ? `owes ${formatKhr(c.balanceKhr)}` : null].filter(Boolean).join(" · ")}
                  </small>
                </button>
              </li>
            ))}
            {results.data?.data.length === 0 && <li className="combo-empty">No matches</li>}
          </ul>
        )}
      </div>
      {can(PERMISSIONS.CUSTOMERS_MANAGE) && (
        <button type="button" className="icon-button bordered" onClick={() => setCreateOpen(true)} aria-label="New customer" title="New customer">
          <UserPlus size={16} />
        </button>
      )}
      <CustomerFormModal open={createOpen} customer={null} onClose={() => setCreateOpen(false)} onSaved={pick} />
    </div>
  );
}

// ─── Payment ─────────────────────────────────────────────────────────────────

type TenderRow = { key: number; methodId: string; currencyCode: CurrencyCode; amount: string };

function PaymentModal({
  open,
  total,
  usdRate,
  methods,
  allowCredit,
  onClose,
  onComplete,
  submitting,
  error,
}: {
  open: boolean;
  total: number;
  usdRate: number;
  methods: PaymentMethod[];
  allowCredit: boolean;
  onClose: () => void;
  onComplete: (payments: PaymentInput[]) => void;
  submitting: boolean;
  error: string | null;
}) {
  const cash = methods.find((m) => m.accountType === "CASH") ?? methods[0];
  const [rows, setRows] = useState<TenderRow[]>([]);
  const nextKey = useRef(1);

  useEffect(() => {
    if (open && cash) setRows([{ key: nextKey.current++, methodId: cash.id, currencyCode: "KHR", amount: "" }]);
  }, [open, cash]);

  const toKhr = (row: TenderRow) => Math.round((Number(row.amount) || 0) * (row.currencyCode === "USD" ? usdRate : 1));
  const paid = rows.reduce((s, r) => s + toKhr(r), 0);
  const cashPaid = rows.filter((r) => methods.find((m) => m.id === r.methodId)?.accountType === "CASH").reduce((s, r) => s + toKhr(r), 0);
  const short = Math.max(0, total - paid);
  const change = Math.max(0, paid - total);
  // Only cash can be overpaid (the difference comes back as riel change).
  const overpaidNonCash = change > 0 && change > cashPaid;
  const canComplete = !overpaidNonCash && (short === 0 || allowCredit) && (paid > 0 || allowCredit);

  const update = (key: number, patch: Partial<TenderRow>) => setRows((current) => current.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const setFirst = (currencyCode: CurrencyCode, amount: number) => rows[0] && update(rows[0].key, { currencyCode, amount: String(amount) });

  const usdExact = Math.ceil((total / usdRate) * 100) / 100;
  const quick: { label: string; currency: CurrencyCode; amount: number }[] = [
    { label: formatKhr(total), currency: "KHR", amount: total },
    ...[...new Set([Math.ceil(total / 10000) * 10000, Math.ceil(total / 50000) * 50000])].filter((v) => v > total).map((v) => ({ label: formatKhr(v), currency: "KHR" as const, amount: v })),
    { label: formatUsd(usdExact), currency: "USD", amount: usdExact },
    ...[...new Set([Math.ceil(total / usdRate), Math.ceil(total / usdRate / 5) * 5, Math.ceil(total / usdRate / 20) * 20])].filter((v) => v > usdExact).slice(0, 2).map((v) => ({ label: formatUsd(v), currency: "USD" as const, amount: v })),
  ];

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canComplete) return;
    onComplete(rows.filter((r) => Number(r.amount) > 0).map((r) => ({ paymentMethodId: r.methodId, currencyCode: r.currencyCode, amount: Number(r.amount) })));
  }

  return (
    <Modal open={open} onClose={onClose} title="Take payment" size="md">
      <form onSubmit={submit} className="form-stack">
        <div className="payment-total">
          <span>Amount due</span>
          <strong>{formatKhr(total)}</strong>
          <span>≈ {formatUsd(total / usdRate)} at {formatKhr(usdRate)} / $1</span>
        </div>

        <div className="quick-cash">
          {quick.map((q) => (
            <button key={`${q.currency}-${q.amount}`} type="button" className="button button-secondary" onClick={() => setFirst(q.currency, q.amount)}>
              {q.label}
            </button>
          ))}
        </div>

        {rows.map((row, index) => (
          <div key={row.key} className="tender-row">
            <select value={row.methodId} onChange={(e) => update(row.key, { methodId: e.target.value })} aria-label="Payment method">
              {methods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <select value={row.currencyCode} onChange={(e) => update(row.key, { currencyCode: e.target.value as CurrencyCode })} aria-label="Currency">
              <option value="KHR">៛ KHR</option>
              <option value="USD">$ USD</option>
            </select>
            <input type="number" inputMode="decimal" min={0} step={row.currencyCode === "USD" ? "0.01" : "100"} value={row.amount} onChange={(e) => update(row.key, { amount: e.target.value })} placeholder="0" autoFocus={index === 0} className="input-lg" aria-label="Amount" />
            {rows.length > 1 && (
              <button type="button" className="icon-button danger" onClick={() => setRows((current) => current.filter((r) => r.key !== row.key))} aria-label="Remove payment">
                <X size={15} />
              </button>
            )}
          </div>
        ))}
        <button type="button" className="text-button" onClick={() => cash && setRows((current) => [...current, { key: nextKey.current++, methodId: cash.id, currencyCode: "USD", amount: "" }])}>
          + Split payment
        </button>

        <div className={`payment-change${short > 0 ? " short" : ""}`}>
          <span>{short > 0 ? (allowCredit ? "On credit" : "Still due") : "Change (riel)"}</span>
          <strong>{formatKhr(short > 0 ? short : change)}</strong>
        </div>
        {overpaidNonCash && <div className="alert alert-error">Only cash can be overpaid. Lower the card / transfer amount.</div>}
        {short > 0 && !allowCredit && <div className="field-hint">Add a customer to sell on credit.</div>}
        {error && <div className="alert alert-error">{error}</div>}
        <button type="submit" className="button button-primary button-block button-lg" disabled={!canComplete || submitting}>
          {submitting ? "Completing…" : short > 0 ? `Complete on credit · ${formatKhr(short)} owed` : `Complete sale · ${formatKhr(total)}`}
        </button>
      </form>
    </Modal>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export function PosPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const settings = useStoreSettings();
  const usdRate = settings.usdRate || 4100;
  const initial = useMemo(loadCart, []);
  const [lines, setLines] = useState<CartLine[]>(initial.lines);
  const [customer, setCustomer] = useState<PickedCustomer | null>(initial.customer);
  const [saleType, setSaleType] = useState<PriceType>(initial.saleType);
  const [discount, setDiscount] = useState(initial.discount ? String(initial.discount) : "");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [unitPicker, setUnitPicker] = useState<Product | null>(null);
  const [paying, setPaying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [completed, setCompleted] = useState<Sale | null>(null);
  const [offlineDone, setOfflineDone] = useState<QueuedSale | null>(null);
  const [queue, setQueue] = useState<QueuedSale[]>(loadQueue);
  const [syncing, setSyncing] = useState(false);
  const [shiftDialog, setShiftDialog] = useState<"open" | "close" | "IN" | "OUT" | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  useEffect(() => saveCart({ lines, customer, saleType, discount: Number(discount) || 0 }), [lines, customer, saleType, discount]);
  useEffect(() => saveQueue(queue), [queue]);

  // The whole sellable catalog is loaded once and searched locally, so scanning stays instant
  // and the till keeps working if the connection drops.
  const catalog = useQuery({ queryKey: ["products", "catalog"], queryFn: productsApi.catalog, staleTime: 60_000, refetchInterval: 5 * 60_000 });
  const methods = useQuery({ queryKey: ["settings", "payment-methods"], queryFn: settingsApi.paymentMethods, staleTime: 10 * 60_000 });
  const activeMethods = (methods.data ?? []).filter((m) => m.isActive);
  // The cashier's open till shift. Cash they take is counted against it at close.
  const shift = useQuery({ queryKey: ["shifts", "current"], queryFn: shiftsApi.current, staleTime: 30_000, retry: false });
  const needsShift = settings.requireOpenShift && shift.isSuccess && !shift.data;

  const products = catalog.data ?? [];
  const byBarcode = useMemo(() => {
    const map = new Map<string, { product: Product; unit: ProductUnit }>();
    for (const product of products) {
      for (const unit of product.units) for (const code of unit.barcodes) map.set(code, { product, unit });
      const base = product.units.find((u) => u.isBaseUnit);
      if (base) map.set(product.sku.toUpperCase(), { product, unit: base });
    }
    return map;
  }, [products]);

  const categories = useMemo(() => {
    const seen = new Map<string, string>();
    for (const p of products) if (p.category) seen.set(p.category.id, p.category.name);
    return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [products]);

  const debounced = useDebouncedValue(search.trim().toLowerCase(), 120);
  const visible = useMemo(
    () => products.filter((p) => (!categoryId || p.category?.id === categoryId) && (!debounced || p.name.toLowerCase().includes(debounced) || p.sku.toLowerCase().includes(debounced) || p.units.some((u) => u.barcodes.includes(debounced)))).slice(0, 80),
    [products, categoryId, debounced],
  );

  const totals = cartTotals(lines, Number(discount) || 0, settings.khrRounding);

  // Changing the sale type (or picking a wholesale customer) re-prices the cart.
  const reprice = useCallback(
    (type: PriceType) => {
      setLines((current) =>
        current.map((line) => {
          const product = products.find((p) => p.id === line.productId);
          const unit = product?.units.find((u) => u.id === line.productUnitId);
          const fresh = product && unit ? lineFor(product, unit, type, usdRate) : null;
          return fresh ? { ...line, unitPriceKhr: fresh.unitPriceKhr } : line;
        }),
      );
    },
    [products, usdRate],
  );

  function changeSaleType(type: PriceType) {
    setSaleType(type);
    reprice(type);
  }

  function selectCustomer(next: PickedCustomer | null) {
    setCustomer(next);
    changeSaleType(next?.priceType ?? "RETAIL");
  }

  function addUnit(product: Product, unit: ProductUnit, quantity = 1) {
    const inCart = cartBaseQuantity(lines, product.id);
    if (!product.allowNegativeStock && inCart + quantity * unit.conversionToBase > product.stockOnHand) {
      toast.error(product.stockOnHand - inCart <= 0 ? `"${product.name}" is out of stock` : `Only ${formatQuantity(product.stockOnHand - inCart, product.baseUnit.symbol)} of "${product.name}" left`);
      return;
    }
    const line = lineFor(product, unit, saleType, usdRate, quantity);
    if (!line) {
      toast.error(`"${product.name}" (${unit.unitSymbol}) has no price`);
      return;
    }
    setLines((current) => {
      const existing = current.find((l) => l.productUnitId === unit.id);
      if (existing) return current.map((l) => (l.productUnitId === unit.id ? { ...l, quantity: roundQty(l.quantity + quantity), stockBase: product.stockOnHand } : l));
      return [...current, line];
    });
  }

  function tapProduct(product: Product) {
    const units = sellableUnits(product);
    if (units.length === 0) return toast.error(`"${product.name}" has no selling price`);
    if (units.length === 1) return addUnit(product, units[0]!);
    setUnitPicker(product);
  }

  const updateLine = (id: string, patch: Partial<CartLine>) => setLines((current) => current.map((l) => (l.productUnitId === id ? { ...l, ...patch } : l)));
  const removeLine = (id: string) => setLines((current) => current.filter((l) => l.productUnitId !== id));

  // Enter: an exact barcode/SKU adds that unit (scanners send Enter); otherwise the only match.
  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || !search.trim()) return;
    event.preventDefault();
    const code = search.trim();
    const hit = byBarcode.get(code) ?? byBarcode.get(code.toUpperCase());
    if (hit) addUnit(hit.product, hit.unit);
    else if (visible.length === 1) tapProduct(visible[0]!);
    else if (visible.length === 0) toast.error(`Nothing matches "${code}"`);
    else return;
    setSearch("");
  }

  function clearCart() {
    setLines([]);
    setCustomer(null);
    setSaleType("RETAIL");
    setDiscount("");
    searchRef.current?.focus();
  }

  const refreshAfterSale = () => {
    for (const key of ["products", "sales", "dashboard", "finance", "customers", "inventory"]) void queryClient.invalidateQueries({ queryKey: [key] });
  };

  async function completeSale(payments: PaymentInput[]) {
    setSubmitting(true);
    setPayError(null);
    const payload: SaleInput = {
      clientTransactionId: crypto.randomUUID(),
      customerId: customer?.id ?? null,
      saleType,
      discount: Number(discount) || 0,
      items: lines.map((l) => ({ productUnitId: l.productUnitId, quantity: l.quantity, discount: l.discount })),
      payments,
      deviceUuid: deviceUuid(),
    };
    try {
      const sale = await salesApi.create(payload);
      setPaying(false);
      setCompleted(sale);
      clearCart();
      refreshAfterSale();
    } catch (error) {
      if (error instanceof ApiRequestError && (error.code === "NETWORK_ERROR" || error.code === "API_UNREACHABLE")) {
        // Keep selling: the sale is queued on this till and synced when the server is back.
        const queued: QueuedSale = { clientOperationId: payload.clientTransactionId!, payload: { ...payload, soldAt: new Date().toISOString() }, totalKhr: totals.total, queuedAt: new Date().toISOString() };
        setQueue((current) => [...current, queued]);
        setPaying(false);
        setOfflineDone(queued);
        clearCart();
      } else if (error instanceof ApiRequestError && error.code === "NO_OPEN_SHIFT") {
        setPaying(false);
        setShiftDialog("open");
        void queryClient.invalidateQueries({ queryKey: ["shifts", "current"] });
      } else setPayError(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  const syncQueue = useCallback(async () => {
    const pending = loadQueue();
    if (pending.length === 0 || syncing) return;
    setSyncing(true);
    try {
      const results = await salesApi.sync({ deviceUuid: deviceUuid(), deviceName: "POS", operations: pending.slice(0, 100).map((q) => ({ clientOperationId: q.clientOperationId, payload: q.payload })) });
      const done = new Set(results.filter((r) => r.status !== "REJECTED").map((r) => r.clientOperationId));
      const rejected = results.filter((r) => r.status === "REJECTED");
      setQueue((current) => current.filter((q) => !done.has(q.clientOperationId)));
      if (done.size) toast.success(`Synced ${done.size} offline sale${done.size === 1 ? "" : "s"}`);
      if (rejected.length) toast.error(`${rejected.length} offline sale(s) were rejected: ${rejected[0]!.message ?? "check the sale"}`);
      refreshAfterSale();
    } catch {
      // Still offline; try again later.
    } finally {
      setSyncing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncing]);

  useEffect(() => {
    void syncQueue();
    const timer = setInterval(() => void syncQueue(), 60_000);
    window.addEventListener("online", syncQueue);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", syncQueue);
    };
  }, [syncQueue]);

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
        {shift.isSuccess &&
          (shift.data ? (
            <div className="alert alert-info pos-shift">
              <Clock size={16} />
              <span>
                <Link to="/shifts">{shift.data.shiftNo}</Link> open since {formatTime(shift.data.openedAt)} · drawer {formatKhr(shift.data.expected.khr)}
                {shift.data.expected.usd ? ` + ${formatUsd(shift.data.expected.usd)}` : ""}
              </span>
              <button type="button" onClick={() => setShiftDialog("IN")}>
                Pay in
              </button>
              <button type="button" onClick={() => setShiftDialog("OUT")}>
                Pay out
              </button>
              <button type="button" onClick={() => setShiftDialog("close")}>
                Close shift
              </button>
            </div>
          ) : (
            <div className={`alert ${needsShift ? "alert-warning" : "alert-info"} pos-shift`}>
              <Clock size={16} />
              <span>{needsShift ? "Open a till shift before you start selling." : "No open shift: cash you take is not tracked to a drawer count."}</span>
              <button type="button" onClick={() => setShiftDialog("open")}>
                Open shift
              </button>
            </div>
          ))}
        {queue.length > 0 && (
          <div className="alert alert-warning">
            <CloudOff size={16} />
            <span>
              {queue.length} sale{queue.length === 1 ? "" : "s"} waiting to sync ({formatKhr(queue.reduce((s, q) => s + q.totalKhr, 0))}).
            </span>
            <button type="button" onClick={() => void syncQueue()} disabled={syncing}>
              <RefreshCw size={14} /> {syncing ? "Syncing…" : "Sync now"}
            </button>
          </div>
        )}
        <div className="chip-row">
          <button type="button" className={`chip${categoryId === "" ? " active" : ""}`} onClick={() => setCategoryId("")}>
            All
          </button>
          {categories.map((c) => (
            <button key={c.id} type="button" className={`chip${categoryId === c.id ? " active" : ""}`} onClick={() => setCategoryId(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
        <div className="product-grid">
          {catalog.isPending && <p className="muted-block">Loading products…</p>}
          {catalog.isError && !catalog.data && <p className="muted-block">{errorMessage(catalog.error)}</p>}
          {visible.map((p) => {
            const base = p.units.find((u) => u.isBaseUnit) ?? p.units[0];
            const price = base ? lineFor(p, base, saleType, usdRate)?.unitPriceKhr : undefined;
            const out = p.stockOnHand <= 0 && !p.allowNegativeStock;
            return (
              <button key={p.id} type="button" className={`product-tile${out ? " disabled" : ""}`} onClick={() => tapProduct(p)}>
                <span className="tile-name">{p.name}</span>
                <span className="tile-meta">{out ? "Out of stock" : `${formatQuantity(p.stockOnHand, p.baseUnit.symbol)} left`}</span>
                <strong className="tile-price">
                  {price !== undefined ? formatKhr(price) : "No price"}
                  <small>/{p.baseUnit.symbol}</small>
                  {sellableUnits(p).length > 1 && <small> · {sellableUnits(p).length} units</small>}
                </strong>
              </button>
            );
          })}
          {catalog.data && visible.length === 0 && <p className="muted-block">No products match.</p>}
        </div>
      </section>

      <aside className="pos-cart">
        <div className="pos-cart-header">
          <h2>
            <ShoppingCart size={18} /> Current sale
          </h2>
          <div className="segmented" role="group" aria-label="Price type">
            {(["RETAIL", "WHOLESALE"] as const).map((type) => (
              <button key={type} type="button" className={saleType === type ? "active" : ""} onClick={() => changeSaleType(type)}>
                {humanize(type)}
              </button>
            ))}
          </div>
          {lines.length > 0 && (
            <button type="button" className="text-button danger" onClick={clearCart}>
              Clear
            </button>
          )}
        </div>
        <CustomerPicker customer={customer} onSelect={selectCustomer} />

        <div className="cart-lines">
          {lines.length === 0 && (
            <div className="cart-empty">
              <ScanBarcode size={28} />
              <p>Scan an item or tap a product to start a sale.</p>
            </div>
          )}
          {lines.map((line) => {
            const step = line.allowsDecimal ? 0.1 : 1;
            const over = cartBaseQuantity(lines, line.productId) > line.stockBase;
            return (
              <div key={line.productUnitId} className={`cart-line${over ? " over" : ""}`}>
                <div className="cart-line-top">
                  <div className="cell-stack">
                    <strong>{line.name}</strong>
                    <small>
                      {formatKhr(line.unitPriceKhr)} / {line.unitSymbol}
                      {line.conversionToBase !== 1 && ` (${formatQuantity(line.conversionToBase)} each)`}
                      {over && " · more than in stock"}
                    </small>
                  </div>
                  <strong>{formatKhr(line.quantity * line.unitPriceKhr - line.discount)}</strong>
                </div>
                <div className="cart-line-controls">
                  <div className="qty-stepper">
                    <button type="button" onClick={() => (line.quantity - step <= 0 ? removeLine(line.productUnitId) : updateLine(line.productUnitId, { quantity: roundQty(line.quantity - step) }))} aria-label="Decrease">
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
                        if (value > 0) updateLine(line.productUnitId, { quantity: line.allowsDecimal ? roundQty(value) : Math.round(value) });
                      }}
                      aria-label={`Quantity of ${line.name}`}
                    />
                    <button type="button" onClick={() => updateLine(line.productUnitId, { quantity: roundQty(line.quantity + step) })} aria-label="Increase">
                      <Plus size={14} />
                    </button>
                  </div>
                  <span className="muted">{line.unitSymbol}</span>
                  <input
                    className="line-discount"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={100}
                    value={line.discount || ""}
                    placeholder="Disc ៛"
                    onChange={(e) => updateLine(line.productUnitId, { discount: Math.max(0, Math.min(Number(e.target.value) || 0, line.quantity * line.unitPriceKhr)) })}
                    aria-label={`Discount on ${line.name}`}
                  />
                  <button type="button" className="icon-button danger" onClick={() => removeLine(line.productUnitId)} aria-label={`Remove ${line.name}`}>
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
            <span>{formatKhr(totals.subtotal)}</span>
          </div>
          <div className="cart-discount">
            <label htmlFor="order-discount">Order discount (៛)</label>
            <input id="order-discount" type="number" inputMode="numeric" min={0} step={100} value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
          </div>
          {totals.tax > 0 && (
            <div>
              <span>Tax</span>
              <span>{formatKhr(totals.tax)}</span>
            </div>
          )}
          {totals.rounding > 0 && (
            <div className="muted">
              <span>Rounding</span>
              <span>−{formatKhr(totals.rounding)}</span>
            </div>
          )}
          <div className="cart-total">
            <span>Total</span>
            <strong>
              {formatKhr(totals.total)}
              <small> ≈ {formatUsd(totals.total / usdRate)}</small>
            </strong>
          </div>
          <button
            type="button"
            className="button button-primary button-block button-lg"
            disabled={lines.length === 0 || activeMethods.length === 0}
            onClick={() => {
              if (needsShift) return setShiftDialog("open");
              setPayError(null);
              setPaying(true);
            }}
          >
            Charge {formatKhr(totals.total)}
          </button>
        </div>
      </aside>

      <Modal open={!!unitPicker} onClose={() => setUnitPicker(null)} title={unitPicker?.name ?? ""} description="Sell by which unit?" size="sm">
        <div className="unit-choices">
          {unitPicker &&
            sellableUnits(unitPicker).map((unit) => (
              <button
                key={unit.id}
                type="button"
                className="button button-secondary button-block"
                onClick={() => {
                  addUnit(unitPicker, unit);
                  setUnitPicker(null);
                  searchRef.current?.focus();
                }}
              >
                <span>
                  {unit.unitName}
                  {unit.conversionToBase !== 1 && ` (${formatQuantity(unit.conversionToBase, unitPicker.baseUnit.symbol)})`}
                </span>
                <strong>{formatKhr(lineFor(unitPicker, unit, saleType, usdRate)?.unitPriceKhr ?? 0)}</strong>
              </button>
            ))}
        </div>
      </Modal>

      <PaymentModal open={paying} total={totals.total} usdRate={usdRate} methods={activeMethods} allowCredit={!!customer && settings.allowCreditSales} onClose={() => setPaying(false)} onComplete={completeSale} submitting={submitting} error={payError} />

      <Modal
        open={!!completed}
        onClose={() => setCompleted(null)}
        title="Sale complete"
        description={completed && completed.changeKhr > 0 ? `Give ${formatKhr(completed.changeKhr)} change` : completed && completed.balanceKhr > 0 ? `${formatKhr(completed.balanceKhr)} added to the customer's account` : undefined}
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

      <Modal
        open={!!offlineDone}
        onClose={() => setOfflineDone(null)}
        title="Saved offline"
        description="The server can't be reached. This sale is stored on this till and will sync automatically."
        size="sm"
        footer={
          <button type="button" className="button button-primary" autoFocus onClick={() => (setOfflineDone(null), searchRef.current?.focus())}>
            New sale
          </button>
        }
      >
        {offlineDone && (
          <div className="payment-total">
            <span>Total</span>
            <strong>{formatKhr(offlineDone.totalKhr)}</strong>
          </div>
        )}
      </Modal>

      <OpenShiftModal open={shiftDialog === "open"} onClose={() => (setShiftDialog(null), searchRef.current?.focus())} />
      <ShiftCashModal direction={shiftDialog === "IN" || shiftDialog === "OUT" ? shiftDialog : null} onClose={() => setShiftDialog(null)} />
      <CloseShiftModal shift={shiftDialog === "close" ? (shift.data ?? null) : null} onClose={() => setShiftDialog(null)} />
    </div>
  );
}
