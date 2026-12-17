import { unstable_cache } from "next/cache";
import { CHAIN_DATA_REVALIDATE, getChains } from "./defillama";

const COINS_API = "https://coins.llama.fi";
const PRICE_BATCH = 100;
// The free /mcaps endpoint rejects more than 200 coins per request.
const MCAP_BATCH = 150;
// coins.llama.fi rates how sure it is of each price; below this, don't show one.
const MIN_PRICE_CONFIDENCE = 0.9;

interface TokenQuote {
  price: number | null;
  mcap: number | null;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const positive = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;

/**
 * Price and market cap for every chain token at once (about 300 CoinGecko
 * ids, a handful of batched requests), cached as one small map, so chain
 * pages never call the coins API themselves.
 */
async function fetchTokenQuotes(): Promise<Record<string, TokenQuote>> {
  const chains = await getChains();
  const ids = [...new Set(chains.map((c) => c.geckoId).filter((id): id is string => !!id))];
  const coinKeys = ids.map((id) => `coingecko:${id}`);

  const [priceBatches, mcapBatches] = await Promise.all([
    Promise.all(
      chunk(coinKeys, PRICE_BATCH).map(async (batch) => {
        const res = await fetch(`${COINS_API}/prices/current/${batch.join(",")}`, { cache: "no-store" });
        if (!res.ok) return {};
        const body = (await res.json()) as { coins?: Record<string, { price?: number; confidence?: number }> };
        return body.coins ?? {};
      })
    ),
    Promise.all(
      chunk(coinKeys, MCAP_BATCH).map(async (batch) => {
        const res = await fetch(`${COINS_API}/mcaps`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ coins: batch }),
          cache: "no-store",
        });
        if (!res.ok) return {};
        return (await res.json()) as Record<string, { mcap?: number }>;
      })
    ),
  ]);

  const prices = Object.assign({}, ...priceBatches) as Record<string, { price?: number; confidence?: number }>;
  const mcaps = Object.assign({}, ...mcapBatches) as Record<string, { mcap?: number }>;

  const quotes: Record<string, TokenQuote> = {};
  for (const id of ids) {
    const key = `coingecko:${id}`;
    const priceEntry = prices[key];
    const confident = typeof priceEntry?.confidence !== "number" || priceEntry.confidence >= MIN_PRICE_CONFIDENCE;
    const quote = { price: confident ? positive(priceEntry?.price) : null, mcap: positive(mcaps[key]?.mcap) };
    if (quote.price !== null || quote.mcap !== null) quotes[id] = quote;
  }
  return quotes;
}

// Same interval as the rest of a chain page's data (CHAIN_DATA_REVALIDATE);
// anything shorter would make every chain page rebuild that often too.
const getTokenQuotes = unstable_cache(fetchTokenQuotes, ["token-quotes-v1"], { revalidate: CHAIN_DATA_REVALIDATE });

export interface ChainTokenMarket {
  symbol: string | null;
  price: number | null;
  mcap: number | null;
}

/**
 * Market data for the chain's own token. Null when the chain has no token id,
 * or when it shares the id with a chain that has more TVL: /v2/chains gives
 * legacy duplicates (Optimism, Binance) and sister chains (XRPL EVM) the same
 * id as the main chain, and only the main chain should show that token.
 */
export async function getChainTokenMarket(chainName: string): Promise<ChainTokenMarket | null> {
  const chains = await getChains();
  const chain = chains.find((c) => c.name === chainName);
  if (!chain?.geckoId) return null;

  const sharing = chains.filter((c) => c.geckoId === chain.geckoId).sort((a, b) => b.tvl - a.tvl);
  const owner = sharing[0];
  if (owner.name !== chainName || (sharing.length > 1 && sharing[1].tvl >= owner.tvl)) return null;

  const quotes = await getTokenQuotes().catch(() => ({}) as Record<string, TokenQuote>);
  const quote = quotes[chain.geckoId];
  // A price with no market cap behind it is often a stale or mismatched
  // listing (Blast's came back as $0.0000004), so require both.
  return quote?.mcap ? { symbol: chain.tokenSymbol, ...quote } : null;
}
