import { useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, Plus, ReceiptText, Save } from 'lucide-react'
import { adminApi } from '../../api'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { PanelState } from '../../components/panel/PanelState'
import { RefreshButton } from '../../components/panel/RefreshButton'
import { useAction, useAsync } from '../../hooks/useAsync'
import type { ExpenseInput, SupplierInput } from '../../types/admin'
import { formatAmount, formatDate } from '../../utils/format'

export function AdminSuppliersExpensesPage() {
  const [tab, setTab] = useState<'suppliers' | 'expenses'>('suppliers')
  const suppliers = useAsync(() => adminApi.suppliers(), 'suppliers')
  const expenses = useAsync(() => adminApi.expenses(), 'expenses')
  const categories = useAsync(() => adminApi.expenseCategories(), 'expense-categories')
  const [supplierOpen, setSupplierOpen] = useState(false)
  const [expenseOpen, setExpenseOpen] = useState(false)
  const refreshSuppliers = () => suppliers.reload()
  const refreshExpenses = () => { void expenses.reload(); void categories.reload() }

  return (
    <>
      <PanelHeader
        actions={
          <RefreshButton loading={tab === 'suppliers' ? suppliers.loading : expenses.loading} onRefresh={tab === 'suppliers' ? refreshSuppliers : refreshExpenses} />
        }
        description="Manage supplier records and operating expenses."
        title="Suppliers & expenses"
      />
      <div className="panel-tabs" role="tablist">
        <button aria-selected={tab === 'suppliers'} onClick={() => setTab('suppliers')} role="tab" type="button">Suppliers</button>
        <button aria-selected={tab === 'expenses'} onClick={() => setTab('expenses')} role="tab" type="button">Expenses</button>
      </div>

      {tab === 'suppliers' && (
        <PanelState error={suppliers.error} hasData={Boolean(suppliers.data)} loading={suppliers.loading} onRetry={suppliers.reload}>
          {suppliers.data && (
            <section className="panel-card panel-card-flush">
              <div className="panel-card-header">
                <h2><Building2 size={16} /> Supplier directory</h2>
                <button className="panel-button panel-button-primary" onClick={() => setSupplierOpen(!supplierOpen)} type="button"><Plus size={14} /> Add supplier</button>
              </div>
              {supplierOpen && <SupplierForm onSaved={() => { setSupplierOpen(false); void suppliers.reload() }} />}
              {suppliers.data.items.length ? (
                <div className="panel-table-wrap"><table className="panel-table"><thead><tr><th>Name</th><th>Contact</th><th>Status</th><th>Purchases</th><th>Outstanding</th></tr></thead><tbody>
                  {suppliers.data.items.map((supplier) => (
                    <tr key={supplier.id}><td><b>{supplier.name}</b><small>{supplier.address || 'No address'}</small></td><td>{supplier.phone || supplier.email || '—'}</td><td>{supplier.status}</td><td className="num">{supplier.purchaseCount}</td><td className="num">{formatAmount(Number(supplier.outstanding), 'USD')}</td></tr>
                  ))}
                </tbody></table></div>
              ) : <p className="panel-empty">No suppliers yet.</p>}
            </section>
          )}
        </PanelState>
      )}

      {tab === 'expenses' && (
        <PanelState error={expenses.error || categories.error} hasData={Boolean(expenses.data && categories.data)} loading={expenses.loading || categories.loading} onRetry={refreshExpenses}>
          {expenses.data && categories.data && (
            <section className="panel-card panel-card-flush">
              <div className="panel-card-header">
                <h2><ReceiptText size={16} /> Expense ledger</h2>
                <button className="panel-button panel-button-primary" onClick={() => setExpenseOpen(!expenseOpen)} type="button"><Plus size={14} /> Add expense</button>
              </div>
              {expenseOpen && <ExpenseForm categories={categories.data.items} onSaved={() => { setExpenseOpen(false); void expenses.reload() }} />}
              {expenses.data.items.length ? (
                <div className="panel-table-wrap"><table className="panel-table"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Payment</th><th>Amount</th></tr></thead><tbody>
                  {expenses.data.items.map((expense) => (
                    <tr key={expense.id}><td>{formatDate(expense.expenseDate)}</td><td>{expense.categoryName}</td><td><b>{expense.description}</b><small>{expense.reference || 'No reference'}</small></td><td>{expense.paymentMethod}</td><td className="num">{formatAmount(expense.amount, expense.currency)}</td></tr>
                  ))}
                </tbody></table></div>
              ) : <p className="panel-empty">No expenses yet.</p>}
            </section>
          )}
        </PanelState>
      )}
    </>
  )
}

function SupplierForm({ onSaved }: { onSaved: () => void }) {
  const [form, setForm] = useState<SupplierInput>({ name: '', status: 'active' })
  const { pending, error, run } = useAction()
  async function save(event: FormEvent) {
    event.preventDefault()
    const saved = await run(() => adminApi.createSupplier(form))
    if (saved) onSaved()
  }
  return (
    <form className="panel-form panel-form-grid" onSubmit={(event) => void save(event)}>
      <label className="panel-field"><span>Supplier name</span><input className="panel-input" maxLength={255} required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="panel-field"><span>Contact name</span><input className="panel-input" value={form.contactName || ''} onChange={(event) => setForm({ ...form, contactName: event.target.value })} /></label>
      <label className="panel-field"><span>Phone</span><input className="panel-input" value={form.phone || ''} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
      <label className="panel-field"><span>Email</span><input className="panel-input" type="email" value={form.email || ''} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
      <label className="panel-field panel-span-2"><span>Address</span><input className="panel-input" value={form.address || ''} onChange={(event) => setForm({ ...form, address: event.target.value })} /></label>
      {error && <p className="form-error panel-span-2">{error}</p>}
      <button className="panel-button panel-button-primary" disabled={pending || !form.name.trim()} type="submit"><Save size={14} /> Save supplier</button>
    </form>
  )
}

function ExpenseForm({ categories, onSaved }: { categories: { id: number; name: string }[]; onSaved: () => void }) {
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const [form, setForm] = useState<ExpenseInput>({
    categoryId: categories[0]?.id || 0,
    amount: 0,
    currency: 'USD',
    exchangeRate: 1,
    description: '',
    expenseDate: today,
    paymentMethod: 'cash',
  })
  const { pending, error, run } = useAction()
  async function save(event: FormEvent) {
    event.preventDefault()
    const saved = await run(() => adminApi.createExpense(form))
    if (saved) onSaved()
  }
  return (
    <form className="panel-form panel-form-grid" onSubmit={(event) => void save(event)}>
      <label className="panel-field"><span>Date</span><input className="panel-input" type="date" required value={form.expenseDate} onChange={(event) => setForm({ ...form, expenseDate: event.target.value })} /></label>
      <label className="panel-field"><span>Category</span><select className="panel-input" value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: Number(event.target.value) })}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label className="panel-field"><span>Amount</span><input className="panel-input" min={0.01} step={0.01} type="number" required value={form.amount || ''} onChange={(event) => setForm({ ...form, amount: Number(event.target.value) })} /></label>
      <label className="panel-field"><span>Currency</span><select className="panel-input" value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value as 'USD' | 'KHR' })}><option value="USD">USD</option><option value="KHR">KHR</option></select></label>
      <label className="panel-field panel-span-2"><span>Description</span><input className="panel-input" maxLength={1000} required value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
      {error && <p className="form-error panel-span-2">{error}</p>}
      <button className="panel-button panel-button-primary" disabled={pending || form.amount <= 0 || !form.description.trim()} type="submit"><Save size={14} /> Save expense</button>
    </form>
  )
}
