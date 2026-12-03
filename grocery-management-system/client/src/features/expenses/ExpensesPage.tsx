import { PERMISSIONS, type CurrencyCode, type Expense, type ExpenseCategory } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Ban, Download, Pencil, Plus, Tags } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../app/AuthProvider";
import { useStoreSettings } from "../../app/SettingsProvider";
import { ActiveBadge } from "../../components/shared/StatusBadges";
import { Badge, DateRangeFilter, PageHeader, SearchInput, Toolbar } from "../../components/ui/Common";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { FormError, SelectField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { expensesApi, settingsApi } from "../../lib/api";
import { errorMessage, fetchAllPages } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { daysAgo, formatDate, formatKhr, formatMoney, formatUsd, isoDay } from "../../lib/format";

const INVALIDATE = [["expenses"], ["finance"], ["dashboard"], ["settings", "cash-accounts"]];

function ExpenseFormModal({ open, expense, categories, onClose }: { open: boolean; expense: Expense | null; categories: ExpenseCategory[]; onClose: () => void }) {
  const { usdRate } = useStoreSettings();
  const blank = { description: "", expenseCategoryId: "", paymentMethodId: "", currencyCode: "KHR" as CurrencyCode, amount: "", expenseDate: isoDay() };
  const form = useFormState(blank);
  const methods = useQuery({ queryKey: ["settings", "payment-methods"], queryFn: settingsApi.paymentMethods, enabled: open });
  const activeMethods = (methods.data ?? []).filter((m) => m.isActive);
  const activeCategories = categories.filter((c) => c.isActive || c.id === expense?.category.id);

  useEffect(() => {
    if (!open) return;
    form.reset(
      expense
        ? { description: expense.description, expenseCategoryId: expense.category.id, paymentMethodId: expense.paymentMethod.id, currencyCode: expense.currencyCode, amount: String(expense.amount), expenseDate: expense.expenseDate.slice(0, 10) }
        : { ...blank, expenseCategoryId: activeCategories[0]?.id ?? "", paymentMethodId: activeMethods[0]?.id ?? "" },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, expense]);

  useEffect(() => {
    if (open && !expense && !form.values.paymentMethodId && activeMethods[0]) form.set("paymentMethodId", activeMethods[0].id);
    if (open && !expense && !form.values.expenseCategoryId && activeCategories[0]) form.set("expenseCategoryId", activeCategories[0].id);
  }, [open, expense, activeMethods, activeCategories, form]);

  const save = useAppMutation(
    () => {
      const v = form.values;
      return expense
        ? expensesApi.update(expense.id, { description: v.description, expenseCategoryId: v.expenseCategoryId })
        : expensesApi.create({ description: v.description, expenseCategoryId: v.expenseCategoryId, paymentMethodId: v.paymentMethodId, currencyCode: v.currencyCode, amount: Number(v.amount), expenseDate: v.expenseDate });
    },
    { invalidate: INVALIDATE, success: expense ? "Expense updated" : "Expense recorded" },
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await save.mutateAsync(undefined);
      onClose();
    } catch (error) {
      form.applyError(error);
    }
  }

  const amountKhr = (Number(form.values.amount) || 0) * (form.values.currencyCode === "USD" ? usdRate : 1);
  return (
    <Modal open={open} onClose={onClose} title={expense ? "Edit expense" : "Record expense"} description={expense ? "Only the description and category can change. To fix the amount, void it and record it again." : "Paid money out of a cash account (drawer, bank or KHQR)."} size="sm">
      <form className="form-stack" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <TextField label="Description" required maxLength={255} autoFocus placeholder="e.g. Electricity bill — November" {...form.bind("description")} />
        <SelectField label="Category" required {...form.bind("expenseCategoryId")}>
          {activeCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        {!expense && (
          <>
            <div className="form-row-2">
              <SelectField label="Paid with" required {...form.bind("paymentMethodId")}>
                {activeMethods.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Currency" {...form.bind("currencyCode")}>
                <option value="KHR">Riel (៛)</option>
                <option value="USD">US dollar ($)</option>
              </SelectField>
            </div>
            <div className="form-row-2">
              <TextField
                label="Amount"
                type="number"
                inputMode="decimal"
                min={0}
                step={form.values.currencyCode === "USD" ? "0.01" : "100"}
                required
                {...form.bind("amount")}
                hint={form.values.currencyCode === "USD" ? `= ${formatKhr(amountKhr)}` : amountKhr ? `≈ ${formatUsd(amountKhr / usdRate)}` : undefined}
              />
              <TextField label="Date" type="date" required max={isoDay()} {...form.bind("expenseDate")} />
            </div>
          </>
        )}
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

function CategoriesModal({ open, categories, onClose }: { open: boolean; categories: ExpenseCategory[]; onClose: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const create = useAppMutation(() => expensesApi.createCategory({ name }), { invalidate: [["expenses", "categories"]], success: "Category added" });
  const toggle = useAppMutation((c: ExpenseCategory) => expensesApi.updateCategory(c.id, { isActive: !c.isActive }), { invalidate: [["expenses", "categories"]], toastErrors: true });
  return (
    <Modal open={open} onClose={onClose} title="Expense categories" size="sm">
      <form
        className="inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          create.mutateAsync(undefined).then(() => setName(""), (err: unknown) => setError(errorMessage(err)));
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category, e.g. Transport" required maxLength={100} aria-label="Category name" />
        <button type="submit" className="button button-primary" disabled={create.isPending}>
          Add
        </button>
      </form>
      <FormError message={error} />
      <ul className="plain-list">
        {categories.map((c) => (
          <li key={c.id}>
            <span>
              {c.name} <ActiveBadge active={c.isActive} />
            </span>
            <button type="button" className="text-button" onClick={() => toggle.mutate(c)}>
              {c.isActive ? "Deactivate" : "Activate"}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

export function ExpensesPage() {
  const { can } = useAuth();
  const canManage = can(PERMISSIONS.EXPENSES_MANAGE);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("POSTED");
  const [range, setRange] = useState({ from: daysAgo(29), to: isoDay() });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [voiding, setVoiding] = useState<Expense | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const params = { search: debouncedSearch, categoryId, status, ...range, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["expenses", params], queryFn: () => expensesApi.list(params), placeholderData: keepPreviousData });
  const categories = useQuery({ queryKey: ["expenses", "categories"], queryFn: expensesApi.categories });
  const voidExpense = useAppMutation(() => expensesApi.void(voiding!.id, voidReason), { invalidate: INVALIDATE, success: "Expense voided; the money was put back" });

  const openForm = (expense: Expense | null) => {
    setEditing(expense);
    setFormOpen(true);
  };

  const columns: Column<Expense>[] = [
    { key: "date", header: "DATE", render: (e) => formatDate(e.expenseDate) },
    {
      key: "description",
      header: "DESCRIPTION",
      render: (e) => (
        <div className="cell-stack">
          <strong className={e.status === "VOIDED" ? "strike" : undefined}>{e.description}</strong>
          <small>
            {e.expenseNo} · {e.paymentMethod.name} ({e.cashAccount.name})
            {e.voidReason ? ` · voided: ${e.voidReason}` : ""}
          </small>
        </div>
      ),
    },
    { key: "category", header: "CATEGORY", render: (e) => <Badge dot={false}>{e.category.name}</Badge>, hideOnMobile: true },
    { key: "by", header: "BY", render: (e) => e.createdBy, hideOnMobile: true },
    {
      key: "amount",
      header: "AMOUNT",
      align: "right",
      render: (e) => (
        <div className="cell-stack align-right">
          <strong>{formatMoney(e.amount, e.currencyCode)}</strong>
          {e.currencyCode !== "KHR" && <small>{formatKhr(e.amountKhr)}</small>}
        </div>
      ),
    },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "",
            align: "right" as const,
            render: (e: Expense) =>
              e.status === "POSTED" && (
                <div className="row-actions">
                  <button type="button" className="icon-button" aria-label="Edit" onClick={(ev) => (ev.stopPropagation(), openForm(e))}>
                    <Pencil size={15} />
                  </button>
                  <button type="button" className="icon-button danger" aria-label="Void" onClick={(ev) => (ev.stopPropagation(), setVoidReason(""), setVoidError(null), setVoiding(e))}>
                    <Ban size={15} />
                  </button>
                </div>
              ),
          },
        ]
      : []),
  ];

  const exportCsv = async () =>
    downloadCsv(
      `expenses-${range.from}-to-${range.to}.csv`,
      ["Number", "Date", "Description", "Category", "Method", "Account", "Amount", "Currency", "Amount KHR", "Status"],
      (await fetchAllPages(expensesApi.list, params)).map((e) => [e.expenseNo, e.expenseDate, e.description, e.category.name, e.paymentMethod.name, e.cashAccount.name, e.amount, e.currencyCode, e.amountKhr, e.status]),
    );

  return (
    <>
      <PageHeader
        eyebrow="MONEY"
        title="Expenses"
        description={list.data ? `${formatKhr(list.data.meta.totalKhr)} spent in this period` : "Rent, utilities, wages and other running costs"}
        actions={
          <>
            <button type="button" className="button button-secondary" onClick={() => void exportCsv()} disabled={!list.data?.data.length}>
              <Download size={15} /> Export
            </button>
            {canManage && (
              <>
                <button type="button" className="button button-secondary" onClick={() => setCategoriesOpen(true)}>
                  <Tags size={15} /> Categories
                </button>
                <button type="button" className="button button-primary" onClick={() => openForm(null)}>
                  <Plus size={16} /> Record expense
                </button>
              </>
            )}
          </>
        }
      />
      <section className="panel list-panel">
        <Toolbar>
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Description or number" />
          <select className="select-input" value={categoryId} onChange={(e) => (setCategoryId(e.target.value), setPage(1))} aria-label="Category">
            <option value="">All categories</option>
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select className="select-input" value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} aria-label="Status">
            <option value="POSTED">Posted</option>
            <option value="VOIDED">Voided</option>
            <option value="all">All</option>
          </select>
          <DateRangeFilter {...range} onChange={(r) => (setRange(r), setPage(1))} />
        </Toolbar>
        <DataTable columns={columns} rows={list.data?.data} rowKey={(e) => e.id} loading={list.isFetching} error={list.error ? errorMessage(list.error) : null} onRetry={() => void list.refetch()} empty="No expenses in this period." />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
      <ExpenseFormModal open={formOpen} expense={editing} categories={categories.data ?? []} onClose={() => setFormOpen(false)} />
      <CategoriesModal open={categoriesOpen} categories={categories.data ?? []} onClose={() => setCategoriesOpen(false)} />
      <Modal open={!!voiding} onClose={() => setVoiding(null)} title="Void expense" description={voiding ? `${voiding.description} · ${formatMoney(voiding.amount, voiding.currencyCode)}` : undefined} size="sm">
        <form
          className="form-stack"
          onSubmit={(event) => {
            event.preventDefault();
            voidExpense.mutateAsync(undefined).then(() => setVoiding(null), (err: unknown) => setVoidError(errorMessage(err)));
          }}
        >
          <p>The money goes back into {voiding?.cashAccount.name}. The expense stays on record as voided.</p>
          <FormError message={voidError} />
          <TextField label="Reason" required minLength={3} maxLength={255} value={voidReason} onChange={(e) => setVoidReason(e.target.value)} autoFocus />
          <div className="form-actions">
            <button type="button" className="button button-secondary" onClick={() => setVoiding(null)}>
              Cancel
            </button>
            <button type="submit" className="button button-danger" disabled={voidExpense.isPending}>
              Void expense
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
