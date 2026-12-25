import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, patchPosition } from "../api/client";
import type { Position, PositionPatch } from "../api/types";

type Field = "price" | "dividend" | "ratio";
export function PositionEditForm({ position, field, notify }: {
  position: Position; field: Field; notify: (message: string) => void;
}) {
  const client = useQueryClient();
  const [value, setValue] = useState(field === "price" ? position.price ?? "" : "");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: () => patchPosition(position.id, { [field]: value, version: position.version } as PositionPatch),
    onSuccess: async () => {
      setEditing(false); setError(null); notify(`${field} saved.`);
      await Promise.all(["positions", "derivation", "portfolio", "whatif"].map(
        (key) => client.invalidateQueries({ queryKey: [key] })
      ));
    },
    onError: (cause: unknown) => {
      if (cause instanceof ApiError && cause.status === 409) {
        notify("Changed elsewhere. Reloading the latest position; review and try again.");
        setEditing(false);
        void Promise.all(["positions", "derivation", "portfolio", "whatif"].map(
          (key) => client.invalidateQueries({ queryKey: [key] })
        ));
      } else setError(cause instanceof Error ? cause.message : "Update failed.");
    },
  });
  if (!editing) return <button className="view-button quick-add" onClick={() => {
    setValue(field === "price" ? position.price ?? "" : ""); setEditing(true);
  }}>{field === "price" && position.price != null ? "Edit price" : `Add ${field}`}</button>;
  return <form className="edit-form" onSubmit={(event) => {
    event.preventDefault();
    if (!/^\d+(\.\d+)?$/.test(value)) { setError("Enter a non-negative decimal."); return; }
    mutation.mutate();
  }}>
    <label htmlFor={`edit-${field}`}>{field}</label>
    <div className="input-row"><input id={`edit-${field}`} inputMode="decimal" value={value}
      onChange={(event) => { setValue(event.target.value); setError(null); }} required autoFocus />
      <button className="btn btn-primary" disabled={mutation.isPending}>Save</button>
      <button className="btn btn-secondary" type="button" onClick={() => setEditing(false)}>Cancel</button>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
  </form>;
}
