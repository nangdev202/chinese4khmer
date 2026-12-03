import { useQuery } from "@tanstack/react-query";
import { Database, Globe, MonitorSmartphone, ShoppingBag, Users, Wallet } from "lucide-react";
import { Badge, Spinner, StatCard } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { useAppMutation } from "../../hooks/useForm";
import { adminApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDateTime, formatKhr, formatTime } from "../../lib/format";
import { describeAgent } from "../auth/SessionsModal";

/** Who is working right now and the state of the store's moving parts. */
export function AdminOverview() {
  const confirm = useConfirm();
  const overview = useQuery({ queryKey: ["admin", "overview"], queryFn: adminApi.overview, refetchInterval: 30_000 });
  const signOut = useAppMutation((id: string) => adminApi.revokeSession(id), { invalidate: [["admin", "overview"]], success: "Signed out", toastErrors: true });

  if (overview.isPending) return <Spinner />;
  if (overview.error) return <div className="alert alert-error">{errorMessage(overview.error)}</div>;
  const o = overview.data;

  return (
    <div className="form-stack">
      <section className="metric-grid metric-grid-4">
        <StatCard label="Staff online now" value={o.staffOnline.length} icon={Users} note={`${o.openSessions} open sessions · ${o.users.active}/${o.users.total} users active`} />
        <StatCard label="Open till shifts" value={o.openShifts} icon={Wallet} tone="blue" note={`${o.tills.active}/${o.tills.total} tills active`} />
        <StatCard label="Online orders open" value={o.onlineOrders.open} icon={ShoppingBag} tone="amber" note={`${o.onlineOrders.today} today · ${formatKhr(o.onlineOrders.todayKhr)}`} />
        <StatCard label="Shoppers online" value={o.customers.shoppersOnline} icon={Globe} tone="purple" note={`${o.customers.onlineAccounts} of ${o.customers.total} customers have online access`} />
      </section>
      <div className="two-col">
        <section className="panel">
          <div className="panel-header">
            <div><h2>Who's online</h2><p>Staff active in the last 15 minutes</p></div>
          </div>
          {o.staffOnline.length === 0 ? (
            <p className="muted">Nobody else is active right now.</p>
          ) : (
            <ul className="online-list">
              {o.staffOnline.map((s) => (
                <li key={s.sessionId}>
                  <span className="online-dot" aria-hidden="true" />
                  <div>
                    <strong>{s.user.name}</strong> <span className="muted">@{s.user.username}</span> {s.current && <Badge tone="green">You</Badge>} {s.openShift && <Badge tone="blue">Shift {s.openShift}</Badge>}
                    <small>{s.user.roles.join(", ")} · {describeAgent(s.userAgent)} · {s.ipAddress ?? "unknown address"} · active {s.lastUsedAt ? formatTime(s.lastUsedAt) : "—"} · signed in {formatDateTime(s.signedInAt)}</small>
                  </div>
                  {!s.current && (
                    <button type="button" className="button button-secondary button-sm" disabled={signOut.isPending}
                      onClick={async () => { if (await confirm({ title: `Sign out ${s.user.name}?`, message: "That device goes back to the sign-in screen. Anything unsaved there is lost; offline till sales stay queued.", confirmLabel: "Sign out", danger: true })) signOut.mutate(s.sessionId); }}>
                      Sign out
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel">
          <div className="panel-header"><div><h2>System</h2><p>Checked {formatTime(o.serverTime)}</p></div></div>
          <dl className="detail-list">
            <div><dt className="inline-icon"><Database size={14} /> Database</dt><dd>{o.database === "up" ? <Badge tone="green">Connected</Badge> : <Badge tone="red">Down</Badge>}</dd></div>
            <div><dt className="inline-icon"><Globe size={14} /> Online shop</dt><dd>{o.shop.enabled ? <Badge tone="green">Open</Badge> : <Badge>Closed</Badge>}</dd></div>
            <div><dt className="inline-icon"><MonitorSmartphone size={14} /> Till sync</dt><dd>{o.tills.syncIssues > 0 ? <Badge tone="amber">{o.tills.syncIssues} issue(s) this week</Badge> : <Badge tone="green">No issues</Badge>}</dd></div>
          </dl>
          {o.tills.syncIssues > 0 && <p className="muted small-print" style={{ marginTop: 10 }}>See Tills &amp; sync for offline sales that conflicted or were rejected.</p>}
        </section>
      </div>
    </div>
  );
}
