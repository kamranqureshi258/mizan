import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { getDerivation } from "../api/client";
import type { Position } from "../api/types";
import { formatMoney, formatShares } from "../lib/money";
import { EquationRenderer } from "./EquationRenderer";
import { PositionEditForm } from "./PositionEditForm";

export function PositionDrawer({ position, onClose, notify }: {
  position: Position; onClose: () => void; notify: (message: string) => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["derivation", position.id], queryFn: () => getDerivation(position.id),
  });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); previous?.focus(); };
  }, [onClose]);
  const missing = data?.purification.missing_inputs ?? [];
  return <div className="drawer-layer">
    <div className="drawer-backdrop" onClick={onClose} aria-hidden="true" />
    <aside className="drawer" role="dialog" aria-modal="true" aria-label={position.ticker + " calculation receipt"}>
      <header className="drawer-header">
        <div><span className="eyebrow">Calculation receipt</span><h2>{position.ticker}</h2>
          <p className="receipt-meta">{formatShares(position.shares)} shares · {position.currency} · {data?.as_of ?? "No snapshot"}</p></div>
        <button ref={closeRef} className="close-button" onClick={onClose} aria-label="Close calculation receipt">×</button>
      </header>
      <div className="drawer-content">
        {isLoading && <p role="status">Loading derivation…</p>}
        {error && <p className="error" role="alert">Failed to load derivation. <button onClick={() => void refetch()}>Retry</button></p>}
        {data && <>
          <section className="calculation-card">
            <span className="section-index">01 / Calculation</span><h3>Purification</h3>
            {missing.length ? <p className="warning">Missing {missing.join(" and ")}. Add the inputs to calculate purification.</p>
              : <EquationRenderer terms={data.purification.terms} result={data.purification.result} currency={position.currency} />}
            {missing.map((field) => field === "dividend" || field === "ratio"
              ? <PositionEditForm key={field + position.version} position={position} field={field} notify={notify} /> : null)}
          </section>
          <section className="calculation-card">
            <span className="section-index">02 / Calculation</span><h3>Zakat component</h3>
            {position.price == null ? <p className="warning">A price is needed to calculate this component.</p> :
              <EquationRenderer terms={[
                { label: "Market value", value: data.zakat.base_result, unit: "money", currency: position.currency },
                { label: "Rate", value: data.zakat.rate, unit: "ratio" },
              ]} result={data.zakat.result} currency={position.currency} />}
            <PositionEditForm key={"price" + position.version} position={position} field="price" notify={notify} />
            {data.zakat.portfolio_nisab_status === "below" ? <p className="warning">
              No portfolio zakat due — portfolio below nisab. Component if above threshold: {formatMoney(data.zakat.result, position.currency)}.
            </p> : data.zakat.portfolio_nisab_status === "above" ? <p className="status good receipt-status">
              Portfolio above nisab — zakat due
            </p> : <p className="warning">Portfolio nisab is unknown. Check the gold snapshot and portfolio currency.</p>}
          </section>
          <footer className="receipt-footer">Position {position.id} · Version {position.version}</footer>
        </>}
      </div>
    </aside>
  </div>;
}
