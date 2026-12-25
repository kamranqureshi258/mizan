import type { Derivation, PatchResult, Position, PositionPatch, Portfolio, Snapshot, WhatIfResult } from "./types";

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


export async function listSnapshots(): Promise<Snapshot[]> {
  return json(await fetch("/api/snapshots"));
}

export async function refreshGold(): Promise<Snapshot> {
  return json(await fetch("/api/snapshots/refresh", { method: "POST" }));
}

export async function getPortfolio(): Promise<Portfolio> {
  return json(await fetch("/api/portfolio"));
}

export async function loadSamplePortfolio(): Promise<{ inserted: number }> {
  return json(await fetch("/api/portfolio/sample", { method: "POST" }));
}

export async function previewWhatIf(gold: string): Promise<WhatIfResult> {
  return json(await fetch("/api/whatif/preview", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gold_price_per_gram: gold, ruleset: "aaoifi_long_term" }),
  }));
}

export async function addPosition(position: { ticker: string; shares: string; currency: string }): Promise<{ inserted: number }> {
  return json(await fetch("/api/import/commit", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify([position]),
  }));
}
