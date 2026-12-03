import type { StoreSettings } from "@grocery/shared";
import { useEffect, type FormEvent } from "react";
import { SETTINGS_KEY, useStoreSettings } from "../../app/SettingsProvider";
import { CheckboxField, FormError, SelectField, TextAreaField, TextField } from "../../components/ui/Form";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { settingsApi } from "../../lib/api";

const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "JPY", "INR", "THB", "SGD", "MYR", "IDR", "PHP", "VND", "KHR", "MMK", "LAK", "CNY", "ZAR", "NGN", "BRL", "MXN"];
const LOCALES = ["en-US", "en-GB", "en-AU", "en-IN", "fr-FR", "de-DE", "es-ES", "pt-BR", "th-TH", "id-ID", "vi-VN", "km-KH", "my-MM", "ja-JP", "zh-CN"];

export function StoreSettingsForm() {
  const current = useStoreSettings();
  const form = useFormState<StoreSettings>(current);
  useEffect(() => form.reset(current), [current]);

  const save = useAppMutation(settingsApi.update, { invalidate: [SETTINGS_KEY], success: "Settings saved" });

  const preview = (() => {
    try {
      return new Intl.NumberFormat(form.values.locale, { style: "currency", currency: form.values.currency }).format(1234.5);
    } catch {
      return "—";
    }
  })();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await save.mutateAsync(form.values);
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <form className="panel form-grid settings-form" onSubmit={handleSubmit}>
      <FormError message={form.formError} />
      <TextField label="Store name" required maxLength={80} className="span-2" {...form.bind("storeName")} />
      <TextField label="Phone" optional maxLength={40} {...form.bind("phone")} />
      <TextField label="Email" optional type="email" {...form.bind("email")} />
      <TextAreaField label="Address" optional maxLength={300} className="span-2" hint="Printed on receipts" {...form.bind("address")} />
      <SelectField label="Currency" {...form.bind("currency")}>
        {[...new Set([form.values.currency, ...CURRENCIES])].map((c) => (
          <option key={c}>{c}</option>
        ))}
      </SelectField>
      <SelectField label="Number & date format" hint={`Preview: ${preview}`} {...form.bind("locale")}>
        {[...new Set([form.values.locale, ...LOCALES])].map((l) => (
          <option key={l}>{l}</option>
        ))}
      </SelectField>
      <TextAreaField label="Receipt footer" optional maxLength={300} className="span-2" {...form.bind("receiptFooter")} />
      <CheckboxField label="Low-stock alerts" hint="Show the restock alert bell in the top bar" checked={form.values.lowStockAlerts} onChange={(e) => form.set("lowStockAlerts", e.target.checked)} />
      <div className="form-actions span-2">
        <button type="submit" className="button button-primary" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save settings"}
        </button>
      </div>
    </form>
  );
}
