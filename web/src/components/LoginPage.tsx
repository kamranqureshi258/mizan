import { useState } from "react";
import type { FormEvent } from "react";
import { login } from "../api/auth";

export function LoginPage({ onSuccess }: { onSuccess: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
      onSuccess();
    } catch (err) {
      setError(
        err instanceof Error && err.message === "invalid_credentials"
          ? "Invalid username or password."
          : "Sign in failed. Try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-brand">
          <span className="brand-mark">M</span>
          <div>
            <div className="brand-name">Mizan</div>
            <div className="brand-sub">Halal Portfolio Ledger</div>
          </div>
        </div>
        <h1>Sign in</h1>
        <p className="login-copy">
          Enter your credentials to open your portfolio workspace.
        </p>
        <form onSubmit={handleSubmit} className="login-form">
          <label>
            Username
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}
          <button type="submit" className="login-submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="login-footnote">
          Decision support only. Not a fatwa, not investment advice.
        </p>
      </div>
    </div>
  );
}