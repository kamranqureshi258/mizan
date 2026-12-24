import Decimal from "decimal.js";

Decimal.set({ rounding: Decimal.ROUND_HALF_UP, precision: 28 });

export function formatMoney(value: string | null, currency: string | undefined): string {
  if (value == null) return "—";
  if (!currency) return value + " (currency missing)";
  const symbol = currency === "USD" ? "$" : currency + " ";
  const fixed = new Decimal(value).toFixed(2);
  const [whole = "0", fraction = "00"] = fixed.split(".");
  return symbol + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + fraction;
}

export function formatRatio(value: string | null): string {
  return value == null ? "—" : new Decimal(value).times(100).toFixed(2) + "%";
}

export function formatShares(value: string): string {
  return new Decimal(value).toString();
}
