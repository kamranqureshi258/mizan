import { useMemo, useState } from "react";
import Decimal from "decimal.js";
import type { Derivation, Portfolio, Position } from "../api/types";
import { formatMoney, formatShares } from "../lib/money";
import { handleSpotlightMove } from "../lib/spotlight";

interface HoldingsTableProps {
  positions: Position[];
  portfolio: Portfolio | undefined;
  derivations: Record<string, Derivation | undefined>;
  loadingSample: boolean;
  onLoadSample: () => void;
  onOpenReceipt: (positionId: string, focusPrice?: boolean) => void;
}

type FilterMode = "all" | "needs_price" | "ready";
type SortKey = "ticker" | "shares" | "price" | "market" | "purification" | "zakat";
type SortDir = "asc" | "desc";

export function HoldingsTable({
  positions,
  portfolio,
  derivations,
  loadingSample,
  onLoadSample,
  onOpenReceipt,
}: HoldingsTableProps) {
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [sortKey, setSortKey] = useState<SortKey>("market");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const unpricedCount = useMemo(
    () => positions.filter((p) => p.price == null).length,
    [positions],
  );

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toUpperCase();
    const list = positions.filter((pos) => {
      if (q && !pos.ticker.toUpperCase().includes(q)) return false;
      if (filterMode === "needs_price" && pos.price != null) return false;
      if (filterMode === "ready") {
        const d = derivations[pos.id];
        if (pos.price == null || (d && d.purification.missing_inputs.length > 0)) {
          return false;
        }
      }
      return true;
    });

    const dir = sortDir === "asc" ? 1 : -1;

    return [...list].sort((a, b) => {
      if (sortKey === "ticker") {
        return a.ticker.localeCompare(b.ticker) * dir;
      }

      const numVal = (p: Position): number => {
        const d = derivations[p.id];
        switch (sortKey) {
          case "shares":
            return Number(p.shares);
          case "price":
            return p.price != null ? Number(p.price) : -Infinity;
          case "market":
            return p.price != null ? Number(p.shares) * Number(p.price) : -Infinity;
          case "purification":
            return d && d.purification.missing_inputs.length === 0
              ? Number(d.purification.result)
              : -Infinity;
          case "zakat": {
            if (!d || p.price == null || !d.zakat.inputs_complete) return -Infinity;
            if (d.zakat.portfolio_nisab_status === "below") return 0;
            return Number(d.zakat.portfolio_zakat_due ?? d.zakat.result);
          }
        }
      };

      const av = numVal(a);
      const bv = numVal(b);
      if (av === bv) return a.ticker.localeCompare(b.ticker);
      return (av < bv ? -1 : 1) * dir;
    });
  }, [positions, derivations, search, filterMode, sortKey, sortDir]);

  if (positions.length === 0) {
    return (
      <section className="empty-box" aria-label="Holdings">
        <p className="empty-title">No holdings yet</p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onLoadSample}
          disabled={loadingSample}
        >
          {loadingSample ? "Loading…" : "Load sample portfolio"}
        </button>
      </section>
    );
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "ticker" ? "asc" : "desc");
    }
  }

  function sortGlyph(key: SortKey): string {
    if (sortKey !== key) return "";
    return sortDir === "asc" ? " ↑" : " ↓";
  }

  let totalPriced = new Decimal(0);
  let hasAnyUnpriced = false;
  for (const pos of positions) {
    if (pos.price == null) {
      hasAnyUnpriced = true;
    } else {
      totalPriced = totalPriced.plus(new Decimal(pos.shares).times(new Decimal(pos.price)));
    }
  }

  const showWeightCol = totalPriced.gt(0);
  const portfolioCurrency = portfolio?.currency ?? positions[0]?.currency;

  let totalPurification = new Decimal(0);
  let anyPurifComplete = false;
  let totalZakat = new Decimal(0);
  let anyZakatComplete = false;

  for (const pos of positions) {
    const d = derivations[pos.id];
    if (d && d.purification.missing_inputs.length === 0) {
      anyPurifComplete = true;
      totalPurification = totalPurification.plus(new Decimal(d.purification.result || "0"));
    }
    if (d && d.zakat.inputs_complete && pos.price != null) {
      anyZakatComplete = true;
      const zakatVal = d.zakat.portfolio_zakat_due ?? d.zakat.result;
      totalZakat = totalZakat.plus(new Decimal(zakatVal || "0"));
    }
  }

  return (
    <section className="holdings-card spotlight-card" onMouseMove={handleSpotlightMove} aria-label="Holdings">
      <div className="table-toolbar">
        <input
          type="search"
          className="table-search"
          placeholder="Filter by ticker…"
          aria-label="Filter holdings by ticker"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div className="filter-pills" role="group" aria-label="Filter holdings">
          <button
            type="button"
            className={`filter-pill${filterMode === "all" ? " is-active" : ""}`}
            onClick={() => setFilterMode("all")}
          >
            All ({positions.length})
          </button>
          {unpricedCount > 0 && (
            <button
              type="button"
              className={`filter-pill${filterMode === "needs_price" ? " is-active" : ""}`}
              onClick={() => setFilterMode("needs_price")}
            >
              Needs price ({unpricedCount})
            </button>
          )}
          <button
            type="button"
            className={`filter-pill${filterMode === "ready" ? " is-active" : ""}`}
            onClick={() => setFilterMode("ready")}
          >
            Ready
          </button>
        </div>
      </div>

      <div className="table-wrap">
        <table className="holdings-table">
          <thead>
            <tr>
              <th>
                <button type="button" className="sort-btn" onClick={() => toggleSort("ticker")}>
                  Ticker{sortGlyph("ticker")}
                </button>
              </th>
              <th className="num">
                <button type="button" className="sort-btn" onClick={() => toggleSort("shares")}>
                  Shares{sortGlyph("shares")}
                </button>
              </th>
              <th className="num">
                <button type="button" className="sort-btn" onClick={() => toggleSort("price")}>
                  Price{sortGlyph("price")}
                </button>
              </th>
              <th className="num">
                <button type="button" className="sort-btn" onClick={() => toggleSort("market")}>
                  Market value{sortGlyph("market")}
                </button>
              </th>
              {showWeightCol && (
                <th className="num">
                  <button type="button" className="sort-btn" onClick={() => toggleSort("market")}>
                    Weight %{sortGlyph("market")}
                  </button>
                </th>
              )}
              <th className="num">
                <button
                  type="button"
                  className="sort-btn"
                  onClick={() => toggleSort("purification")}
                >
                  Purification{sortGlyph("purification")}
                </button>
              </th>
              <th className="num">
                <button type="button" className="sort-btn" onClick={() => toggleSort("zakat")}>
                  Zakat{sortGlyph("zakat")}
                </button>
              </th>
              <th>Status</th>
              <th className="num">Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredAndSorted.map((pos) => {
              const d = derivations[pos.id];
              const isUnpriced = pos.price == null;
              const marketVal =
                pos.price != null ? new Decimal(pos.shares).times(new Decimal(pos.price)) : null;

              const weightPct =
                showWeightCol && marketVal != null && totalPriced.gt(0)
                  ? marketVal.div(totalPriced).times(100).toFixed(1) + "%"
                  : "—";

              const purifText =
                d && d.purification.missing_inputs.length === 0
                  ? formatMoney(d.purification.result, d.purification.currency)
                  : "—";

              let zakatText = "—";
              if (d && pos.price != null && d.zakat.inputs_complete) {
                const zVal =
                  d.zakat.portfolio_nisab_status === "below"
                    ? "0.00"
                    : (d.zakat.portfolio_zakat_due ?? d.zakat.result);
                zakatText = formatMoney(zVal, d.zakat.currency);
              }

              let statusLabel = "Ready";
              if (isUnpriced) {
                statusLabel = "Unpriced";
              } else if (d && d.purification.missing_inputs.length > 0) {
                statusLabel = "Incomplete";
              } else if (d?.zakat.portfolio_nisab_status === "below") {
                statusLabel = "Below nisab";
              } else if (d?.zakat.portfolio_nisab_status === "above") {
                statusLabel = "Above nisab";
              }

              return (
                <tr key={pos.id}>
                  <td>
                    <span className="mono">{pos.ticker}</span>
                  </td>
                  <td className="num tabular">{formatShares(pos.shares)}</td>
                  <td className="num tabular">
                    {isUnpriced ? (
                      <span className="cell-missing">
                        <span>—</span>
                        <button
                          type="button"
                          className="chip chip-warning chip-action"
                          onClick={() => onOpenReceipt(pos.id, true)}
                        >
                          Needs price
                        </button>
                      </span>
                    ) : (
                      formatMoney(pos.price, pos.currency)
                    )}
                  </td>
                  <td className="num tabular">
                    {marketVal != null ? formatMoney(marketVal.toFixed(2), pos.currency) : "—"}
                  </td>
                  {showWeightCol && <td className="num tabular">{weightPct}</td>}
                  <td className="num tabular">{purifText}</td>
                  <td className="num tabular">{zakatText}</td>
                  <td>
                    <span className="chip">{statusLabel}</span>
                  </td>
                  <td className="num">
                    <button
                      type="button"
                      className="btn btn-ghost row-action-btn"
                      onClick={() => onOpenReceipt(pos.id, false)}
                    >
                      <span>Receipt</span>
                      <span className="btn-arrow" aria-hidden="true">→</span>
                    </button>
                  </td>
                </tr>
              );
            })}
            {filteredAndSorted.length === 0 && (
              <tr>
                <td colSpan={showWeightCol ? 9 : 8} className="kpi-sub">
                  No holdings match your filter.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <td>Total ({positions.length})</td>
              <td className="num tabular" />
              <td className="num tabular" />
              <td className="num tabular">
                {showWeightCol && !portfolio?.mixed_currency && portfolioCurrency
                  ? formatMoney(totalPriced.toFixed(2), portfolioCurrency)
                  : "—"}
              </td>
              {showWeightCol && <td className="num tabular">100.0%</td>}
              <td className="num tabular">
                {anyPurifComplete && !portfolio?.mixed_currency && portfolioCurrency
                  ? formatMoney(totalPurification.toFixed(2), portfolioCurrency)
                  : "—"}
              </td>
              <td className="num tabular">
                {anyZakatComplete && !portfolio?.mixed_currency && portfolioCurrency
                  ? formatMoney(
                      portfolio?.below_nisab ? "0.00" : totalZakat.toFixed(2),
                      portfolioCurrency,
                    )
                  : "—"}
              </td>
              <td />
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      {hasAnyUnpriced && (
        <div className="notice-amber" role="status">
          Unpriced holdings are excluded from market value and nisab calculations until a price is
          added.
        </div>
      )}
    </section>
  );
}
