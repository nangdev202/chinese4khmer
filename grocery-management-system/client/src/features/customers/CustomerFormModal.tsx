import type { Customer, CustomerInput, PriceType } from "@grocery/shared";
import { useEffect, type FormEvent } from "react";
import { CheckboxField, FormError, SelectField, TextAreaField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { toNumberOrUndefined, useAppMutation, useFormState } from "../../hooks/useForm";
import { customersApi } from "../../lib/api";

const blank = { name: "", phone: "", email: "", address: "", notes: "", priceType: "RETAIL" as PriceType, creditLimitKhr: "0", openingBalanceKhr: "0", isActive: true };

export function CustomerFormModal({ open, customer, onClose, onSaved }: { open: boolean; customer: Customer | null; onClose: () => void; onSaved?: (customer: Customer) => void }) {
  const form = useFormState(blank);
  useEffect(() => {
    if (open)
      form.reset(
        customer
          ? {
              name: customer.name,
              phone: customer.phone ?? "",
              email: customer.email ?? "",
              address: customer.address ?? "",
              notes: customer.notes ?? "",
              priceType: customer.priceType,
              creditLimitKhr: String(customer.creditLimitKhr),
              openingBalanceKhr: String(customer.openingBalanceKhr),
              isActive: customer.isActive,
            }
          : blank,
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, customer]);

  const save = useAppMutation((input: CustomerInput) => (customer ? customersApi.update(customer.id, input) : customersApi.create(input)), {
    invalidate: [["customers"]],
    success: customer ? "Customer updated" : "Customer added",
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const v = form.values;
    try {
      const saved = await save.mutateAsync({
        name: v.name,
        phone: v.phone || null,
        email: v.email || null,
        address: v.address || null,
        notes: v.notes || null,
        priceType: v.priceType,
        creditLimitKhr: toNumberOrUndefined(v.creditLimitKhr) ?? 0,
        openingBalanceKhr: toNumberOrUndefined(v.openingBalanceKhr) ?? 0,
        isActive: v.isActive,
      });
      onSaved?.(saved);
      onClose();
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={customer ? `Edit ${customer.name}` : "New customer"} description={customer ? `Code ${customer.code}` : "A code like CUS-00012 is assigned automatically."}>
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <TextField label="Name" required maxLength={150} autoFocus {...form.bind("name")} />
        <TextField label="Phone" optional type="tel" maxLength={30} {...form.bind("phone")} />
        <TextField label="Email" optional type="email" maxLength={150} {...form.bind("email")} />
        <SelectField label="Price list" {...form.bind("priceType")} hint="Wholesale customers get wholesale prices at the POS">
          <option value="RETAIL">Retail</option>
          <option value="WHOLESALE">Wholesale</option>
        </SelectField>
        <TextField label="Credit limit (៛)" type="number" min={0} step="1000" {...form.bind("creditLimitKhr")} hint="0 = no limit on credit sales" />
        <TextField label="Opening balance owed (៛)" type="number" min={0} step="100" {...form.bind("openingBalanceKhr")} hint="Debt from before using this system" />
        <TextAreaField label="Address" optional maxLength={500} className="span-2" {...form.bind("address")} />
        <TextAreaField label="Notes" optional maxLength={1000} className="span-2" hint="Preferences, delivery instructions…" {...form.bind("notes")} />
        {customer && <CheckboxField label="Active" hint="Inactive customers can't be picked at the POS" checked={form.values.isActive} onChange={(e) => form.set("isActive", e.target.checked)} />}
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
