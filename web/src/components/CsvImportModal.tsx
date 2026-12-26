import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { listPositions, patchPosition } from "../api/client";

type Row = {
  ticker: string;
  shares: string;
  currency: string;
  price?: string;
  dividend?: string;
  ratio?: string;
};
type Issue = { row: number; ticker: string; message: string };

const columns = ["ticker", "shares", "currency", "price", "dividend", "ratio"];
const numeric = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

export function parsePortfolioCsv(text: string): { rows: Row[]; issues: Issue[] } {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  while (lines.length && !lines[lines.length - 1]?.trim()) lines.pop();
  const headers = (lines.shift() ?? "").split(",").map((s) => s.trim().toLowerCase());
  if (!["ticker", "shares", "currency"].every((c) => headers.includes(c)) ||
      new Set(headers).size !== headers.length || headers.some((c) => !columns.includes(c))) {
    throw new Error("Use headers ticker, shares, currency and optionally price, dividend, ratio.");
  }
  const rows: Row[] = [];
  const issues: Issue[] = [];
  lines.forEach((line, index) => {
    if (!line.trim()) return;
    const cells = line.split(",").map((s) => s.trim());
    const get = (key: string) => cells[headers.indexOf(key)] ?? "";
    const ticker = get("ticker").toUpperCase();
    const shares = get("shares");
    const currency = get("currency").toUpperCase();
    const row: Row = { ticker, shares, currency };
    let message = "";
    if (cells.length !== headers.length) message = "Column count does not match the header.";
    else if (!/^[A-Z0-9.\-]{1,10}$/.test(ticker)) message = "Invalid ticker.";
    else if (!/^[A-Z]{3}$/.test(currency)) message = "Invalid currency.";
    else if (!numeric.test(shares)) message = "Shares must be a nonnegative decimal.";
    for (const field of ["price", "dividend", "ratio"] as const) {
      const value = get(field);
      if (!value) continue;
      if (!numeric.test(value)) message = field + " must be a nonnegative decimal.";
      else if (field === "ratio" && !/^0*(?:0(?:\.\d*)?|1(?:\.0*)?)$|^\.\d+$/.test(value)) {
        message = "Ratio must be between 0 and 1.";
      }
      row[field] = value;
    }
    if (message) issues.push({ row: index + 2, ticker, message });
    else rows.push(row);
  });
  return { rows, issues };
}

async function importRequest<T>(path: string, rows: Row[]): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(rows.map(({ ticker, shares, currency }) => ({ ticker, shares, currency }))),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.detail?.message ?? body?.detail?.code ??
      (typeof body?.detail === "string" ? body.detail : `Import failed (${response.status}).`));
  }
  return body as T;
}

export function CsvImportModal({ existingCurrency, onClose }: {
  existingCurrency: string | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewed, setPreviewed] = useState(false);
  const [validCount, setValidCount] = useState(0);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, busy]);

  function changeText(value: string) {
    setText(value);
    setPreviewed(false);
    setRows([]);
    setIssues([]);
    setError("");
  }

  async function preview() {
    setBusy(true);
    setError("");
    setPreviewed(false);
    try {
      const parsed = parsePortfolioCsv(text);
      setRows(parsed.rows);
      setIssues(parsed.issues);
      if (!parsed.rows.length) throw new Error("No valid positions found.");
      const currencies = new Set(parsed.rows.map((row) => row.currency));
      if (currencies.size > 1 || (existingCurrency && !currencies.has(existingCurrency))) {
        throw new Error("All holdings must use the portfolio currency.");
      }
      const result = await importRequest<{ valid: unknown[]; errors: Issue[] }>("/api/import/preview", parsed.rows);
      setValidCount(result.valid.length);
      setIssues([...parsed.issues, ...result.errors.map((issue) => ({
        ...issue, row: issue.row + 2,
      }))]);
      setPreviewed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed.");
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    setBusy(true);
    setError("");
    let committed = false;
    try {
      const before = await listPositions();
      const existing = new Set(before.map((p) => p.ticker.toUpperCase()));
      const duplicates = rows.filter((row) => existing.has(row.ticker));
      if (duplicates.length) {
        throw new Error("Already in portfolio: " + duplicates.map((r) => r.ticker).join(", ") + ". Remove these rows before importing.");
      }
      await importRequest("/api/import/commit", rows);
      committed = true;
      setPreviewed(false);
      const after = await listPositions();
      const previousIds = new Set(before.map((p) => p.id));
      for (const row of rows) {
        if (row.price === undefined && row.dividend === undefined && row.ratio === undefined) continue;
        const matches = after.filter((p) => p.ticker === row.ticker && !previousIds.has(p.id));
        const match = matches[0];
        if (matches.length !== 1 || !match) throw new Error("Could not uniquely identify " + row.ticker + " for update.");
        const patch: { version: number; price?: string; dividend?: string; ratio?: string } = { version: match.version };
        if (row.price !== undefined) patch.price = row.price;
        if (row.dividend !== undefined) patch.dividend = row.dividend;
        if (row.ratio !== undefined) patch.ratio = row.ratio;
        await patchPosition(match.id, patch);
      }
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Import failed.";
      setError(committed ? "Positions were imported, but some details may need editing. " + message : message);
    } finally {
      if (committed) {
        await Promise.all(["positions", "portfolio", "derivation"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] })));
      }
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-panel" role="dialog" aria-modal="true" aria-label="Import CSV"
        style={{ maxHeight: "90vh", overflowY: "auto" }}>
        <div className="modal-header">
          <h2 className="modal-title">Import CSV</h2>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy} aria-label="Close">✕</button>
        </div>
        <div className="modal-form">
          <label className="field-label">CSV file
            <input type="file" accept=".csv,text/csv" className="input" disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try { changeText(await file.text()); }
                catch { setError("Could not read the CSV file."); }
              }} />
          </label>
          <label className="field-label">Or paste CSV
            <textarea className="input mono" rows={5} value={text} disabled={busy}
              placeholder={"ticker,shares,currency,price,dividend,ratio\nAAPL,10,USD,230,10,0.0102"}
              onChange={(e) => changeText(e.target.value)} />
          </label>
          {issues.length > 0 && <div className="banner-error" role="alert">
            {issues.map((issue, i) => <div key={i}>Row {issue.row} {issue.ticker}: {issue.message}</div>)}
          </div>}
          {previewed && <div className="table-wrap">
            <p>{validCount} valid rows</p>
            <table className="holdings-table"><thead><tr><th>Ticker</th><th>Shares</th><th>Currency</th></tr></thead>
              <tbody>{rows.map((row, i) => <tr key={i}><td>{row.ticker}</td><td>{row.shares}</td><td>{row.currency}</td></tr>)}</tbody>
            </table>
          </div>}
          {error && <div className="banner-error" role="alert">{error}</div>}
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
            {!previewed ? <button type="button" className="btn btn-primary" onClick={preview} disabled={busy || !text.trim()}>Preview</button>
              : <button type="button" className="btn btn-primary" onClick={commit} disabled={busy || issues.length > 0}>
                {busy ? "Importing…" : `Import ${rows.length} positions`}
              </button>}
          </div>
        </div>
      </div>
    </div>
  );
}
