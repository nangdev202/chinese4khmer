import type { User, UserInput } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { MonitorSmartphone, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../app/AuthProvider";
import { ActiveBadge } from "../../components/shared/StatusBadges";
import { UserSessionsModal } from "../auth/SessionsModal";
import { SearchInput, Toolbar } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { DataTable, Pagination } from "../../components/ui/DataTable";
import { CheckboxField, FormError, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { rolesApi, usersApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDateTime } from "../../lib/format";

function UserModal({ open, user, onClose }: { open: boolean; user: User | null; onClose: () => void }) {
  const blank = { username: "", email: "", fullName: "", phone: "", roleIds: [] as string[], isActive: true, password: "" };
  const form = useFormState(blank);
  const roles = useQuery({ queryKey: ["roles"], queryFn: rolesApi.list, enabled: open });
  useEffect(() => {
    if (open) form.reset(user ? { username: user.username, email: user.email ?? "", fullName: user.fullName, phone: user.phone ?? "", roleIds: user.roles.map((r) => r.id), isActive: user.isActive, password: "" } : blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user]);

  const save = useAppMutation((input: UserInput) => (user ? usersApi.update(user.id, input) : usersApi.create(input)), { invalidate: [["users"], ["roles"]], success: user ? "User updated" : "User created" });

  const toggleRole = (id: string) => form.set("roleIds", form.values.roleIds.includes(id) ? form.values.roleIds.filter((r) => r !== id) : [...form.values.roleIds, id]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const { password, email, phone, ...rest } = form.values;
    try {
      await save.mutateAsync({ ...rest, email: email || null, phone: phone || null, ...(password ? { password } : {}) });
      onClose();
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={user ? "Edit user" : "New user"}>
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <TextField label="Full name" required maxLength={150} autoFocus {...form.bind("fullName")} />
        <TextField label="Username" required maxLength={60} autoComplete="off" hint="Used to sign in" {...form.bind("username")} />
        <TextField label="Email" optional type="email" autoComplete="off" {...form.bind("email")} />
        <TextField label="Phone" optional maxLength={30} {...form.bind("phone")} />
        <fieldset className="span-2 role-checks">
          <legend>Roles</legend>
          {roles.data?.map((r) => (
            <CheckboxField key={r.id} label={r.name} hint={r.description ?? undefined} checked={form.values.roleIds.includes(r.id)} onChange={() => toggleRole(r.id)} />
          ))}
          {form.fieldErrors.roleIds && <span className="field-error">{form.fieldErrors.roleIds}</span>}
        </fieldset>
        <TextField
          label={user ? "New password" : "Password"}
          type="password"
          autoComplete="new-password"
          required={!user}
          minLength={8}
          optional={!!user}
          hint={user ? "Leave blank to keep the current password. Changing it signs them out everywhere." : "At least 8 characters. Share it securely."}
          {...form.bind("password")}
        />
        <CheckboxField label="Active" hint="Inactive users cannot sign in" checked={form.values.isActive} onChange={(e) => form.set("isActive", e.target.checked)} />
        <div className="form-actions span-2">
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

export function UsersSettings() {
  const { user: me } = useAuth();
  const confirm = useConfirm();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<User | null>(null);
  const [sessionsFor, setSessionsFor] = useState<User | null>(null);
  const [open, setOpen] = useState(false);
  const debounced = useDebouncedValue(search);
  const params = { search: debounced, page, pageSize: 25 };
  const users = useQuery({ queryKey: ["users", params], queryFn: () => usersApi.list(params), placeholderData: keepPreviousData });
  const remove = useAppMutation(usersApi.remove, { invalidate: [["users"]], success: "User deleted", toastErrors: true });

  const edit = (u: User | null) => {
    setEditing(u);
    setOpen(true);
  };

  return (
    <section className="panel list-panel">
      <div className="panel-header">
        <div>
          <h2>Staff accounts</h2>
          <p>Who can sign in, and with which roles</p>
        </div>
        <button type="button" className="button button-primary button-sm" onClick={() => edit(null)}>
          <Plus size={14} /> New user
        </button>
      </div>
      <Toolbar>
        <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Search name, username or email" />
      </Toolbar>
      <DataTable
        columns={[
          {
            key: "name",
            header: "USER",
            render: (u) => (
              <div className="cell-stack">
                <strong>
                  {u.fullName} {u.id === me?.id && <span className="muted">(you)</span>}
                </strong>
                <small>
                  @{u.username}
                  {u.email ? ` · ${u.email}` : ""}
                </small>
              </div>
            ),
          },
          { key: "role", header: "ROLES", render: (u) => u.roles.map((r) => r.name).join(", ") || <span className="muted">none</span> },
          { key: "last", header: "LAST SIGN-IN", render: (u) => (u.lastLoginAt ? formatDateTime(u.lastLoginAt) : <span className="muted">Never</span>), hideOnMobile: true },
          { key: "status", header: "STATUS", render: (u) => <ActiveBadge active={u.isActive} /> },
          {
            key: "actions",
            header: "",
            align: "right",
            render: (u) => (
              <div className="row-actions">
                <button type="button" className="icon-button" title="Sessions" aria-label={`Sessions of ${u.fullName}`} onClick={(e) => (e.stopPropagation(), setSessionsFor(u))}>
                  <MonitorSmartphone size={15} />
                </button>
                <button type="button" className="icon-button" aria-label="Edit" onClick={(e) => (e.stopPropagation(), edit(u))}>
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="icon-button danger"
                  aria-label="Delete"
                  disabled={u.id === me?.id}
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (await confirm({ title: "Delete user?", message: `${u.fullName} will lose access. Users with recorded activity can only be deactivated.`, confirmLabel: "Delete", danger: true }))
                      remove.mutate(u.id);
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ),
          },
        ]}
        rows={users.data?.data}
        rowKey={(u) => u.id}
        loading={users.isFetching}
        error={users.error ? errorMessage(users.error) : null}
        onRowClick={edit}
      />
      <Pagination meta={users.data?.meta} onPage={setPage} />
      <UserModal open={open} user={editing} onClose={() => setOpen(false)} />
      <UserSessionsModal user={sessionsFor} onClose={() => setSessionsFor(null)} />
    </section>
  );
}
