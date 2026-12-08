// The text only changes with a deploy, so build it once and serve it from the
// CDN instead of running a function for every crawler that asks for it.
export const dynamic = "force-static";

const BASE_URL = "https://www.chaintvl.com";

const body = `# ChainTVL

> ChainTVL tracks total value locked (TVL) and stablecoin supply across every major blockchain, and models how capital is rotating between chains over time.

ChainTVL pulls live, free-tier data from DefiLlama: chain-level TVL history and protocol TVL (api.llama.fi), stablecoin circulating supply (stablecoins.llama.fi), DEX volume, chain fees and revenue, and the hacks list (api.llama.fi), and token prices and market caps (coins.llama.fi). The Flows page computes a modeled reallocation between chains that are losing share and chains that are gaining share over a selected window. This is disclosed in-page: it is not literal bridge-transaction data, because DefiLlama's real bridge-volume API now requires a paid plan.

## Pages

- [Dashboard](${BASE_URL}/): Global DeFi TVL, 24h/7d/30d change, and a sortable table of chains by TVL and stablecoin supply.
- [All Chains](${BASE_URL}/chains): Every chain with nonzero TVL, ranked by TVL, linking to each chain's page. Common alternate names are listed (e.g. OP Mainnet = Optimism, BSC = BNB Chain, Polygon = Matic).
- [Cross-Chain Flows](${BASE_URL}/flows): A Sankey-style diagram of chains gaining vs. losing TVL or stablecoin share, filterable by 24h/7d/30d.
- [Crypto Bridges](${BASE_URL}/bridges): Bridges ranked by the value they hold (bridge TVL, not volume): official chain bridges such as Arbitrum Bridge and Base Bridge, each linked to the chain it serves, and cross-chain bridges and wrapped assets such as LayerZero and WBTC, with the chains their assets are held on and 7-day change.
- [Compare Chains](${BASE_URL}/compare): Pick up to three chains and overlay their TVL trends, indexed to percent change since the start of the range (or raw TVL) over 30d/90d/1y/all time.

## Chain pages

Every blockchain DefiLlama tracks with nonzero TVL has its own page at \`/chain/{slug}\` (e.g. \`${BASE_URL}/chain/ethereum\`, \`${BASE_URL}/chain/solana\`). Each page has:

- current TVL, TVL rank, 7-day change and stablecoin supply, with a plain-language summary sentence
- TVL by year: start, end, change, high and low for every calendar year, plus the all-time high and its date
- the chain token's price, market cap and market cap / TVL ratio (when the chain has its own token)
- DEX volume (24h and 30d) and the chain's largest DEXs
- chain fees and revenue (24h or 30d), meaning gas fees paid to use the chain itself
- for chains with an official bridge (most layer 2s), the value held in that bridge
- hacks and exploits involving the chain, not counting centralized exchange hacks: count, total stolen and returned, and the largest incidents
- the top DeFi protocols on that chain by TVL (excluding CEX reserves), and historical TVL and stablecoin charts

Chains that once held at least $1M in TVL but have none tracked today (e.g. Blast, Harmony) keep their pages with full history and peak TVL; /chains lists them separately. Old or renamed chain URLs (e.g. /chain/binance, /chain/optimism) redirect to the current chain. Each chain page also publishes \`BreadcrumbList\` and \`Dataset\` JSON-LD. The full, current list of chain pages is in the sitemap.

## Frequently asked questions

- What is TVL (total value locked)? TVL is the total dollar value of crypto assets deposited in a blockchain's DeFi protocols (lending markets, DEX liquidity pools, staking contracts, and similar). It measures capital actively used on a chain, as distinct from that chain's token market cap.
- How are the cross-chain flows on this site calculated? The Flows page models a reallocation from each chain's net change in TVL or stablecoin supply over a chosen window: chains that lost share are sources, chains that gained share are targets, and link widths are proportional to each chain's share of total outflow and inflow. This is a modeled estimate, not literal bridge-transaction data.
- Where does the data come from? DefiLlama's free public APIs only: chain and protocol TVL, DEX volume, fees and the hacks list from api.llama.fi, stablecoin supply from stablecoins.llama.fi, and token prices and market caps from coins.llama.fi.
- How often is it updated? The dashboard's total TVL refreshes every 15 minutes. Per-chain figures (chain pages, bridges, flows, protocol, DEX and fee data) refresh hourly, and the hacks list every 6 hours.

## Sister sites (same team)

- [CryptoCatalyst](https://www.cryptocatalyst.news/): Daily crypto news digest. Chain pages for major chains link to that chain's news there.
- [Token Buybacks](https://www.tokenbuybacks.app/): Daily crypto token buyback tracker. Protocols in a chain's top-protocols table link to their token's buyback page there when one exists.

## Other

- [Privacy Policy](${BASE_URL}/privacy): What is collected on visits (Google Analytics cookies, hosting logs, third-party logo requests). No accounts, forms, or ads.
- [Terms of Service](${BASE_URL}/terms): Informational use only, not financial advice; data is provided as-is from DefiLlama; cross-chain flows are a modeled estimate.
- [Sitemap](${BASE_URL}/sitemap.xml)
- [Robots](${BASE_URL}/robots.txt)
`;

export function GET() {
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
