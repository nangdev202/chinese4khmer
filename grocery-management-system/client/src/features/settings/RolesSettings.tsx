import { ALL_PERMISSIONS, type Permission, type Role, type RoleInput } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useConfirm } from "../../components/ui/Confirm";
import { FormError, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { rolesApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";

const ACTION_LABELS: Record<string, string> = {
  view: "View",
  read: "View",
  write: "Create & edit",
  create: "Create",
  adjust: "Adjust",
  refund: "Refund",
  manage: "Manage",
};

/** Groups permission keys by resource, e.g. products → [read, write]. */
const GROUPS = Object.entries(
  ALL_PERMISSIONS.reduce<Record<string, Permission[]>>((groups, permission) => {
    const [resource] = permission.split(":");
    (groups[resource!] ??= []).push(permission);
    return groups;
  }, {}),
);

function RoleModal({ open, role, onClose }: { open: boolean; role: Role | null; onClose: () => void }) {
  const form = useFormState<{ name: string; description: string; permissions: Permission[] }>({ name: "", description: "", permissions: [] });
  useEffect(() => {
    if (open) form.reset(role ? { name: role.name, description: role.description ?? "", permissions: role.permissions } : { name: "", description: "", permissions: [] });
  }, [open, role]);

  const save = useAppMutation((input: RoleInput) => (role ? rolesApi.update(role.id, input) : rolesApi.create(input)), { invalidate: [["roles"], ["auth"]], success: "Role saved" });

  const toggle = (permission: Permission) =>
    form.set("permissions", form.values.permissions.includes(permission) ? form.values.permissions.filter((p) => p !== permission) : [...form.values.permissions, permission]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await save.mutateAsync(form.values);
      onClose();
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={role ? `Edit ${role.name}` : "New role"} size="lg">
      <form className="form-stack" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <div className="form-row-2">
          <TextField label="Name" required maxLength={40} {...form.bind("name")} />
          <TextField label="Description" optional maxLength={200} {...form.bind("description")} />
        </div>
        <div className="permission-grid">
          {GROUPS.map(([resource, permissions]) => (
            <fieldset key={resource} className="permission-group">
              <legend>{resource.charAt(0).toUpperCase() + resource.slice(1)}</legend>
              {permissions.map((permission) => (
                <label key={permission} className="checkbox-field compact">
                  <input type="checkbox" checked={form.values.permissions.includes(permission)} onChange={() => toggle(permission)} />
                  <span>{ACTION_LABELS[permission.split(":")[1]!] ?? permission}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={() => form.set("permissions", form.values.permissions.length === ALL_PERMISSIONS.length ? [] : ALL_PERMISSIONS)}>
            {form.values.permissions.length === ALL_PERMISSIONS.length ? "Clear all" : "Select all"}
          </button>
          <span className="spacer" />
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={save.isPending}>
            Save role
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function RolesSettings() {
  const confirm = useConfirm();
  const roles = useQuery({ queryKey: ["roles"], queryFn: rolesApi.list });
  const [editing, setEditing] = useState<Role | null>(null);
  const [open, setOpen] = useState(false);
  const remove = useAppMutation(rolesApi.remove, { invalidate: [["roles"]], success: "Role deleted", toastErrors: true });

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>Roles</h2>
          <p>Each user has one role; a role is a set of permissions</p>
        </div>
        <button type="button" className="button button-primary button-sm" onClick={() => (setEditing(null), setOpen(true))}>
          <Plus size={14} /> New role
        </button>
      </div>
      {roles.error && <div className="alert alert-error">{errorMessage(roles.error)}</div>}
      <div className="role-list">
        {roles.data?.map((role) => (
          <article key={role.id} className="role-card">
            <div>
              <h3>{role.name}</h3>
              <p>{role.description ?? "No description"}</p>
              <small>
                {role.permissions.length} of {ALL_PERMISSIONS.length} permissions · {role.userCount} user(s)
              </small>
            </div>
            <div className="row-actions">
              <button type="button" className="icon-button" aria-label={`Edit ${role.name}`} onClick={() => (setEditing(role), setOpen(true))}>
                <Pencil size={15} />
              </button>
              <button
                type="button"
                className="icon-button danger"
                aria-label={`Delete ${role.name}`}
                disabled={role.userCount > 0}
                title={role.userCount > 0 ? "Reassign its users first" : "Delete"}
                onClick={async () => {
                  if (await confirm({ title: "Delete role?", message: `The "${role.name}" role will be deleted.`, confirmLabel: "Delete", danger: true })) remove.mutate(role.id);
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          </article>
        ))}
      </div>
      <RoleModal open={open} role={editing} onClose={() => setOpen(false)} />
    </section>
  );
}
