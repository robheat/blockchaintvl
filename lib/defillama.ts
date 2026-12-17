const CHAINS_API = "https://api.llama.fi";

/**
 * How long per-chain data (the chain list, histories, stablecoins) is cached.
 * A page's cache lifetime is the shortest of everything it reads, so this sets
 * how often chain pages rebuild. Six hours: ISR Writes were the largest line on
 * the Vercel bill, and nearly all of them were crawlers rebuilding chain pages
 * every hour. Keep the literal `revalidate` exports on chain, /chains, /bridges
 * and the sitemap equal to this.
 * The dashboard's global TVL line keeps its own shorter interval.
 */
export const CHAIN_DATA_REVALIDATE = 21600;
const STABLECOINS_API = "https://stablecoins.llama.fi";

export interface ChainTvl {
  name: string;
  tvl: number;
  tokenSymbol: string | null;
  chainId: number | null;
  /** CoinGecko id of the chain's own token, for market data. Shared by legacy duplicates. */
  geckoId: string | null;
}

export interface TvlPoint {
  date: number;
  tvl: number;
}

export interface StablecoinChainSummary {
  name: string;
  totalCirculatingUSD: number;
}

export interface StablecoinPoint {
  date: number;
  totalCirculatingUSD: number;
}

async function fetchJson<T>(
  url: string,
  revalidateSeconds: number,
  opts: { skipCache?: boolean } = {}
): Promise<T> {
  // Next's fetch data cache silently refuses to store responses over 2MB
  // (logging a warning on every request). Full-history stablecoin charts
  // routinely exceed that, so those requests opt out of the cache entirely
  // instead of retrying to cache a payload that will never fit.
  const res = opts.skipCache
    ? await fetch(url, { cache: "no-store" })
    : await fetch(url, { next: { revalidate: revalidateSeconds } });

  if (!res.ok) {
    throw new Error(`DefiLlama request failed (${res.status} ${res.statusText}): ${url}`);
  }
  return res.json() as Promise<T>;
}

/** Current TVL for every chain DefiLlama tracks. */
export async function getChains(): Promise<ChainTvl[]> {
  type RawChain = {
    name?: string;
    tvl?: number;
    tokenSymbol?: string | null;
    chainId?: number | null;
    gecko_id?: string | null;
  };
  const raw = await fetchJson<RawChain[]>(`${CHAINS_API}/v2/chains`, CHAIN_DATA_REVALIDATE);

  return raw
    .filter((c): c is RawChain & { name: string; tvl: number } => typeof c.name === "string" && typeof c.tvl === "number")
    .map((c) => ({
      name: c.name,
      tvl: c.tvl,
      tokenSymbol: c.tokenSymbol ?? null,
      chainId: c.chainId ?? null,
      geckoId: c.gecko_id || null,
    }));
}

/** Total DeFi TVL across all chains, daily, since inception. */
export async function getGlobalTvlHistory(): Promise<TvlPoint[]> {
  return fetchJson<TvlPoint[]>(`${CHAINS_API}/v2/historicalChainTvl`, 900);
}

/**
 * Daily TVL history for a single chain (chain must match the `name` field from
 * getChains), with the raw response kept in Next's data cache. Only /compare
 * still needs the full series per request; everything else reads the small
 * cached summaries in lib/chain-series.ts.
 */
export async function getChainTvlHistory(chain: string): Promise<TvlPoint[]> {
  return fetchJson<TvlPoint[]>(
    `${CHAINS_API}/v2/historicalChainTvl/${encodeURIComponent(chain)}`,
    CHAIN_DATA_REVALIDATE
  );
}

/**
 * The same history, downloaded without storing the raw response. For callers
 * that cache their own small summary of it (lib/chain-series.ts) or need it
 * only once (finding inactive chains' peaks): Vercel bills every write to the
 * data cache, and a raw history is 50-100KB.
 */
export async function fetchChainTvlHistoryUncached(chain: string): Promise<TvlPoint[]> {
  return fetchJson<TvlPoint[]>(`${CHAINS_API}/v2/historicalChainTvl/${encodeURIComponent(chain)}`, 0, {
    skipCache: true,
  });
}

/** Current stablecoin circulating supply per chain. */
export async function getStablecoinChains(): Promise<StablecoinChainSummary[]> {
  const raw = await fetchJson<
    Array<{ name?: string; totalCirculatingUSD?: Record<string, number> }>
  >(`${STABLECOINS_API}/stablecoinchains`, CHAIN_DATA_REVALIDATE);

  return raw
    .filter((c): c is { name: string; totalCirculatingUSD?: Record<string, number> } => typeof c.name === "string")
    .map((c) => ({
      name: c.name,
      totalCirculatingUSD: sumPegged(c.totalCirculatingUSD),
    }));
}

/**
 * Daily stablecoin supply history for a single chain (name must match
 * stablecoinchains `name`), downloaded uncached. The raw chart carries every
 * peg's minted/bridged breakdown per day and runs past the fetch cache's 2MB
 * limit; callers cache only a small summary (lib/chain-series.ts). Call it only
 * inside unstable_cache: a no-store fetch directly in a cached (ISR) page's
 * render is an error.
 */
export async function fetchStablecoinChainHistoryUncached(chain: string): Promise<StablecoinPoint[]> {
  const raw = await fetchJson<
    Array<{ date: string | number; totalCirculatingUSD?: Record<string, number> }>
  >(`${STABLECOINS_API}/stablecoincharts/${encodeURIComponent(chain)}`, 0, { skipCache: true });

  return raw.map((p) => ({
    date: Number(p.date),
    totalCirculatingUSD: sumPegged(p.totalCirculatingUSD),
  }));
}

function sumPegged(pegged: Record<string, number> | undefined): number {
  if (!pegged) return 0;
  return Object.values(pegged).reduce((sum, v) => sum + (typeof v === "number" ? v : 0), 0);
}
