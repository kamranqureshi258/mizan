import { useEffect, useMemo, useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { getDerivation, getPortfolio, listPositions, listSnapshots, loadSamplePortfolio, refreshGold } from "./api/client";
import type { Derivation } from "./api/types";
import { AddPositionModal } from "./components/AddPositionModal";
import { AllocationDonut } from "./components/AllocationDonut";
import { CommandPalette } from "./components/CommandPalette";
import { HoldingsTable } from "./components/HoldingsTable";
import { KpiStrip } from "./components/KpiStrip";
import { ReceiptDrawer } from "./components/ReceiptDrawer";
import { WhatIfSimulator } from "./components/WhatIfSimulator";

export type Theme = "light" | "dark";

function readInitialTheme(): Theme {
  try {
    const saved = window.localStorage.getItem("mizan-theme");
    return saved === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export default function App() {
  const queryClient = useQueryClient();
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [receiptTarget, setReceiptTarget] = useState<{ id: string; focusPrice: boolean } | null>(
    null,
  );
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
  }

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === "n" && !receiptTarget && !addModalOpen && !paletteOpen) {
        e.preventDefault();
        setAddModalOpen(true);
      } else if (e.key.toLowerCase() === "t" && !receiptTarget && !addModalOpen && !paletteOpen) {
        e.preventDefault();
        setTheme((t) => (t === "dark" ? "light" : "dark"));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [receiptTarget, addModalOpen, paletteOpen]);

  useEffect(() => {
    if (theme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    try {
      window.localStorage.setItem("mizan-theme", theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const portfolioQuery = useQuery({
    queryKey: ["portfolio"],
    queryFn: getPortfolio,
  });

  const positionsQuery = useQuery({
    queryKey: ["positions"],
    queryFn: listPositions,
  });

  const snapshotsQuery = useQuery({
    queryKey: ["snapshots"],
    queryFn: listSnapshots,
  });

  async function handleRefreshGold() {
    setRefreshing(true);
    try {
      await refreshGold();
      await queryClient.invalidateQueries({ queryKey: ["snapshots"] });
      await queryClient.invalidateQueries({ queryKey: ["portfolio"] });
      await queryClient.invalidateQueries({ queryKey: ["derivation"] });
      showToast("Gold price refreshed");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleLoadSample() {
    setLoadingSample(true);
    try {
      await loadSamplePortfolio();
      await queryClient.invalidateQueries({ queryKey: ["positions"] });
      await queryClient.invalidateQueries({ queryKey: ["portfolio"] });
      await queryClient.invalidateQueries({ queryKey: ["derivation"] });
      showToast("Sample portfolio loaded");
    } finally {
      setLoadingSample(false);
    }
  }

  function handleAddPriceShortcut() {
    const firstUnpriced = positions.find((p) => p.price == null);
    if (firstUnpriced) {
      setReceiptTarget({ id: firstUnpriced.id, focusPrice: true });
    } else {
      setAddModalOpen(true);
    }
  }

  const portfolio = portfolioQuery.data;
  const positions = positionsQuery.data ?? [];
  const latestSnapshot = snapshotsQuery.data?.[0] ?? null;

  const derivationQueries = useQueries({
    queries: positions.map((pos) => ({
      queryKey: ["derivation", pos.id],
      queryFn: () => getDerivation(pos.id),
    })),
  });

  const derivations = useMemo(() => {
    const map: Record<string, Derivation | undefined> = {};
    positions.forEach((pos, idx) => {
      map[pos.id] = derivationQueries[idx]?.data;
    });
    return map;
  }, [positions, derivationQueries]);

  return (
    <div>
      <header className="app-header">
        <div className="header-left">
          <span className="wordmark">Mizan</span>
          <button
            type="button"
            className="kbd-pill"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open command palette"
          >
            ⌘K
          </button>
        </div>
        <div className="header-right">
          {latestSnapshot && (
            <span className="gold-meta">
              <span className="mono">
                ${Number(latestSnapshot.gold_price_per_gram).toFixed(2)}/g
              </span>
              <span className="mono">{latestSnapshot.as_of}</span>
            </span>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleRefreshGold}
            disabled={refreshing}
          >
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? "Light" : "Dark"}
          </button>
        </div>
      </header>
      <main className="app-container">
        <div className="portfolio-header">
          <div>
            <h1 className="portfolio-title">Portfolio</h1>
            <p className="portfolio-subtitle">
              {portfolio?.as_of
                ? `As of ${portfolio.as_of} · ${portfolio.ruleset ?? "aaoifi_long_term"}`
                : `${positions.length} holdings`}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setAddModalOpen(true)}
          >
            Add position
          </button>
        </div>
        <KpiStrip portfolio={portfolio} positions={positions} derivations={derivations} />
        <HoldingsTable
          positions={positions}
          portfolio={portfolio}
          derivations={derivations}
          loadingSample={loadingSample}
          onLoadSample={handleLoadSample}
          onOpenReceipt={(id, focusPrice = false) => setReceiptTarget({ id, focusPrice })}
        />
        <div className="analytics-grid">
          <WhatIfSimulator
            portfolio={portfolio}
            snapshotGoldPrice={latestSnapshot?.gold_price_per_gram ?? null}
          />
          <AllocationDonut
            positions={positions}
            currency={portfolio?.currency}
            onAddPrice={handleAddPriceShortcut}
            onSelectPosition={(id) => setReceiptTarget({ id, focusPrice: false })}
          />
        </div>
      </main>

      {receiptTarget && (() => {
        const targetPos = positions.find((p) => p.id === receiptTarget.id);
        if (!targetPos) return null;
        return (
          <ReceiptDrawer
            position={targetPos}
            derivation={derivations[targetPos.id]}
            focusPrice={receiptTarget.focusPrice}
            onClose={() => setReceiptTarget(null)}
            onSaved={(ticker) => showToast(`Updated ${ticker}`)}
          />
        );
      })()}

      {addModalOpen && (
        <AddPositionModal
          existingCurrency={positions[0]?.currency ?? portfolio?.currency ?? null}
          onClose={() => setAddModalOpen(false)}
        />
      )}

      {paletteOpen && (
        <CommandPalette
          positions={positions}
          theme={theme}
          onClose={() => setPaletteOpen(false)}
          onOpenReceipt={(id, focusPrice) => setReceiptTarget({ id, focusPrice })}
          onAddPosition={() => setAddModalOpen(true)}
          onRefreshGold={handleRefreshGold}
          onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        />
      )}

      {toast && (
        <div className="toast-pill" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
