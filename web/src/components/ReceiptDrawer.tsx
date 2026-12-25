import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Decimal from "decimal.js";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, patchPosition } from "../api/client";
import type { Derivation, Position, PositionPatch, Term } from "../api/types";
import { formatMoney, formatRatio, formatShares } from "../lib/money";

interface ReceiptDrawerProps {
  position: Position;
  derivation: Derivation | undefined;
  focusPrice: boolean;
  onClose: () => void;
  onSaved?: (ticker: string) => void;
}

function formatTerm(term: Term): string {
  if (term.unit === "money") {
    return formatMoney(term.value, term.currency);
  }
  if (term.unit === "ratio") {
    return formatRatio(term.value);
  }
  if (term.unit === "percent") {
    return `${term.value}%`;
  }
  return formatShares(term.value);
}

export function ReceiptDrawer({
  position,
  derivation,
  focusPrice,
  onClose,
  onSaved,
}: ReceiptDrawerProps) {
  const queryClient = useQueryClient();
  const priceInputRef = useRef<HTMLInputElement>(null);

  const [shares, setShares] = useState(position.shares);
  const [price, setPrice] = useState(position.price ?? "");
  const [dividend, setDividend] = useState("");
  const [ratio, setRatio] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setShares(position.shares);
    setPrice(position.price ?? "");
    setDividend("");
    setRatio("");
    setError(null);
  }, [position.id]);

  useEffect(() => {
    if (focusPrice) {
      priceInputRef.current?.focus();
    }
  }, [focusPrice, position.id]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const patch: PositionPatch = { version: position.version };
    if (shares.trim() !== "" && shares.trim() !== position.shares) {
      patch.shares = shares.trim();
    }
    if (price.trim() !== "" && price.trim() !== (position.price ?? "")) {
      patch.price = price.trim();
    }
    if (dividend.trim() !== "") {
      patch.dividend = dividend.trim();
    }
    if (ratio.trim() !== "") {
      patch.ratio = ratio.trim();
    }

    if (
      patch.shares === undefined &&
      patch.price === undefined &&
      patch.dividend === undefined &&
      patch.ratio === undefined
    ) {
      return;
    }

    setSaving(true);
    try {
      await patchPosition(position.id, patch);
      await queryClient.invalidateQueries({ queryKey: ["positions"] });
      await queryClient.invalidateQueries({ queryKey: ["portfolio"] });
      await queryClient.invalidateQueries({ queryKey: ["derivation", position.id] });
      setDividend("");
      setRatio("");
      onSaved?.(position.ticker);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError(
          "Conflict: this position was modified elsewhere. Your draft values are preserved.",
        );
      } else {
        setError(err instanceof Error ? err.message : "Could not update position.");
      }
    } finally {
      setSaving(false);
    }
  }

  const purif = derivation?.purification;
  const zakat = derivation?.zakat;

  const draftPreview = useMemo(() => {
    const hasDraftChange =
      shares.trim() !== position.shares ||
      price.trim() !== (position.price ?? "") ||
      dividend.trim() !== "" ||
      ratio.trim() !== "";
    if (!hasDraftChange) return null;

    try {
      const s = shares.trim() ? new Decimal(shares.trim()) : null;
      const p = price.trim() ? new Decimal(price.trim()) : null;
      const d = dividend.trim() ? new Decimal(dividend.trim()) : null;
      const r = ratio.trim() ? new Decimal(ratio.trim()) : null;

      const marketVal = s && p ? s.times(p).toFixed(2) : null;
      const baseZakat = s && p ? s.times(p).times("0.025").toFixed(2) : null;
      const purifVal = d && r ? d.times(r).toFixed(2) : null;

      if (!marketVal && !purifVal) return null;
      return { marketVal, baseZakat, purifVal };
    } catch {
      return null;
    }
  }, [shares, price, dividend, ratio, position.shares, position.price]);

  return (
    <div
      className="drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label={`${position.ticker} receipt`}
      >
        <div className="drawer-header">
          <div>
            <h2 className="drawer-title mono">{position.ticker}</h2>
            {derivation?.as_of && (
              <div className="kpi-sub mono">As of {derivation.as_of}</div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            aria-label="Close receipt drawer"
          >
            ✕
          </button>
        </div>

        <div className="drawer-body">
          {/* Purification */}
          <section>
            <h3 className="drawer-section-title">Purification</h3>
            {purif ? (
              <>
                {purif.terms.map((term) => (
                  <div key={term.label} className="receipt-row">
                    <span className="receipt-row-label">{term.label}</span>
                    <span className="tabular">{formatTerm(term)}</span>
                  </div>
                ))}
                {purif.missing_inputs.length > 0 && (
                  <div className="banner-warning" role="status" style={{ marginTop: 8 }}>
                    Missing inputs: {purif.missing_inputs.join(", ")}
                  </div>
                )}
                <div className="receipt-result-row">
                  <span>Purification owed</span>
                  <span className="tabular">
                    {purif.missing_inputs.length > 0
                      ? "—"
                      : formatMoney(purif.result, purif.currency)}
                  </span>
                </div>
              </>
            ) : (
              <div className="kpi-sub">Loading derivation…</div>
            )}
          </section>

          {/* Zakat */}
          <section>
            <h3 className="drawer-section-title">Zakat</h3>
            {zakat ? (
              <>
                <div className="receipt-row">
                  <span className="receipt-row-label">Base zakat</span>
                  <span className="tabular">
                    {zakat.inputs_complete
                      ? formatMoney(zakat.base_result, zakat.currency)
                      : "—"}
                  </span>
                </div>
                <div className="receipt-row">
                  <span className="receipt-row-label">Rate</span>
                  <span className="tabular">{formatRatio(zakat.rate)}</span>
                </div>
                <div className="receipt-row">
                  <span className="receipt-row-label">Portfolio nisab</span>
                  <span className="tabular">{zakat.portfolio_nisab_status}</span>
                </div>
                {(!zakat.inputs_complete || zakat.missing_inputs.length > 0) && (
                  <div className="banner-warning" role="status" style={{ marginTop: 8 }}>
                    Missing inputs: {zakat.missing_inputs.join(", ") || "incomplete"}
                  </div>
                )}
                {zakat.portfolio_nisab_reason && (
                  <div className="banner-warning" role="status" style={{ marginTop: 8 }}>
                    {zakat.portfolio_nisab_reason}
                  </div>
                )}
                <div className="receipt-result-row">
                  <span>Zakat due</span>
                  <span className="tabular">
                    {!zakat.inputs_complete
                      ? "—"
                      : zakat.portfolio_nisab_status === "below"
                        ? formatMoney("0.00", zakat.currency)
                        : formatMoney(zakat.portfolio_zakat_due ?? zakat.result, zakat.currency)}
                  </span>
                </div>
              </>
            ) : (
              <div className="kpi-sub">Loading derivation…</div>
            )}
          </section>

          {/* Inline edit */}
          <section>
            <h3 className="drawer-section-title">Edit inputs</h3>
            <form onSubmit={handleSave}>
              <div className="edit-grid">
                <div>
                  <label className="field-label" htmlFor="edit-price">
                    Price ({position.currency})
                  </label>
                  <input
                    ref={priceInputRef}
                    id="edit-price"
                    className="input input-sm tabular"
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 185.50"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="edit-shares">
                    Shares
                  </label>
                  <input
                    id="edit-shares"
                    className="input input-sm tabular"
                    type="text"
                    inputMode="decimal"
                    value={shares}
                    onChange={(e) => setShares(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="edit-dividend">
                    Dividend ({position.currency})
                  </label>
                  <input
                    id="edit-dividend"
                    className="input input-sm tabular"
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 120.00"
                    value={dividend}
                    onChange={(e) => setDividend(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="edit-ratio">
                    Non-permissible ratio
                  </label>
                  <input
                    id="edit-ratio"
                    className="input input-sm tabular"
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 0.025"
                    value={ratio}
                    onChange={(e) => setRatio(e.target.value)}
                  />
                </div>
              </div>

              {draftPreview && (
                <div className="draft-preview" aria-live="polite">
                  <span className="kpi-sub">Live draft preview</span>
                  {draftPreview.marketVal && (
                    <div className="receipt-row" style={{ borderBottom: "none", padding: "2px 0" }}>
                      <span className="receipt-row-label">Market value</span>
                      <span className="tabular">
                        {formatMoney(draftPreview.marketVal, position.currency)}
                      </span>
                    </div>
                  )}
                  {draftPreview.baseZakat && (
                    <div className="receipt-row" style={{ borderBottom: "none", padding: "2px 0" }}>
                      <span className="receipt-row-label">Base zakat (2.5%)</span>
                      <span className="tabular">
                        {formatMoney(draftPreview.baseZakat, position.currency)}
                      </span>
                    </div>
                  )}
                  {draftPreview.purifVal && (
                    <div className="receipt-row" style={{ borderBottom: "none", padding: "2px 0" }}>
                      <span className="receipt-row-label">Purification</span>
                      <span className="tabular">
                        {formatMoney(draftPreview.purifVal, position.currency)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {error && (
                <div className="banner-error" role="alert" style={{ marginTop: 12 }}>
                  {error}
                </div>
              )}

              <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  Close
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Saving…" : "Save changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      </aside>
    </div>
  );
}
