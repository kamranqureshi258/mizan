import Decimal from "decimal.js";
import { formatMoney, formatShares } from "../lib/money";
import type { Position, Derivation } from "../api/types";

export function LedgerTable({ positions, derivations, onSelect }: {
  positions: Position[]; derivations: (Derivation | undefined)[]; onSelect: (position: Position) => void;
}) {
  const total = positions.reduce((sum, p) => sum.plus(new Decimal(p.price ?? "0").times(p.shares)), new Decimal(0));
  const weighted = total.gt(0) && new Set(positions.map(p => p.currency)).size === 1;
  const currency = new Set(positions.map(p => p.currency)).size === 1 ? positions[0]?.currency : undefined;
  if (!positions.length) return null;
  const purificationComplete = derivations.every(d => d && !d.purification.missing_inputs.length);
  const zakatComplete = derivations.every(d => d && d.zakat.portfolio_nisab_status !== "unknown");
  const purification = purificationComplete ? derivations.reduce((s,d) => s.plus(d?.purification.result ?? "0"), new Decimal(0)).toFixed(2) : null;
  const zakat = zakatComplete ? derivations[0]?.zakat.portfolio_zakat_due ?? null : null;
  return <div className="table-scroll"><table className="holdings-table">
    <thead><tr><th>Asset</th><th>Shares</th><th>Price</th><th>Market value</th>{weighted && <th>Weight</th>}
      <th>Purification</th><th>Zakat</th><th>Status</th><th><span className="sr-only">Action</span></th></tr></thead>
    <tbody>{positions.map((p,i) => {
      const d = derivations[i];
      const value = p.price == null ? null : new Decimal(p.price).times(p.shares);
      const status = !value ? "Needs price" : d?.zakat.portfolio_nisab_status === "above" ? "Above nisab" : d?.zakat.portfolio_nisab_status === "below" ? "Below nisab" : "Unknown";
      const due = d?.zakat.portfolio_nisab_status === "above" && value ? d.zakat.result : d?.zakat.portfolio_nisab_status === "below" && value ? "0" : null;
      return <tr key={p.id}><td><strong className="ticker">{p.ticker}</strong><small>{formatShares(p.shares)} shares · {p.currency}</small></td>
        <td>{formatShares(p.shares)}</td><td>{formatMoney(p.price, p.currency)}</td>
        <td>{formatMoney(value?.toFixed(2) ?? null, p.currency)}</td>
        {weighted && <td>{value ? value.div(total).times(100).toFixed(1) + "%" : "—"}</td>}
        <td>{formatMoney(d && !d.purification.missing_inputs.length ? d.purification.result : null, p.currency)}</td>
        <td>{formatMoney(due, p.currency)}</td>
        <td><span className={"chip " + (status === "Needs price" ? "amber" : status === "Above nisab" ? "green" : "slate")}>{status}</span></td>
        <td><button className="secondary receipt-action" onClick={() => onSelect(p)}>Receipt →</button></td></tr>;
    })}</tbody>
    <tfoot><tr><th>Total</th><td></td><td></td><td>{formatMoney(positions.some(p => p.price != null) && currency ? total.toFixed(2) : null, currency)}</td>
      {weighted && <td>100%</td>}<td>{formatMoney(purification, currency)}</td><td>{formatMoney(zakat, currency)}</td><td colSpan={2}></td></tr></tfoot>
  </table></div>;
}
