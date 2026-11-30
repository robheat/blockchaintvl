import { toSlug } from "./format";

/**
 * Turns the chain names DefiLlama's other datasets use into the names
 * /v2/chains uses (and so our chain pages use).
 *
 * DefiLlama isn't consistent across its own APIs: /protocols keys chainTvls by
 * older internal names ("Binance", "Optimism"), the hacks list uses free-text
 * names ("Binance Smart Chain", "BNB Chain"), and /v2/chains itself still lists
 * zero-TVL legacy entries named exactly "Binance" and "Optimism". An alias
 * therefore has to win over an exact match, or BSC's data would land on the
 * dead "Binance" entry instead of BSC.
 *
 * Key: the other dataset's name (matched case-insensitively). Value: the name in /v2/chains.
 */
export const CHAIN_NAME_ALIASES: Readonly<Record<string, string>> = {
  // Older /protocols chainTvls keys. Each pair was checked against matching TVL
  // and the chain's known top protocols.
  Binance: "BSC",
  Optimism: "OP Mainnet",
  xDai: "Gnosis",
  RSK: "Rootstock",
  HydraDX: "Hydration",
  Proton: "XPR Network",
  Pulse: "PulseChain",
  EOS: "Vaulta",
  Ripple: "XRPL",
  Thorchain: "THORChain",
  Strato: "Strato Chain",
  "zkSync Era": "ZKsync Era",
  Elrond: "MultiversX",
  "Reya Network": "ReyaChain",
  Klaytn: "Kaia",
  Bitkub: "KUB",
  Fuel: "Fuel Ignition",
  WEMIX: "WEMIX3.0",
  Aleo: "ALEO",
  Op_Bnb: "opBNB",
  Map: "MAP Protocol",
  Terra: "Terra Classic",
  Mantra: "MANTRA",
  Persistence: "Persistence One",
  // Free-text names in the hacks list.
  "Binance Smart Chain": "BSC",
  "BNB Chain": "BSC",
  BNB: "BSC",
  XRP: "XRPL",
  "Gnosis Chain": "Gnosis",
  "Ethereum Classic": "EthereumClassic",
  ETC: "EthereumClassic",
  ZIGChain: "ZIG Chain",
  "Huobi Eco Chain": "Heco",
  // Official bridge names once the " Bridge" suffix is stripped.
  "Manta Pacific": "Manta",
  Reya: "ReyaChain",
};

/** Changes whenever the aliases do; part of every cache key built on them. */
export const CHAIN_NAME_ALIASES_KEY = JSON.stringify(CHAIN_NAME_ALIASES);

const aliasByLowerName = new Map(
  Object.entries(CHAIN_NAME_ALIASES).map(([from, to]) => [from.toLowerCase(), to] as const)
);

export type ChainNameResolver = (raw: string) => string | null;

/**
 * Resolves another dataset's chain name to one of `chainNames`: alias first,
 * then an exact match, then a case-insensitive one ("TRON" -> "Tron").
 * Returns null for anything that isn't a chain we have a page for, which also
 * drops chainTvls breakdown keys like "staking" or "Ethereum-borrowed".
 */
export function createChainNameResolver(chainNames: Iterable<string>): ChainNameResolver {
  const exact = new Set(chainNames);
  const byLowerName = new Map<string, string>();
  for (const name of exact) {
    if (!byLowerName.has(name.toLowerCase())) byLowerName.set(name.toLowerCase(), name);
  }
  return (raw) => {
    const name = raw.trim();
    if (!name) return null;
    const alias = aliasByLowerName.get(name.toLowerCase());
    if (alias) return exact.has(alias) ? alias : null;
    if (exact.has(name)) return name;
    return byLowerName.get(name.toLowerCase()) ?? null;
  };
}

// "Terra" means Terra Classic in DefiLlama's older data, but someone typing
// /chain/terra may well want Terra 2.0, so it doesn't get a slug redirect.
const NO_SLUG_REDIRECT = new Set(["Terra"]);

/**
 * /chain/{from} -> /chain/{to} permanent redirects: every alias above whose
 * slug differs from its target's (so /chain/binance, a dead duplicate of BSC
 * that /v2/chains still lists, goes to /chain/bsc), plus chains DefiLlama has
 * renamed since Google indexed their old URL.
 */
export const CHAIN_SLUG_REDIRECTS: ReadonlyMap<string, string> = new Map([
  ...Object.entries(CHAIN_NAME_ALIASES)
    .filter(([from, to]) => !NO_SLUG_REDIRECT.has(from) && toSlug(from) !== toSlug(to))
    .map(([from, to]) => [toSlug(from), toSlug(to)] as const),
  // DefiLlama now lists this chain only as "Bittensor EVM".
  ["bittensor", "bittensor-evm"],
]);
