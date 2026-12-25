import Decimal from "decimal.js";
import type { Portfolio, Derivation } from "../api/types";
import { SectionHeading } from "./SectionHeading";
import { formatMoney } from "../lib/money";

export function PortfolioSummary({ portfolio, derivations, loading }: {
  portfolio?: Portfolio;
  derivations: (Derivation | undefined)[];
  loading: boolean;
}) {
  const currency = portfolio?.currency ?? undefined;
  const known = portfolio?.status === "ok";
  const total = portfolio && !portfolio.mixed_currency ? portfolio.total_value : null;
  const threshold = known ? portfolio.nisab ?? null : null;
  const below = known && portfolio.below_nisab;
  const progress = threshold && total && new Decimal(threshold).gt(0)
    ? Decimal.min(new Decimal(total).div(threshold).times(100), 100).toNumber() : 0;
  const complete = !loading && !portfolio?.mixed_currency && derivations.every(
    (d) => d && d.purification.missing_inputs.length === 0
  );
  const purification = complete
    ? derivations.reduce((sum, d) => sum.plus(d?.purification.result ?? "0"), new Decimal(0)).toFixed(2)
    : null;
  const scale = threshold && total ? Decimal.max(threshold, total).times("1.1") : null;
  const tick = scale && threshold ? new Decimal(threshold).div(scale).times(100).toNumber() : 100;
  const fill = scale && total ? new Decimal(total).div(scale).times(100).toNumber() : 0;
  const gap = below && threshold && total ? new Decimal(threshold).minus(total).toFixed(2) : null;
  return (
    <section className="summary" aria-labelledby="summary-heading">
      <SectionHeading number="02" id="summary-heading">Portfolio summary</SectionHeading>
      <div className="summary-grid">
        <div className="metric"><span>Total market value</span><strong>{formatMoney(total, currency)}</strong></div>
        <div className="metric"><span>Nisab threshold {known && portfolio.nisab_grams_gold ? `· ${portfolio.nisab_grams_gold}g gold` : ""}</span>
          <strong>{formatMoney(threshold, currency)}</strong></div>
        <div className="metric"><span>Zakat due</span><strong>{formatMoney(known ? portfolio.zakat ?? null : null, currency)}</strong></div>
        <div className="metric"><span>Purification owed</span><strong>{formatMoney(purification, currency)}</strong>
          {!complete && !loading && <small>Inputs incomplete</small>}</div>
      </div>
      <div className="gauge">
        <div className="gauge-heading"><span>Nisab progress</span>
          <span className={known && !below ? "status good" : "status amber"}>
            {!known ? "nisab unknown" : below ? "below nisab · no zakat due" : "above nisab · zakat due"}
          </span>
        </div>
        <div className="gauge-track" role="progressbar" aria-label="Progress toward nisab"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
          <div className={known && !below ? "gauge-fill good-fill" : "gauge-fill"} style={{ width: `${fill}%` }} />
          {threshold && <span className="gauge-tick" style={{ left: `${tick}%` }} title="Nisab threshold" />}
        </div>
        {gap && <p className="gauge-note">{formatMoney(gap, currency)} more needed to reach nisab.</p>}
        {!known && <p className="gauge-note">A compatible gold snapshot and complete portfolio inputs are required.</p>}
      </div>
    </section>
  );
}
