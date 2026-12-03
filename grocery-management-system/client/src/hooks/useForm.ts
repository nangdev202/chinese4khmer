import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { useToast } from "../components/ui/Toast";
import { ApiRequestError, errorMessage } from "../lib/api-client";

/** Controlled form values with field errors that map from API validation details. */
export function useFormState<T extends Record<string, unknown>>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const set = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key as string]) return current;
      const { [key as string]: _removed, ...rest } = current;
      return rest;
    });
  }, []);

  /** Shortcut for `<input {...bind("name")} />`. */
  const bind = <K extends keyof T>(key: K) => ({
    value: (values[key] ?? "") as string | number,
    onChange: (event: { target: { value: string } }) => set(key, event.target.value as T[K]),
    error: fieldErrors[key as string],
  });

  const applyError = useCallback((error: unknown) => {
    if (error instanceof ApiRequestError && error.code === "VALIDATION_ERROR") {
      setFieldErrors(error.fieldErrors);
      setFormError(Object.keys(error.fieldErrors).length ? null : errorMessage(error));
    } else {
      setFieldErrors({});
      setFormError(errorMessage(error));
    }
  }, []);

  const reset = useCallback((next: T) => {
    setValues(next);
    setFieldErrors({});
    setFormError(null);
  }, []);

  return { values, set, bind, setValues, fieldErrors, formError, setFormError, applyError, reset };
}

/**
 * Mutation that invalidates the given query keys on success and shows a toast.
 * Errors are re-thrown to the caller (forms map them to fields) unless `toastErrors` is set.
 */
export function useAppMutation<TVars, TResult>(
  fn: (vars: TVars) => Promise<TResult>,
  { invalidate = [], success, toastErrors = false }: { invalidate?: QueryKey[]; success?: string | ((result: TResult) => string); toastErrors?: boolean } = {},
) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result) => {
      await Promise.all(invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      if (success) toast.success(typeof success === "function" ? success(result) : success);
    },
    onError: (error) => {
      if (toastErrors) toast.error(errorMessage(error));
    },
  });
}

/** Parses a form string into a number, or undefined when blank. */
export const toNumberOrUndefined = (value: unknown) => {
  if (value === "" || value === null || value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? undefined : parsed;
};
