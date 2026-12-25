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
    <main className="page">
      <div className="page-header"><div><h1>Portfolio</h1><p className="muted">{portfolio.data?.as_of ? `As of ${portfolio.data.as_of}` : "No snapshot"} · {portfolio.data?.ruleset ?? "aaoifi_long_term"}</p></div>
        <div className="header-actions"><GoldStatus currency={portfolio.data?.currency} />
          <button className="ghost" aria-pressed={dark} onClick={() => setDark(!dark)}>{dark ? "Light mode" : "Dark mode"}</button>
          <button className="primary" onClick={() => setAdding(true)}>Add position</button></div></div>
      <KpiStrip portfolio={portfolio.data} derivations={receipts} loading={loading} />
      <section className="card section">
        <div className="section-heading"><h2>Holdings</h2><span className="muted">{positions.data?.length ?? "—"} holdings</span></div>
        {empty && <div className="empty-box"><p>No holdings yet</p><button className="primary" onClick={() => sample.mutate()} disabled={sample.isPending}>Load sample portfolio</button></div>}
        {positions.isLoading && <p>Loading positions…</p>}
        {positions.isError && <p role="alert">Could not load positions. <button onClick={() => void positions.refetch()}>Try again</button></p>}
        {positions.data?.length ? <>
          {positions.data.some(p => p.price == null) && <p className="notice">{positions.data.filter(p => p.price == null).length} holding(s) have no price — excluded from value and nisab</p>}
          <LedgerTable positions={positions.data} derivations={receipts} onSelect={p => setSelectedId(p.id)} />
        </> : null}
      </section>
      <div className="bottom-grid">
        <div className="card"><WhatIfSimulator currency={portfolio.data?.currency} /></div>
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
