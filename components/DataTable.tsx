import type { ReactNode } from "react";

/** The card-wrapped, horizontally scrollable table used across the site. */
export function TableCard({ children }: { children: ReactNode }) {
  return (
    <div className="viz-card overflow-x-auto">
      <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
        {children}
      </table>
    </div>
  );
}

export function HeadRow({ children }: { children: ReactNode }) {
  return (
    <thead>
      <tr style={{ borderBottom: "1px solid var(--gridline)", background: "var(--surface-2)" }}>{children}</tr>
    </thead>
  );
}

export function Th({ children, align = "left" }: { children: ReactNode; align?: "left" | "right" }) {
  return (
    <th
      className={`py-2.5 px-3 text-xs font-medium uppercase tracking-wide whitespace-nowrap ${align === "right" ? "text-right" : "text-left"}`}
      style={{ color: "var(--text-secondary)" }}
    >
      {children}
    </th>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <tr style={{ borderBottom: "1px solid var(--gridline)" }}>{children}</tr>;
}

/** A right-aligned figure cell with an optional muted second line (a date, a share). */
export function NumberCell({ value, sub, color }: { value: string; sub?: string; color?: string }) {
  return (
    <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap" style={{ color: color ?? "var(--text-primary)" }}>
      {value}
      {sub && (
        <span className="block text-xs" style={{ color: "var(--text-muted)" }}>
          {sub}
        </span>
      )}
    </td>
  );
}
