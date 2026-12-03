import { CASH_TRANSACTION_TYPES, PERMISSIONS, type CashAccount, type CashTransaction } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowDownCircle, ArrowLeftRight, ArrowUpCircle, Download, PlusCircle, Scale } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../app/AuthProvider";
import { BarChart, RankBars } from "../../components/ui/Charts";
import { Badge, DateRangeFilter, PageHeader, SearchInput, StatCard, Toolbar } from "../../components/ui/Common";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { FormError, SelectField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation } from "../../hooks/useForm";
import { financeApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { daysAgo, formatDateTime, formatDay, formatKhr, formatMoney, humanize, isoDay } from "../../lib/format";

const INVALIDATE = [["finance"], ["settings", "cash-accounts"], ["dashboard"]];

function CashDialog({ mode, accounts, onClose }: { mode: "in" | "out" | "transfer" | null; accounts: CashAccount[]; onClose: () => void }) {
  const active = accounts.filter((a) => a.isActive);
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [type, setType] = useState<"OPENING" | "OTHER_IN" | "OTHER_OUT">("OTHER_IN");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!mode) return;
    setAccountId(active[0]?.id ?? "");
    setToAccountId(active[1]?.id ?? "");
    setType(mode === "out" ? "OTHER_OUT" : "OTHER_IN");
    setAmount("");
    setDescription("");
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const record = useAppMutation(financeApi.record, { invalidate: INVALIDATE, success: "Recorded" });
  const transfer = useAppMutation(financeApi.transfer, { invalidate: INVALIDATE, success: "Transfer recorded" });
  const from = active.find((a) => a.id === accountId);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      if (mode === "transfer") await transfer.mutateAsync({ fromAccountId: accountId, toAccountId, amount: Number(amount), description: description || undefined });
      else await record.mutateAsync({ cashAccountId: accountId, direction: mode === "out" ? "OUT" : "IN", type, amount: Number(amount), description });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const title = mode === "transfer" ? "Transfer between accounts" : mode === "out" ? "Cash out" : "Cash in";
  return (
    <Modal open={!!mode} onClose={onClose} title={title} description={mode === "transfer" ? "e.g. bank the cash drawer, or change dollars into riel" : "Money not tied to a sale, purchase or expense: opening balances, owner deposits, withdrawals"} size="sm">
      <form className="form-stack" onSubmit={submit}>
        <FormError message={error} />
        <SelectField label={mode === "transfer" ? "From" : "Account"} value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
          {active.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} · {formatMoney(a.balance, a.currencyCode)}
            </option>
          ))}
        </SelectField>
        {mode === "transfer" && (
          <SelectField label="To" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} required>
            {active
              .filter((a) => a.id !== accountId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </SelectField>
        )}
        {mode === "in" && (
          <SelectField label="Type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="OTHER_IN">Deposit / other income</option>
            <option value="OPENING">Opening balance</option>
          </SelectField>
        )}
        <TextField label={`Amount (${from?.currencyCode ?? "KHR"})`} type="number" min={0} step={from?.currencyCode === "USD" ? "0.01" : "100"} required value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        <TextField label="Description" optional={mode === "transfer"} required={mode !== "transfer"} maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={mode === "out" ? "e.g. Owner withdrawal" : "e.g. Float for the drawer"} />
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={record.isPending || transfer.isPending}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function FinancePage() {
  const { can } = useAuth();
  const canManage = can(PERMISSIONS.FINANCE_MANAGE);
  const [range, setRange] = useState({ from: daysAgo(29), to: isoDay() });
  const [type, setType] = useState("");
  const [direction, setDirection] = useState("");
  const [accountId, setAccountId] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<"in" | "out" | "transfer" | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const summary = useQuery({ queryKey: ["finance", "summary", range], queryFn: () => financeApi.summary(range) });
  const params = { ...range, type, direction, cashAccountId: accountId, search: debouncedSearch, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["finance", "transactions", params], queryFn: () => financeApi.transactions(params), placeholderData: keepPreviousData });
  const s = summary.data;
  const accounts = s?.accounts ?? [];

  const columns: Column<CashTransaction>[] = [
    { key: "date", header: "DATE", render: (t) => formatDateTime(t.transactionAt) },
    {
      key: "description",
      header: "DESCRIPTION",
      render: (t) => (
        <div className="cell-stack">
          <strong>{t.description ?? humanize(t.type)}</strong>
          <small>
            {t.account.name} · {t.createdBy}
          </small>
        </div>
      ),
    },
    { key: "type", header: "TYPE", render: (t) => <Badge dot={false}>{humanize(t.type)}</Badge>, hideOnMobile: true },
    {
      key: "amount",
      header: "AMOUNT",
      align: "right",
      render: (t) => (
        <div className="cell-stack align-right">
          <strong className={t.direction === "IN" ? "text-positive" : "text-negative"}>
            {t.direction === "IN" ? "+" : "−"}
            {formatMoney(t.amount, t.currencyCode)}
          </strong>
          {t.currencyCode !== "KHR" && <small>{formatKhr(t.amountKhr)}</small>}
        </div>
      ),
    },
  ];

  const compact = (v: number) => (Math.abs(v) >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : v.toFixed(0));

  return (
    <>
      <PageHeader
        eyebrow="MONEY"
        title="Finance"
        description="Cash drawer, bank and KHQR balances in riel and dollars, and every movement of money"
        actions={
          <>
            <button
              type="button"
              className="button button-secondary"
              disabled={!s}
              onClick={() => s && downloadCsv(`cash-flow-${range.from}-to-${range.to}.csv`, ["Date", "In KHR", "Out KHR", "Net KHR"], s.daily.map((d) => [d.date, d.inKhr, d.outKhr, d.inKhr - d.outKhr]))}
            >
              <Download size={15} /> Export daily
            </button>
            {canManage && (
              <>
                <button type="button" className="button button-secondary" onClick={() => setDialog("transfer")}>
                  <ArrowLeftRight size={15} /> Transfer
                </button>
                <button type="button" className="button button-secondary" onClick={() => setDialog("out")}>
                  <ArrowDownCircle size={15} /> Cash out
                </button>
                <button type="button" className="button button-primary" onClick={() => setDialog("in")}>
                  <PlusCircle size={15} /> Cash in
                </button>
              </>
            )}
          </>
        }
      />

      <section className="account-grid">
        {accounts
          .filter((a) => a.isActive)
          .map((a) => (
            <button key={a.id} type="button" className={`account-card${accountId === a.id ? " active" : ""}`} onClick={() => (setAccountId(accountId === a.id ? "" : a.id), setPage(1))}>
              <span>{a.name}</span>
              <strong className={a.balance < 0 ? "text-negative" : undefined}>{formatMoney(a.balance, a.currencyCode)}</strong>
              <small>{humanize(a.type)}</small>
            </button>
          ))}
      </section>

      <Toolbar>
        <DateRangeFilter {...range} onChange={(r) => (setRange(r), setPage(1))} />
      </Toolbar>
      <section className="metric-grid">
        <StatCard label="Money in" value={s ? formatKhr(s.inKhr) : "—"} icon={ArrowUpCircle} />
        <StatCard label="Money out" value={s ? formatKhr(s.outKhr) : "—"} icon={ArrowDownCircle} tone="red" />
        <StatCard label="Net cash flow" value={s ? formatKhr(s.netKhr) : "—"} icon={Scale} tone={s && s.netKhr < 0 ? "red" : "purple"} note="all accounts, in riel" />
      </section>
      <div className="two-col section-gap">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Daily cash flow</h2>
              <p>Bars show money in; the inner bar shows money out</p>
            </div>
          </div>
          {summary.error && <div className="alert alert-error">{errorMessage(summary.error)}</div>}
          {s && <BarChart data={s.daily.map((d) => ({ label: formatDay(d.date), value: d.inKhr, secondary: d.outKhr }))} format={compact} primaryLabel="In" secondaryLabel="Out" height={220} />}
        </section>
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>By type</h2>
              <p>Where money came from and went</p>
            </div>
          </div>
          {s && <RankBars items={s.byType.map((t) => ({ label: `${t.direction === "IN" ? "↑" : "↓"} ${humanize(t.type)}`, value: t.amountKhr }))} format={formatKhr} />}
        </section>
      </div>
      <section className="panel list-panel section-gap">
        <Toolbar>
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Search descriptions" />
          <select className="select-input" value={direction} onChange={(e) => (setDirection(e.target.value), setPage(1))} aria-label="Direction">
            <option value="">In and out</option>
            <option value="IN">Money in</option>
            <option value="OUT">Money out</option>
          </select>
          <select className="select-input" value={type} onChange={(e) => (setType(e.target.value), setPage(1))} aria-label="Type">
            <option value="">All types</option>
            {CASH_TRANSACTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {humanize(t)}
              </option>
            ))}
          </select>
          <select className="select-input" value={accountId} onChange={(e) => (setAccountId(e.target.value), setPage(1))} aria-label="Account">
            <option value="">All accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Toolbar>
        <DataTable columns={columns} rows={list.data?.data} rowKey={(t) => t.id} loading={list.isFetching} error={list.error ? errorMessage(list.error) : null} empty="No transactions in this period." />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
      <CashDialog mode={dialog} accounts={accounts} onClose={() => setDialog(null)} />
    </>
  );
}
