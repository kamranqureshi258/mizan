import type { ReactNode } from "react";

export function SectionHeading({ number, id, children }: { number: string; id: string; children: ReactNode }) {
  return <div className="section-heading"><span className="section-number" aria-hidden="true">§{number}</span>
    <h2 id={id}>{children}</h2></div>;
}
