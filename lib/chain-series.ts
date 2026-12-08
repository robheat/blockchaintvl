import { unstable_cache } from "next/cache";
import {
  CHAIN_DATA_REVALIDATE,
  fetchChainTvlHistoryUncached,
  fetchStablecoinChainHistoryUncached,
  type TvlPoint,
} from "./defillama";
import { allTimeHigh, tvlByYear, type YearTvl } from "./chain-stats";
import { downsample } from "./downsample";
import { absoluteChanges, fractionalChanges, type Window } from "./windows";

export interface SeriesPoint {
  date: number;
  value: number;
}

/** Everything the site shows from one chain's TVL history, without the history itself. */
export interface TvlSeriesSummary {
  /** Downsampled to CHART_MAX_POINTS for the chart. */
  chart: SeriesPoint[];
  years: YearTvl[];
  peak: TvlPoint | null;
  change: Record<Window, number | null>;
  changeUsd: Record<Window, number | null>;
  /** First and last dates of the full history, or null if there is none. */
  range: [number, number] | null;
}

export interface StablecoinSeriesSummary {
  chart: SeriesPoint[];
  changeUsd: Record<Window, number | null>;
  range: [number, number] | null;
}

const EMPTY_CHANGES: Record<Window, number | null> = { "24h": null, "7d": null, "30d": null };
const EMPTY_TVL: TvlSeriesSummary = { chart: [], years: [], peak: null, change: EMPTY_CHANGES, changeUsd: EMPTY_CHANGES, range: null };
const EMPTY_STABLECOIN: StablecoinSeriesSummary = { chart: [], changeUsd: EMPTY_CHANGES, range: null };

const rangeOf = (points: { date: number }[]): [number, number] | null =>
  points.length > 0 ? [points[0].date, points[points.length - 1].date] : null;

/*
 * Why summaries: Vercel bills every write to its data cache (as "ISR Writes"),
 * and caching the raw DefiLlama downloads meant writing ~60-100KB per chain
 * per series every hour, for every chain a visitor or crawler touched. Each
 * summary below is ~10KB. The raw download is fetched uncached and dropped.
 *
 * A failed download throws inside the cached function, which unstable_cache
 * doesn't store, so an outage isn't cached as "no data" for an hour.
 */

const getCachedTvlSeries = unstable_cache(
  async (chainName: string): Promise<TvlSeriesSummary> => {
    const history = await fetchChainTvlHistoryUncached(chainName);
    const points = history.map((p) => ({ date: p.date, value: Math.round(p.tvl) }));
    return {
      chart: downsample(points),
      years: tvlByYear(history),
      peak: allTimeHigh(history),
      change: fractionalChanges(points),
      changeUsd: absoluteChanges(points),
      range: rangeOf(history),
    };
  },
  ["chain-tvl-series-v1"],
  { revalidate: CHAIN_DATA_REVALIDATE }
);

const getCachedStablecoinSeries = unstable_cache(
  async (stablecoinChainName: string): Promise<StablecoinSeriesSummary> => {
    const history = await fetchStablecoinChainHistoryUncached(stablecoinChainName);
    const points = history.map((p) => ({ date: p.date, value: Math.round(p.totalCirculatingUSD) }));
    return { chart: downsample(points), changeUsd: absoluteChanges(points), range: rangeOf(history) };
  },
  ["stablecoin-series-v1"],
  { revalidate: CHAIN_DATA_REVALIDATE }
);

/** TVL chart, yearly stats and changes for a chain (name as in /v2/chains). */
export async function getChainTvlSeries(chainName: string): Promise<TvlSeriesSummary> {
  return getCachedTvlSeries(chainName).catch(() => EMPTY_TVL);
}

/** Stablecoin supply chart and changes (name as in stablecoins.llama.fi's chain list). */
export async function getStablecoinSeries(stablecoinChainName: string): Promise<StablecoinSeriesSummary> {
  return getCachedStablecoinSeries(stablecoinChainName).catch(() => EMPTY_STABLECOIN);
}
