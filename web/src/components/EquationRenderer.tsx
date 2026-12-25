import { formatMoney, formatRatio, formatShares } from "../lib/money";
import type { Term } from "../api/types";

function renderTerm(term: Term): string {
  switch (term.unit) {
    case "money": return formatMoney(term.value, term.currency);
    case "ratio": return formatRatio(term.value);
    case "shares": return formatShares(term.value);
    case "percent": return term.value + "%";
  }
}

export function EquationRenderer({ terms, result, currency }: {
  terms: Term[]; result: string | null; currency?: string;
}) {
  return <div className="equation" aria-label="Calculation">
    {terms.map((term, index) => <div className="receipt-row" key={term.label + index}>
      <span className="term-label">{term.label}</span>
      <span className="num">{index > 0 ? "Ã— " : ""}{renderTerm(term)}</span>
    </div>)}
    <div className="receipt-total"><span>TOTAL</span>
      <span className="num">{formatMoney(result, currency)}</span></div>
  </div>;
}
