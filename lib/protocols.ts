import { unstable_cache } from "next/cache";
import { CHAIN_DATA_REVALIDATE, getChains } from "./defillama";
import { CHAIN_NAME_ALIASES_KEY, createChainNameResolver, type ChainNameResolver } from "./chain-names";

const PROTOCOLS_API = "https://api.llama.fi/protocols";
// CEX reserves show up as "protocols" in DefiLlama's TVL model but aren't
// DeFi protocols a visitor would recognize as one -- the noisiest exclusion.
const EXCLUDED_CATEGORIES = new Set(["CEX"]);
const TOP_N_PER_CHAIN = 8;
const BRIDGE_HELD_ON_LIMIT = 3;

// DefiLlama's bridge categories. "Bridge Aggregator(s)" hold no TVL of their
// own (they route through these), so they're left out.
const OFFICIAL_BRIDGE_CATEGORY = "Canonical Bridge";
const CROSS_CHAIN_BRIDGE_CATEGORIES = new Set(["Bridge", "Cross Chain Bridge"]);

export interface ChainProtocolSummary {
  name: string;
  slug: string;
  category: string;
  tvl: number;
  logo: string | null;
  url: string | null;
  /** DefiLlama parent, e.g. "parent#uniswap" for uniswap-v3. */
  parentProtocol: string | null;
}

export interface BridgeSummary {
  name: string;
  slug: string;
  /** "official": a chain's own canonical bridge. "cross-chain": general bridges and wrapped assets. */
  kind: "official" | "cross-chain";
  tvl: number;
  /** Fractions (0.05 = +5%), or null when DefiLlama has no change figure. */
  change1d: number | null;
  change7d: number | null;
  logo: string | null;
  url: string | null;
  /** Chains whose contracts hold the bridged assets, largest first. */
  heldOn: { chain: string; tvl: number }[];
  /** Official bridges only: the chain the bridge serves, when its name identifies one. */
  servesChain: string | null;
}

interface ProtocolsDigest {
  byChain: Record<string, ChainProtocolSummary[]>;
  bridges: BridgeSummary[];
}

interface RawProtocol {
  name?: string;
  slug?: string;
  category?: string;
  logo?: string | null;
  url?: string | null;
  parentProtocol?: string;
  tvl?: number | null;
  change_1d?: number | null;
  change_7d?: number | null;
  chainTvls?: Record<string, number>;
}

function percentToFraction(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value / 100 : null;
}

/**
 * The chain an official bridge serves, from its name: "Arbitrum Bridge" ->
 * Arbitrum, "zkSync Era txBridge" -> ZKsync Era, "SuiBridge" -> Sui. Names
 * that don't identify a chain we list (e.g. "B2 Buzz") stay null rather than
 * being guessed.
 */
function chainServedByOfficialBridge(name: string, resolve: ChainNameResolver): string | null {
  const base = name
    .replace(/\s+(stake\s+|core\s+)?(tx)?bridge$/i, "")
    .replace(/\s+gateway$/i, "")
    .replace(/(?<=\S)bridge$/i, "")
    .trim();
  return base ? resolve(base) : null;
}

/**
 * DefiLlama's /protocols is the only free endpoint with chain-level protocol
 * TVL, and it's ~9MB (over Next's 2MB fetch-cache ceiling, so it can't be
 * cached as a fetch response at all -- see lib/defillama.ts). Instead of
 * re-downloading that on every page visit, this does the expensive fetch
 * once, reduces it to a small digest (each chain's top protocols, plus every
 * bridge for /bridges), and caches only that with unstable_cache.
 */
async function fetchProtocolsDigest(): Promise<ProtocolsDigest> {
  const [res, chains] = await Promise.all([fetch(PROTOCOLS_API, { cache: "no-store" }), getChains()]);

  if (!res.ok) {
    throw new Error(`DefiLlama protocols request failed (${res.status} ${res.statusText})`);
  }

  const raw = (await res.json()) as RawProtocol[];
  // chainTvls keys include derived breakdowns like "Ethereum-borrowed" or
  // "staking" alongside the real "Ethereum" entry; the resolver only accepts
  // real chain names, which filters those out.
  const resolve = createChainNameResolver(chains.map((c) => c.name));

  const byChain: Record<string, ChainProtocolSummary[]> = {};
  const bridges: BridgeSummary[] = [];

  for (const p of raw) {
    if (!p.name || !p.slug || !p.chainTvls) continue;
    if (p.category && EXCLUDED_CATEGORIES.has(p.category)) continue;

    const heldOn: { chain: string; tvl: number }[] = [];
    for (const [key, tvl] of Object.entries(p.chainTvls)) {
      const chainName = resolve(key);
      if (!chainName || typeof tvl !== "number" || tvl <= 0) continue;
      heldOn.push({ chain: chainName, tvl });

      (byChain[chainName] ??= []).push({
        name: p.name,
        slug: p.slug,
        category: p.category ?? "Other",
        tvl,
        logo: p.logo ?? null,
        url: p.url ?? null,
        parentProtocol: p.parentProtocol ?? null,
      });
    }

    const isOfficial = p.category === OFFICIAL_BRIDGE_CATEGORY;
    if ((isOfficial || CROSS_CHAIN_BRIDGE_CATEGORIES.has(p.category ?? "")) && typeof p.tvl === "number" && p.tvl > 0) {
      bridges.push({
        name: p.name,
        slug: p.slug,
        kind: isOfficial ? "official" : "cross-chain",
        tvl: p.tvl,
        change1d: percentToFraction(p.change_1d),
        change7d: percentToFraction(p.change_7d),
        logo: p.logo ?? null,
        url: p.url ?? null,
        heldOn: heldOn.sort((a, b) => b.tvl - a.tvl).slice(0, BRIDGE_HELD_ON_LIMIT),
        servesChain: isOfficial ? chainServedByOfficialBridge(p.name, resolve) : null,
      });
    }
  }

  for (const chainName of Object.keys(byChain)) {
    byChain[chainName] = byChain[chainName].sort((a, b) => b.tvl - a.tvl).slice(0, TOP_N_PER_CHAIN);
  }

  return { byChain, bridges: bridges.sort((a, b) => b.tvl - a.tvl) };
}

// The alias map is part of the key so editing it invalidates the cached digest
// immediately instead of serving the old grouping until the next revalidate.
// Bump the version whenever the digest's shape changes: Vercel's data cache
// outlives deploys, and an old-shaped entry would break the pages reading it.
export const getProtocolsDigest = unstable_cache(fetchProtocolsDigest, ["protocols-digest-v1", CHAIN_NAME_ALIASES_KEY], {
  revalidate: CHAIN_DATA_REVALIDATE,
});

export async function getTopProtocolsForChain(chainName: string): Promise<ChainProtocolSummary[]> {
  const digest = await getProtocolsDigest();
  return digest.byChain[chainName] ?? [];
}
