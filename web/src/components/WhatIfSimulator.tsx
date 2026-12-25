import { useEffect, useState, type CSSProperties } from "react";
import Decimal from "decimal.js";
import { useQuery } from "@tanstack/react-query";
import { listSnapshots, previewWhatIf } from "../api/client";
import { SectionHeading } from "./SectionHeading";
import { formatMoney } from "../lib/money";

export function WhatIfSimulator({ currency }: { currency?: string | null }) {
  const snapshots = useQuery({ queryKey: ["snapshots"], queryFn: listSnapshots });
  const snapshot = snapshots.data?.[0];
  const [edited, setEdited] = useState(false);
  const initial = snapshot?.gold_price_per_gram ?? "85";
  const clamp = (value: string) => Decimal.max(40, Decimal.min(250, new Decimal(value))).toString();
  const [draft, setDraft] = useState("85");
  const [debounced, setDebounced] = useState("85");
  const slider = edited ? draft : clamp(initial);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(slider), 350);
    return () => window.clearTimeout(timer);
  }, [slider]);
  const preview = useQuery({
    queryKey: ["whatif", debounced],
    queryFn: () => previewWhatIf(debounced),
    enabled: !!snapshot,
    retry: false,
  });
  const result = slider === debounced ? preview.data : undefined;
  const quoteCurrency = snapshot?.currency ?? currency ?? "USD";
  return <section className="simulator" aria-labelledby="sim-heading">
    <div className="section-heading"><SectionHeading number="04" id="sim-heading">What-if simulator</SectionHeading>
      {result?.nisab_threshold_crossed && <span className="status amber">Crosses nisab</span>}
    </div>
    <p className="feature-copy">Explore a gold-price scenario without changing your saved snapshot.</p>
    <div className="slider-wrap"><label className="slider-head" htmlFor="gold-scenario"><span className="label">Gold price per gram</span>
      <strong className="value">{formatMoney(slider, quoteCurrency)}</strong></label>
    {snapshot && (slider !== debounced || preview.isFetching) && <p className="recalculating" role="status">Recalculating…</p>}
    <input id="gold-scenario" type="range" className="mizan-slider"
      style={{ "--percent": new Decimal(slider).minus(40).div(210).times(100).toString() + "%" } as CSSProperties} min="40" max="250" step="0.01" value={slider}
      onChange={(event) => { setEdited(true); setDraft(event.target.value); }} />
    <div className="slider-bounds"><span>{formatMoney("40", quoteCurrency)}</span><span>{formatMoney("250", quoteCurrency)}</span></div>
    {!snapshot && !snapshots.isLoading && <p className="feature-copy">Save a gold snapshot to preview a scenario.</p>}
    {snapshot && preview.isLoading && <p role="status" className="feature-copy">Calculating scenario…</p>}
    {snapshot && preview.isError && <p className="warning">Scenario unavailable. Check the portfolio and gold snapshot.</p>}
    {result && <div className="scenario-results" aria-live="polite">
      <div><span>Nisab threshold</span><strong>{formatMoney(result.nisab_before, quoteCurrency)} → {formatMoney(result.nisab_after, quoteCurrency)}</strong></div>
      <div><span>Portfolio zakat</span><strong>{formatMoney(result.zakat_before, quoteCurrency)} → {formatMoney(result.zakat_after, quoteCurrency)}</strong></div>
      <div className={new Decimal(result.zakat_delta).isZero() ? "" : "delta-highlight"}><span>Zakat delta</span><strong>{formatMoney(result.zakat_delta, quoteCurrency)}</strong></div>
    </div>}
    </div>
  </section>;
}
