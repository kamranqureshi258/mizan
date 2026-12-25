import { useState } from "react";
import type { FormEvent } from "react";
import { login, register } from "../api/auth";

type Mode = "signin" | "signup";

export function LoginPage({ onSuccess }: { onSuccess: () => void }) {
  const [mode, setMode] = useState<Mode>("signin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === "signup") {
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
      if (password !== confirm) {
        setError("Passwords do not match.");
        return;
      }
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        await register(username, password);
      } else {
        await login(username, password);
      }
      onSuccess();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "failed";
      if (msg === "invalid_credentials") setError("Invalid username or password.");
      else if (msg === "username_taken") setError("That username is already taken.");
      else if (msg === "invalid_input") setError("Username 3-32 chars (letters, digits, . _ -); password at least 8 chars.");
      else setError("Request failed. Try again.");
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
        <div className="login-tabs">
          <button type="button" className={mode === "signin" ? "active" : ""} onClick={() => { setMode("signin"); setError(null); }}>Sign in</button>
          <button type="button" className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setError(null); }}>Create account</button>
        </div>
        <h1>{mode === "signup" ? "Create account" : "Sign in"}</h1>
        <p className="login-copy">
          {mode === "signup" ? "Set up a private workspace for your portfolio." : "Enter your credentials to open your portfolio workspace."}
        </p>
        <form onSubmit={handleSubmit} className="login-form">
          <label>
            Username
            <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus required />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} required />
          </label>
          {mode === "signup" && (
            <label>
              Confirm password
              <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
            </label>
          )}
          {error && <div className="login-error" role="alert">{error}</div>}
          <button type="submit" className="login-submit" disabled={busy}>
            {busy ? "Working…" : mode === "signup" ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className="login-footnote">Decision support only. Not a fatwa, not investment advice.</p>
      </div>
    </div>
  );
}