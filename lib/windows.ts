/** Change windows used across the dashboard, chain pages and flows. */
export type Window = "24h" | "7d" | "30d";
export const WINDOWS: Window[] = ["24h", "7d", "30d"];
export const WINDOW_DAYS: Record<Window, number> = { "24h": 1, "7d": 7, "30d": 30 };

// Below this, a reference value is too close to zero for a % change to mean
// anything -- a chain going from $500 to $1M would otherwise show +199,900%.
const MIN_REFERENCE_FOR_PERCENT = 100_000;

/** The last point at or before `targetDate`, walking a date-ascending series. */
function referenceAt<T extends { date: number }>(points: T[], targetDate: number): T | null {
  let reference: T | null = null;
  for (const p of points) {
    if (p.date <= targetDate) reference = p;
    else break;
  }
  return reference;
}

/** Dollar change of a date-ascending series over each window, ending at its latest point. */
export function absoluteChanges(points: { date: number; value: number }[]): Record<Window, number | null> {
  const latest = points[points.length - 1];
  const change = (days: number) => {
    if (points.length < 2) return null;
    const reference = referenceAt(points, latest.date - days * 86400);
    return reference ? latest.value - reference.value : null;
  };
  return { "24h": change(1), "7d": change(7), "30d": change(30) };
}

/** Fractional change (0.05 = +5%) over each window; null where the starting value is too small to mean anything. */
export function fractionalChanges(points: { date: number; value: number }[]): Record<Window, number | null> {
  const latest = points[points.length - 1];
  const change = (days: number) => {
    if (points.length < 2) return null;
    const reference = referenceAt(points, latest.date - days * 86400);
    if (!reference || reference.value < MIN_REFERENCE_FOR_PERCENT) return null;
    return (latest.value - reference.value) / reference.value;
  };
  return { "24h": change(1), "7d": change(7), "30d": change(30) };
}
