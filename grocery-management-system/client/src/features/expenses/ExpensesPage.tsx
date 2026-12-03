import { EXPENSE_CATEGORIES, PERMISSIONS, type Expense, type ExpenseInput } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../app/AuthProvider";
import { Badge, DateRangeFilter, PageHeader, SearchInput, Toolbar } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { FormError, SelectField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { expensesApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { currencySymbol, daysAgo, formatDate, formatMoney, isoDay } from "../../lib/format";

function ExpenseFormModal({ open, expense, onClose }: { open: boolean; expense: Expense | null; onClose: () => void }) {
  const blank = { description: "", category: "Supplies", amount: "", spentAt: isoDay() };
  const form = useFormState(blank);
  useEffect(() => {
    if (open) form.reset(expense ? { description: expense.description, category: expense.category, amount: String(expense.amount), spentAt: isoDay(new Date(expense.spentAt)) } : blank);
  }, [open, expense]);

  const save = useAppMutation((input: ExpenseInput) => (expense ? expensesApi.update(expense.id, input) : expensesApi.create(input)), {
    invalidate: [["expenses"], ["finance"], ["dashboard"]],
    success: expense ? "Expense updated" : "Expense recorded",
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await save.mutateAsync({ ...form.values, amount: Number(form.values.amount) });
      onClose();
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={expense ? "Edit expense" : "Record expense"} size="sm">
      <form className="form-stack" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <TextField label="Description" required maxLength={200} autoFocus placeholder="e.g. Electricity bill — November" {...form.bind("description")} />
        <SelectField label="Category" required {...form.bind("category")}>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </SelectField>
        <div className="form-row-2">
          <TextField label={`Amount (${currencySymbol()})`} type="number" inputMode="decimal" min="0.01" step="0.01" required {...form.bind("amount")} />
          <TextField label="Date" type="date" required max={isoDay()} {...form.bind("spentAt")} />
        </div>
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ExpensesPage() {
  const { can } = useAuth();
  const confirm = useConfirm();
  const canWrite = can(PERMISSIONS.EXPENSES_WRITE);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [range, setRange] = useState({ from: daysAgo(29), to: isoDay() });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search);

  const params = { search: debouncedSearch, category, ...range, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["expenses", params], queryFn: () => expensesApi.list(params), placeholderData: keepPreviousData });
  const remove = useAppMutation((id: string) => expensesApi.remove(id), { invalidate: [["expenses"], ["finance"], ["dashboard"]], success: "Expense deleted", toastErrors: true });

  const open = (expense: Expense | null) => {
    setEditing(expense);
    setFormOpen(true);
  };

  const columns: Column<Expense>[] = [
    { key: "date", header: "DATE", render: (e) => formatDate(e.spentAt) },
    { key: "description", header: "DESCRIPTION", render: (e) => <strong>{e.description}</strong> },
    { key: "category", header: "CATEGORY", render: (e) => <Badge dot={false}>{e.category}</Badge>, hideOnMobile: true },
    { key: "by", header: "RECORDED BY", render: (e) => e.user?.name ?? "—", hideOnMobile: true },
    { key: "amount", header: "AMOUNT", align: "right", render: (e) => <strong>{formatMoney(e.amount)}</strong> },
    ...(canWrite
      ? [
          {
            key: "actions",
            header: "",
            align: "right" as const,
            render: (e: Expense) => (
              <div className="row-actions">
                <button type="button" className="icon-button" aria-label="Edit" onClick={(ev) => (ev.stopPropagation(), open(e))}>
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="icon-button danger"
                  aria-label="Delete"
                  onClick={async (ev) => {
                    ev.stopPropagation();
                    if (await confirm({ title: "Delete expense?", message: `"${e.description}" (${formatMoney(e.amount)}) will be removed from your records.`, confirmLabel: "Delete", danger: true }))
                      remove.mutate(e.id);
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const exportCsv = () =>
    downloadCsv(
      `expenses-${range.from}-to-${range.to}.csv`,
      ["Date", "Description", "Category", "Amount", "Recorded by"],
      (list.data?.data ?? []).map((e) => [isoDay(new Date(e.spentAt)), e.description, e.category, e.amount, e.user?.name ?? ""]),
    );

  return (
    <>
      <PageHeader
        eyebrow="MONEY OUT"
        title="Expenses"
        description={list.data ? `${formatMoney(list.data.meta.totalAmount)} across ${list.data.meta.total} expenses` : "Rent, utilities, wages, and other costs"}
        actions={
          <>
            <button type="button" className="button button-secondary" onClick={exportCsv} disabled={!list.data?.data.length}>
              <Download size={15} /> Export
            </button>
            {canWrite && (
              <button type="button" className="button button-primary" onClick={() => open(null)}>
                <Plus size={16} /> Record expense
              </button>
            )}
          </>
        }
      />
      <section className="panel list-panel">
        <Toolbar>
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Search descriptions" />
          <select className="select-input" value={category} onChange={(e) => (setCategory(e.target.value), setPage(1))} aria-label="Category">
            <option value="">All categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <DateRangeFilter {...range} onChange={(r) => (setRange(r), setPage(1))} />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={list.data?.data}
          rowKey={(e) => e.id}
          loading={list.isFetching}
          error={list.error ? errorMessage(list.error) : null}
          onRetry={() => void list.refetch()}
          onRowClick={canWrite ? open : undefined}
          empty="No expenses in this period."
        />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
      <ExpenseFormModal open={formOpen} expense={editing} onClose={() => setFormOpen(false)} />
    </>
  );
}
