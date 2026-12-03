import type { FinanceTransaction } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowDownCircle, ArrowUpCircle, Download, Scale } from "lucide-react";
import { useState } from "react";
import { BarChart } from "../../components/ui/Charts";
import { Badge, DateRangeFilter, PageHeader, SearchInput, StatCard, Toolbar } from "../../components/ui/Common";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { financeApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { daysAgo, formatDateTime, formatDay, formatMoney, isoDay } from "../../lib/format";

const sourceLabels: Record<string, string> = { Sale: "Sale", SaleRefund: "Refund", Purchase: "Purchase", Expense: "Expense" };

export function FinancePage() {
  const [range, setRange] = useState({ from: daysAgo(29), to: isoDay() });
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search);

  const summary = useQuery({ queryKey: ["finance", "summary", range], queryFn: () => financeApi.summary(range) });
  const params = { ...range, type, search: debouncedSearch, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["finance", "transactions", params], queryFn: () => financeApi.transactions(params), placeholderData: keepPreviousData });
  const s = summary.data;

  const columns: Column<FinanceTransaction>[] = [
    { key: "date", header: "DATE", render: (t) => formatDateTime(t.occurredAt) },
    { key: "description", header: "DESCRIPTION", render: (t) => <strong>{t.description}</strong> },
    { key: "source", header: "SOURCE", render: (t) => <Badge dot={false}>{sourceLabels[t.sourceType ?? ""] ?? "Manual"}</Badge>, hideOnMobile: true },
    {
      key: "amount",
      header: "AMOUNT",
      align: "right",
      render: (t) => (
        <strong className={t.type === "INCOME" ? "text-positive" : "text-negative"}>
          {t.type === "INCOME" ? "+" : "−"}
          {formatMoney(t.amount)}
        </strong>
      ),
    },
  ];

  const compact = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(0));

  return (
    <>
      <PageHeader
        eyebrow="MONEY"
        title="Finance"
        description="Cash in from sales; cash out for purchases, refunds, and expenses"
        actions={
          <button
            type="button"
            className="button button-secondary"
            disabled={!s}
            onClick={() => s && downloadCsv(`cash-flow-${range.from}-to-${range.to}.csv`, ["Date", "Income", "Expense", "Net"], s.byDay.map((d) => [d.date, d.income, d.expense, Math.round((d.income - d.expense) * 100) / 100]))}
          >
            <Download size={15} /> Export daily
          </button>
        }
      />
      <Toolbar>
        <DateRangeFilter {...range} onChange={(r) => (setRange(r), setPage(1))} />
      </Toolbar>
      <section className="metric-grid">
        <StatCard label="Money in" value={s ? formatMoney(s.income) : "—"} icon={ArrowUpCircle} />
        <StatCard label="Money out" value={s ? formatMoney(s.expense) : "—"} icon={ArrowDownCircle} tone="red" />
        <StatCard label="Net cash flow" value={s ? formatMoney(s.net) : "—"} icon={Scale} tone={s && s.net < 0 ? "red" : "purple"} note={s && s.income > 0 ? `${((s.net / s.income) * 100).toFixed(1)}% of income` : undefined} />
      </section>
      <section className="panel section-gap">
        <div className="panel-header">
          <div>
            <h2>Daily cash flow</h2>
            <p>Bars show money in; the inner bar shows money out</p>
          </div>
        </div>
        {summary.error && <div className="alert alert-error">{errorMessage(summary.error)}</div>}
        {s && <BarChart data={s.byDay.map((d) => ({ label: formatDay(d.date), value: d.income, secondary: d.expense }))} format={compact} primaryLabel="In" secondaryLabel="Out" height={220} />}
      </section>
      <section className="panel list-panel section-gap">
        <Toolbar>
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Search transactions" />
          <select className="select-input" value={type} onChange={(e) => (setType(e.target.value), setPage(1))} aria-label="Type">
            <option value="">Money in and out</option>
            <option value="INCOME">Money in</option>
            <option value="EXPENSE">Money out</option>
          </select>
        </Toolbar>
        <DataTable columns={columns} rows={list.data?.data} rowKey={(t) => t.id} loading={list.isFetching} error={list.error ? errorMessage(list.error) : null} empty="No transactions in this period." />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
    </>
  );
}
