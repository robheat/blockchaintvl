import { unstable_cache } from "next/cache";
import {
  fetchChainTvlHistoryUncached,
  getChains,
  getChainTvlHistory,
  getStablecoinChains,
  type TvlPoint,
} from "./defillama";
import {
  getChainTvlSeries,
  getStablecoinSeries,
  type StablecoinSeriesSummary,
  type TvlSeriesSummary,
} from "./chain-series";
import { CHAIN_SLUG_REDIRECTS } from "./chain-names";
import { toSlug } from "./format";
import { fractionalChanges, type Window } from "./windows";

export { WINDOWS, WINDOW_DAYS, type Window } from "./windows";
export const DASHBOARD_TOP_N = 50;
export const FLOWS_TOP_N = 14;

export interface ChainSummary {
  name: string;
  slug: string;
  tvl: number;
  stablecoinSupply: number;
  tvlChange: Record<Window, number | null>;
}

export interface ChainDetail {
  name: string;
  slug: string;
  tvl: number;
  /** TVL rank among chains with TVL right now; null for a chain with none. */
  rank: number | null;
  stablecoinSupply: number;
  tvlSeries: TvlSeriesSummary;
  stablecoinSeries: StablecoinSeriesSummary;
}

export type FlowMetric = "tvl" | "stablecoin";

export interface ChainMetricChange {
  name: string;
  change: number;
  current: number;
}

export interface ChainPickerEntry {
  name: string;
  slug: string;
  tvl: number;
}

export interface ChainComparisonSeries {
  name: string;
  slug: string;
  tvl: number;
  tvlChange: Record<Window, number | null>;
  tvlHistory: TvlPoint[];
}

export const COMPARE_MAX_CHAINS = 3;
export const COMPARE_PICKER_LIMIT = 60;

function normalize(name: string): string {
  return name.trim().toLowerCase();
}

/** Top chains by current TVL with 24h/7d/30d % change, for the dashboard table. */
export async function getTopChainSummaries(limit = DASHBOARD_TOP_N): Promise<ChainSummary[]> {
  const [chains, stablecoinChains] = await Promise.all([getChains(), getStablecoinChains()]);

  const stableByName = new Map(stablecoinChains.map((c) => [normalize(c.name), c.totalCirculatingUSD]));
  const top = [...chains].sort((a, b) => b.tvl - a.tvl).slice(0, limit);

  // The same cached per-chain summaries the chain pages read, so the dashboard
  // doesn't store 50 raw histories of its own.
  const series = await Promise.all(top.map((c) => getChainTvlSeries(c.name)));

  return top.map((chain, i) => ({
    name: chain.name,
    slug: toSlug(chain.name),
    tvl: chain.tvl,
    stablecoinSupply: stableByName.get(normalize(chain.name)) ?? 0,
    tvlChange: series[i].change,
  }));
}

export type ChainSlugResolution = { type: "chain" } | { type: "redirect"; slug: string } | { type: "missing" };

const alphanumeric = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * What /chain/{slug} should do, decided before rendering. The order matters:
 * 1. a chain with TVL right now always renders at its own slug;
 * 2. renamed chains and legacy duplicates redirect (/chain/binance is a dead
 *    duplicate of BSC that /v2/chains still lists, so this beats step 3);
 * 3. any other chain DefiLlama lists, zero-TVL ones included, renders;
 * 4. a slug that differs only by hyphens or case (/chain/zigchain,
 *    /chain/Ethereum) redirects to the real one;
 * 5. anything else is a 404.
 */
export async function resolveChainSlug(slug: string): Promise<ChainSlugResolution> {
  const chains = [...(await getChains())].sort((a, b) => b.tvl - a.tvl);
  const slugs = chains.map((c) => toSlug(c.name));
  if (chains.some((c, i) => c.tvl > 0 && slugs[i] === slug)) return { type: "chain" };

  const renamed = CHAIN_SLUG_REDIRECTS.get(slug);
  if (renamed && slugs.includes(renamed)) return { type: "redirect", slug: renamed };
  if (slugs.includes(slug)) return { type: "chain" };

  const wanted = alphanumeric(slug);
  const target =
    slugs.find((s) => alphanumeric(s) === wanted) ??
    [...CHAIN_SLUG_REDIRECTS.keys()].find((s) => alphanumeric(s) === wanted);
  if (!target) return { type: "missing" };
  const final = CHAIN_SLUG_REDIRECTS.get(target) ?? target;
  return final !== slug && slugs.includes(final) ? { type: "redirect", slug: final } : { type: "missing" };
}

export async function getChainDetail(slug: string): Promise<ChainDetail | null> {
  const [chains, directory] = await Promise.all([getChains(), getChainDirectory()]);
  const chain = [...chains].sort((a, b) => b.tvl - a.tvl).find((c) => toSlug(c.name) === slug);
  if (!chain) return null;
  const rank = directory.find((c) => c.slug === slug)?.rank ?? null;

  const stablecoinChains = await getStablecoinChains();
  const stableMatch = stablecoinChains.find((c) => normalize(c.name) === normalize(chain.name));
  const [tvlSeries, stablecoinSeries] = await Promise.all([
    getChainTvlSeries(chain.name),
    stableMatch ? getStablecoinSeries(stableMatch.name) : Promise.resolve(null),
  ]);

  return {
    name: chain.name,
    slug,
    tvl: chain.tvl,
    rank,
    stablecoinSupply: stableMatch?.totalCirculatingUSD ?? 0,
    tvlSeries,
    stablecoinSeries: stablecoinSeries ?? { chart: [], changeUsd: { "24h": null, "7d": null, "30d": null }, range: null },
  };
}

export interface ChainDirectoryEntry {
  name: string;
  slug: string;
  tvl: number;
  rank: number;
}

/**
 * Every chain with a live chain page worth listing: nonzero TVL, sorted by TVL,
 * one entry per slug. The sitemap and the /chains directory both use this so
 * they always list the same set. Only the single /v2/chains call -- no
 * per-chain history fetches.
 */
export async function getChainDirectory(): Promise<ChainDirectoryEntry[]> {
  const chains = await getChains();
  const seen = new Set<string>();
  const entries: ChainDirectoryEntry[] = [];
  for (const chain of [...chains].sort((a, b) => b.tvl - a.tvl)) {
    if (chain.tvl <= 0) continue;
    const slug = toSlug(chain.name);
    if (seen.has(slug)) continue;
    seen.add(slug);
    entries.push({ name: chain.name, slug, tvl: chain.tvl, rank: entries.length + 1 });
  }
  return entries;
}

/** The `count` entries around `slug` in an ordered list (half each side, shifted at either end). */
function neighborsOf<T extends { slug: string }>(list: T[], slug: string, count: number): T[] {
  const index = list.findIndex((c) => c.slug === slug);
  if (index === -1) return [];
  const take = Math.min(count, list.length - 1);
  let start = Math.max(0, index - Math.floor(take / 2));
  start = Math.min(start, list.length - (take + 1));
  return list.slice(start, start + take + 1).filter((c) => c.slug !== slug);
}

/**
 * The chains ranked just above and below `slug` by TVL (3 each side, shifted
 * at either end of the list so there are always `count`). Gives every chain
 * page links to other chain pages; without it they're reachable only from
 * /chains. Empty if `slug` isn't in the directory (e.g. a zero-TVL chain).
 */
export async function getSimilarChains(slug: string, count = 6): Promise<ChainDirectoryEntry[]> {
  return neighborsOf(await getChainDirectory(), slug, count);
}

export interface InactiveChain {
  name: string;
  slug: string;
  peakTvl: number;
  peakDate: number;
}

// A chain that never got past this isn't worth a sitemap entry or a listing.
export const INACTIVE_CHAIN_MIN_PEAK_TVL = 1_000_000;
const INACTIVE_HISTORY_BATCH = 12;

/**
 * Chains DefiLlama lists with no TVL today that once held at least
 * INACTIVE_CHAIN_MIN_PEAK_TVL (Blast, Harmony, Moonbeam...). Their pages
 * still rank for "<chain> tvl", so the sitemap and /chains list them.
 * Finding the peak needs each one's history (~140 small requests, about two
 * seconds), so the result is cached for a day; dead chains rarely change.
 * Legacy duplicates that redirect (e.g. "Binance" -> BSC) are left out.
 */
async function fetchInactiveChains(): Promise<InactiveChain[]> {
  const chains = await getChains();
  const activeSlugs = new Set(chains.filter((c) => c.tvl > 0).map((c) => toSlug(c.name)));
  const seen = new Set<string>();
  const candidates = chains.filter((c) => {
    const slug = toSlug(c.name);
    if (c.tvl > 0 || activeSlugs.has(slug) || CHAIN_SLUG_REDIRECTS.has(slug) || seen.has(slug)) return false;
    seen.add(slug);
    return true;
  });

  const inactive: InactiveChain[] = [];
  for (let i = 0; i < candidates.length; i += INACTIVE_HISTORY_BATCH) {
    const batch = candidates.slice(i, i + INACTIVE_HISTORY_BATCH);
    // Uncached: only the peak is kept (in this function's own daily cache), so
    // storing ~140 raw histories in the data cache would be pure write cost.
    const histories = await Promise.all(
      batch.map((c) => fetchChainTvlHistoryUncached(c.name).catch(() => [] as TvlPoint[]))
    );
    batch.forEach((chain, j) => {
      const peak = histories[j].reduce<TvlPoint | null>((best, p) => (!best || p.tvl > best.tvl ? p : best), null);
      if (peak && peak.tvl >= INACTIVE_CHAIN_MIN_PEAK_TVL) {
        inactive.push({ name: chain.name, slug: toSlug(chain.name), peakTvl: peak.tvl, peakDate: peak.date });
      }
    });
  }
  return inactive.sort((a, b) => b.peakTvl - a.peakTvl);
}

export const getInactiveChains = unstable_cache(fetchInactiveChains, ["inactive-chains-v1"], { revalidate: 86400 });

/** Other inactive chains with a similar peak, so a zero-TVL chain page still links somewhere. */
export async function getSimilarInactiveChains(slug: string, count = 6): Promise<InactiveChain[]> {
  return neighborsOf(await getInactiveChains(), slug, count);
}

/** Chains available to pick for comparison, by current TVL. */
export async function getChainPickerList(limit = COMPARE_PICKER_LIMIT): Promise<ChainPickerEntry[]> {
  const chains = await getChains();
  return [...chains]
    .filter((c) => c.tvl > 0)
    .sort((a, b) => b.tvl - a.tvl)
    .slice(0, limit)
    .map((c) => ({ name: c.name, slug: toSlug(c.name), tvl: c.tvl }));
}

/** TVL history for a specific set of chain slugs, for the comparison chart. */
export async function getChainsForComparison(slugs: string[]): Promise<ChainComparisonSeries[]> {
  const chains = await getChains();
  const bySlug = new Map(chains.map((c) => [toSlug(c.name), c]));

  const matched = slugs
    .map((slug) => bySlug.get(slug))
    .filter((c): c is NonNullable<typeof c> => !!c);

  const histories = await Promise.all(
    matched.map((c) => getChainTvlHistory(c.name).catch(() => [] as TvlPoint[]))
  );

  return matched.map((chain, i) => {
    const history = histories[i];
    return {
      name: chain.name,
      slug: toSlug(chain.name),
      tvl: chain.tvl,
      tvlChange: fractionalChanges(history.map((p) => ({ date: p.date, value: p.tvl }))),
      tvlHistory: history,
    };
  });
}

/**
 * Absolute-dollar change over `window` for the top chains, by either TVL or
 * stablecoin supply. This is the flow-proxy signal the Flows page allocates
 * into a modeled reallocation (see lib/flows.ts) since DefiLlama's real
 * bridge-transaction API now requires a paid plan.
 */
export async function getFlowChangeMetrics(
  window: Window,
  metric: FlowMetric,
  limit = FLOWS_TOP_N
): Promise<ChainMetricChange[]> {
  // Both branches read the cached per-chain summaries (lib/chain-series.ts),
  // which already carry the dollar change for each window.
  if (metric === "tvl") {
    const chains = await getChains();
    const top = [...chains].sort((a, b) => b.tvl - a.tvl).slice(0, limit);
    const series = await Promise.all(top.map((c) => getChainTvlSeries(c.name)));
    return top
      .map((c, i) => ({ name: c.name, change: series[i].changeUsd[window] ?? 0, current: c.tvl }))
      .filter((x) => x.change !== 0);
  }

  const stableChains = await getStablecoinChains();
  const top = [...stableChains].sort((a, b) => b.totalCirculatingUSD - a.totalCirculatingUSD).slice(0, limit);
  const series = await Promise.all(top.map((c) => getStablecoinSeries(c.name)));
  return top
    .map((c, i) => ({ name: c.name, change: series[i].changeUsd[window] ?? 0, current: c.totalCirculatingUSD }))
    .filter((x) => x.change !== 0);
}
