import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, LogOut, MonitorSmartphone, Receipt, ShoppingCart } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../app/AuthProvider";
import { Badge, PageHeader, Spinner, StatCard } from "../../components/ui/Common";
import { FormError, TextField } from "../../components/ui/Form";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { authApi, myDayApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDate, formatDateTime, formatKhr, initials } from "../../lib/format";
import { ChangePasswordModal } from "../auth/ChangePasswordModal";
import { SessionsModal } from "../auth/SessionsModal";

/** Every staff member's own page: contact details, password, signed-in devices and their numbers. */
export function ProfilePage() {
  const { logout } = useAuth();
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: ["auth", "profile"], queryFn: authApi.profile });
  const myDay = useQuery({ queryKey: ["dashboard", "me"], queryFn: myDayApi.get });
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const form = useFormState({ fullName: "", email: "", phone: "" });
  const save = useAppMutation(authApi.updateProfile, { invalidate: [["auth"]], success: "Profile saved" });

  useEffect(() => {
    if (profile.data) form.reset({ fullName: profile.data.fullName, email: profile.data.email ?? "", phone: profile.data.phone ?? "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.data]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await save.mutateAsync({ fullName: form.values.fullName, email: form.values.email || null, phone: form.values.phone || null });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    } catch (error) {
      form.applyError(error);
    }
  }

  if (profile.isPending) return <Spinner />;
  if (profile.error) return <div className="alert alert-error">{errorMessage(profile.error)}</div>;
  const p = profile.data;

  return (
    <>
      <PageHeader eyebrow="ACCOUNT" title="My profile" description="Your details, password and the devices you're signed in on" />
      <div className="two-col">
        <form className="panel form-stack" onSubmit={submit}>
          <div className="panel-header">
            <div className="greeting">
              <div className="profile-avatar">{initials(p.fullName)}</div>
            </div>
            <div className="spacer" />
            <div className="cell-stack" style={{ textAlign: "right" }}>
              <strong>@{p.username}</strong>
              <small className="muted">Member since {formatDate(p.createdAt)}</small>
            </div>
          </div>
          <FormError message={form.formError} />
          <TextField label="Full name" required maxLength={150} {...form.bind("fullName")} />
          <div className="form-grid">
            <TextField label="Email" optional type="email" hint="You can sign in with it too" {...form.bind("email")} />
            <TextField label="Phone" optional maxLength={30} {...form.bind("phone")} />
          </div>
          <div>
            <span className="muted">Roles: </span>
            {p.roles.map((r) => <Badge key={r} tone="blue">{r}</Badge>)}
            <small className="muted"> · ask an admin to change your username or roles</small>
          </div>
          <div className="form-actions">
            <button type="submit" className="button button-primary" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save profile"}</button>
          </div>
        </form>
        <div className="form-stack">
          <section className="panel form-stack">
            <div className="panel-header"><div><h2>Security</h2><p>{p.lastLoginAt ? `Last sign-in ${formatDateTime(p.lastLoginAt)}` : "First sign-in"}</p></div></div>
            <button type="button" className="button button-secondary button-block" onClick={() => setPasswordOpen(true)}><KeyRound size={15} /> Change password</button>
            <button type="button" className="button button-secondary button-block" onClick={() => setSessionsOpen(true)}><MonitorSmartphone size={15} /> Signed-in devices</button>
            <button type="button" className="button button-secondary button-block" onClick={() => void logout()}><LogOut size={15} /> Sign out</button>
          </section>
          {myDay.data && (
            <section className="metric-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <StatCard label="My sales today" value={formatKhr(myDay.data.today.netKhr)} icon={ShoppingCart} note={`${myDay.data.today.saleCount} sales`} />
              <StatCard label="This month" value={formatKhr(myDay.data.month.netKhr)} icon={Receipt} tone="purple" note={`${myDay.data.month.saleCount} sales`} />
            </section>
          )}
        </div>
      </div>
      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <SessionsModal open={sessionsOpen} onClose={() => setSessionsOpen(false)} />
    </>
  );
}
