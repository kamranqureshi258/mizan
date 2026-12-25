import { formatMoney, formatShares } from "../lib/money";
import type { Position } from "../api/types";

export function LedgerTable({ positions, onSelect }: {
  positions: Position[]; onSelect: (position: Position) => void;
}) {
  if (!positions.length) return <div className="empty-state"><p>No positions yet.</p></div>;
  return <div className="table-scroll"><table className="positions-table">
    <thead><tr><th>Position</th><th className="num">Shares</th><th className="num">Price</th>
      <th><span className="sr-only">Action</span></th></tr></thead>
    <tbody>{positions.map((position) => <tr key={position.id}>
      <td className="ticker-name">{position.ticker}</td>
      <td className="num">{formatShares(position.shares)}</td>
      <td className="num">{position.price == null
        ? <><span>—</span> <span className="unset">Needs price</span></>
        : formatMoney(position.price, position.currency)}</td>
      <td className="action-cell"><button className="btn btn-secondary" onClick={() => onSelect(position)}
        aria-label={`View receipt for ${position.ticker}`}>Receipt →</button></td>
    </tr>)}</tbody>
  </table></div>;
}
