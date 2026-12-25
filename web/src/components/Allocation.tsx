import Decimal from "decimal.js";
import type { Position, Portfolio, Derivation } from "../api/types";
import { formatMoney } from "../lib/money";

const colors = ["#0f5132", "#39825d", "#78a77a", "#b1c99a", "#d4ac62", "#658679"];
export function Allocation({ positions, portfolio, derivations, loading }: {
  positions: Position[]; portfolio?: Portfolio; derivations: (Derivation | undefined)[]; loading: boolean;
}) {
  const priced = positions.filter((p) => p.price != null).map((p) => ({
    ...p, value: new Decimal(p.price ?? "0").times(p.shares),
  })).filter((p) => p.value.gt(0));
  const total = priced.reduce((sum, p) => sum.plus(p.value), new Decimal(0));
  const unpriced = positions.filter((p) => p.price == null).length;
  const mixed = portfolio?.mixed_currency ?? new Set(positions.map((p) => p.currency)).size > 1;
  const currency = portfolio?.currency ?? undefined;
  const complete = !loading && !mixed && derivations.every((d) => d && !d.purification.missing_inputs.length);
  const owed = complete ? derivations.reduce((sum, d) => sum.plus(d?.purification.result ?? "0"), new Decimal(0)).toFixed(2) : null;
  return <section className="feature-card allocation" aria-labelledby="allocation-heading">
    <div className="feature-heading"><div><span className="section-index">Holdings mix</span>
      <h2 id="allocation-heading">Market allocation</h2></div></div>
    {mixed ? <p className="warning">Allocation requires a single currency.</p> : total.gt(0) ? <>
      <div className="allocation-bar" aria-label="Market value allocation">
        {priced.map((p, i) => <span key={p.id} style={{ width: `${p.value.div(total).times(100).toNumber()}%`, background: colors[i % colors.length] }}
          title={p.ticker + ": " + formatMoney(p.value.toFixed(2), currency)} />)}
      </div>
      <div className="allocation-legend">{priced.map((p, i) => <div key={p.id}>
        <span className="legend-dot" style={{ background: colors[i % colors.length] }} />
        <span>{p.ticker}</span><strong>{formatMoney(p.value.toFixed(2), currency)}</strong>
      </div>)}</div>
    </> : <p className="feature-copy">Priced holdings will appear here.</p>}
    <div className="allocation-strip">
      <div><span>Zakat due</span><strong>{formatMoney(portfolio?.zakat ?? null, currency)}</strong></div>
      <div><span>Purification owed</span><strong>{formatMoney(owed, currency)}</strong></div>
      <div><span>Nisab</span><strong>{portfolio?.status !== "ok" ? "Unknown" : portfolio.below_nisab ? "Below" : "Above"}</strong></div>
    </div>
    {unpriced > 0 && <p className="feature-copy">{unpriced} unpriced {unpriced === 1 ? "holding is" : "holdings are"} excluded.</p>}
  </section>;
}
