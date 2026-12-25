import { useCallback, useEffect, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import Decimal from "decimal.js";
import { getDerivation, getPortfolio, listPositions, loadSamplePortfolio } from "./api/client";
import { GoldStatus } from "./components/GoldStatus";
import { PortfolioSummary } from "./components/PortfolioSummary";
import { LedgerTable } from "./components/LedgerTable";
import { PositionDrawer } from "./components/PositionDrawer";
import { AddPositionModal } from "./components/AddPositionModal";
import { Allocation } from "./components/Allocation";
import { WhatIfSimulator } from "./components/WhatIfSimulator";

function LedgerMark() {
  return <svg className="dashboard-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <rect width="40" height="40" rx="11" fill="#0f5132" />
    <path d="M10 27V17l10-7 10 7v10M14 27V19l6-4 6 4v8M18 27v-6h4v6M9 30h22"
      stroke="#f5f3ed" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

export default function App() {
  const client = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem("mizan-theme") === "dark"; } catch { return false; }
  });
  const closeDrawer = useCallback(() => setSelectedId(null), []);
  const closeModal = useCallback(() => setAdding(false), []);
  useEffect(() => {
    try { localStorage.setItem("mizan-theme", dark ? "dark" : "light"); } catch { /* storage unavailable */ }
  }, [dark]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const positions = useQuery({ queryKey: ["positions"], queryFn: listPositions });
  const portfolio = useQuery({ queryKey: ["portfolio"], queryFn: getPortfolio });
  const derivations = useQueries({ queries: (positions.data ?? []).map((p) => ({
    queryKey: ["derivation", p.id], queryFn: () => getDerivation(p.id),
  })) });
  const sample = useMutation({
    mutationFn: loadSamplePortfolio,
    onSuccess: async () => {
      await Promise.all(["positions", "portfolio", "derivation", "snapshots", "whatif"].map(
        (key) => client.invalidateQueries({ queryKey: [key] })
      ));
      setToast("Sample portfolio loaded.");
    },
    onError: (error) => setToast(error instanceof Error ? error.message : "Could not load sample portfolio."),
  });
  const selected = positions.data?.find((p) => p.id === selectedId);
  const empty = positions.data?.length === 0;
  const zero = !!portfolio.data && !portfolio.data.mixed_currency && new Decimal(portfolio.data.total_value).isZero();
  const loading = positions.isLoading || derivations.some((q) => q.isLoading);
  const receipts = derivations.map((q) => q.data);
  return <div className="dashboard" data-theme={dark ? "dark" : "light"}>
    <header className="topbar"><div className="topbar-inner">
      <div className="brand"><LedgerMark /><span>Mizan</span></div>
      <div className="header-actions">
        {empty && <button className="view-button" onClick={() => sample.mutate()} disabled={sample.isPending}>Load sample portfolio</button>}
        <button className="view-button" aria-pressed={dark} onClick={() => setDark(!dark)}>{dark ? "Light mode" : "Dark mode"}</button>
      </div>
    </div></header>
    <main className="page">
      <div className="page-heading">
        <div><div className="eyebrow"><span className="heading-rule" /> Portfolio workspace</div>
          <h1>Mizan</h1><p className="page-description">A clear view of holdings, zakat and purification.</p></div>
        <GoldStatus currency={portfolio.data?.currency} />
      </div>
      {portfolio.isError && <p role="alert" className="error">Could not load the portfolio summary.</p>}
      {(empty || zero) && <section className="welcome-card">
        <div><span className="section-index">Getting started</span><h2>Add your first holding</h2>
          <p>Start your ledger with a position or explore with sample holdings.</p></div>
        <div className="welcome-actions"><button className="primary-button" onClick={() => setAdding(true)}>Add position</button>
          <button className="view-button" disabled={sample.isPending} onClick={() => sample.mutate()}>{sample.isPending ? "Loading…" : "Load sample portfolio"}</button></div>
      </section>}
      {positions.data?.some((p) => p.price == null) && <p className="warning" role="status">
        Unpriced holdings are excluded from market value and nisab calculations until a price is added.
      </p>}
      <PortfolioSummary portfolio={portfolio.data} derivations={receipts} loading={loading} />
      <div className="feature-grid">
        <Allocation positions={positions.data ?? []} portfolio={portfolio.data} derivations={receipts} loading={loading} />
        <WhatIfSimulator currency={portfolio.data?.currency} />
      </div>
      <section className="ledger-panel" aria-labelledby="ledger-heading">
        <div className="panel-heading"><div><span className="section-index">Ledger / Holdings</span><h2 id="ledger-heading">Positions</h2></div>
          <div className="header-actions">{positions.data && <span className="count-pill">{positions.data.length} positions</span>}
            <button className="primary-button" onClick={() => setAdding(true)}>Add position</button></div></div>
        {positions.isLoading && <p className="panel-message" role="status">Loading positions…</p>}
        {positions.isError && <div className="panel-message error" role="alert">Could not load positions. <button onClick={() => void positions.refetch()}>Try again</button></div>}
        {positions.data && <LedgerTable positions={positions.data} onSelect={(p) => setSelectedId(p.id)} />}
      </section>
      <footer className="disclaimer"><span className="disclaimer-icon" aria-hidden="true">i</span>
        <p>Decision support only. Verify figures with a qualified Shariah advisor. This tool does not provide a fatwa or investment advice.</p></footer>
    </main>
    {selected && <PositionDrawer position={selected} onClose={closeDrawer} notify={setToast} />}
    {adding && <AddPositionModal onClose={closeModal} notify={setToast} />}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
