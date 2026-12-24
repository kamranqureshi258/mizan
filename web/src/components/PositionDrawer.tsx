import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { getDerivation } from "../api/client";
import type { Position } from "../api/types";
import { formatMoney } from "../lib/money";
import { EquationRenderer } from "./EquationRenderer";
import { PositionEditForm } from "./PositionEditForm";

export function PositionDrawer({ position, onClose }: {
  position: Position;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["derivation", position.id],
    queryFn: () => getDerivation(position.id),
  });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); previous?.focus(); };
  }, [onClose]);
  return (
    <div className="drawer-layer">
      <div className="drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={position.ticker + " details"}>
        <header className="drawer-header">
          <div><span className="eyebrow">Position details</span><h2>{position.ticker}</h2></div>
          <button ref={closeRef} className="close-button" onClick={onClose} aria-label="Close position details">×</button>
        </header>
        <div className="drawer-content">
          {isLoading && <p role="status">Loading derivation…</p>}
          {error && <div className="error" role="alert">Failed to load derivation. <button onClick={() => void refetch()}>Retry</button></div>}
          {data && <>
            <p className="drawer-intro">Calculation breakdown for this position.</p>
            <section className="calculation-card">
              <span className="section-index">01 / CALCULATION</span>
              <h3>Purification</h3>
              <EquationRenderer terms={data.purification.terms} result={data.purification.result} currency={data.purification.currency} />
            </section>
            <section className="calculation-card">
              <span className="section-index">02 / CALCULATION</span>
              <h3>Zakat</h3>
              {position.price == null ? (
                <p className="warning">No price set. The position component currently uses zero. Add a price to calculate it correctly.</p>
              ) : (
                <EquationRenderer terms={[
                  { label: "Market value", value: data.zakat.base_result, unit: "money", currency: data.zakat.currency },
                  { label: "Rate", value: data.zakat.rate, unit: "ratio" },
                ]} result={data.zakat.result} currency={data.zakat.currency} />
              )}
              {data.zakat.portfolio_nisab_status === "below" && (
                <p className="warning">
                  Portfolio is below nisab. No portfolio zakat is due under the current calculation.
                  This position's component before the threshold check is {formatMoney(data.zakat.result, data.zakat.currency)}.
                </p>
              )}
              {data.zakat.portfolio_nisab_status === "unknown" && (
                <p className="warning">
                  Portfolio nisab cannot be determined. {data.zakat.portfolio_nisab_reason === "no_gold_price"
                    ? "Create a snapshot with a current gold price."
                    : "Check the snapshot and portfolio inputs."}
                </p>
              )}
            </section>
            <PositionEditForm key={position.id + ":" + position.version} position={position} />
          </>}
        </div>
      </aside>
    </div>
  );
}
