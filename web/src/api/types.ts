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
  purification: { result: string; terms: Term[]; currency: string };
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
