import { useCallback, useEffect, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { getDerivation, getPortfolio, listPositions } from "./api/client";
import { GoldStatus } from "./components/GoldStatus";
import { PortfolioSummary } from "./components/PortfolioSummary";
import { LedgerTable } from "./components/LedgerTable";
import { PositionDrawer } from "./components/PositionDrawer";

function LedgerMark() {
  return <svg className="brand-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <rect width="40" height="40" rx="11" fill="currentColor" />
    <path d="M10 27V17l10-7 10 7v10M14 27V19l6-4 6 4v8M18 27v-6h4v6M9 30h22"
      stroke="#f5f3ed" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

export default function App() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const closeDrawer = useCallback(() => setSelectedId(null), []);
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
  const selected = positions.data?.find((p) => p.id === selectedId);
  return <>
    <header className="topbar"><div className="topbar-inner">
      <div className="brand"><LedgerMark /><span>Mizan</span></div>
      <div className="workspace-label"><span className="workspace-dot" /> Portfolio ledger</div>
    </div></header>
    <main className="page">
      <div className="page-heading">
        <div><div className="eyebrow"><span className="heading-rule" /> Portfolio workspace</div>
          <h1>Mizan</h1><p className="page-description">A clear view of holdings, zakat and purification.</p></div>
        <GoldStatus currency={portfolio.data?.currency} />
      </div>
      {portfolio.isError && <p role="alert" className="error">Could not load the portfolio summary.</p>}
      <PortfolioSummary portfolio={portfolio.data} derivations={derivations.map((q) => q.data)}
        loading={positions.isLoading || derivations.some((q) => q.isLoading)} />
      <section className="ledger-panel" aria-labelledby="ledger-heading">
        <div className="panel-heading"><div><span className="section-index">Ledger / 02</span><h2 id="ledger-heading">Positions</h2></div>
          {positions.data && <span className="count-pill">{positions.data.length} positions</span>}</div>
        {positions.isLoading && <p className="panel-message" role="status">Loading positions…</p>}
        {positions.isError && <div className="panel-message error" role="alert">Could not load positions. <button onClick={() => void positions.refetch()}>Try again</button></div>}
        {positions.data && <LedgerTable positions={positions.data} onSelect={(p) => setSelectedId(p.id)} />}
      </section>
      <footer className="disclaimer"><span className="disclaimer-icon" aria-hidden="true">i</span>
        <p>Decision support only. Verify figures with a qualified Shariah advisor. This tool does not provide a fatwa or investment advice.</p></footer>
    </main>
    {selected && <PositionDrawer position={selected} onClose={closeDrawer} notify={setToast} />}
    {toast && <div className="toast" role="status">{toast}</div>}
  </>;
}
