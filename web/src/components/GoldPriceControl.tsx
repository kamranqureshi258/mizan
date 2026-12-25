import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, saveGoldPrice } from "../api/client";

export function GoldPriceControl() {
  const client = useQueryClient();
  const [gold, setGold] = useState("");
  const [saved, setSaved] = useState(false);
  const mutation = useMutation({
    mutationFn: () => saveGoldPrice(gold),
    onSuccess: async () => {
      setSaved(true);
      await Promise.all(["positions", "derivation", "portfolio"].map(
        (key) => client.invalidateQueries({ queryKey: [key] })
      ));
    },
  });
  return (
    <form className="gold-control" onSubmit={(event) => {
      event.preventDefault();
      setSaved(false);
      mutation.mutate();
    }}>
      <label htmlFor="gold-price">Gold price per gram</label>
      <div className="input-row">
        <input id="gold-price" inputMode="decimal" value={gold} required
          placeholder="e.g. 85.00 (USD per gram)" onChange={(event) => {
            setGold(event.target.value); setSaved(false); mutation.reset();
          }} />
        <button className="primary-button" disabled={mutation.isPending}>Save</button>
      </div>
      {mutation.error && <p className="error" role="alert">{
        mutation.error instanceof ApiError && mutation.error.status === 422
          ? (mutation.error.message === "unknown" ? "Enter a gold price from 10 to 1000." : mutation.error.message)
          : "Could not save the gold price."
      }</p>}
      {saved && <p className="success" role="status">Gold price saved.</p>}
    </form>
  );
}
