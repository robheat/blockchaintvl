import { unstable_cache } from "next/cache";
import { getChains } from "./defillama";
import { CHAIN_NAME_ALIASES_KEY, createChainNameResolver } from "./chain-names";

const HACKS_API = "https://api.llama.fi/hacks";
const LARGEST_PER_CHAIN = 5;

export interface Hack {
  date: number;
  name: string;
  /** USD stolen; null when DefiLlama has no figure. */
  amount: number | null;
  /** USD later returned or recovered, when known. */
  returned: number | null;
  technique: string | null;
}

export interface ChainHackSummary {
  count: number;
  totalLost: number;
  totalReturned: number;
  firstDate: number;
  latest: Hack;
  largest: Hack[];
}

interface RawHack {
  date?: number;
  name?: string;
  amount?: number | null;
  returnedFunds?: number | null;
  technique?: string | null;
  classification?: string | null;
  targetType?: string | null;
  chain?: string[] | string | null;
}

// Exchange hot-wallet hacks list every chain the stolen funds sat on (the
// $6.4B Binance hack lists seven), so counting them would swamp each chain's
// own DeFi exploits. Same reasoning as leaving CEX reserves out of protocols.
const EXCLUDED_TARGET_TYPES = new Set(["CEX"]);

const amount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;

/**
 * DefiLlama's hack list (~1,400 incidents) grouped by chain, minus hacks of
 * centralized exchanges. A hack listing several chains (most bridge hacks)
 * counts on each of them, which is why pages say "involving". Only facts are
 * kept (name, date, amounts, technique), not DefiLlama's written descriptions.
 */
async function fetchHacksByChain(): Promise<Record<string, ChainHackSummary>> {
  const [chains, res] = await Promise.all([getChains(), fetch(HACKS_API, { cache: "no-store" })]);
  if (!res.ok) throw new Error(`DefiLlama hacks request failed (${res.status} ${res.statusText})`);
  const raw = (await res.json()) as RawHack[];
  const resolve = createChainNameResolver(chains.map((c) => c.name));

  const hacksByChain = new Map<string, Hack[]>();
  for (const h of raw) {
    if (typeof h.date !== "number" || !h.name) continue;
    if (h.targetType && EXCLUDED_TARGET_TYPES.has(h.targetType)) continue;
    const names = Array.isArray(h.chain) ? h.chain : h.chain ? [h.chain] : [];
    const resolved = new Set(names.map((n) => (typeof n === "string" ? resolve(n) : null)).filter((n): n is string => !!n));
    if (resolved.size === 0) continue;
    const hack: Hack = {
      date: h.date,
      name: h.name,
      amount: amount(h.amount),
      returned: amount(h.returnedFunds),
      technique: h.technique || h.classification || null,
    };
    for (const chain of resolved) {
      const list = hacksByChain.get(chain) ?? [];
      list.push(hack);
      hacksByChain.set(chain, list);
    }
  }

  const summaries: Record<string, ChainHackSummary> = {};
  for (const [chain, hacks] of hacksByChain) {
    const byDate = [...hacks].sort((a, b) => a.date - b.date);
    summaries[chain] = {
      count: hacks.length,
      totalLost: hacks.reduce((sum, h) => sum + (h.amount ?? 0), 0),
      totalReturned: hacks.reduce((sum, h) => sum + (h.returned ?? 0), 0),
      firstDate: byDate[0].date,
      latest: byDate[byDate.length - 1],
      largest: [...hacks]
        .filter((h) => h.amount !== null)
        .sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0))
        .slice(0, LARGEST_PER_CHAIN),
    };
  }
  return summaries;
}

const getHacksDigest = unstable_cache(fetchHacksByChain, ["hacks-by-chain-v2", CHAIN_NAME_ALIASES_KEY], {
  revalidate: 21600,
});

export async function getChainHacks(chainName: string): Promise<ChainHackSummary | null> {
  const digest = await getHacksDigest().catch(() => ({}) as Record<string, ChainHackSummary>);
  return digest[chainName] ?? null;
}
