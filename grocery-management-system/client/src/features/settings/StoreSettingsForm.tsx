import type { StoreSettingsInput } from "@grocery/shared";
import { useEffect, type FormEvent } from "react";
import { SETTINGS_KEY, useStoreSettings } from "../../app/SettingsProvider";
import { CheckboxField, FormError, SelectField, TextAreaField, TextField } from "../../components/ui/Form";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { settingsApi } from "../../lib/api";
import { formatKhr } from "../../lib/format";

const TIMEZONES = ["Asia/Phnom_Penh", "Asia/Bangkok", "Asia/Ho_Chi_Minh", "Asia/Vientiane", "Asia/Yangon", "Asia/Singapore", "Asia/Kuala_Lumpur", "Asia/Jakarta", "Asia/Manila", "UTC"];

type OnlineKeys = "onlineShopEnabled" | "onlinePickup" | "onlineDelivery" | "onlineMinOrderKhr" | "onlineAllowAccount" | "onlineShowStockQuantity" | "onlineNotice";
type Values = Omit<StoreSettingsInput, "defaultTaxRate" | "khrRounding" | "expiryWarningDays" | OnlineKeys> & { taxPercent: string; khrRounding: string; expiryWarningDays: string };

export function StoreSettingsForm() {
  const current = useStoreSettings();
  const toValues = (): Values => ({
    storeName: current.storeName,
    storeCode: current.storeCode,
    phone: current.phone,
    email: current.email,
    address: current.address,
    timezone: current.timezone,
    receiptFooter: current.receiptFooter,
    lowStockAlerts: current.lowStockAlerts,
    showUsdOnReceipt: current.showUsdOnReceipt,
    allowCreditSales: current.allowCreditSales,
    requireOpenShift: current.requireOpenShift ?? false,
    taxPercent: String(Math.round(current.defaultTaxRate * 10000) / 100),
    khrRounding: String(current.khrRounding),
    expiryWarningDays: String(current.expiryWarningDays),
  });
  const form = useFormState<Values>(toValues());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => form.reset(toValues()), [current]);

  const save = useAppMutation(settingsApi.update, { invalidate: [SETTINGS_KEY], success: "Settings saved" });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const { taxPercent, khrRounding, expiryWarningDays, ...rest } = form.values;
    try {
      await save.mutateAsync({ ...rest, defaultTaxRate: (Number(taxPercent) || 0) / 100, khrRounding: Number(khrRounding), expiryWarningDays: Number(expiryWarningDays) || 30 });
    } catch (error) {
      form.applyError(error);
    }
  }

  const v = form.values;
  return (
    <form className="panel form-grid settings-form" onSubmit={handleSubmit}>
      <FormError message={form.formError} />
      <TextField label="Store name" required maxLength={150} {...form.bind("storeName")} />
      <TextField label="Store code" required maxLength={30} {...form.bind("storeCode")} hint="Short code used internally" />
      <TextField label="Phone" optional maxLength={30} {...form.bind("phone")} />
      <TextField label="Email" optional type="email" {...form.bind("email")} />
      <TextAreaField label="Address" optional maxLength={500} className="span-2" hint="Printed on receipts" {...form.bind("address")} />
      <SelectField label="Time zone" {...form.bind("timezone")} hint="Daily reports and document numbers follow this clock">
        {[...new Set([v.timezone, ...TIMEZONES])].map((z) => (
          <option key={z}>{z}</option>
        ))}
      </SelectField>
      <SelectField label="Cash rounding" {...form.bind("khrRounding")} hint={`A total of ${formatKhr(12_345)} is charged as ${formatKhr(Math.floor(12_345 / (Number(v.khrRounding) || 1)) * (Number(v.khrRounding) || 1))}`}>
        {[1, 50, 100, 500, 1000].map((step) => (
          <option key={step} value={step}>
            {step === 1 ? "No rounding" : `Round down to ${formatKhr(step)}`}
          </option>
        ))}
      </SelectField>
      <TextField label="Default VAT for new products (%)" type="number" min={0} max={99} step="0.01" {...form.bind("taxPercent")} />
      <TextField label="Expiry warning (days)" type="number" min={1} max={365} {...form.bind("expiryWarningDays")} hint="Batches expiring within this many days show as expiring soon" />
      <TextAreaField label="Receipt footer" optional maxLength={300} className="span-2" {...form.bind("receiptFooter")} />
      <CheckboxField label="Sell on credit" hint="Let named customers leave a balance owing (up to their credit limit)" checked={v.allowCreditSales} onChange={(e) => form.set("allowCreditSales", e.target.checked)} />
      <CheckboxField label="Require a till shift" hint="Cashiers must open a shift with their opening float before they can sell" checked={v.requireOpenShift} onChange={(e) => form.set("requireOpenShift", e.target.checked)} />
      <CheckboxField label="Show USD total on receipts" hint={`At the current rate (${formatKhr(current.usdRate)} / $1)`} checked={v.showUsdOnReceipt} onChange={(e) => form.set("showUsdOnReceipt", e.target.checked)} />
      <CheckboxField label="Low-stock alerts" hint="Show the restock alert bell in the top bar" checked={v.lowStockAlerts} onChange={(e) => form.set("lowStockAlerts", e.target.checked)} />
      <div className="form-actions span-2">
        <button type="submit" className="button button-primary" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save settings"}
        </button>
      </div>
    </form>
  );
}
