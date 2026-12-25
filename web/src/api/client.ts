import type { Derivation, PatchResult, Position, PositionPatch } from "./types";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

async function json<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const code = body?.detail?.code ?? "unknown";
    const message = Array.isArray(body?.detail)
      ? body.detail.map((item: { msg?: string }) => item.msg ?? "Invalid input").join("; ")
      : body?.detail?.message ?? body?.detail ?? response.statusText;
    throw new ApiError(response.status, code, typeof message === "string" ? message : code);
  }
  return body as T;
}

export async function listPositions(): Promise<Position[]> {
  return json(await fetch("/api/positions"));
}

export async function getDerivation(id: string): Promise<Derivation> {
  return json(await fetch("/api/positions/" + encodeURIComponent(id) + "/derivation"));
}

export async function patchPosition(id: string, patch: PositionPatch): Promise<PatchResult> {
  return json(await fetch("/api/positions/" + encodeURIComponent(id), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  }));
}

export async function saveGoldPrice(gold: string): Promise<unknown> {
  return json(await fetch("/api/snapshots", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gold_price_per_gram: gold, ruleset: "aaoifi_long_term" }),
  }));
}
