import { APP_NAME } from "@grocery/shared";
import { LogIn, ShoppingBasket } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { FormError, TextField } from "../../components/ui/Form";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { errorMessage } from "../../lib/api-client";

export function LoginPage() {
  useDocumentTitle("Sign in");
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login({ email, password });
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== "/login" ? from : "/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <div className="brand login-brand">
          <span className="brand-mark">
            <ShoppingBasket size={21} strokeWidth={2.2} />
          </span>
          <span className="brand-name">
            grove<span>.</span>
          </span>
        </div>
        <h1>Sign in</h1>
        <p className="login-subtitle">{APP_NAME}: inventory, sales, and store operations.</p>
        <FormError message={error} />
        <TextField label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        <TextField label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button type="submit" className="button button-primary button-block" disabled={submitting}>
          <LogIn size={16} /> {submitting ? "Signing in…" : "Sign in"}
        </button>
        <p className="login-hint">Forgot your password? Ask a store admin to reset it.</p>
      </form>
    </div>
  );
}
