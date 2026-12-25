export interface AuthMe {
  auth_required: boolean;
  username: string | null;
}

export async function getMe(): Promise<AuthMe | null> {
  const r = await fetch("/api/auth/me", { credentials: "include" });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error("auth_check_failed");
  return r.json();
}

export async function login(username: string, password: string): Promise<void> {
  const r = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!r.ok) {
    const body = await r.json().catch(() => null);
    throw new Error(body?.detail?.code ?? "login_failed");
  }
}

export async function register(username: string, password: string): Promise<void> {
  const r = await fetch("/api/auth/register", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!r.ok) {
    if (r.status === 422) throw new Error("invalid_input");
    const body = await r.json().catch(() => null);
    throw new Error(body?.detail?.code ?? "register_failed");
  }
}

export async function logout(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
}