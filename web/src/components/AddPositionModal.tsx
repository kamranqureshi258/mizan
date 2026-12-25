import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Decimal from "decimal.js";
import { addPosition, ApiError, listPositions, patchPosition } from "../api/client";
import type { Position } from "../api/types";

const currencies = ["USD", "EUR", "GBP", "CHF", "CAD", "AUD", "JPY", "INR", "SGD", "MYR"];
export function AddPositionModal({ onClose, notify }: { onClose: () => void; notify: (message: string) => void }) {
  const client = useQueryClient();
  const [ticker, setTicker] = useState("");
  const [shares, setShares] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [price, setPrice] = useState("");
  const [dividend, setDividend] = useState("");
  const [ratio, setRatio] = useState("");
  const [hasImported, setHasImported] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);
  const imported = useRef(false);
  const createdRef = useRef<Position | null>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    first.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); previous?.focus(); };
  }, [onClose]);
  const mutation = useMutation({
    mutationFn: async () => {
      let position = createdRef.current;
      if (!position) {
        const existing = await listPositions();
        if (!imported.current) {
          if (existing.some((p) => p.ticker === ticker)) throw new ApiError(409, "duplicate_ticker", "This ticker already exists.");
          await addPosition({ ticker, shares, currency });
          imported.current = true;
          setHasImported(true);
        }
        position = (await listPositions()).find((p) => p.ticker === ticker) ?? null;
        if (!position) throw new Error("Position was created but could not be loaded. Try again.");
        createdRef.current = position;
      }
      const fields = { ...(price ? { price } : {}), ...(dividend ? { dividend } : {}), ...(ratio ? { ratio } : {}) };
      if (Object.keys(fields).length) await patchPosition(position.id, { ...fields, version: position.version });
    },
    onSuccess: async () => {
      await Promise.all(["positions", "portfolio", "derivation", "whatif"].map(
        (key) => client.invalidateQueries({ queryKey: [key] })
      ));
      notify("Position added."); onClose();
    },
    onError: (cause: unknown) => {
      void client.invalidateQueries({ queryKey: ["positions"] });
      void client.invalidateQueries({ queryKey: ["portfolio"] });
      const message = cause instanceof ApiError && cause.status === 409 && !imported.current
        ? "This ticker already exists." : cause instanceof Error ? cause.message : "Could not save position.";
      if (imported.current && cause instanceof ApiError && cause.status === 409) {
        void listPositions().then((rows) => {
          const fresh = rows.find((p) => p.ticker === ticker);
          if (fresh) { createdRef.current = fresh; }
        }).catch(() => {});
      }
      setError(imported.current ? `Position created, but details were not saved. ${message}` : message);
    },
  });
  return <div className="modal-layer"><div className="modal-backdrop" onClick={onClose} />
    <section className="position-modal" role="dialog" aria-modal="true" aria-labelledby="add-heading">
      <div className="feature-heading"><div><span className="section-index">New holding</span><h2 id="add-heading">Add position</h2></div>
        <button className="view-button" onClick={onClose} aria-label="Close add position">×</button></div>
      <form onSubmit={(event) => {
        event.preventDefault(); setError(null);
        if ([shares, price, dividend, ratio].some((v) => v && !/^\d+(\.\d+)?$/.test(v)) || (ratio && new Decimal(ratio).gt(1))) {
          setError("Enter non-negative decimals and a ratio between 0 and 1."); return;
        }
        mutation.mutate();
      }}>
        <div className="form-grid">
          <label>Ticker<input ref={first} value={ticker} disabled={hasImported} required maxLength={10}
            pattern="[A-Z0-9.\-]+" onChange={(e) => setTicker(e.target.value.toUpperCase())} placeholder="AAPL" /></label>
          <label>Shares<input value={shares} disabled={hasImported} onChange={(e) => setShares(e.target.value)} inputMode="decimal" required /></label>
          <label>Currency<select value={currency} disabled={hasImported} onChange={(e) => setCurrency(e.target.value)}>
            {currencies.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Price <small>optional</small><input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" /></label>
          <label>Dividend <small>optional</small><input value={dividend} onChange={(e) => setDividend(e.target.value)} inputMode="decimal" /></label>
          <label>Ratio <small>0–1, optional</small><input value={ratio} onChange={(e) => setRatio(e.target.value)} inputMode="decimal" /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="modal-actions"><button type="button" className="view-button" onClick={onClose}>Cancel</button>
          <button className="primary-button" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Save position"}</button></div>
      </form>
    </section>
  </div>;
}
