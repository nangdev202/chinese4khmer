import type { UserSessionInfo } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { LogOut, Monitor, Smartphone } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Badge, Spinner } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { Modal } from "../../components/ui/Modal";
import { useAppMutation } from "../../hooks/useForm";
import { authApi, usersApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDateTime } from "../../lib/format";

/** "Chrome on macOS" from a user-agent string; good enough to recognise your own devices. */
export function describeAgent(agent: string | null) {
  if (!agent) return "Unknown device";
  const browser = /Edg\//.test(agent) ? "Edge" : /OPR\//.test(agent) ? "Opera" : /Chrome\//.test(agent) ? "Chrome" : /Firefox\//.test(agent) ? "Firefox" : /Safari\//.test(agent) ? "Safari" : /curl|node|undici/i.test(agent) ? "Script" : "Browser";
  const os = /Android/.test(agent) ? "Android" : /iPhone|iPad/.test(agent) ? "iOS" : /Mac OS X/.test(agent) ? "macOS" : /Windows/.test(agent) ? "Windows" : /Linux/.test(agent) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

export function SessionList({ sessions, action }: { sessions: UserSessionInfo[]; action?: (session: UserSessionInfo) => ReactNode }) {
  return (
    <ul className="session-list">
      {sessions.map((s) => {
        const mobile = /Android|iPhone|iPad/.test(s.userAgent ?? "");
        return (
          <li key={s.id}>
            <span className="session-icon">{mobile ? <Smartphone size={18} /> : <Monitor size={18} />}</span>
            <div className="cell-stack">
              <strong>
                {describeAgent(s.userAgent)} {s.current && <Badge tone="green">This device</Badge>}
              </strong>
              <small>
                {s.ipAddress ?? "unknown address"} · signed in {formatDateTime(s.createdAt)}
                {s.lastUsedAt && ` · active ${formatDateTime(s.lastUsedAt)}`}
              </small>
            </div>
            {action?.(s)}
          </li>
        );
      })}
      {sessions.length === 0 && <li className="muted">No active sessions.</li>}
    </ul>
  );
}

/** The signed-in user's own sessions, with sign-out per device and for all other devices. */
export function SessionsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const confirm = useConfirm();
  const sessions = useQuery({ queryKey: ["auth", "sessions"], queryFn: authApi.sessions, enabled: open });
  const revoke = useAppMutation((id: string) => authApi.revokeSession(id), { invalidate: [["auth", "sessions"]], success: "Signed out that device", toastErrors: true });
  const others = useAppMutation(() => authApi.logoutOthers(), { invalidate: [["auth", "sessions"]], success: "Signed out of all other devices", toastErrors: true });
  const otherCount = sessions.data?.filter((s) => !s.current).length ?? 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Signed-in devices"
      description="Where your account is signed in. Sign out anything you don't recognise, then change your password."
      footer={
        <button
          type="button"
          className="button button-secondary"
          disabled={otherCount === 0 || others.isPending}
          onClick={async () => {
            if (await confirm({ title: "Sign out other devices?", message: `${otherCount} other session(s) will be signed out. This device stays signed in.`, confirmLabel: "Sign out others" })) others.mutate(undefined);
          }}
        >
          <LogOut size={15} /> Sign out all other devices
        </button>
      }
    >
      {sessions.isPending && <Spinner />}
      {sessions.error && <div className="alert alert-error">{errorMessage(sessions.error)}</div>}
      {sessions.data && (
        <SessionList
          sessions={sessions.data}
          action={(s) =>
            s.current ? null : (
              <button type="button" className="button button-secondary button-sm" disabled={revoke.isPending} onClick={() => revoke.mutate(s.id)}>
                Sign out
              </button>
            )
          }
        />
      )}
    </Modal>
  );
}

/** An admin's view of another user's sessions, with "sign out everywhere". */
export function UserSessionsModal({ user, onClose }: { user: { id: string; fullName: string } | null; onClose: () => void }) {
  const confirm = useConfirm();
  const [done, setDone] = useState(false);
  const sessions = useQuery({ queryKey: ["users", user?.id, "sessions"], queryFn: () => usersApi.sessions(user!.id), enabled: !!user });
  const everywhere = useAppMutation((id: string) => usersApi.logoutEverywhere(id), { invalidate: [["users"]], success: (r) => `Signed out of ${r.revoked} session(s)`, toastErrors: true });

  return (
    <Modal
      open={!!user}
      onClose={() => (setDone(false), onClose())}
      title={user ? `${user.fullName}: sessions` : ""}
      description="Devices where this account is signed in"
      footer={
        <button
          type="button"
          className="button button-danger"
          disabled={!sessions.data?.length || everywhere.isPending || done}
          onClick={async () => {
            if (user && (await confirm({ title: "Sign out everywhere?", message: `${user.fullName} will be signed out on every device and must sign in again.`, confirmLabel: "Sign out everywhere", danger: true }))) {
              await everywhere.mutateAsync(user.id).catch(() => undefined);
              setDone(true);
            }
          }}
        >
          <LogOut size={15} /> Sign out everywhere
        </button>
      }
    >
      {sessions.isPending && <Spinner />}
      {sessions.error && <div className="alert alert-error">{errorMessage(sessions.error)}</div>}
      {sessions.data && <SessionList sessions={sessions.data} />}
    </Modal>
  );
}
