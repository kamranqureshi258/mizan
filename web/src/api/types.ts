export interface Position {
  id: string;
  ticker: string;
  shares: string;
  price: string | null;
  version: number;
}

export interface Term {
  label: string;
  value: string;
  unit: "money" | "ratio" | "shares" | "percent";
  currency?: string;
}

export interface Derivation {
  position_id: string;
  ticker: string;
  purification: { result: string; terms: Term[] };
  zakat: { result: string; base_result: string; rate: string };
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
