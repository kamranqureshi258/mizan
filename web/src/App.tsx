import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listPositions } from "./api/client";
import { GoldPriceControl } from "./components/GoldPriceControl";
import { LedgerTable } from "./components/LedgerTable";
import { PositionDrawer } from "./components/PositionDrawer";

function LedgerMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="11" fill="currentColor" />
      <path d="M10 27V17l10-7 10 7v10M14 27V19l6-4 6 4v8M18 27v-6h4v6M9 30h22"
        stroke="#f5f3ed" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function App() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const closeDrawer = useCallback(() => setSelectedId(null), []);
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["positions"], queryFn: listPositions,
  });
  const selected = data?.find((position) => position.id === selectedId);
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand"><LedgerMark /><span>Mizan</span></div>
          <div className="workspace-label"><span className="workspace-dot" /> Local workspace</div>
        </div>
      </header>
      <main className="page">
        <div className="page-heading">
          <div className="eyebrow"><span className="heading-rule" /> Portfolio workspace</div>
          <h1>Mizan</h1>
          <p className="page-description">Review holdings and explore their zakat and purification calculations.</p>
        </div>
        <section className="ledger-panel" aria-labelledby="ledger-heading">
          <div className="panel-heading">
            <div><span className="section-index">LEDGER / 01</span><h2 id="ledger-heading">Positions</h2></div>
            {data && <span className="count-pill">{data.length} {data.length === 1 ? "position" : "positions"}</span>}
          </div>
          <GoldPriceControl />
          {isLoading && <p className="panel-message" role="status">Loading positionsâ€¦</p>}
          {error && <div className="panel-message error" role="alert">
            Could not reach the API. <button onClick={() => void refetch()}>Try again</button>
          </div>}
          {data && <LedgerTable positions={data} onSelect={(position) => setSelectedId(position.id)} />}
          {isFetching && !isLoading && <span className="refresh-note" role="status">Refreshingâ€¦</span>}
        </section>
        <footer className="disclaimer">
          <span className="disclaimer-icon" aria-hidden="true">i</span>
          <p>Decision support only. Verify figures with a qualified Shariah advisor. This tool does not provide a fatwa or investment advice.</p>
        </footer>
      </main>
      {selected && <PositionDrawer position={selected} onClose={closeDrawer} />}
    </>
  );
}
