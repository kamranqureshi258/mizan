import { formatMoney, formatShares } from "../lib/money";
import type { Position } from "../api/types";

export function LedgerTable({ positions, onSelect }: {
  positions: Position[];
  onSelect: (position: Position) => void;
}) {
  if (!positions.length) return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true">≡</span>
      <h3>No positions yet</h3>
      <p>Import positions through the API to populate your ledger.</p>
    </div>
  );
  return (
    <div className="table-scroll"><table>
      <thead><tr><th>Position</th><th>Shares</th><th>Price</th><th><span className="sr-only">Action</span></th></tr></thead>
      <tbody>{positions.map((position) => (
        <tr key={position.id}>
          <td><div className="ticker-cell"><span className="ticker-mark" aria-hidden="true">{position.ticker.slice(0, 2)}</span>
            <span className="ticker-name">{position.ticker}</span></div></td>
          <td className="numeric">{formatShares(position.shares)}</td>
          <td className="numeric">{position.price == null
            ? <><span>—</span> <span className="unset">Needs price</span></>
            : formatMoney(position.price, position.currency)}</td>
          <td className="action-cell"><button className="view-button" onClick={() => onSelect(position)}
            aria-label={`View receipt for ${position.ticker}`}>View receipt →</button></td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}
