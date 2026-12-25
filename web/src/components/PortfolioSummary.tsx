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
    ["Total market value", portfolio && !portfolio.mixed_currency ? portfolio.total_value : null],
    ["Nisab threshold", known ? portfolio.nisab ?? null : null],
    ["Zakat due", known ? portfolio.zakat ?? null : null],
    ["Purification owed", owed],
  ] as const;
  return <div className="kpi-grid">{metrics.map(([label, value]) =>
    <div className="kpi-card" key={label}><div className="kpi-label">{label}</div>
      <div className="kpi-value">{formatMoney(value, currency)}</div></div>)}</div>;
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
        {!known ? "nisab unknown" : below ? "below nisab · no zakat due" : "above nisab · zakat due"}</span></div>
    <div className="nisab-gauge-track" role="progressbar" aria-label="Nisab progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fill)}>
      <div className={"nisab-gauge-fill" + (known && !below ? " above" : "")} style={{ "--fill": fill + "%" } as React.CSSProperties} />
      {known && <span className="nisab-gauge-marker" style={{ left: "100%" }} />}</div>
    {gap && <p className="nisab-gauge-caption">{formatMoney(gap, portfolio?.currency ?? undefined)} more needed to reach nisab.</p>}
  </div>;
}
