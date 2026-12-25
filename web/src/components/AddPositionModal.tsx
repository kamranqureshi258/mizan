import { FormEvent, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { addPosition, ApiError, listPositions, patchPosition } from "../api/client";
import type { PositionPatch } from "../api/types";

interface AddPositionModalProps {
  existingCurrency: string | null;
  onClose: () => void;
}

export function AddPositionModal({ existingCurrency, onClose }: AddPositionModalProps) {
  const queryClient = useQueryClient();
  const currencyLocked = Boolean(existingCurrency);

  const [ticker, setTicker] = useState("");
  const [shares, setShares] = useState("");
  const [currency, setCurrency] = useState(existingCurrency ?? "USD");
  const [price, setPrice] = useState("");
  const [dividend, setDividend] = useState("");
  const [ratio, setRatio] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanTicker = ticker.trim().toUpperCase();
    const cleanShares = shares.trim();
    const cleanCurrency = currency.trim().toUpperCase();

    if (!/^[A-Z0-9.\-]+$/.test(cleanTicker)) {
      setError("Ticker must contain only letters, numbers, dots, or hyphens.");
      return;
    }
    if (!/^[A-Z]{3}$/.test(cleanCurrency)) {
      setError("Currency must be a 3-letter code (e.g. USD).");
      return;
    }

    setSubmitting(true);
    try {
      await addPosition({
        ticker: cleanTicker,
        shares: cleanShares,
        currency: cleanCurrency,
      });

      const hasOptional =
        price.trim() !== "" || dividend.trim() !== "" || ratio.trim() !== "";

      if (hasOptional) {
        const updatedPositions = await listPositions();
        const created = updatedPositions.find((p) => p.ticker.toUpperCase() === cleanTicker);
        if (created) {
          const patch: PositionPatch = { version: created.version ?? 0 };
          if (price.trim() !== "") patch.price = price.trim();
          if (dividend.trim() !== "") patch.dividend = dividend.trim();
          if (ratio.trim() !== "") patch.ratio = ratio.trim();
          await patchPosition(created.id, patch);
        }
      }

      await queryClient.invalidateQueries({ queryKey: ["positions"] });
      await queryClient.invalidateQueries({ queryKey: ["portfolio"] });
      await queryClient.invalidateQueries({ queryKey: ["derivation"] });
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.code === "duplicate_ticker") {
          setError("Ticker already in your portfolio");
        } else if (err.status === 422 && err.code === "mixed_currency_unsupported") {
          setError("All holdings must share one currency");
        } else if (err.status === 409) {
          setError("Position could not be saved");
        } else {
          setError(err.message || "Position could not be saved");
        }
      } else {
        setError(err instanceof Error ? err.message : "Position could not be saved");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Add position"
      >
        <div className="modal-header">
          <h2 className="modal-title">Add position</h2>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div>
            <label className="field-label" htmlFor="add-ticker">
              Ticker
            </label>
            <input
              id="add-ticker"
              className="input mono"
              type="text"
              required
              autoFocus
              pattern="^[A-Za-z0-9.\-]+$"
              placeholder="AAPL"
              value={ticker}
              onChange={(e) => setTicker(e.target.value.toUpperCase())}
            />
          </div>

          <div className="modal-row-2">
            <div>
              <label className="field-label" htmlFor="add-shares">
                Shares
              </label>
              <input
                id="add-shares"
                className="input tabular"
                type="number"
                step="any"
                min="0"
                required
                placeholder="10"
                value={shares}
                onChange={(e) => setShares(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label" htmlFor="add-currency">
                Currency
              </label>
              <input
                id="add-currency"
                className="input mono"
                type="text"
                required
                maxLength={3}
                readOnly={currencyLocked}
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              />
            </div>
          </div>

          <div className="modal-row-2">
            <div>
              <label className="field-label" htmlFor="add-price">
                Price (optional)
              </label>
              <input
                id="add-price"
                className="input tabular"
                type="number"
                step="any"
                min="0"
                placeholder="185.50"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label" htmlFor="add-dividend">
                Dividend (optional)
              </label>
              <input
                id="add-dividend"
                className="input tabular"
                type="number"
                step="any"
                min="0"
                placeholder="0.00"
                value={dividend}
                onChange={(e) => setDividend(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="add-ratio">
              Non-permissible ratio (optional)
            </label>
            <input
              id="add-ratio"
              className="input tabular"
              type="number"
              step="any"
              min="0"
              max="1"
              placeholder="0.025"
              value={ratio}
              onChange={(e) => setRatio(e.target.value)}
            />
          </div>

          {error && (
            <div className="banner-error" role="alert">
              {error}
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Adding…" : "Add position"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
