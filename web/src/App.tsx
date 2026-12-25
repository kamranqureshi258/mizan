import { useCallback, useEffect, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { getDerivation, getPortfolio, listPositions, loadSamplePortfolio } from "./api/client";
import { GoldStatus } from "./components/GoldStatus";
import { PortfolioSummary } from "./components/PortfolioSummary";
import { LedgerTable } from "./components/LedgerTable";
import { PositionDrawer } from "./components/PositionDrawer";
import { AddPositionModal } from "./components/AddPositionModal";
import { Allocation } from "./components/Allocation";
import { WhatIfSimulator } from "./components/WhatIfSimulator";
import { SectionHeading } from "./components/SectionHeading";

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
  const loading = positions.isLoading || derivations.some((q) => q.isLoading);
  const receipts = derivations.map((q) => q.data);
  return <div className="dashboard" data-theme={dark ? "dark" : "light"}>
    <header className="topbar"><div className="topbar-inner">
      <h1 className="wordmark">Mizan</h1>
      <div className="header-actions">
        <GoldStatus currency={portfolio.data?.currency} />
        <button className="ghost-button" aria-pressed={dark} onClick={() => setDark(!dark)}>{dark ? "Light mode" : "Dark mode"}</button>
      </div>
    </div></header>
    <main className="page">
      <div className="report-layout">
        <div className="report-main">
          <section className="ledger-panel" aria-labelledby="ledger-heading">
            <div className="panel-heading"><SectionHeading number="01" id="ledger-heading">Positions</SectionHeading>
              <div className="header-actions"><span className="count-text">{positions.data?.length ?? "—"} holdings</span>
                <button className="primary-button" onClick={() => setAdding(true)}>Add position</button></div></div>
            {empty && <div className="welcome-card">
              <h3>Add your first holding</h3><p>Explore the ledger with a sample portfolio.</p>
              <button className="primary-button" onClick={() => sample.mutate()} disabled={sample.isPending}>
                {sample.isPending ? "Loading…" : "Load sample portfolio"}</button>
            </div>}
            {positions.isLoading && <p className="panel-message" role="status">Loading positions…</p>}
            {positions.isError && <div className="panel-message error" role="alert">Could not load positions. <button onClick={() => void positions.refetch()}>Try again</button></div>}
            {positions.data && <LedgerTable positions={positions.data} onSelect={(p) => setSelectedId(p.id)} />}
            {positions.data?.some((p) => p.price == null) && <p className="notice" role="status">
              Unpriced holdings are excluded from market value and nisab calculations until a price is added.</p>}
          </section>
          <Allocation positions={positions.data ?? []} portfolio={portfolio.data} derivations={receipts} loading={loading}
            onAddPrice={() => {
              const unpriced = positions.data?.find((p) => p.price == null) ?? positions.data?.[0];
              if (unpriced) setSelectedId(unpriced.id);
            }} onLoadSample={() => sample.mutate()} samplePending={sample.isPending} />
        </div>
        <aside className="report-side" aria-label="Portfolio analysis">
          {portfolio.isError && <p role="alert" className="error">Could not load the portfolio summary.</p>}
          <PortfolioSummary portfolio={portfolio.data} derivations={receipts} loading={loading} />
          <WhatIfSimulator currency={portfolio.data?.currency} />
        </aside>
      </div>
      <footer className="disclaimer">Decision support only. Verify figures with a qualified Shariah advisor. This tool does not provide a fatwa or investment advice.</footer>
    </main>
    {selected && <PositionDrawer position={selected} onClose={closeDrawer} notify={setToast} />}
    {adding && <AddPositionModal onClose={closeModal} notify={setToast} />}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
