const preciseUsdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/**
 * Hand-rolled instead of Intl's compact notation: V8-in-Node and
 * V8-in-Chromium can round compact currency differently (e.g. "945.6M" vs
 * "945.60M"), which breaks SSR hydration. This is deterministic everywhere.
 */
export function formatUsdCompact(value: number): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

export function formatUsdPrecise(value: number): string {
  return preciseUsdFormatter.format(value);
}

/** Token price with enough decimals to be meaningful: $63,421 / $2.34 / $0.0123 / $0.000045. */
export function formatPrice(value: number): string {
  if (value >= 1000) return preciseUsdFormatter.format(value);
  if (value >= 1) return `$${value.toFixed(2)}`;
  if (value >= 0.01) return `$${value.toFixed(4)}`;
  if (value <= 0) return "$0";
  // Two significant digits, written out rather than as 4.0e-7.
  const decimals = Math.min(12, 1 - Math.floor(Math.log10(value)));
  return `$${value.toFixed(decimals)}`;
}

/** A ratio such as market cap / TVL: "0.42×", "3.2×", "148×". */
export function formatMultiple(value: number): string {
  if (value >= 100) return `${Math.round(value)}×`;
  if (value >= 10) return `${value.toFixed(1)}×`;
  return `${value.toFixed(2)}×`;
}

export function formatPercent(value: number, opts: { signed?: boolean } = {}): string {
  const { signed = true } = opts;
  const sign = signed && value > 0 ? "+" : "";
  return `${sign}${(value * 100).toFixed(1)}%`;
}

export function formatDate(unixSeconds: number): string {
  // timeZone is pinned to UTC (not just locale) so this renders identically
  // on the server and in the browser regardless of either one's local zone.
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "Mar 14" -- for dates within a year that's already shown. UTC-pinned like formatDate. */
export function formatMonthDay(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function toSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
