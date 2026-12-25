import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { getMe } from "./api/auth";
import { LoginPage } from "./components/LoginPage";

type State =
  | { status: "loading" }
  | { status: "authed" }
  | { status: "anon" };

export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });

  async function check() {
    try {
      const me = await getMe();
      setState(me ? { status: "authed" } : { status: "anon" });
    } catch {
      setState({ status: "anon" });
    }
  }

  useEffect(() => {
    check();
  }, []);

  if (state.status === "loading") {
    return (
      <div className="login-shell">
        <div className="login-card">Checking session…</div>
      </div>
    );
  }

  if (state.status === "anon") {
    return <LoginPage onSuccess={check} />;
  }

  return <>{children}</>;
}