import type { Customer } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { Globe } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge, Spinner } from "../../components/ui/Common";
import { FormError, TextField } from "../../components/ui/Form";
import { useAppMutation } from "../../hooks/useForm";
import { customersApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDateTime } from "../../lib/format";

/** Staff switch on a customer's online shop sign-in, reset their password, or turn it off. */
export function OnlineAccessPanel({ customer }: { customer: Customer }) {
  const key = ["customers", customer.id, "online-access"];
  const access = useQuery({ queryKey: key, queryFn: () => customersApi.onlineAccess(customer.id) });
  const [phone, setPhone] = useState(customer.phone ?? "");
  const [password, setPassword] = useState("");
  const save = useAppMutation((input: { phone?: string; password?: string; isActive?: boolean }) => customersApi.setOnlineAccess(customer.id, input), { invalidate: [key], success: "Online access updated" });

  if (access.isPending) return <Spinner />;
  if (access.error) return <div className="alert alert-error">{errorMessage(access.error)}</div>;
  const a = access.data;

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate(a.enabled ? { password, ...(phone && phone !== a.loginPhone ? { phone } : {}) } : { phone, password }, { onSuccess: () => setPassword("") });
  }

  return (
    <div className="form-stack">
      <div className={`alert ${a.enabled && a.isActive ? "alert-success" : "alert-info"}`}>
        <span className="inline-icon">
          <Globe size={15} />
          {!a.enabled ? "This customer can't sign in to the online shop yet." : a.isActive ? <>Signs in to the online shop with <strong>{a.loginPhone}</strong>.</> : "Online access is switched off."}
        </span>
        {a.enabled && (
          <button type="button" disabled={save.isPending} onClick={() => save.mutate({ isActive: !a.isActive })}>{a.isActive ? "Switch off" : "Switch on"}</button>
        )}
      </div>
      {a.enabled && (
        <div className="detail-grid">
          <div><span>Status</span><strong>{a.isActive ? <Badge tone="green">Active</Badge> : <Badge>Off</Badge>}</strong></div>
          <div><span>Online orders</span><strong>{a.orderCount}</strong></div>
          <div><span>Last sign-in</span><strong>{a.lastLoginAt ? formatDateTime(a.lastLoginAt) : "Never"}</strong></div>
          <div><span>Created</span><strong>{a.createdAt ? formatDateTime(a.createdAt) : "—"}</strong></div>
        </div>
      )}
      <form className="form-grid" onSubmit={submit}>
        <FormError message={save.error ? errorMessage(save.error) : null} />
        <TextField label="Sign-in phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required={!a.enabled} hint="Digits only are kept; +855 becomes 0" />
        <TextField label={a.enabled ? "New password" : "Password"} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} hint="At least 8 characters. Tell the customer in person; they can change it in the shop." />
        <div className="form-actions span-2">
          <button type="submit" className="button button-primary" disabled={save.isPending}>{a.enabled ? "Reset password" : "Give online access"}</button>
        </div>
      </form>
    </div>
  );
}
