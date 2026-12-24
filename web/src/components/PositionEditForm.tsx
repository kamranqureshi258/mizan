import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, patchPosition } from "../api/client";
import type { Position } from "../api/types";

export function PositionEditForm({ position }: { position: Position }) {
  const queryClient = useQueryClient();
  const [price, setPrice] = useState(position.price ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: () => patchPosition(position.id, { price, version: position.version }),
    onSuccess: async () => {
      setError(null);
      setMessage("Price saved.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["positions"] }),
        queryClient.invalidateQueries({ queryKey: ["derivation", position.id] }),
      ]);
    },
    onError: (cause: unknown) => {
      setMessage(null);
      if (cause instanceof ApiError && cause.status === 409) {
        setError("Changed elsewhere. Reloaded the latest position; review and try again.");
        void queryClient.invalidateQueries({ queryKey: ["positions"] });
        void queryClient.invalidateQueries({ queryKey: ["derivation", position.id] });
      } else {
        setError(cause instanceof Error ? cause.message : "Update failed.");
      }
    },
  });
  return (
    <form className="edit-form" onSubmit={(event) => {
      event.preventDefault();
      if (!/^\d+(\.\d+)?$/.test(price)) {
        setError("Enter a non-negative decimal price.");
        setMessage(null);
        return;
      }
      mutation.mutate();
    }}>
      <label htmlFor="edit-price">Position price <span className="field-unit">{position.currency}</span></label>
      <div className="input-row">
        <input id="edit-price" value={price} onChange={(event) => {
          setPrice(event.target.value); setMessage(null); setError(null);
        }} inputMode="decimal" placeholder="Enter price" required />
        <button className="primary-button" type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Saving…" : "Save price"}
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="success" role="status">{message}</p>}
    </form>
  );
}
