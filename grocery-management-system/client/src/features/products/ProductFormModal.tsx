import type { CurrencyCode, Product, ProductInput, ProductUnitInput } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useStoreSettings } from "../../app/SettingsProvider";
import { CheckboxField, FormError, SelectField, TextAreaField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { toNumberOrUndefined, useAppMutation, useFormState } from "../../hooks/useForm";
import { brandsApi, categoriesApi, productsApi, unitsApi } from "../../lib/api";

type UnitRow = { key: number; unitId: string; conversion: string; barcodes: string; currency: CurrencyCode; retail: string; wholesale: string; canSell: boolean; canPurchase: boolean };

type Values = {
  name: string;
  sku: string;
  description: string;
  categoryId: string;
  brandId: string;
  taxPercent: string;
  reorderLevel: string;
  trackExpiry: boolean;
  allowNegativeStock: boolean;
  isActive: boolean;
  openingQty: string;
  openingCost: string;
  openingExpiry: string;
};

const blank = (taxRate: number): Values => ({
  name: "",
  sku: "",
  description: "",
  categoryId: "",
  brandId: "",
  taxPercent: String(taxRate * 100),
  reorderLevel: "0",
  trackExpiry: false,
  allowNegativeStock: false,
  isActive: true,
  openingQty: "",
  openingCost: "",
  openingExpiry: "",
});

let keySeq = 1;
const newRow = (unitId = "", conversion = "1"): UnitRow => ({ key: keySeq++, unitId, conversion, barcodes: "", currency: "KHR", retail: "", wholesale: "", canSell: true, canPurchase: true });

function rowsFrom(product: Product): UnitRow[] {
  return [...product.units]
    .sort((a, b) => a.conversionToBase - b.conversionToBase)
    .map((u) => ({
      key: keySeq++,
      unitId: u.unitId,
      conversion: String(u.conversionToBase),
      barcodes: u.barcodes.join(", "),
      currency: (u.retailPrice?.currencyCode ?? u.wholesalePrice?.currencyCode ?? "KHR") as CurrencyCode,
      retail: u.retailPrice ? String(u.retailPrice.amount) : "",
      wholesale: u.wholesalePrice ? String(u.wholesalePrice.amount) : "",
      canSell: u.canSell,
      canPurchase: u.canPurchase,
    }));
}

export function ProductFormModal({ open, product, onClose }: { open: boolean; product: Product | null; onClose: () => void }) {
  const settings = useStoreSettings();
  const form = useFormState(blank(settings.defaultTaxRate));
  const [rows, setRows] = useState<UnitRow[]>([newRow()]);
  const isEdit = !!product;

  const categories = useQuery({ queryKey: ["categories", "options"], queryFn: () => categoriesApi.list({ pageSize: 100 }), enabled: open });
  const brands = useQuery({ queryKey: ["brands"], queryFn: brandsApi.list, enabled: open });
  const units = useQuery({ queryKey: ["units"], queryFn: unitsApi.list, enabled: open });

  useEffect(() => {
    if (!open) return;
    if (product) {
      form.reset({
        name: product.name,
        sku: product.sku,
        description: product.description ?? "",
        categoryId: product.category?.id ?? "",
        brandId: product.brand?.id ?? "",
        taxPercent: String(Math.round(product.taxRate * 10000) / 100),
        reorderLevel: String(product.reorderLevel),
        trackExpiry: product.trackExpiry,
        allowNegativeStock: product.allowNegativeStock,
        isActive: product.isActive,
        openingQty: "",
        openingCost: "",
        openingExpiry: "",
      });
      setRows(rowsFrom(product));
    } else {
      form.reset(blank(settings.defaultTaxRate));
      setRows([newRow()]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product]);

  useEffect(() => {
    // Default the base unit to "Piece" once units load.
    if (open && !product && rows.length === 1 && !rows[0]!.unitId && units.data?.length) {
      const piece = units.data.find((u) => u.symbol === "pc") ?? units.data[0]!;
      setRows([{ ...rows[0]!, unitId: piece.id }]);
    }
  }, [open, product, rows, units.data]);

  const save = useAppMutation((input: ProductInput) => (product ? productsApi.update(product.id, input) : productsApi.create(input)), {
    invalidate: [["products"], ["inventory"], ["dashboard"]],
    success: product ? "Product updated" : "Product created",
  });

  const updateRow = (key: number, patch: Partial<UnitRow>) => setRows((current) => current.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const base = rows[0];
  const baseUnit = units.data?.find((u) => u.id === base?.unitId);
  const v = form.values;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const unitInputs: ProductUnitInput[] = rows.map((r, index) => ({
      unitId: r.unitId,
      conversionToBase: index === 0 ? 1 : Number(r.conversion),
      canSell: r.canSell,
      canPurchase: r.canPurchase,
      barcodes: r.barcodes.split(/[\s,]+/).map((b) => b.trim()).filter(Boolean),
      priceCurrency: r.currency,
      retailPrice: toNumberOrUndefined(r.retail) ?? null,
      wholesalePrice: toNumberOrUndefined(r.wholesale) ?? null,
    }));
    const openingQty = toNumberOrUndefined(v.openingQty);
    const input: ProductInput = {
      name: v.name,
      sku: v.sku,
      description: v.description || null,
      categoryId: v.categoryId || null,
      brandId: v.brandId || null,
      baseUnitId: base?.unitId ?? "",
      taxRate: (toNumberOrUndefined(v.taxPercent) ?? 0) / 100,
      reorderLevel: toNumberOrUndefined(v.reorderLevel) ?? 0,
      trackExpiry: v.trackExpiry,
      allowNegativeStock: v.allowNegativeStock,
      isActive: v.isActive,
      units: unitInputs,
      openingStock: !isEdit && openingQty ? { quantity: openingQty, unitCostKhr: toNumberOrUndefined(v.openingCost) ?? 0, expiryDate: v.openingExpiry || null } : undefined,
    };
    try {
      await save.mutateAsync(input);
      onClose();
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit ${product.name}` : "New product"}
      size="xl"
      footer={
        <>
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="product-form" className="button button-primary" disabled={save.isPending}>
            {save.isPending ? "Saving…" : isEdit ? "Save changes" : "Create product"}
          </button>
        </>
      }
    >
      <form id="product-form" className="form-stack" onSubmit={submit}>
        <FormError message={form.formError} />
        <div className="form-grid">
          <TextField label="Name" required {...form.bind("name")} className="span-2" autoFocus />
          <TextField label="SKU" required {...form.bind("sku")} hint="Your own product code; scanning it adds the base unit" />
          <SelectField label="Category" optional {...form.bind("categoryId")}>
            <option value="">—</option>
            {categories.data?.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.parentName ? `${c.parentName} › ${c.name}` : c.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Brand" optional {...form.bind("brandId")}>
            <option value="">—</option>
            {brands.data?.filter((b) => b.isActive || b.id === v.brandId).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </SelectField>
          <TextField label="Tax (VAT %)" type="number" min={0} max={99} step="0.01" {...form.bind("taxPercent")} />
          <TextField label={`Reorder level (${baseUnit?.symbol ?? "base units"})`} type="number" min={0} step="any" {...form.bind("reorderLevel")} hint="Shows as low stock at or below this" />
          <TextAreaField label="Description" optional {...form.bind("description")} className="span-2" />
        </div>

        <div className="unit-editor">
          <div className="unit-editor-head">
            <h3 className="section-title">Units, barcodes & prices</h3>
            <span className="muted">The first row is the base unit (stock is counted in it). Add packs or cartons below.</span>
          </div>
          {form.fieldErrors.units && <div className="field-error">{form.fieldErrors.units}</div>}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>UNIT</th>
                  <th>CONTAINS</th>
                  <th>BARCODES</th>
                  <th>CURRENCY</th>
                  <th>RETAIL</th>
                  <th>WHOLESALE</th>
                  <th>SELL / BUY</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.key}>
                    <td>
                      <select value={row.unitId} onChange={(e) => updateRow(row.key, { unitId: e.target.value })} disabled={isEdit && index === 0} aria-label="Unit" required>
                        <option value="">Choose…</option>
                        {units.data?.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.symbol})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {index === 0 ? (
                        <span className="muted">base</span>
                      ) : (
                        <span className="inline-input">
                          <input type="number" min={0} step="any" className="input-sm" value={row.conversion} onChange={(e) => updateRow(row.key, { conversion: e.target.value })} aria-label="Base units per unit" required />
                          <small>{baseUnit?.symbol}</small>
                        </span>
                      )}
                    </td>
                    <td>
                      <input value={row.barcodes} onChange={(e) => updateRow(row.key, { barcodes: e.target.value })} placeholder="Scan or type, comma separated" aria-label="Barcodes" />
                    </td>
                    <td>
                      <select value={row.currency} onChange={(e) => updateRow(row.key, { currency: e.target.value as CurrencyCode })} aria-label="Price currency">
                        <option value="KHR">៛</option>
                        <option value="USD">$</option>
                      </select>
                    </td>
                    <td>
                      <input type="number" min={0} step={row.currency === "USD" ? "0.01" : "100"} className="input-sm" value={row.retail} onChange={(e) => updateRow(row.key, { retail: e.target.value })} aria-label="Retail price" />
                    </td>
                    <td>
                      <input type="number" min={0} step={row.currency === "USD" ? "0.01" : "100"} className="input-sm" value={row.wholesale} onChange={(e) => updateRow(row.key, { wholesale: e.target.value })} placeholder="= retail" aria-label="Wholesale price" />
                    </td>
                    <td>
                      <span className="inline-input">
                        <input type="checkbox" checked={row.canSell} onChange={(e) => updateRow(row.key, { canSell: e.target.checked })} aria-label="Can sell" />
                        <input type="checkbox" checked={row.canPurchase} onChange={(e) => updateRow(row.key, { canPurchase: e.target.checked })} aria-label="Can purchase" />
                      </span>
                    </td>
                    <td>
                      {index > 0 && (
                        <button type="button" className="icon-button danger" onClick={() => setRows((current) => current.filter((r) => r.key !== row.key))} aria-label="Remove unit">
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length < 10 && (
            <button type="button" className="text-button" onClick={() => setRows((current) => [...current, newRow("", "12")])}>
              <Plus size={13} /> Add pack / carton
            </button>
          )}
        </div>

        {!isEdit && (
          <div className="form-grid">
            <TextField label={`Opening stock (${baseUnit?.symbol ?? "base units"})`} optional type="number" min={0} step="any" {...form.bind("openingQty")} />
            <TextField label="Unit cost (៛)" type="number" min={0} step="1" {...form.bind("openingCost")} disabled={!v.openingQty} />
            {v.trackExpiry && <TextField label="Expiry date" type="date" {...form.bind("openingExpiry")} disabled={!v.openingQty} />}
          </div>
        )}

        <div className="checkbox-row">
          <CheckboxField label="Track expiry dates" hint="Batches need an expiry date when received; sold first-expiry-first-out" checked={v.trackExpiry} onChange={(e) => form.set("trackExpiry", e.target.checked)} />
          <CheckboxField label="Allow selling below zero" hint="For items counted later, e.g. weighed produce" checked={v.allowNegativeStock} onChange={(e) => form.set("allowNegativeStock", e.target.checked)} />
          <CheckboxField label="Active" hint="Inactive products are hidden from the POS" checked={v.isActive} onChange={(e) => form.set("isActive", e.target.checked)} />
        </div>
      </form>
    </Modal>
  );
}
