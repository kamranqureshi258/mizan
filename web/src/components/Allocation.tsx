import Decimal from "decimal.js";
import type { Position, Portfolio, Derivation } from "../api/types";
import { formatMoney } from "../lib/money";
const colors = ["#1A1A18", "#57534E", "#A8A29E", "#D6D3CC"];

export function Allocation({ positions, portfolio, onAddPrice, onLoadSample, samplePending }: {
  positions: Position[]; portfolio?: Portfolio; derivations: (Derivation | undefined)[]; loading: boolean;
  onAddPrice: () => void; onLoadSample: () => void; samplePending: boolean;
}) {
  const rows = positions.filter(p => p.price != null).map(p => ({
    ...p, value: new Decimal(p.price ?? "0").times(p.shares)
  })).filter(p => p.value.gt(0));
  const total = rows.reduce((s,p) => s.plus(p.value), new Decimal(0));
  const mixed = portfolio?.mixed_currency;
  let offset = 0;
  return <section><h3>Allocation</h3>{mixed ? <p>Allocation requires a single currency.</p> : total.isZero()
    ? <div><p>No priced holdings yet</p><button className="secondary" disabled={samplePending && !positions.length}
      onClick={positions.length ? onAddPrice : onLoadSample}>{positions.length ? "Add price" : "Load sample portfolio"}</button></div>
    : <><div className="donut"><svg viewBox="0 0 120 120" aria-label="Market allocation">
      {rows.map((p,i) => {
        const weight = p.value.div(total).times(100).toNumber();
        const start = offset; offset += weight;
        return <circle key={p.id} cx="60" cy="60" r="50" fill="none" stroke={colors[i % 4]} strokeWidth="8"
          pathLength="100" strokeDasharray={weight + " " + (100-weight)} strokeDashoffset={-start} transform="rotate(-90 60 60)" />;
      })}
    </svg><div><strong>{formatMoney(total.toFixed(2), portfolio?.currency ?? undefined)}</strong><small>Total</small></div></div>
    <div className="legend">{rows.map((p,i) => <div key={p.id}><i style={{background: colors[i % 4]}} />
      <span>{p.ticker}</span><span>{p.value.div(total).times(100).toFixed(1)}%</span>
      <strong>{formatMoney(p.value.toFixed(2), p.currency)}</strong></div>)}</div></>}
  </section>;
}
