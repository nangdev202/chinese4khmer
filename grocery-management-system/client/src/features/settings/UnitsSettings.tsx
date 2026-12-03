import type { Unit, UnitInput } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Badge } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { DataTable } from "../../components/ui/DataTable";
import { CheckboxField, FormError, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { unitsApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";

function UnitModal({ open, unit, onClose }: { open: boolean; unit: Unit | null; onClose: () => void }) {
  const form = useFormState({ name: "", shortName: "", allowsDecimal: false });
  useEffect(() => {
    if (open) form.reset(unit ? { name: unit.name, shortName: unit.shortName, allowsDecimal: unit.allowsDecimal } : { name: "", shortName: "", allowsDecimal: false });
  }, [open, unit]);

  const save = useAppMutation((input: UnitInput) => (unit ? unitsApi.update(unit.id, input) : unitsApi.create(input)), { invalidate: [["units"]], success: "Unit saved" });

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
    <Modal open={open} onClose={onClose} title={unit ? "Edit unit" : "New unit"} size="sm">
      <form className="form-stack" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <TextField label="Name" required maxLength={40} placeholder="e.g. Kilogram" autoFocus {...form.bind("name")} />
        <TextField label="Short name" required maxLength={10} placeholder="e.g. kg" {...form.bind("shortName")} />
        <CheckboxField label="Sold by weight or volume" hint="Allows fractional quantities like 0.75" checked={form.values.allowsDecimal} onChange={(e) => form.set("allowsDecimal", e.target.checked)} />
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={save.isPending}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function UnitsSettings() {
  const confirm = useConfirm();
  const units = useQuery({ queryKey: ["units"], queryFn: unitsApi.list });
  const [editing, setEditing] = useState<Unit | null>(null);
  const [open, setOpen] = useState(false);
  const remove = useAppMutation(unitsApi.remove, { invalidate: [["units"]], success: "Unit deleted", toastErrors: true });

  return (
    <section className="panel list-panel">
      <div className="panel-header">
        <div>
          <h2>Units of measure</h2>
          <p>How products are counted and sold</p>
        </div>
        <button type="button" className="button button-primary button-sm" onClick={() => (setEditing(null), setOpen(true))}>
          <Plus size={14} /> New unit
        </button>
      </div>
      <DataTable
        columns={[
          { key: "name", header: "NAME", render: (u) => <strong>{u.name}</strong> },
          { key: "short", header: "SHORT", render: (u) => u.shortName },
          { key: "type", header: "QUANTITIES", render: (u) => <Badge tone={u.allowsDecimal ? "blue" : "gray"} dot={false}>{u.allowsDecimal ? "Fractional" : "Whole"}</Badge> },
          { key: "products", header: "PRODUCTS", align: "right", render: (u) => u.productCount },
          {
            key: "actions",
            header: "",
            align: "right",
            render: (u) => (
              <div className="row-actions">
                <button type="button" className="icon-button" aria-label="Edit" onClick={() => (setEditing(u), setOpen(true))}>
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="icon-button danger"
                  aria-label="Delete"
                  disabled={u.productCount > 0}
                  onClick={async () => {
                    if (await confirm({ title: "Delete unit?", message: `"${u.name}" will be deleted.`, confirmLabel: "Delete", danger: true })) remove.mutate(u.id);
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ),
          },
        ]}
        rows={units.data}
        rowKey={(u) => u.id}
        loading={units.isFetching}
        error={units.error ? errorMessage(units.error) : null}
      />
      <UnitModal open={open} unit={editing} onClose={() => setOpen(false)} />
    </section>
  );
}
