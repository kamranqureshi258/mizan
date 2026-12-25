import { useEffect, useMemo, useState } from "react";
import type { Position } from "../api/types";
import { formatMoney } from "../lib/money";

interface CommandPaletteProps {
  positions: Position[];
  theme: "light" | "dark";
  onClose: () => void;
  onOpenReceipt: (id: string, focusPrice: boolean) => void;
  onAddPosition: () => void;
  onRefreshGold: () => void;
  onToggleTheme: () => void;
}

interface PaletteItem {
  id: string;
  label: string;
  hint: string;
  mono?: boolean;
  run: () => void;
}

export function CommandPalette({
  positions,
  theme,
  onClose,
  onOpenReceipt,
  onAddPosition,
  onRefreshGold,
  onToggleTheme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  const items = useMemo<PaletteItem[]>(() => {
    const actions: PaletteItem[] = [
      {
        id: "add-position",
        label: "Add position",
        hint: "Shortcut N",
        run: () => {
          onClose();
          onAddPosition();
        },
      },
      {
        id: "refresh-gold",
        label: "Refresh gold price",
        hint: "Fetch latest snapshot",
        run: () => {
          onClose();
          onRefreshGold();
        },
      },
      {
        id: "toggle-theme",
        label: `Switch to ${theme === "dark" ? "light" : "dark"} mode`,
        hint: "Shortcut T",
        run: () => {
          onClose();
          onToggleTheme();
        },
      },
      ...positions.map((p) => ({
        id: `pos-${p.id}`,
        label: p.ticker,
        hint: p.price != null ? formatMoney(p.price, p.currency) : "Needs price",
        mono: true,
        run: () => {
          onClose();
          onOpenReceipt(p.id, p.price == null);
        },
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q),
    );
  }, [positions, theme, query, onClose, onAddPosition, onRefreshGold, onToggleTheme, onOpenReceipt]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => (items.length > 0 ? (i + 1) % items.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) =>
          items.length > 0 ? (i - 1 + items.length) % items.length : 0,
        );
      } else if (e.key === "Enter" && items[selectedIdx]) {
        e.preventDefault();
        items[selectedIdx].run();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [items, selectedIdx, onClose]);

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="cmd-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        <div className="cmd-input-wrap">
          <input
            type="text"
            className="cmd-input"
            placeholder="Jump to ticker or action…"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="cmd-list" role="listbox">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={idx === selectedIdx}
              className={`cmd-item${idx === selectedIdx ? " is-selected" : ""}`}
              onMouseEnter={() => setSelectedIdx(idx)}
              onClick={item.run}
            >
              <span className={item.mono ? "mono" : undefined}>{item.label}</span>
              <span className="cmd-item-hint tabular">{item.hint}</span>
            </button>
          ))}
          {items.length === 0 && (
            <div className="cmd-item">
              <span className="cmd-item-hint">No matching commands or holdings.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
