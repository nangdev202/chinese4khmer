import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Spinner, Tabs } from "../../components/ui/Common";
import { FormError, TextAreaField, TextField } from "../../components/ui/Form";
import { useFormState } from "../../hooks/useForm";
import { useShopAuth } from "./ShopProviders";

/** Sign in or create a shop account with a phone number. */
export function ShopAuthPage() {
  const { customer, loading, login, register, info } = useShopAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const from = (location.state as { from?: string } | null)?.from ?? "/shop";
  const [mode, setMode] = useState<"login" | "register">("login");
  const [pending, setPending] = useState(false);
  const signIn = useFormState({ phone: "", password: "" });
  const signUp = useFormState({ name: "", phone: "", password: "", confirm: "", email: "", address: "" });

  if (loading) return <Spinner />;
  if (customer) return <Navigate to={from} replace />;

  async function run(action: () => Promise<unknown>, form: { applyError: (e: unknown) => void }) {
    setPending(true);
    try {
      await action();
      navigate(from, { replace: true });
    } catch (error) {
      form.applyError(error);
    } finally {
      setPending(false);
    }
  }

  function submitLogin(event: FormEvent) {
    event.preventDefault();
    void run(() => login(signIn.values), signIn);
  }

  function submitRegister(event: FormEvent) {
    event.preventDefault();
    if (signUp.values.password !== signUp.values.confirm) {
      signUp.setFormError("The two passwords don't match");
      return;
    }
    const { confirm: _confirm, ...input } = signUp.values;
    void run(() => register({ ...input, email: input.email || null, address: input.address || null }), signUp);
  }

  return (
    <div className="shop-page shop-auth">
      <section className="panel">
        <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        <p className="muted">
          {mode === "login" ? "Sign in with the phone number you shop with." : `Order from ${info?.storeName ?? "the store"} online and keep track of your orders.`}
        </p>
        <Tabs tabs={[{ value: "login", label: "Sign in" }, { value: "register", label: "Create account" }]} value={mode} onChange={setMode} />
        {mode === "login" ? (
          <form className="form-stack" onSubmit={submitLogin}>
            <FormError message={signIn.formError} />
            <TextField label="Phone number" inputMode="tel" autoComplete="tel" placeholder="012 345 678" {...signIn.bind("phone")} required autoFocus />
            <TextField label="Password" type="password" autoComplete="current-password" {...signIn.bind("password")} required />
            <button type="submit" className="button button-primary button-lg button-block" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
            <p className="muted small-print">Already a customer at the store but never signed in? Ask the cashier to switch on online access for you, or create an account with a different number.</p>
          </form>
        ) : (
          <form className="form-stack" onSubmit={submitRegister}>
            <FormError message={signUp.formError} />
            <TextField label="Full name" autoComplete="name" {...signUp.bind("name")} required autoFocus />
            <TextField label="Phone number" inputMode="tel" autoComplete="tel" placeholder="012 345 678" hint="You'll sign in with this number" {...signUp.bind("phone")} required />
            <div className="form-grid">
              <TextField label="Password" type="password" autoComplete="new-password" hint="At least 8 characters" {...signUp.bind("password")} required />
              <TextField label="Repeat password" type="password" autoComplete="new-password" {...signUp.bind("confirm")} required />
            </div>
            <TextField label="Email" type="email" optional autoComplete="email" {...signUp.bind("email")} />
            <TextAreaField label="Delivery address" optional rows={2} autoComplete="street-address" {...signUp.bind("address")} />
            <button type="submit" className="button button-primary button-lg button-block" disabled={pending}>{pending ? "Creating account…" : "Create account"}</button>
          </form>
        )}
      </section>
    </div>
  );
}
