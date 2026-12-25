export interface Position {
  id: string;
  ticker: string;
  shares: string;
  price: string | null;
  currency: string;
  version: number;
}

export type Term = {
  label: string;
  value: string;
} & ({ unit: "money"; currency: string } |
     { unit: "ratio" | "shares" | "percent"; currency?: never });

export interface Derivation {
  position_id: string;
  ticker: string;
  as_of: string | null;
  purification: { result: string; terms: Term[]; currency: string; missing_inputs: string[] };
  zakat: {
    result: string;
    missing_inputs: string[];
    inputs_complete: boolean;
    base_result: string;
    rate: string;
    currency: string;
    portfolio_nisab_status: "above" | "below" | "unknown";
    portfolio_nisab_reason: string | null;
    portfolio_zakat_due: string | null;
  };
}

export interface PositionPatch {
  shares?: string;
  price?: string;
  dividend?: string;
  ratio?: string;
  version: number;
}

export interface PatchResult {
  id: string;
  version: number;
}

export interface Snapshot {
  id: string;
  as_of: string;
  gold_price_per_gram: string;
  ruleset: string;
  currency?: string | null;
}

export interface Portfolio {
  status: "ok" | "unknown";
  reason?: string;
  total_value: string;
  position_count: number;
  currency: string | null;
  mixed_currency: boolean;
  nisab?: string;
  below_nisab?: boolean;
  zakat?: string;
  gold_price_per_gram?: string;
  nisab_grams_gold?: string;
  as_of?: string;
  ruleset?: string;
}

export interface WhatIfResult {
  nisab_before: string;
  nisab_after: string;
  below_nisab_before: boolean;
  below_nisab_after: boolean;
  nisab_threshold_crossed: boolean;
  zakat_before: string;
  zakat_after: string;
  zakat_delta: string;
  affected_position_ids: string[];
}
