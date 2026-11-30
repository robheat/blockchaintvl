import type { TvlPoint } from "./defillama";

export interface YearTvl {
  year: number;
  start: number;
  startDate: number;
  end: number;
  endDate: number;
  /** Fractional change from the year's first to last data point; null when the start is too small to mean anything. */
  change: number | null;
  high: number;
  highDate: number;
  low: number;
  lowDate: number;
  /** The year still in progress, whose "end" is the latest value. */
  isCurrent: boolean;
}

// Same floor the % change columns use elsewhere: below it a year that went
// from $500 to $1M would read as +199,900%.
const MIN_START_FOR_PERCENT = 100_000;

function utcYear(unixSeconds: number): number {
  return new Date(unixSeconds * 1000).getUTCFullYear();
}

/**
 * One row per calendar year (UTC) of a date-ascending TVL history, newest
 * first: the first and last value in the year, the change between them, and
 * the year's high and low. Answers "what was X's TVL in 2025" directly.
 * Leading years with no TVL at all are dropped.
 */
export function tvlByYear(history: TvlPoint[]): YearTvl[] {
  if (history.length === 0) return [];
  const latestYear = utcYear(history[history.length - 1].date);
  const rows = new Map<number, YearTvl>();

  for (const p of history) {
    const year = utcYear(p.date);
    const row = rows.get(year);
    if (!row) {
      rows.set(year, {
        year,
        start: p.tvl,
        startDate: p.date,
        end: p.tvl,
        endDate: p.date,
        change: null,
        high: p.tvl,
        highDate: p.date,
        low: p.tvl,
        lowDate: p.date,
        isCurrent: year === latestYear,
      });
      continue;
    }
    row.end = p.tvl;
    row.endDate = p.date;
    if (p.tvl > row.high) {
      row.high = p.tvl;
      row.highDate = p.date;
    }
    if (p.tvl < row.low) {
      row.low = p.tvl;
      row.lowDate = p.date;
    }
  }

  const ordered = [...rows.values()].sort((a, b) => a.year - b.year);
  const firstWithTvl = ordered.findIndex((r) => r.high > 0);
  if (firstWithTvl === -1) return [];
  return ordered
    .slice(firstWithTvl)
    .map((r) => ({ ...r, change: r.start >= MIN_START_FOR_PERCENT ? (r.end - r.start) / r.start : null }))
    .reverse();
}

/** The highest point in the history, or null if it never had any TVL. */
export function allTimeHigh(history: TvlPoint[]): TvlPoint | null {
  let best: TvlPoint | null = null;
  for (const p of history) if (!best || p.tvl > best.tvl) best = p;
  return best && best.tvl > 0 ? best : null;
}
