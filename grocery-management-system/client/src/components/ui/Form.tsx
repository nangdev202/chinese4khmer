import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

type FieldShellProps = { label: string; error?: string; hint?: ReactNode; optional?: boolean; className?: string; children: (id: string) => ReactNode };

function FieldShell({ label, error, hint, optional, className = "", children }: FieldShellProps) {
  const id = useId();
  return (
    <div className={`field ${error ? "field-invalid" : ""} ${className}`}>
      <label htmlFor={id}>
        {label} {optional && <small>(optional)</small>}
      </label>
      {children(id)}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  );
}

type Common = { label: string; error?: string; hint?: ReactNode; optional?: boolean; className?: string };

export function TextField({ label, error, hint, optional, className, ...input }: Common & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell label={label} error={error} hint={hint} optional={optional} className={className}>
      {(id) => <input id={id} aria-invalid={!!error} {...input} />}
    </FieldShell>
  );
}

export function TextAreaField({ label, error, hint, optional, className, ...input }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell label={label} error={error} hint={hint} optional={optional} className={className}>
      {(id) => <textarea id={id} aria-invalid={!!error} rows={3} {...input} />}
    </FieldShell>
  );
}

export function SelectField({ label, error, hint, optional, className, children, ...select }: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FieldShell label={label} error={error} hint={hint} optional={optional} className={className}>
      {(id) => (
        <select id={id} aria-invalid={!!error} {...select}>
          {children}
        </select>
      )}
    </FieldShell>
  );
}

export function CheckboxField({ label, hint, ...input }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="checkbox-field">
      <input type="checkbox" {...input} />
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div className="alert alert-error" role="alert">
      <span>{message}</span>
    </div>
  );
}
