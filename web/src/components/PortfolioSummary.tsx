import Decimal from "decimal.js";
import type { Portfolio, Derivation } from "../api/types";
import { formatMoney } from "../lib/money";

type Props = { portfolio?: Portfolio; derivations: (Derivation | undefined)[]; loading: boolean };

export function KpiStrip({ portfolio, derivations, loading }: Props) {
  const currency = portfolio?.currency ?? undefined;
  const known = portfolio?.status === "ok";
  const complete = !loading && !portfolio?.mixed_currency && derivations.every(d => d && !d.purification.missing_inputs.length);
  const owed = complete ? derivations.reduce((sum, d) => sum.plus(d?.purification.result ?? "0"), new Decimal(0)).toFixed(2) : null;
  const metrics = [
    ["Portfolio value", portfolio && !portfolio.mixed_currency ? portfolio.total_value : null],
    ["Nisab threshold", known ? portfolio.nisab ?? null : null],
    ["Zakat due", known ? portfolio.zakat ?? null : null],
    ["Purification owed", owed],
  ] as const;
  return <div className="kpi-grid">{metrics.map(([label, value]) =>
    <div className="kpi-card" key={label}><div className="kpi-label" title={label === "Nisab threshold" ? "Nisab = gold grams × snapshot gold price" : label === "Zakat due" ? "Zakat = eligible value × rate when above nisab" : label === "Purification owed" ? "Sum of dividend × non-permissible ratio" : "Sum of priced shares × price"}>{label} ⓘ</div>
      <div className="kpi-value">{formatMoney(value, currency)}</div>
      {label === "Portfolio value" && <small>No prior value snapshot</small>}
      {label === "Nisab threshold" && <small>{known ? `${portfolio.nisab_grams_gold ?? ""}g gold × ${formatMoney(portfolio.gold_price_per_gram ?? null, currency)}` : "Gold snapshot unavailable"}</small>}
      {label === "Zakat due" && <><small>{known ? portfolio.below_nisab ? "below nisab — none due" : "portfolio above nisab" : "Nisab unknown"}</small><NisabGauge portfolio={portfolio} derivations={derivations} loading={loading} /></>}
      {label === "Purification owed" && !complete && <small>Inputs incomplete</small>}</div>)}</div>;
}

export function NisabGauge({ portfolio }: Props) {
  const known = portfolio?.status === "ok";
  const below = known && portfolio.below_nisab;
  const threshold = known ? portfolio.nisab ?? null : null;
  const total = portfolio && !portfolio.mixed_currency ? portfolio.total_value : null;
  const fill = threshold && total && new Decimal(threshold).gt(0)
    ? Decimal.min(new Decimal(total).div(threshold).times(100), 100).toNumber() : 0;
  const gap = below && threshold && total ? new Decimal(threshold).minus(total).toFixed(2) : null;
  return <div className="nisab-gauge">
    <div className="nisab-gauge-head"><span className="label">Nisab progress</span>
      <span className="status"><span className={"dot " + (known && !below ? "above" : "below")} />
        {!known ? "nisab unknown" : below ? "below nisab Â· no zakat due" : "above nisab Â· zakat due"}</span></div>
    <div className="nisab-gauge-track" role="progressbar" aria-label="Nisab progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fill)}>
      <div className={"nisab-gauge-fill" + (known && !below ? " above" : "")} style={{ "--fill": fill + "%" } as React.CSSProperties} />
      {known && <span className="nisab-gauge-marker" style={{ left: "100%" }} />}</div>
    {gap && <p className="nisab-gauge-caption">{formatMoney(gap, portfolio?.currency ?? undefined)} more needed to reach nisab.</p>}
  </div>;
}
