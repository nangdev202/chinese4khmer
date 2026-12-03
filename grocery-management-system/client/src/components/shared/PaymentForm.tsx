import type { CurrencyCode, PaymentInput } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useStoreSettings } from "../../app/SettingsProvider";
import { settingsApi } from "../../lib/api";
import { formatKhr, formatUsd } from "../../lib/format";
import { FormError, SelectField, TextField } from "../ui/Form";

/**
 * Method + currency + amount form used for debt collection, sale balances and supplier payments.
 * `dueKhr` pre-fills the amount and shows the USD equivalent.
 */
export function PaymentForm({
  dueKhr,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
  children,
}: {
  dueKhr: number;
  submitLabel: string;
  pending: boolean;
  error: string | null;
  onSubmit: (input: PaymentInput) => void;
  onCancel?: () => void;
  children?: ReactNode;
}) {
  const { usdRate } = useStoreSettings();
  const methods = useQuery({ queryKey: ["settings", "payment-methods"], queryFn: settingsApi.paymentMethods, staleTime: 10 * 60_000 });
  const active = (methods.data ?? []).filter((m) => m.isActive);
  const [methodId, setMethodId] = useState("");
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>("KHR");
  const [amount, setAmount] = useState(String(Math.max(0, Math.round(dueKhr))));
  const [referenceNo, setReferenceNo] = useState("");

  useEffect(() => {
    if (!methodId && active[0]) setMethodId(active[0].id);
  }, [active, methodId]);

  function changeCurrency(next: CurrencyCode) {
    setCurrencyCode(next);
    setAmount(next === "USD" ? (Math.ceil((dueKhr / usdRate) * 100) / 100).toFixed(2) : String(Math.round(dueKhr)));
  }

  const amountKhr = Math.round((Number(amount) || 0) * (currencyCode === "USD" ? usdRate : 1));

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit({ paymentMethodId: methodId, currencyCode, amount: Number(amount), referenceNo: referenceNo || null });
  }

  return (
    <form className="form-stack" onSubmit={submit}>
      {children}
      <FormError message={error} />
      <div className="form-grid">
        <SelectField label="Method" value={methodId} onChange={(e) => setMethodId(e.target.value)} required>
          {active.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Currency" value={currencyCode} onChange={(e) => changeCurrency(e.target.value as CurrencyCode)}>
          <option value="KHR">Riel (៛)</option>
          <option value="USD">US dollar ($)</option>
        </SelectField>
        <TextField
          label="Amount"
          type="number"
          inputMode="decimal"
          min={0}
          step={currencyCode === "USD" ? "0.01" : "100"}
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          hint={currencyCode === "USD" ? `= ${formatKhr(amountKhr)}` : `≈ ${formatUsd(amountKhr / usdRate)}`}
        />
        <TextField label="Reference" optional value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} placeholder="Transfer / receipt no." />
      </div>
      <div className="form-actions">
        {onCancel && (
          <button type="button" className="button button-secondary" onClick={onCancel}>
            Back
          </button>
        )}
        <button type="submit" className="button button-primary" disabled={pending || !methodId || amountKhr <= 0}>
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
