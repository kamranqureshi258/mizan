import { useCallback, useEffect, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { getDerivation, getPortfolio, listPositions, loadSamplePortfolio } from "./api/client";
import { GoldStatus } from "./components/GoldStatus";
import { KpiStrip, NisabGauge } from "./components/PortfolioSummary";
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
  return <div data-theme={dark ? "dark" : "light"}>
    <header><div className="wordmark">Mizan</div><div className="gold-meta">
      <GoldStatus currency={portfolio.data?.currency} />
      <button className="btn btn-ghost" aria-pressed={dark} onClick={() => setDark(!dark)}>{dark ? "Light mode" : "Dark mode"}</button>
    </div></header>
    <main className="page">
      <KpiStrip portfolio={portfolio.data} derivations={receipts} loading={loading} />
      <section className="section">
        <div className="section-heading"><SectionHeading number="01" id="ledger-heading">Positions</SectionHeading>
          <span className="section-meta">{positions.data?.length ?? "—"} {positions.data?.length === 1 ? "holding" : "holdings"}</span>
          <button className="btn btn-primary" onClick={() => setAdding(true)}>Add position</button></div>
        {empty && <div className="card"><h3>Add your first holding</h3>
          <button className="btn btn-primary" onClick={() => sample.mutate()} disabled={sample.isPending}>Load sample portfolio</button></div>}
        {positions.isLoading && <p>Loading positionsâ€¦</p>}
        {positions.isError && <p role="alert">Could not load positions. <button className="btn btn-secondary" onClick={() => void positions.refetch()}>Try again</button></p>}
        {positions.data && <LedgerTable positions={positions.data} onSelect={p => setSelectedId(p.id)} />}
        {positions.data?.some(p => p.price == null) && <p>Unpriced holdings are excluded from market value and nisab calculations until a price is added.</p>}
      </section>
      <div className="bottom-grid">
        <div className="card"><NisabGauge portfolio={portfolio.data} derivations={receipts} loading={loading} />
          <WhatIfSimulator currency={portfolio.data?.currency} /></div>
        <div className="card"><Allocation positions={positions.data ?? []} portfolio={portfolio.data} derivations={receipts} loading={loading}
          onAddPrice={() => { const p = positions.data?.find(p => p.price == null) ?? positions.data?.[0]; if (p) setSelectedId(p.id); }}
          onLoadSample={() => sample.mutate()} samplePending={sample.isPending} /></div>
      </div>
      <footer>Decision support only. Verify figures with a qualified Shariah advisor. This tool does not provide a fatwa or investment advice.</footer>
    </main>
    {selected && <PositionDrawer position={selected} onClose={closeDrawer} notify={setToast} />}
    {adding && <AddPositionModal onClose={closeModal} notify={setToast} />}
    {toast && <div role="status">{toast}</div>}
  </div>;
}
