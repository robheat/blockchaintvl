import { unstable_cache } from "next/cache";
import { CHAIN_DATA_REVALIDATE, getChains } from "./defillama";
import { CHAIN_NAME_ALIASES_KEY, createChainNameResolver } from "./chain-names";

const FEES_API = "https://api.llama.fi/overview/fees";
const QUERY = "excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true";

export interface ChainFees {
  fees24h: number | null;
  fees30d: number | null;
  revenue24h: number | null;
  revenue30d: number | null;
}

interface RawFeeEntry {
  name?: string;
  category?: string;
  total24h?: number | null;
  total30d?: number | null;
}

const amount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;

async function fetchOverview(dataType: "dailyFees" | "dailyRevenue"): Promise<RawFeeEntry[]> {
  // ~6MB each, over Next's 2MB fetch-cache limit; only the digest below is cached.
  const res = await fetch(`${FEES_API}?${QUERY}&dataType=${dataType}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`DefiLlama fees overview (${dataType}) failed (${res.status} ${res.statusText})`);
  const body = (await res.json()) as { protocols?: RawFeeEntry[] };
  return body.protocols ?? [];
}

/**
 * Fees users paid to use each chain itself (gas), and the part DefiLlama
 * counts as the chain's revenue (burned fees, sequencer profit). DefiLlama
 * lists these as entries in the "Chain" category, named after the chain, so
 * they resolve with the same name rules as everything else. Entries that
 * aren't a chain we list (e.g. "Berachain Incentive Buys") drop out.
 */
async function fetchChainFees(): Promise<Record<string, ChainFees>> {
  const [chains, fees, revenue] = await Promise.all([
    getChains(),
    fetchOverview("dailyFees"),
    fetchOverview("dailyRevenue"),
  ]);
  const resolve = createChainNameResolver(chains.map((c) => c.name));
  const byChain: Record<string, ChainFees> = {};
  const entryFor = (name: string) =>
    (byChain[name] ??= { fees24h: null, fees30d: null, revenue24h: null, revenue30d: null });

  for (const p of fees) {
    const chain = p.category === "Chain" && p.name ? resolve(p.name) : null;
    if (!chain) continue;
    const entry = entryFor(chain);
    entry.fees24h = amount(p.total24h);
    entry.fees30d = amount(p.total30d);
  }
  for (const p of revenue) {
    const chain = p.category === "Chain" && p.name ? resolve(p.name) : null;
    if (!chain) continue;
    const entry = entryFor(chain);
    entry.revenue24h = amount(p.total24h);
    entry.revenue30d = amount(p.total30d);
  }
  return byChain;
}

const getChainFeesDigest = unstable_cache(fetchChainFees, ["chain-fees-v1", CHAIN_NAME_ALIASES_KEY], {
  revalidate: CHAIN_DATA_REVALIDATE,
});

export async function getChainFees(chainName: string): Promise<ChainFees | null> {
  const digest = await getChainFeesDigest().catch(() => ({}) as Record<string, ChainFees>);
  const fees = digest[chainName];
  return fees && (fees.fees30d || fees.fees24h) ? fees : null;
}
