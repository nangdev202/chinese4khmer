import { PRICE_TYPES, type BulkPriceInput, type PriceType, type Product, type ProductImportResult, type ProductImportRow } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { Download, FileUp } from "lucide-react";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Badge, Spinner } from "../../components/ui/Common";
import { CheckboxField, FormError, SelectField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { useAppMutation } from "../../hooks/useForm";
import { categoriesApi, productsApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { csvToObjects, downloadCsv } from "../../lib/csv";
import { formatDateTime, formatMoney, humanize } from "../../lib/format";

// ─── Price history ───────────────────────────────────────────────────────────

export function PriceHistoryModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const history = useQuery({ queryKey: ["products", product?.id, "prices"], queryFn: () => productsApi.prices(product!.id), enabled: !!product });
  return (
    <Modal open={!!product} onClose={onClose} title={product ? `${product.name}: price history` : ""} description="Every price change, newest first. Old receipts keep the price they were sold at." size="lg">
      {history.isPending && <Spinner />}
      {history.error && <div className="alert alert-error">{errorMessage(history.error)}</div>}
      {history.data && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>UNIT</th>
                <th>PRICE LIST</th>
                <th className="align-right">PRICE</th>
                <th>FROM</th>
                <th>UNTIL</th>
              </tr>
            </thead>
            <tbody>
              {history.data.map((p) => (
                <tr key={p.id}>
                  <td>{p.unitSymbol}</td>
                  <td>{humanize(p.priceType)}</td>
                  <td className="align-right">
                    <strong>{formatMoney(p.amount, p.currencyCode)}</strong>
                  </td>
                  <td>{formatDateTime(p.effectiveFrom)}</td>
                  <td>{p.effectiveTo ? formatDateTime(p.effectiveTo) : <Badge tone="green">Current</Badge>}</td>
                </tr>
              ))}
              {history.data.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty-cell">
                    No prices set yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

// ─── Bulk price change ───────────────────────────────────────────────────────

type BulkResult = Awaited<ReturnType<typeof productsApi.bulkPrices>>;

export function BulkPriceModal({ open, defaultCategoryId, onClose }: { open: boolean; defaultCategoryId: string; onClose: () => void }) {
  const toast = useToast();
  const categories = useQuery({ queryKey: ["categories", "all"], queryFn: () => categoriesApi.list({ pageSize: 100 }), enabled: open });
  const [categoryId, setCategoryId] = useState("");
  const [priceType, setPriceType] = useState<PriceType>("RETAIL");
  const [percent, setPercent] = useState("");
  const [roundTo, setRoundTo] = useState("100");
  const [preview, setPreview] = useState<BulkResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useAppMutation((input: BulkPriceInput & { dryRun: boolean }) => productsApi.bulkPrices(input), { invalidate: [["products"]] });

  useEffect(() => {
    if (!open) return;
    setCategoryId(defaultCategoryId);
    setPriceType("RETAIL");
    setPercent("");
    setRoundTo("100");
    setPreview(null);
    setError(null);
  }, [open, defaultCategoryId]);

  // Any change invalidates the preview.
  useEffect(() => setPreview(null), [categoryId, priceType, percent, roundTo]);

  const input = (): BulkPriceInput & { dryRun: boolean } => ({ categoryId, priceType, percent: Number(percent), roundTo: Number(roundTo), dryRun: true });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      if (!preview) setPreview(await run.mutateAsync(input()));
      else {
        const result = await run.mutateAsync({ ...input(), dryRun: false });
        setPreview(null);
        onClose();
        toast.success(`${result.changed} prices updated`);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Change prices in bulk" description="Raise or lower the current prices of a category by a percentage. Price history is kept." size="lg">
      <form className="form-stack" onSubmit={submit}>
        <FormError message={error} />
        <div className="form-grid">
          <SelectField label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
            <option value="">Choose a category</option>
            {categories.data?.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.parentName ? `${c.parentName} › ${c.name}` : c.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Price list" value={priceType} onChange={(e) => setPriceType(e.target.value as PriceType)}>
            {PRICE_TYPES.map((t) => (
              <option key={t} value={t}>
                {humanize(t)}
              </option>
            ))}
          </SelectField>
          <TextField label="Change (%)" type="number" step="0.1" min={-90} max={500} required value={percent} onChange={(e) => setPercent(e.target.value)} hint="5 raises prices 5%; -10 lowers them 10%" />
          <SelectField label="Round riel prices to" value={roundTo} onChange={(e) => setRoundTo(e.target.value)}>
            {[1, 50, 100, 500, 1000].map((v) => (
              <option key={v} value={v}>
                {v === 1 ? "No rounding" : `${v} ៛`}
              </option>
            ))}
          </SelectField>
        </div>
        {preview && (
          <>
            <div className="alert alert-info">
              <span>
                {preview.changed} of {preview.items.length >= 200 ? "200+" : preview.items.length} prices will change. Check the preview, then apply.
              </span>
            </div>
            <div className="table-scroll" style={{ maxHeight: 320 }}>
              <table>
                <thead>
                  <tr>
                    <th>PRODUCT</th>
                    <th>UNIT</th>
                    <th className="align-right">NOW</th>
                    <th className="align-right">NEW</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.items.map((item, index) => (
                    <tr key={`${item.sku}-${item.unitSymbol}-${index}`}>
                      <td>
                        <div className="cell-stack">
                          <strong>{item.name}</strong>
                          <small>{item.sku}</small>
                        </div>
                      </td>
                      <td>{item.unitSymbol}</td>
                      <td className="align-right">{formatMoney(item.before, item.currencyCode)}</td>
                      <td className="align-right">
                        <strong className={item.after > item.before ? "text-negative" : item.after < item.before ? "text-positive" : undefined}>{formatMoney(item.after, item.currencyCode)}</strong>
                      </td>
                    </tr>
                  ))}
                  {preview.items.length === 0 && (
                    <tr>
                      <td colSpan={4} className="empty-cell">
                        No current {priceType.toLowerCase()} prices in this category.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={run.isPending || (!!preview && preview.changed === 0)}>
            {preview ? `Apply to ${preview.changed} prices` : "Preview"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Import ──────────────────────────────────────────────────────────────────

const TEMPLATE_HEADERS = ["sku", "name", "category", "brand", "unit", "barcode", "retail_price", "wholesale_price", "price_currency", "tax_rate", "reorder_level", "track_expiry", "opening_quantity", "unit_cost_khr", "expiry_date"];

const num = (value: string | undefined) => (value === undefined || value === "" ? undefined : Number(value.replace(/,/g, "")));
const bool = (value: string | undefined) => ["1", "true", "yes", "y", "x"].includes((value ?? "").toLowerCase());

/** Spreadsheet row → API row. Tax can be written as 10 or 10% or 0.1. */
function toImportRow(raw: Record<string, string>): ProductImportRow {
  const tax = num(raw.tax_rate?.replace("%", ""));
  return {
    sku: raw.sku ?? "",
    name: raw.name ?? "",
    category: raw.category || null,
    brand: raw.brand || null,
    unit: raw.unit ?? "",
    barcode: raw.barcode || null,
    retailPrice: num(raw.retail_price) ?? null,
    wholesalePrice: num(raw.wholesale_price) ?? null,
    priceCurrency: (raw.price_currency || "KHR").toUpperCase() === "USD" ? "USD" : "KHR",
    taxRate: tax === undefined ? 0 : tax > 1 ? tax / 100 : tax,
    reorderLevel: num(raw.reorder_level) ?? 0,
    trackExpiry: bool(raw.track_expiry),
    openingQuantity: num(raw.opening_quantity) ?? null,
    unitCostKhr: num(raw.unit_cost_khr) ?? null,
    expiryDate: raw.expiry_date || null,
  };
}

const STATUS_TONE = { CREATED: "green", UPDATED: "blue", SKIPPED: "gray", ERROR: "red" } as const;

export function ImportProductsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ProductImportRow[]>([]);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [result, setResult] = useState<ProductImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useAppMutation(productsApi.import, { invalidate: [["products"], ["categories"], ["brands"], ["inventory"]] });

  useEffect(() => {
    if (!open) return;
    setFileName("");
    setRows([]);
    setUpdateExisting(false);
    setResult(null);
    setError(null);
  }, [open]);

  useEffect(() => setResult(null), [updateExisting]);

  async function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setResult(null);
    try {
      const parsed = csvToObjects(await file.text()).map(toImportRow);
      if (parsed.length === 0) throw new Error("The file has no rows under the header.");
      if (parsed.length > 1000) throw new Error("Import at most 1,000 rows at a time. Split the file.");
      setFileName(file.name);
      setRows(parsed);
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : "Could not read the file");
    }
  }

  async function submit(dryRun: boolean) {
    setError(null);
    try {
      setResult(await run.mutateAsync({ rows, dryRun, updateExisting }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const imported = result && !result.dryRun;
  const problems = result?.rows.filter((r) => r.status === "ERROR" || r.status === "SKIPPED") ?? [];

  return (
    <Modal open={open} onClose={onClose} title="Import products" description="Create products from a CSV spreadsheet: one row per product, sold by its base unit." size="lg">
      <div className="form-stack">
        <FormError message={error} />
        <div className="toolbar">
          <label className="button button-secondary">
            <FileUp size={15} /> {fileName ? "Choose another file" : "Choose CSV file"}
            <input type="file" accept=".csv,text/csv" onChange={pickFile} hidden />
          </label>
          <button type="button" className="text-button" onClick={() => downloadCsv("product-import-template.csv", TEMPLATE_HEADERS, [["COKE-330", "Coca-Cola 330ml", "Drinks", "Coca-Cola", "Can", "8850999220017", 2500, 2200, "KHR", 0, 24, "no", 48, 1800, ""]])}>
            <Download size={14} /> Download template
          </button>
        </div>
        <p className="muted">
          Units are matched by name or symbol (add new ones under Settings → Units). Missing categories and brands are created. Opening stock needs a unit cost, and an expiry date for expiry-tracked products.
        </p>
        {rows.length > 0 && (
          <div className="alert alert-info">
            <span>
              <strong>{fileName}</strong>: {rows.length} rows ready.
            </span>
          </div>
        )}
        <CheckboxField label="Update products whose SKU already exists" hint="Name, category, brand, tax, reorder level and base-unit prices" checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)} />
        {result && (
          <>
            <div className={`alert ${result.rows.some((r) => r.status === "ERROR") ? "alert-warning" : "alert-success"}`}>
              <span>
                {result.dryRun ? "Check only (nothing saved): " : "Imported: "}
                {result.created} new, {result.updated} updated, {result.skipped} skipped, {result.rows.filter((r) => r.status === "ERROR").length} with errors.
              </span>
            </div>
            {problems.length > 0 && (
              <div className="table-scroll" style={{ maxHeight: 260 }}>
                <table>
                  <thead>
                    <tr>
                      <th>ROW</th>
                      <th>SKU</th>
                      <th>RESULT</th>
                      <th>MESSAGE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {problems.map((r) => (
                      <tr key={r.row}>
                        <td title="Spreadsheet line (after the header)">{r.row + 1}</td>
                        <td>{r.sku}</td>
                        <td>
                          <Badge tone={STATUS_TONE[r.status]}>{humanize(r.status)}</Badge>
                        </td>
                        <td>{r.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            {imported ? "Done" : "Cancel"}
          </button>
          {!imported && (
            <>
              <button type="button" className="button button-secondary" disabled={!rows.length || run.isPending} onClick={() => void submit(true)}>
                Check file
              </button>
              <button type="button" className="button button-primary" disabled={!rows.length || run.isPending} onClick={() => void submit(false)}>
                Import {rows.length || ""} rows
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
