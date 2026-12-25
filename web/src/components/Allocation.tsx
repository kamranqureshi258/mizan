import Decimal from "decimal.js";
import type { Position, Portfolio, Derivation } from "../api/types";
import { SectionHeading } from "./SectionHeading";
import { formatMoney } from "../lib/money";

export function Allocation({ positions, portfolio, derivations, loading, onAddPrice, onLoadSample, samplePending }: {
  positions: Position[]; portfolio?: Portfolio; derivations: (Derivation | undefined)[]; loading: boolean;
  onAddPrice: () => void; onLoadSample: () => void; samplePending: boolean;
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
    <SectionHeading number="03" id="allocation-heading">Market allocation</SectionHeading>
    {mixed ? <p className="warning">Allocation requires a single currency.</p> : total.gt(0) ? <>
      <div className="allocation-list">{priced.map((p) => <div className="allocation-item" key={p.id}>
        <div className="allocation-label"><span>{p.ticker}</span><strong>{formatMoney(p.value.toFixed(2), currency)}</strong></div>
        <div className="allocation-track"><span style={{ width: p.value.div(total).times(100).toNumber() + "%" }} /></div>
      </div>)}</div>
      <div className="allocation-strip">
        <div><span>Zakat due</span><strong>{formatMoney(portfolio?.zakat ?? null, currency)}</strong></div>
        <div><span>Purification owed</span><strong>{formatMoney(owed, currency)}</strong></div>
        <div><span>Nisab</span><strong>{portfolio?.status !== "ok" ? "Unknown" : portfolio.below_nisab ? "Below" : "Above"}</strong></div>
      </div>
    </> : <div className="allocation-empty"><span>No priced holdings yet</span>
      <button className={positions.length ? "view-button" : "primary-button"} disabled={samplePending && !positions.length}
        onClick={positions.length ? onAddPrice : onLoadSample}>{positions.length ? "Add price" : "Load sample portfolio"}</button>
    </div>}
    {unpriced > 0 && total.gt(0) && <p className="feature-copy">{unpriced} unpriced {unpriced === 1 ? "holding is" : "holdings are"} excluded.</p>}
  </section>;
}
