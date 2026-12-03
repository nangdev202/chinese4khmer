import type { Sale } from "@grocery/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Receipt as ReceiptIcon, Wallet } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { PaymentStatusBadge } from "../../components/shared/StatusBadges";
import { StatementView } from "../../components/shared/StatementView";
import { EmptyState, Spinner, StatCard, Tabs } from "../../components/ui/Common";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { FormError, TextAreaField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { useFormState } from "../../hooks/useForm";
import { errorMessage } from "../../lib/api-client";
import { formatDateTime, formatKhr } from "../../lib/format";
import { printElement, Receipt } from "../sales/Receipt";
import { shopApi } from "./shopApi";
import { SHOP_ME_KEY, useShopAuth } from "./ShopProviders";

type Tab = "overview" | "purchases" | "statement" | "profile";

function ProfileForms() {
  const { customer } = useShopAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const profile = useFormState({ name: customer?.name ?? "", email: customer?.email ?? "", address: customer?.address ?? "" });
  const password = useFormState({ currentPassword: "", newPassword: "", confirm: "" });

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const updated = await shopApi.updateProfile({ name: profile.values.name, email: profile.values.email || null, address: profile.values.address || null });
      queryClient.setQueryData(SHOP_ME_KEY, updated);
      toast.success("Details saved");
    } catch (error) {
      profile.applyError(error);
    } finally {
      setSaving(false);
    }
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    if (password.values.newPassword !== password.values.confirm) {
      password.setFormError("The two new passwords don't match");
      return;
    }
    try {
      await shopApi.changePassword({ currentPassword: password.values.currentPassword, newPassword: password.values.newPassword });
      password.reset({ currentPassword: "", newPassword: "", confirm: "" });
      toast.success("Password changed. Other devices were signed out.");
    } catch (error) {
      password.applyError(error);
    }
  }

  return (
    <div className="shop-two-col">
      <form className="panel form-stack" onSubmit={saveProfile}>
        <h2 className="section-title">Your details</h2>
        <FormError message={profile.formError} />
        <TextField label="Phone number" value={customer?.phone ?? ""} disabled hint="To change your number, ask the store" />
        <TextField label="Full name" {...profile.bind("name")} required />
        <TextField label="Email" type="email" optional {...profile.bind("email")} />
        <TextAreaField label="Delivery address" optional rows={2} {...profile.bind("address")} />
        <div className="form-actions"><button type="submit" className="button button-primary" disabled={saving}>Save details</button></div>
      </form>
      <form className="panel form-stack" onSubmit={savePassword}>
        <h2 className="section-title">Password</h2>
        <FormError message={password.formError} />
        <TextField label="Current password" type="password" autoComplete="current-password" {...password.bind("currentPassword")} required />
        <TextField label="New password" type="password" autoComplete="new-password" hint="At least 8 characters" {...password.bind("newPassword")} required />
        <TextField label="Repeat new password" type="password" autoComplete="new-password" {...password.bind("confirm")} required />
        <div className="form-actions"><button type="submit" className="button button-secondary">Change password</button></div>
      </form>
    </div>
  );
}

function ReceiptModal({ saleId, onClose }: { saleId: string | null; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const sale = useQuery({ queryKey: ["shop", "purchase", saleId], queryFn: () => shopApi.purchase(saleId!), enabled: !!saleId });
  return (
    <Modal open={!!saleId} title={sale.data ? `Receipt ${sale.data.saleNo}` : "Receipt"} onClose={onClose} size="sm"
      footer={<><button type="button" className="button button-secondary" onClick={onClose}>Close</button><button type="button" className="button button-primary" disabled={!sale.data} onClick={() => printElement(ref.current)}>Print</button></>}>
      {sale.isPending ? <Spinner /> : sale.data ? <Receipt ref={ref} sale={sale.data} /> : null}
    </Modal>
  );
}

function Purchases() {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const purchases = useQuery({ queryKey: ["shop", "purchases", page], queryFn: () => shopApi.purchases({ page, pageSize: 15 }) });
  const columns: Column<Sale>[] = [
    { key: "no", header: "Receipt", render: (s) => <strong>{s.saleNo}</strong> },
    { key: "date", header: "Date", render: (s) => formatDateTime(s.soldAt) },
    { key: "total", header: "Total", align: "right", render: (s) => formatKhr(s.total) },
    { key: "balance", header: "Still owed", align: "right", render: (s) => (s.balanceKhr > 0 ? formatKhr(s.balanceKhr) : "—") },
    { key: "status", header: "Payment", render: (s) => <PaymentStatusBadge status={s.paymentStatus} /> },
  ];
  return (
    <section className="panel">
      <DataTable columns={columns} rows={purchases.data?.data ?? []} rowKey={(s) => s.id} loading={purchases.isPending} error={purchases.error ? errorMessage(purchases.error) : null} empty="No purchases yet." onRowClick={(s) => setOpen(s.id)} />
      <Pagination meta={purchases.data?.meta} onPage={setPage} />
      <ReceiptModal saleId={open} onClose={() => setOpen(null)} />
    </section>
  );
}

export function ShopAccountPage() {
  const { customer, logout } = useShopAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("overview");
  const openOrders = useQuery({ queryKey: ["shop", "orders", "open", 1], queryFn: () => shopApi.orders({ status: "open", page: 1, pageSize: 10 }) });
  if (!customer) return <Spinner />;

  return (
    <div className="shop-page">
      <div className="shop-page-head">
        <div>
          <h1>Hello, {customer.name.split(" ")[0]}</h1>
          <p className="muted">Customer {customer.code} · {customer.phone}</p>
        </div>
        <button type="button" className="button button-secondary button-sm" onClick={() => void logout().then(() => navigate("/shop"))}><LogOut size={15} /> Sign out</button>
      </div>
      <Tabs
        tabs={[{ value: "overview", label: "Overview" }, { value: "purchases", label: "Receipts" }, { value: "statement", label: "Statement" }, { value: "profile", label: "Profile & password" }]}
        value={tab}
        onChange={setTab}
      />
      {tab === "overview" && (
        <>
          <div className="metric-grid shop-metrics">
            <StatCard label="You owe the store" value={formatKhr(customer.balanceKhr)} icon={Wallet} tone={customer.balanceKhr > 0 ? "amber" : "green"} note={customer.balanceKhr > 0 ? "Pay at the counter or by transfer" : "All paid up"} />
            {customer.creditLimitKhr > 0 && <StatCard label="Available store credit" value={formatKhr(customer.availableCreditKhr)} icon={Wallet} tone="blue" note={`Limit ${formatKhr(customer.creditLimitKhr)}`} />}
            <StatCard label="Orders in progress" value={openOrders.data?.meta.total ?? "—"} icon={ReceiptIcon} tone="purple" />
          </div>
          {customer.priceType === "WHOLESALE" && <div className="alert alert-info">Your account gets wholesale prices.</div>}
          {openOrders.data && openOrders.data.data.length === 0 && <EmptyState icon={ReceiptIcon} title="No orders in progress" description="Orders you place online show up in My orders." />}
        </>
      )}
      {tab === "purchases" && <Purchases />}
      {tab === "statement" && (
        <section className="panel">
          <StatementView queryKey={["shop", "statement"]} load={(range) => shopApi.statement(range)} debitLabel="Bought" creditLabel="Paid" balanceLabel="You owe" />
        </section>
      )}
      {tab === "profile" && <ProfileForms />}
    </div>
  );
}
