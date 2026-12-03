import type { Customer, CustomerInput } from "@grocery/shared";
import { useEffect, type FormEvent } from "react";
import { FormError, TextAreaField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { customersApi } from "../../lib/api";

const blank = { firstName: "", lastName: "", email: "", phone: "", address: "", notes: "" };

export function CustomerFormModal({ open, customer, onClose, onSaved }: { open: boolean; customer: Customer | null; onClose: () => void; onSaved?: (customer: Customer) => void }) {
  const form = useFormState(blank);
  useEffect(() => {
    if (open)
      form.reset(
        customer
          ? { firstName: customer.firstName, lastName: customer.lastName, email: customer.email ?? "", phone: customer.phone ?? "", address: customer.address ?? "", notes: customer.notes ?? "" }
          : blank,
      );
  }, [open, customer]);

  const save = useAppMutation((input: CustomerInput) => (customer ? customersApi.update(customer.id, input) : customersApi.create(input)), {
    invalidate: [["customers"]],
    success: customer ? "Customer updated" : "Customer added",
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      const saved = await save.mutateAsync(form.values);
      onSaved?.(saved);
      onClose();
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={customer ? "Edit customer" : "New customer"}>
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <TextField label="First name" required maxLength={60} autoFocus {...form.bind("firstName")} />
        <TextField label="Last name" required maxLength={60} {...form.bind("lastName")} />
        <TextField label="Phone" optional type="tel" maxLength={40} {...form.bind("phone")} />
        <TextField label="Email" optional type="email" maxLength={160} {...form.bind("email")} />
        <TextAreaField label="Address" optional maxLength={300} className="span-2" {...form.bind("address")} />
        <TextAreaField label="Notes" optional maxLength={1000} className="span-2" hint="Preferences, allergies, delivery instructions…" {...form.bind("notes")} />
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
