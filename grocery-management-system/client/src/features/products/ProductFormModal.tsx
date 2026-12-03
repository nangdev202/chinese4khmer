import type { Product, ProductInput } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, type FormEvent } from "react";
import { CheckboxField, FormError, SelectField, TextAreaField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { toNumberOrUndefined, useAppMutation, useFormState } from "../../hooks/useForm";
import { categoriesApi, productsApi, unitsApi } from "../../lib/api";
import { currencySymbol } from "../../lib/format";

type Values = {
  name: string;
  sku: string;
  barcode: string;
  description: string;
  categoryId: string;
  unitId: string;
  costPrice: string;
  salePrice: string;
  taxPercent: string;
  reorderLevel: string;
  openingStock: string;
  isActive: boolean;
};

const blank: Values = { name: "", sku: "", barcode: "", description: "", categoryId: "", unitId: "", costPrice: "", salePrice: "", taxPercent: "0", reorderLevel: "0", openingStock: "", isActive: true };

function fromProduct(p: Product): Values {
  return {
    name: p.name,
    sku: p.sku,
    barcode: p.barcode ?? "",
    description: p.description ?? "",
    categoryId: p.category.id,
    unitId: p.unit.id,
    costPrice: String(p.costPrice),
    salePrice: String(p.salePrice),
    taxPercent: String(Math.round(p.taxRate * 10000) / 100),
    reorderLevel: String(p.reorderLevel),
    openingStock: "",
    isActive: p.isActive,
  };
}

export function ProductFormModal({ open, product, onClose }: { open: boolean; product: Product | null; onClose: () => void }) {
  const form = useFormState<Values>(blank);
  const { values, set, bind } = form;
  const categories = useQuery({ queryKey: ["categories", "options"], queryFn: () => categoriesApi.list({ pageSize: 100, status: "active" }), enabled: open });
  const units = useQuery({ queryKey: ["units"], queryFn: unitsApi.list, enabled: open });

  useEffect(() => {
    if (open) form.reset(product ? fromProduct(product) : blank);
  }, [open, product]);

  const save = useAppMutation(
    (input: ProductInput) => (product ? productsApi.update(product.id, input) : productsApi.create(input)),
    { invalidate: [["products"], ["dashboard"], ["categories"]], success: product ? "Product updated" : "Product created" },
  );

  const cost = Number(values.costPrice) || 0;
  const price = Number(values.salePrice) || 0;
  const margin = price > 0 ? ((price - cost) / price) * 100 : null;
  const unit = units.data?.find((u) => u.id === values.unitId);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const input: ProductInput = {
      name: values.name,
      sku: values.sku,
      barcode: values.barcode || null,
      description: values.description || null,
      categoryId: values.categoryId,
      unitId: values.unitId,
      costPrice: Number(values.costPrice),
      salePrice: Number(values.salePrice),
      taxRate: (toNumberOrUndefined(values.taxPercent) ?? 0) / 100,
      reorderLevel: toNumberOrUndefined(values.reorderLevel) ?? 0,
      isActive: values.isActive,
      ...(!product && values.openingStock ? { openingStock: Number(values.openingStock) } : {}),
    };
    try {
      await save.mutateAsync(input);
      onClose();
    } catch (error) {
      form.applyError(error);
    }
  }

  const symbol = currencySymbol();

  return (
    <Modal open={open} onClose={onClose} title={product ? "Edit product" : "New product"} size="lg">
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <TextField label="Name" required maxLength={120} className="span-2" autoFocus {...bind("name")} />
        <TextField label="SKU" required maxLength={40} hint="Your internal code, e.g. PRO-0001" {...bind("sku")} />
        <TextField label="Barcode" optional maxLength={64} hint="Scan or type the EAN/UPC" {...bind("barcode")} />
        <SelectField label="Category" required {...bind("categoryId")}>
          <option value="">Choose a category</option>
          {categories.data?.data.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Unit" required {...bind("unitId")}>
          <option value="">Choose a unit</option>
          {units.data?.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.shortName})
            </option>
          ))}
        </SelectField>
        <TextField label={`Cost price (${symbol})`} type="number" inputMode="decimal" min="0" step="0.01" required {...bind("costPrice")} />
        <TextField
          label={`Sale price (${symbol})`}
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          required
          hint={margin !== null ? `Margin ${margin.toFixed(1)}%${margin < 0 ? " (selling below cost)" : ""}` : undefined}
          {...bind("salePrice")}
        />
        <TextField label="Tax rate (%)" type="number" inputMode="decimal" min="0" max="100" step="0.01" {...bind("taxPercent")} error={form.fieldErrors.taxRate} />
        <TextField label={`Reorder level${unit ? ` (${unit.shortName})` : ""}`} type="number" min="0" step={unit?.allowsDecimal ? "0.001" : "1"} hint="Alert when stock falls to this level" {...bind("reorderLevel")} />
        {!product && (
          <TextField
            label={`Opening stock${unit ? ` (${unit.shortName})` : ""}`}
            type="number"
            min="0"
            step={unit?.allowsDecimal ? "0.001" : "1"}
            optional
            hint="Recorded as a stock adjustment"
            {...bind("openingStock")}
          />
        )}
        <TextAreaField label="Description" optional maxLength={1000} className="span-2" {...bind("description")} />
        <CheckboxField label="Active" hint="Inactive products are hidden from the point of sale" checked={values.isActive} onChange={(e) => set("isActive", e.target.checked)} />
        <div className="form-actions span-2">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={save.isPending}>
            {save.isPending ? "Saving…" : product ? "Save changes" : "Create product"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
