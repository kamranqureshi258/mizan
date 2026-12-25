import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listSnapshots, refreshGold } from "../api/client";
import { formatMoney } from "../lib/money";

export function GoldStatus({ currency }: { currency?: string | null }) {
  const client = useQueryClient();
  const snapshots = useQuery({ queryKey: ["snapshots"], queryFn: listSnapshots });
  const refresh = useMutation({
    mutationFn: refreshGold,
    onSuccess: async () => {
      await Promise.all(["snapshots", "positions", "derivation", "portfolio", "whatif"].map(
        (key) => client.invalidateQueries({ queryKey: [key] })
      ));
    },
  });
  const latest = snapshots.data?.[0];
  return (
    <div className="gold-meta">
      <span className="gold-quote">
        {snapshots.isLoading ? "Loading gold price…" : latest
          ? `gold ${formatMoney(latest.gold_price_per_gram, latest.currency ?? currency ?? undefined)}/g · ${latest.as_of}`
          : "gold unavailable"}
      </span>
      <button className="btn btn-secondary" disabled={refresh.isPending} onClick={() => refresh.mutate()}>
        {refresh.isPending ? "Refreshing…" : "Refresh"}
      </button>
      {refresh.isError && <span className="error" role="alert">Gold refresh failed. Try again later.</span>}
    </div>
  );
}
