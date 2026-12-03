import { ExternalLink, Globe } from "lucide-react";
import { useEffect, type FormEvent } from "react";
import { SETTINGS_KEY, useStoreSettings } from "../../app/SettingsProvider";
import { CheckboxField, FormError, TextAreaField, TextField } from "../../components/ui/Form";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { settingsApi } from "../../lib/api";
import { formatKhr } from "../../lib/format";

/** Switches the customer online shop on and sets how customers can order. */
export function OnlineShopSettings() {
  const current = useStoreSettings();
  const toValues = () => ({
    onlineShopEnabled: current.onlineShopEnabled,
    onlinePickup: current.onlinePickup,
    onlineDelivery: current.onlineDelivery,
    onlineAllowAccount: current.onlineAllowAccount,
    onlineShowStockQuantity: current.onlineShowStockQuantity,
    onlineMinOrderKhr: String(current.onlineMinOrderKhr),
    onlineNotice: current.onlineNotice,
  });
  const form = useFormState(toValues());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => form.reset(toValues()), [current]);
  const save = useAppMutation(settingsApi.update, { invalidate: [SETTINGS_KEY, ["online-orders"]], success: "Online shop settings saved" });
  const v = form.values;
  const shopUrl = `${window.location.origin}/shop`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!v.onlinePickup && !v.onlineDelivery) {
      form.setFormError("Turn on pickup, delivery or both");
      return;
    }
    try {
      await save.mutateAsync({
        storeName: current.storeName,
        storeCode: current.storeCode,
        phone: current.phone,
        email: current.email,
        address: current.address,
        timezone: current.timezone,
        ...v,
        onlineMinOrderKhr: Math.max(0, Math.round(Number(v.onlineMinOrderKhr) || 0)),
      });
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <form className="panel form-grid settings-form" onSubmit={submit}>
      <div className={`alert span-2 ${v.onlineShopEnabled ? "alert-success" : "alert-info"}`}>
        <span className="inline-icon"><Globe size={15} /> {v.onlineShopEnabled ? "The shop is open. Customers can order at" : "The shop is closed. When open, customers order at"} <strong>{shopUrl}</strong></span>
        <a href="/shop" target="_blank" rel="noreferrer" className="inline-icon">Open <ExternalLink size={13} /></a>
      </div>
      <FormError message={form.formError} />
      <div className="span-2">
        <CheckboxField label="Online shop is open" hint="Customers can sign up, browse live prices and stock, and place orders. Staff with “Online orders” access handle them." checked={v.onlineShopEnabled} onChange={(e) => form.set("onlineShopEnabled", e.target.checked)} />
      </div>
      <CheckboxField label="Pickup at the store" checked={v.onlinePickup} onChange={(e) => form.set("onlinePickup", e.target.checked)} />
      <CheckboxField label="Delivery" hint="No delivery fee is charged online; agree any fee with the customer" checked={v.onlineDelivery} onChange={(e) => form.set("onlineDelivery", e.target.checked)} />
      <CheckboxField label="Customers can pay on account" hint={current.allowCreditSales ? "Within their credit limit" : "Needs “Allow credit sales” on the Store tab"} checked={v.onlineAllowAccount} disabled={!current.allowCreditSales} onChange={(e) => form.set("onlineAllowAccount", e.target.checked)} />
      <CheckboxField label="Show exact stock quantities" hint="Otherwise customers only see in stock / few left / sold out" checked={v.onlineShowStockQuantity} onChange={(e) => form.set("onlineShowStockQuantity", e.target.checked)} />
      <TextField label="Minimum order (KHR)" type="number" min={0} step={100} {...form.bind("onlineMinOrderKhr")} hint={Number(v.onlineMinOrderKhr) > 0 ? `Orders under ${formatKhr(Number(v.onlineMinOrderKhr))} can't be placed` : "No minimum"} />
      <TextAreaField label="Notice on the shop" optional className="span-2" maxLength={500} rows={2} placeholder="e.g. Deliveries within 5 km, 8am–6pm. Closed on Sundays." {...form.bind("onlineNotice")} />
      <div className="form-actions span-2">
        <button type="submit" className="button button-primary" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save online shop"}</button>
      </div>
    </form>
  );
}
