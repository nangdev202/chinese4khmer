import { CASH_ACCOUNT_TYPES, type CashAccount, type CashAccountType, type CurrencyCode, type PaymentMethod } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { SETTINGS_KEY } from "../../app/SettingsProvider";
import { ActiveBadge } from "../../components/shared/StatusBadges";
import { DataTable } from "../../components/ui/DataTable";
import { CheckboxField, FormError, SelectField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useAppMutation } from "../../hooks/useForm";
import { settingsApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDateTime, formatKhr, formatMoney, humanize } from "../../lib/format";

function ExchangeRates() {
  const rates = useQuery({ queryKey: ["settings", "exchange-rates"], queryFn: settingsApi.exchangeRates });
  const [rate, setRate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const add = useAppMutation(() => settingsApi.addExchangeRate({ rate: Number(rate), source: "manual" }), { invalidate: [["settings", "exchange-rates"], SETTINGS_KEY, ["dashboard"]], success: "New rate applies from now" });
  const latest = rates.data?.[0];

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>USD exchange rate</h2>
          <p>Riel per US dollar. New sales and purchases use the latest rate; old documents keep theirs.</p>
        </div>
        {latest && <strong className="big-number">{formatKhr(latest.rate)}</strong>}
      </div>
      <form
        className="inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          add.mutateAsync(undefined).then(() => setRate(""), (err: unknown) => setError(errorMessage(err)));
        }}
      >
        <input type="number" min={1} step="1" value={rate} onChange={(e) => setRate(e.target.value)} placeholder={latest ? String(latest.rate) : "e.g. 4100"} required aria-label="Riel per dollar" />
        <button type="submit" className="button button-primary" disabled={add.isPending}>
          Set rate
        </button>
      </form>
      <FormError message={error} />
      <ul className="plain-list">
        {rates.data?.slice(0, 8).map((r) => (
          <li key={r.id}>
            <span>
              {formatDateTime(r.effectiveAt)} · {r.createdBy ?? r.source ?? "system"}
            </span>
            <strong>{formatKhr(r.rate)}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PaymentMethods() {
  const methods = useQuery({ queryKey: ["settings", "payment-methods"], queryFn: settingsApi.paymentMethods });
  const [editing, setEditing] = useState<PaymentMethod | "new" | null>(null);
  const [values, setValues] = useState({ code: "", name: "", accountType: "CASH" as CashAccountType, isActive: true });
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (editing) setValues(editing === "new" ? { code: "", name: "", accountType: "CASH", isActive: true } : { code: editing.code, name: editing.name, accountType: editing.accountType, isActive: editing.isActive });
    setError(null);
  }, [editing]);
  const save = useAppMutation(() => (editing && editing !== "new" ? settingsApi.updatePaymentMethod(editing.id, values) : settingsApi.createPaymentMethod(values)), { invalidate: [["settings", "payment-methods"]], success: "Payment method saved" });

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await save.mutateAsync(undefined);
      setEditing(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <section className="panel list-panel">
      <div className="panel-header">
        <div>
          <h2>Payment methods</h2>
          <p>Each method pays into a cash account of its type, in the currency paid</p>
        </div>
        <button type="button" className="button button-primary button-sm" onClick={() => setEditing("new")}>
          <Plus size={14} /> New method
        </button>
      </div>
      <DataTable
        columns={[
          { key: "name", header: "METHOD", render: (m) => <strong>{m.name}</strong> },
          { key: "code", header: "CODE", render: (m) => <code>{m.code}</code> },
          { key: "type", header: "PAYS INTO", render: (m) => humanize(m.accountType) },
          { key: "status", header: "STATUS", render: (m) => <ActiveBadge active={m.isActive} /> },
          { key: "edit", header: "", align: "right", render: () => <Pencil size={15} className="muted" /> },
        ]}
        rows={methods.data}
        rowKey={(m) => m.id}
        loading={methods.isFetching}
        onRowClick={setEditing}
      />
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "New payment method" : "Edit payment method"} size="sm">
        <form className="form-stack" onSubmit={submit}>
          <FormError message={error} />
          <TextField label="Name" required value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} placeholder="e.g. ABA Pay" />
          <TextField label="Code" required value={values.code} onChange={(e) => setValues({ ...values, code: e.target.value.toUpperCase() })} placeholder="e.g. ABA_PAY" />
          <SelectField label="Pays into" value={values.accountType} onChange={(e) => setValues({ ...values, accountType: e.target.value as CashAccountType })}>
            {CASH_ACCOUNT_TYPES.map((t) => (
              <option key={t} value={t}>
                {humanize(t)}
              </option>
            ))}
          </SelectField>
          <CheckboxField label="Active" checked={values.isActive} onChange={(e) => setValues({ ...values, isActive: e.target.checked })} />
          <div className="form-actions">
            <button type="button" className="button button-secondary" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button type="submit" className="button button-primary" disabled={save.isPending}>
              Save
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

function CashAccounts() {
  const accounts = useQuery({ queryKey: ["settings", "cash-accounts", "all"], queryFn: () => settingsApi.cashAccounts(true) });
  const [editing, setEditing] = useState<CashAccount | "new" | null>(null);
  const [values, setValues] = useState({ name: "", type: "CASH" as CashAccountType, currencyCode: "KHR" as CurrencyCode, isActive: true });
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (editing) setValues(editing === "new" ? { name: "", type: "CASH", currencyCode: "KHR", isActive: true } : { name: editing.name, type: editing.type, currencyCode: editing.currencyCode, isActive: editing.isActive });
    setError(null);
  }, [editing]);
  const save = useAppMutation(() => (editing && editing !== "new" ? settingsApi.updateCashAccount(editing.id, values) : settingsApi.createCashAccount(values)), { invalidate: [["settings", "cash-accounts"], ["finance"]], success: "Account saved" });

  return (
    <section className="panel list-panel">
      <div className="panel-header">
        <div>
          <h2>Cash accounts</h2>
          <p>Drawer, bank and wallet balances, one account per currency</p>
        </div>
        <button type="button" className="button button-primary button-sm" onClick={() => setEditing("new")}>
          <Plus size={14} /> New account
        </button>
      </div>
      <DataTable
        columns={[
          { key: "name", header: "ACCOUNT", render: (a) => <strong>{a.name}</strong> },
          { key: "type", header: "TYPE", render: (a) => humanize(a.type) },
          { key: "currency", header: "CURRENCY", render: (a) => a.currencyCode },
          { key: "balance", header: "BALANCE", align: "right", render: (a) => <strong className={a.balance < 0 ? "text-negative" : undefined}>{formatMoney(a.balance, a.currencyCode)}</strong> },
          { key: "status", header: "STATUS", render: (a) => <ActiveBadge active={a.isActive} /> },
        ]}
        rows={accounts.data}
        rowKey={(a) => a.id}
        loading={accounts.isFetching}
        onRowClick={setEditing}
      />
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "New cash account" : "Edit cash account"} size="sm">
        <form
          className="form-stack"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutateAsync(undefined).then(() => setEditing(null), (err: unknown) => setError(errorMessage(err)));
          }}
        >
          <FormError message={error} />
          <TextField label="Name" required value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} placeholder="e.g. ACLEDA account (USD)" />
          <div className="form-row-2">
            <SelectField label="Type" value={values.type} onChange={(e) => setValues({ ...values, type: e.target.value as CashAccountType })}>
              {CASH_ACCOUNT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {humanize(t)}
                </option>
              ))}
            </SelectField>
            <SelectField label="Currency" value={values.currencyCode} onChange={(e) => setValues({ ...values, currencyCode: e.target.value as CurrencyCode })} disabled={editing !== "new"}>
              <option value="KHR">KHR</option>
              <option value="USD">USD</option>
            </SelectField>
          </div>
          <CheckboxField label="Active" checked={values.isActive} onChange={(e) => setValues({ ...values, isActive: e.target.checked })} />
          <div className="form-actions">
            <button type="button" className="button button-secondary" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button type="submit" className="button button-primary" disabled={save.isPending}>
              Save
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

export function MoneySettings() {
  return (
    <div className="form-stack">
      <ExchangeRates />
      <PaymentMethods />
      <CashAccounts />
    </div>
  );
}
