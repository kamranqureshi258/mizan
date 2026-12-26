import { useEffect, useRef, useState } from "react";
import { previewWhatIf } from "../api/client";
import type { Portfolio, WhatIfResult } from "../api/types";
import { formatMoney } from "../lib/money";
import { handleSpotlightMove } from "../lib/spotlight";

interface WhatIfSimulatorProps {
  portfolio: Portfolio | undefined;
  snapshotGoldPrice: string | null;
}

const MIN_GOLD = 40;
const MAX_GOLD = 250;

function clampGold(val: number): number {
  if (Number.isNaN(val)) return 85;
  return Math.min(MAX_GOLD, Math.max(MIN_GOLD, val));
}

export function WhatIfSimulator({ portfolio, snapshotGoldPrice }: WhatIfSimulatorProps) {
  const baseGoldStr = portfolio?.gold_price_per_gram ?? snapshotGoldPrice;
  const initialGold = baseGoldStr ? clampGold(Number(baseGoldStr)) : 85;

  const [goldPrice, setGoldPrice] = useState<number>(initialGold);
  const [result, setResult] = useState<WhatIfResult | null>(null);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!initializedRef.current && baseGoldStr) {
      initializedRef.current = true;
      setGoldPrice(clampGold(Number(baseGoldStr)));
    }
  }, [baseGoldStr]);

  useEffect(() => {
    if (!portfolio || portfolio.position_count === 0) {
      setResult(null);
      return;
    }

    let cancelled = false;
    setFetching(true);
    setError(null);

    const timer = window.setTimeout(async () => {
      try {
        const res = await previewWhatIf(goldPrice.toFixed(2));
        if (!cancelled) {
          setResult(res);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not run simulation");
        }
      } finally {
        if (!cancelled) {
          setFetching(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [goldPrice, portfolio?.position_count, portfolio?.total_value, baseGoldStr]);

  const pct = ((goldPrice - MIN_GOLD) / (MAX_GOLD - MIN_GOLD)) * 100;
  const currency = portfolio?.currency ?? "USD";
  const spotGold = baseGoldStr ? Number(baseGoldStr) : null;
  const grams = portfolio?.nisab_grams_gold ? Number(portfolio.nisab_grams_gold) : 85;
  const totalVal = portfolio?.total_value ? Number(portfolio.total_value) : 0;
  const breakEvenGold = totalVal > 0 && grams > 0 ? totalVal / grams : null;
  const breakEvenInRange =
    breakEvenGold !== null && breakEvenGold >= MIN_GOLD && breakEvenGold <= MAX_GOLD;

  return (
    <section className="surface-card spotlight-card" onMouseMove={handleSpotlightMove} aria-label="What-if simulator">
      <h2 className="card-title">What-if simulator</h2>
      <p className="card-desc">
        Adjust gold price per gram to preview how nisab and zakat respond.
      </p>

      <div className="slider-header">
        <label className="slider-label" htmlFor="whatif-gold-slider">
          Gold price per gram
        </label>
        <span className="slider-badge mono">${goldPrice.toFixed(2)}</span>
      </div>

      <div className="slider-control">
        <div className="slider-track">
          <div className="slider-fill" style={{ width: `${pct}%` }} />
        </div>
        <input
          id="whatif-gold-slider"
          type="range"
          className="slider-input"
          min={MIN_GOLD}
          max={MAX_GOLD}
          step={0.5}
          value={goldPrice}
          onChange={(e) => setGoldPrice(Number(e.target.value))}
        />
      </div>

      <div className="slider-bounds mono">
        <span>$40</span>
        <span>$250</span>
      </div>

      {spotGold !== null && (
        <div className="preset-pills" role="group" aria-label="Gold price presets">
          <button
            type="button"
            className="preset-pill"
            onClick={() => setGoldPrice(clampGold(Math.round(spotGold * 0.8 * 2) / 2))}
          >
            -20%
          </button>
          <button
            type="button"
            className="preset-pill"
            onClick={() => setGoldPrice(clampGold(spotGold))}
          >
            Spot
          </button>
          <button
            type="button"
            className="preset-pill"
            onClick={() => setGoldPrice(clampGold(Math.round(spotGold * 1.2 * 2) / 2))}
          >
            +20%
          </button>
          {breakEvenInRange && breakEvenGold !== null && (
            <button
              type="button"
              className="preset-pill"
              onClick={() => setGoldPrice(clampGold(Number(breakEvenGold.toFixed(2))))}
            >
              Nisab break-even (${breakEvenGold.toFixed(2)})
            </button>
          )}
        </div>
      )}

      <div className="whatif-status" aria-live="polite">
        {fetching ? "Recalculating…" : error ? error : ""}
      </div>

      {result && (
        <div className="whatif-results">
          <div className="kv-row">
            <span className="kv-label">
              <span>Nisab threshold</span>
              {result.nisab_threshold_crossed && (
                <span className="chip chip-positive">Crosses nisab</span>
              )}
            </span>
            <span className="kv-value tabular">
              <span>{formatMoney(result.nisab_before, currency)}</span>
              <span className="arrow-sep" aria-hidden="true">
                →
              </span>
              <span>{formatMoney(result.nisab_after, currency)}</span>
            </span>
          </div>

          <div className="kv-row">
            <span className="kv-label">Zakat due</span>
            <span className="kv-value tabular">
              <span>{formatMoney(result.zakat_before, currency)}</span>
              <span className="arrow-sep" aria-hidden="true">
                →
              </span>
              <span>{formatMoney(result.zakat_after, currency)}</span>
            </span>
          </div>

          <div className="kv-row">
            <span className="kv-label">Zakat delta</span>
            <span className="kv-value tabular">{formatMoney(result.zakat_delta, currency)}</span>
          </div>
        </div>
      )}
    </section>
  );
}
