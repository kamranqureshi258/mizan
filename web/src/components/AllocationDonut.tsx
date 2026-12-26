import { useState } from "react";
import Decimal from "decimal.js";
import type { Position } from "../api/types";
import { formatMoney } from "../lib/money";
import { handleSpotlightMove } from "../lib/spotlight";

interface AllocationDonutProps {
  positions: Position[];
  currency: string | null | undefined;
  onAddPrice: () => void;
  onSelectPosition: (positionId: string) => void;
  onImport: () => void;
}

const SEGMENT_COLORS = [
  "var(--seg-1)",
  "var(--seg-2)",
  "var(--seg-3)",
  "var(--seg-4)",
  "var(--seg-5)",
  "var(--seg-6)",
];

export function AllocationDonut({
  positions,
  currency,
  onAddPrice,
  onSelectPosition,
  onImport,
}: AllocationDonutProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const priced = positions
    .filter((p) => p.price != null)
    .map((p) => {
      const value = new Decimal(p.shares).times(new Decimal(p.price!));
      return { position: p, value };
    })
    .filter((item) => item.value.gt(0))
    .sort((a, b) => b.value.cmp(a.value));

  const total = priced.reduce((acc, item) => acc.plus(item.value), new Decimal(0));
  const resolvedCurrency = currency ?? priced[0]?.position.currency ?? "USD";

  if (priced.length === 0 || total.lte(0)) {
    return (
      <section className="surface-card spotlight-card" onMouseMove={handleSpotlightMove} aria-label="Allocation">
        <div className="table-toolbar">
          <h2 className="card-title">Allocation</h2>
          <button type="button" className="btn btn-secondary" onClick={onImport}>Import CSV</button>
        </div>
        <div className="donut-empty">
          <p className="card-desc">No priced holdings yet</p>
          <button type="button" className="btn btn-secondary" onClick={onAddPrice}>
            Add price
          </button>
        </div>
      </section>
    );
  }

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const activeItem = hoveredId ? priced.find((i) => i.position.id === hoveredId) ?? null : null;
  const centerValue = activeItem
    ? formatMoney(activeItem.value.toFixed(2), activeItem.position.currency)
    : formatMoney(total.toFixed(2), resolvedCurrency);
  const centerLabel = activeItem
    ? `${activeItem.position.ticker} · ${activeItem.value.div(total).times(100).toFixed(1)}%`
    : "Total";

  return (
    <section className="surface-card spotlight-card" onMouseMove={handleSpotlightMove} aria-label="Allocation">
      <div className="table-toolbar">
        <h2 className="card-title">Allocation</h2>
        <button type="button" className="btn btn-secondary" onClick={onImport}>Import CSV</button>
      </div>
      <p className="card-desc">Hover to inspect · click to open receipt.</p>

      <div className="donut-layout">
        <div className="donut-svg-wrap">
          <svg
            width="148"
            height="148"
            viewBox="0 0 148 148"
            role="img"
            aria-label="Holdings allocation chart"
          >
            <circle
              cx="74"
              cy="74"
              r={radius}
              fill="none"
              stroke="var(--field)"
              strokeWidth="10"
            />
            {priced.map((item, idx) => {
              const fraction = item.value.div(total).toNumber();
              const dashLength = fraction * circumference;
              const dashOffset = -offset;
              offset += dashLength;
              const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
              const isHovered = hoveredId === item.position.id;
              const isDimmed = hoveredId !== null && !isHovered;

              return (
                <circle
                  key={item.position.id}
                  className="donut-segment"
                  cx="74"
                  cy="74"
                  r={radius}
                  fill="none"
                  stroke={color}
                  strokeWidth={isHovered ? 14 : 10}
                  opacity={isDimmed ? 0.28 : 1}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 74 74)"
                  onMouseEnter={() => setHoveredId(item.position.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onSelectPosition(item.position.id)}
                />
              );
            })}
          </svg>
          <div className="donut-center">
            <span className="donut-total tabular">{centerValue}</span>
            <span className={`donut-caption${activeItem ? " mono" : ""}`}>{centerLabel}</span>
          </div>
        </div>

        <div className="donut-legend">
          {priced.map((item, idx) => {
            const weight = item.value.div(total).times(100).toFixed(1) + "%";
            const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
            const isActive = hoveredId === item.position.id;
            const isDimmed = hoveredId !== null && !isActive;

            return (
              <div
                key={item.position.id}
                className={`legend-row${isActive ? " is-active" : ""}`}
                style={{ opacity: isDimmed ? 0.45 : 1 }}
                role="button"
                tabIndex={0}
                onMouseEnter={() => setHoveredId(item.position.id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(item.position.id)}
                onBlur={() => setHoveredId(null)}
                onClick={() => onSelectPosition(item.position.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectPosition(item.position.id);
                  }
                }}
              >
                <span className="legend-left">
                  <span className="legend-dot" style={{ backgroundColor: color }} />
                  <span className="mono">{item.position.ticker}</span>
                </span>
                <span className="legend-right tabular">
                  <span className="kpi-sub">{weight}</span>
                  <span>{formatMoney(item.value.toFixed(2), item.position.currency)}</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
