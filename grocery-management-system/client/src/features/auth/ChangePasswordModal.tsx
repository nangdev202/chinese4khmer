import type { FormEvent } from "react";
import { FormError, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useAppMutation, useFormState } from "../../hooks/useForm";
import { authApi } from "../../lib/api";

const empty = { currentPassword: "", newPassword: "", confirm: "" };

export function ChangePasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const form = useFormState(empty);
  const mutation = useAppMutation(authApi.changePassword, { success: "Password changed" });

  const close = () => {
    form.reset(empty);
    onClose();
  };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (form.values.newPassword !== form.values.confirm) {
      form.setFormError("The new passwords do not match");
      return;
    }
    try {
      await mutation.mutateAsync({ currentPassword: form.values.currentPassword, newPassword: form.values.newPassword });
      close();
    } catch (error) {
      form.applyError(error);
    }
  }

  return (
    <Modal open={open} onClose={close} title="Change password" size="sm">
      <form className="form-stack" onSubmit={handleSubmit}>
        <FormError message={form.formError} />
        <TextField label="Current password" type="password" autoComplete="current-password" required {...form.bind("currentPassword")} />
        <TextField label="New password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters" {...form.bind("newPassword")} />
        <TextField label="Confirm new password" type="password" autoComplete="new-password" required {...form.bind("confirm")} />
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : "Change password"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
