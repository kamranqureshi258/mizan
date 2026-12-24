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

export function EquationRenderer({ terms, result, currency = "USD" }: {
  terms: Term[];
  result: string | null;
  currency?: string;
}) {
  return (
    <div className="equation" aria-label="Calculation">
      {terms.map((term, index) => (
        <span className="equation-piece" key={term.label + index}>
          {index > 0 && <span className="operator">×</span>}
          <span className="term">
            <span className="term-value">{renderTerm(term)}</span>
            <span className="term-label">{term.label}</span>
          </span>
        </span>
      ))}
      <span className="operator">=</span>
      <span className="term equation-result">
        <span className="term-value">{formatMoney(result, currency)}</span>
        <span className="term-label">Result</span>
      </span>
    </div>
  );
}
