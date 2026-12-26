import Decimal from "decimal.js";
import type { Derivation, Portfolio, Position } from "../api/types";
import { formatMoney } from "../lib/money";
import { handleSpotlightMove } from "../lib/spotlight";

interface KpiStripProps {
  portfolio: Portfolio | undefined;
  positions: Position[];
  derivations: Record<string, Derivation | undefined>;
}

function InfoBadge({ formula }: { formula: string }) {
  return (
    <button type="button" className="info-trigger" aria-label={formula}>
      ⓘ
      <span className="info-tooltip" role="tooltip">
        {formula}
      </span>
    </button>
  );
}

export function KpiStrip({ portfolio, positions, derivations }: KpiStripProps) {
  const pricedCount = positions.filter((p) => p.price != null).length;
  const currency = portfolio?.currency ?? positions[0]?.currency ?? undefined;

  // 1. Portfolio value
  let valueDisplay = "—";
  let valueSub = "No prior snapshot";
  if (portfolio?.mixed_currency) {
    valueSub = "mixed currencies";
  } else if (positions.length === 0) {
    valueSub = "no holdings";
  } else if (pricedCount === 0) {
    valueSub = "no priced holdings";
  } else if (portfolio && currency) {
    valueDisplay = formatMoney(portfolio.total_value, currency);
    valueSub = "No prior snapshot";
  }

  // 2. Nisab threshold
  let nisabDisplay = "—";
  let nisabSub = "no gold snapshot";
  if (portfolio?.nisab && portfolio.gold_price_per_gram && currency) {
    nisabDisplay = formatMoney(portfolio.nisab, currency);
    const grams = portfolio.nisab_grams_gold ?? "85";
    const goldPerGram = formatMoney(portfolio.gold_price_per_gram, currency);
    nisabSub = `${grams}g gold × ${goldPerGram}`;
  }

  // 3. Zakat due & nisab gauge
  let zakatDisplay = "—";
  let zakatSub = "no gold snapshot";
  let showGauge = false;
  let gaugePct = 0;
  let gaugeRawPct = 0;
  let belowNisab = true;
  let nisabGap = "0";

  if (portfolio?.nisab && currency) {
    const totalDec = new Decimal(portfolio.total_value || "0");
    const nisabDec = new Decimal(portfolio.nisab);
    if (nisabDec.gt(0)) {
      showGauge = true;
      const ratio = totalDec.div(nisabDec).times(100);
      gaugeRawPct = Math.round(ratio.toNumber());
      gaugePct = Math.min(ratio.toNumber(), 100);
      belowNisab = Boolean(portfolio.below_nisab);
      if (belowNisab) {
        nisabGap = Decimal.max(0, nisabDec.minus(totalDec)).toFixed(2);
      }
    }
  }

  if (portfolio?.status === "ok" && portfolio.zakat != null && currency) {
    zakatDisplay = formatMoney(portfolio.zakat, currency);
    zakatSub = portfolio.below_nisab
      ? "below nisab — none due"
      : "above nisab — zakat due";
  } else if (portfolio?.status === "unknown") {
    zakatSub = portfolio.reason === "no_gold_snapshot" || !portfolio.nisab
      ? "no gold snapshot"
      : portfolio.reason ?? "unavailable";
  }

  // 4. Purification owed
  let purifDisplay = "—";
  let purifSub = "no holdings";
  if (positions.length > 0 && !portfolio?.mixed_currency) {
    let sum = new Decimal(0);
    let anyMissing = false;
    let anyLoaded = false;

    for (const pos of positions) {
      const d = derivations[pos.id];
      if (!d) {
        anyMissing = true;
        continue;
      }
      anyLoaded = true;
      if (d.purification.missing_inputs.length > 0) {
        anyMissing = true;
      } else {
        sum = sum.plus(new Decimal(d.purification.result || "0"));
      }
    }

    if (!anyLoaded) {
      purifSub = "loading…";
    } else if (anyMissing) {
      purifDisplay = sum.gt(0) && currency ? formatMoney(sum.toFixed(2), currency) : "—";
      purifSub = "inputs incomplete";
    } else if (currency) {
      purifDisplay = formatMoney(sum.toFixed(2), currency);
      purifSub = "dividend purification";
    }
  } else if (portfolio?.mixed_currency) {
    purifSub = "mixed currencies";
  }

  return (
    <section className="kpi-strip" aria-label="Portfolio summary">
      <div className="kpi-cell spotlight-card" onMouseMove={handleSpotlightMove}>
        <div className="kpi-label-row">
          <span className="kpi-dot" aria-hidden="true" />
          <span>Portfolio value</span>
          <InfoBadge formula="Sum of (shares × price) across all priced holdings." />
        </div>
        <div className="kpi-value tabular">{valueDisplay}</div>
        <div className="kpi-sub">{valueSub}</div>
      </div>

      <div className="kpi-cell spotlight-card is-gold" onMouseMove={handleSpotlightMove}>
        <div className="kpi-label-row">
          <span className="kpi-dot is-gold" aria-hidden="true" />
          <span>Nisab threshold</span>
          <InfoBadge formula="85g × gold price per gram." />
        </div>
        <div className="kpi-value tabular">{nisabDisplay}</div>
        <div className="kpi-sub tabular">{nisabSub}</div>
      </div>

      <div className="kpi-cell spotlight-card is-positive" onMouseMove={handleSpotlightMove}>
        <div className="kpi-label-row">
          <span className="kpi-dot is-positive" aria-hidden="true" />
          <span>Zakat due</span>
          <InfoBadge formula="2.5% × portfolio value when above nisab; $0.00 when below." />
        </div>
        <div className="kpi-value tabular">{zakatDisplay}</div>
        {showGauge && currency && (
          <div className="nisab-gauge">
            <div className="nisab-track">
              <div
                className={`nisab-fill ${belowNisab ? "is-below" : "is-above"}`}
                style={{ width: `${gaugePct}%` }}
              />
              <div className="nisab-threshold-marker" />
            </div>
            <div className="nisab-caption tabular">
              {belowNisab
                ? `${gaugeRawPct}% of nisab · ${formatMoney(nisabGap, currency)} more needed`
                : `${gaugeRawPct}% of nisab · zakat due`}
            </div>
          </div>
        )}
        <div className="kpi-sub">{zakatSub}</div>
      </div>

      <div className="kpi-cell spotlight-card" onMouseMove={handleSpotlightMove}>
        <div className="kpi-label-row">
          <span className="kpi-dot is-slate" aria-hidden="true" />
          <span>Purification owed</span>
          <InfoBadge formula="Sum of (dividend × non-permissible ratio) across holdings." />
        </div>
        <div className="kpi-value tabular">{purifDisplay}</div>
        <div className="kpi-sub">{purifSub}</div>
      </div>
    </section>
  );
}
