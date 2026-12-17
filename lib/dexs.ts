import { unstable_cache } from "next/cache";
import { CHAIN_DATA_REVALIDATE } from "./defillama";

const DEXS_API = "https://api.llama.fi/overview/dexs";
const QUERY = "excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true";
const TOP_DEXES = 6;
// DefiLlama's per-chain DEX endpoint can take several seconds; past this the
// section is skipped rather than holding up the whole page render.
const CHAIN_REQUEST_TIMEOUT_MS = 8000;

/**
 * Names of the chains DefiLlama has DEX volume for. Its per-chain endpoint
 * takes our /v2/chains display names directly but answers 500 for chains it
 * has no data on, so pages check this list first. The global overview is
 * ~2.6MB (over Next's 2MB fetch-cache limit), so only the name list is kept.
 *
 * The global overview isn't used for the per-chain numbers themselves: its
 * per-chain breakdowns are keyed by internal ids ("xdai", "era", "op_bnb")
 * rather than display names, and summing them doesn't match DefiLlama's own
 * per-chain totals.
 */
async function fetchDexChainNames(): Promise<string[]> {
  const res = await fetch(`${DEXS_API}?${QUERY}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`DefiLlama DEX overview request failed (${res.status} ${res.statusText})`);
  const body = (await res.json()) as { allChains?: unknown };
  return Array.isArray(body.allChains) ? body.allChains.filter((c): c is string => typeof c === "string") : [];
}

const getDexChainNames = unstable_cache(fetchDexChainNames, ["dex-chain-names-v1"], { revalidate: 21600 });

export async function hasDexVolume(chainName: string): Promise<boolean> {
  const names = await getDexChainNames().catch(() => [] as string[]);
  return names.includes(chainName);
}

export interface ChainDex {
  name: string;
  logo: string | null;
  volume24h: number | null;
  volume30d: number | null;
}

export interface ChainDexVolume {
  volume24h: number | null;
  volume7d: number | null;
  volume30d: number | null;
  /** Last 7 days vs the 7 before, as a fraction. */
  change7d: number | null;
  topDexes: ChainDex[];
}

interface RawDexProtocol {
  name?: string;
  displayName?: string;
  category?: string;
  logo?: string | null;
  total24h?: number | null;
  total30d?: number | null;
}

const amount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;

/**
 * DEX volume on one chain and its biggest DEXs, from DefiLlama's per-chain
 * overview. The total is DefiLlama's own headline figure; the top list keeps
 * only the "Dexs" category, since the endpoint also lists aggregators,
 * launchpads and prediction markets.
 *
 * The raw response (up to ~330KB) is downloaded uncached and only this ~1KB
 * summary is cached: Vercel bills every data-cache write. A failed or slow
 * download throws, which unstable_cache doesn't store, so it's retried on the
 * next render instead of hiding the section for an hour.
 */
const getCachedDexVolume = unstable_cache(
  async (chainName: string): Promise<ChainDexVolume | null> => {
    const res = await fetch(`${DEXS_API}/${encodeURIComponent(chainName)}?${QUERY}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(CHAIN_REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`DefiLlama DEX overview for ${chainName} failed (${res.status})`);
    const body = (await res.json()) as {
      total24h?: number | null;
      total7d?: number | null;
      total30d?: number | null;
      change_7dover7d?: number | null;
      protocols?: RawDexProtocol[];
    };

    const volume24h = amount(body.total24h);
    const volume30d = amount(body.total30d);
    if (!volume24h && !volume30d) return null;

    const topDexes = (body.protocols ?? [])
      .filter((p) => p.category === "Dexs" && (amount(p.total30d) ?? 0) > 0)
      .sort((a, b) => (amount(b.total30d) ?? 0) - (amount(a.total30d) ?? 0))
      .slice(0, TOP_DEXES)
      .map((p) => ({
        name: p.displayName || p.name || "Unknown",
        logo: p.logo ?? null,
        volume24h: amount(p.total24h),
        volume30d: amount(p.total30d),
      }));

    const change = body.change_7dover7d;
    return {
      volume24h,
      volume7d: amount(body.total7d),
      volume30d,
      change7d: typeof change === "number" && Number.isFinite(change) ? change / 100 : null,
      topDexes,
    };
  },
  ["chain-dex-volume-v1"],
  { revalidate: CHAIN_DATA_REVALIDATE }
);

export async function getChainDexVolume(chainName: string): Promise<ChainDexVolume | null> {
  if (!(await hasDexVolume(chainName))) return null;
  // Timeout or a bad response: the page renders without this section.
  return getCachedDexVolume(chainName).catch(() => null);
}
