import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "@/components/Link";
import { notFound, permanentRedirect } from "next/navigation";
import {
  ArrowRight,
  ArrowSquareOut,
  Bridge,
  ChartPie,
  Coins,
  CurrencyCircleDollar,
  GasPump,
  Scales,
  Swap,
} from "@phosphor-icons/react/ssr";
import {
  COMPARE_PICKER_LIMIT,
  getChainDetail,
  getSimilarChains,
  getSimilarInactiveChains,
  resolveChainSlug,
  type ChainDetail,
  type InactiveChain,
} from "@/lib/chains";
import { getTopProtocolsForChain, type ChainProtocolSummary } from "@/lib/protocols";
import { getOfficialBridgesForChain } from "@/lib/bridges";
import { getChainTokenMarket } from "@/lib/markets";
import { getChainDexVolume, hasDexVolume } from "@/lib/dexs";
import { getChainFees } from "@/lib/fees";
import { getChainHacks, type ChainHackSummary } from "@/lib/hacks";
import { allTimeHigh, tvlByYear, type YearTvl } from "@/lib/chain-stats";
import type { TvlPoint } from "@/lib/defillama";
import { TrendChart } from "@/components/TrendChart";
import { downsample } from "@/lib/downsample";
import { StatTile } from "@/components/StatTile";
import { ChainIcon } from "@/components/ChainIcon";
import { ProtocolIcon } from "@/components/ProtocolIcon";
import { JsonLd } from "@/components/JsonLd";
import { HeadRow, NumberCell, Row, TableCard, Th } from "@/components/DataTable";
import {
  formatDate,
  formatMonthDay,
  formatMultiple,
  formatPercent,
  formatPrice,
  formatUsdCompact,
} from "@/lib/format";
import { breadcrumbSchema, chainDatasetSchema } from "@/lib/schema";
import { socialMetadata } from "@/lib/seo";
import { buildChainTitle, buildInactiveChainTitle, chainAlias } from "@/lib/chain-aliases";
import { SISTER_SITES, buybackTokenFor, chainNewsUrl, type BuybackToken } from "@/lib/sister-sites";

// An hour: DefiLlama's TVL itself only moves about hourly, and with ~370 chain
// pages mostly visited by crawlers, each rebuild is a Vercel function run and
// an ISR cache write. Every data source this page reads must also cache for at
// least this long, or Next uses the shortest one instead.
export const revalidate = 3600;

// No chain pages are built ahead of time, but returning an array (even an
// empty one) is what makes Next cache each page for `revalidate` seconds after
// its first visit. Without it every request re-renders the page.
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return [];
}

const SITE_URL = "https://www.chaintvl.com";
// Below this TVL a market cap / TVL ratio is noise (a $40M token over $2K of TVL).
const MIN_TVL_FOR_MCAP_RATIO = 100_000;

function buildSummary(chain: ChainDetail, peak: TvlPoint | null): string {
  const aka = chainAlias(chain.slug)?.aka ?? "";
  if (chain.rank === null) {
    const peakPart = peak ? ` Its TVL peaked at ${formatUsdCompact(peak.tvl)} on ${formatDate(peak.date)}.` : "";
    const stablePart =
      chain.stablecoinSupply > 0 ? ` It still has ${formatUsdCompact(chain.stablecoinSupply)} in stablecoin supply.` : "";
    return `${chain.name}${aka} has no TVL tracked by DefiLlama right now.${peakPart}${stablePart}`;
  }
  const stablecoinPart =
    chain.stablecoinSupply > 0 ? ` and ${formatUsdCompact(chain.stablecoinSupply)} in stablecoin supply` : "";
  const change7d = chain.tvlChange["7d"];
  const trendPart =
    change7d !== null
      ? ` Over the past 7 days, its TVL is ${change7d >= 0 ? "up" : "down"} ${formatPercent(Math.abs(change7d), { signed: false })}.`
      : "";
  return `${chain.name}${aka} ranks #${chain.rank} by total value locked among blockchains DefiLlama tracks, with ${formatUsdCompact(chain.tvl)} in TVL${stablecoinPart}.${trendPart}`;
}

function listPhrase(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

// A year row "starts" on Jan 1 only if its first data point is in the first week.
function startsWithYear(row: YearTvl): boolean {
  const d = new Date(row.startDate * 1000);
  return d.getUTCMonth() === 0 && d.getUTCDate() <= 7;
}

function changeText(change: number | null): string {
  return change === null ? "" : ` (${formatPercent(change)})`;
}

function buildYearSummary(name: string, years: YearTvl[], peak: TvlPoint | null): string {
  const parts: string[] = [];
  if (peak) parts.push(`${name}'s highest TVL on record was ${formatUsdCompact(peak.tvl)}, on ${formatDate(peak.date)}.`);
  const lastFull = years.find((y) => !y.isCurrent);
  if (lastFull) {
    parts.push(
      startsWithYear(lastFull)
        ? `It began ${lastFull.year} at ${formatUsdCompact(lastFull.start)} and ended the year at ${formatUsdCompact(lastFull.end)}${changeText(lastFull.change)}.`
        : `Its first recorded TVL was ${formatUsdCompact(lastFull.start)} on ${formatDate(lastFull.startDate)}, and it ended ${lastFull.year} at ${formatUsdCompact(lastFull.end)}.`
    );
  }
  const current = years.find((y) => y.isCurrent);
  if (current) {
    parts.push(
      startsWithYear(current)
        ? `So far in ${current.year}, it has gone from ${formatUsdCompact(current.start)} to ${formatUsdCompact(current.end)}${changeText(current.change)}.`
        : `Since its first recorded TVL of ${formatUsdCompact(current.start)} on ${formatDate(current.startDate)}, it has reached ${formatUsdCompact(current.end)}.`
    );
  }
  return parts.join(" ");
}

function buildHackSummary(name: string, hacks: ChainHackSummary): string {
  const plural = hacks.count === 1 ? "hack or exploit" : "hacks and exploits";
  const returned =
    hacks.totalReturned > 0 ? `, of which ${formatUsdCompact(hacks.totalReturned)} was later returned or recovered` : "";
  const lost = hacks.totalLost > 0 ? `, with ${formatUsdCompact(hacks.totalLost)} stolen in total${returned}` : "";
  return `Not counting hacks of centralized exchanges, DefiLlama records ${hacks.count} ${plural} involving ${name} since ${new Date(hacks.firstDate * 1000).getUTCFullYear()}${lost}. The most recent was ${hacks.latest.name} on ${formatDate(hacks.latest.date)}.`;
}

function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-lg font-semibold mb-3" style={{ color: "var(--text-primary)" }}>
      {children}
    </h2>
  );
}

function SectionIntro({ children }: { children: ReactNode }) {
  return (
    <p className="text-sm mb-3 max-w-3xl leading-relaxed" style={{ color: "var(--text-secondary)" }}>
      {children}
    </p>
  );
}

function ArrowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 transition-colors hover:text-[var(--text-primary)]"
      style={{ color: "var(--accent)" }}
    >
      {children}
      <ArrowRight size={14} weight="bold" />
    </Link>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  // Redirects and 404s are decided by the page itself; this only names the page.
  if ((await resolveChainSlug(slug)).type !== "chain") return { title: "Chain not found" };
  const chain = await getChainDetail(slug);
  if (!chain) return { title: "Chain not found" };

  const [topProtocols, dexVolume, fees, hacks] = await Promise.all([
    getTopProtocolsForChain(chain.name).catch(() => [] as ChainProtocolSummary[]),
    hasDexVolume(chain.name),
    getChainFees(chain.name),
    getChainHacks(chain.name),
  ]);
  const peak = allTimeHigh(chain.tvlHistory);
  const title =
    chain.rank === null
      ? buildInactiveChainTitle(chain.name, peak ? formatUsdCompact(peak.tvl) : null)
      : buildChainTitle(chain.name, chain.slug, formatUsdCompact(chain.tvl), topProtocols.length > 0);

  const sections = [
    ...(chain.tvlHistory.length > 0 ? ["TVL by year"] : []),
    ...(topProtocols.length > 0 ? ["top protocols"] : []),
    ...(dexVolume ? ["DEX volume"] : []),
    ...(fees ? ["fees"] : []),
    ...(hacks ? ["hack history"] : []),
  ];
  const tail = sections.length > 0 ? ` See ${chain.name}'s ${listPhrase(sections)} on ChainTVL.` : "";
  const description = `${buildSummary(chain, peak)}${tail}`;

  return {
    title,
    description,
    alternates: {
      canonical: `/chain/${chain.slug}`,
    },
    ...socialMetadata({ title, description, path: `/chain/${chain.slug}` }),
  };
}

export default async function ChainDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const resolution = await resolveChainSlug(slug);
  if (resolution.type === "redirect") permanentRedirect(`/chain/${resolution.slug}`);
  if (resolution.type === "missing") notFound();

  const chain = await getChainDetail(slug);
  if (!chain) notFound();

  const isActive = chain.rank !== null;
  const chainUrl = `${SITE_URL}/chain/${chain.slug}`;
  const peak = allTimeHigh(chain.tvlHistory);
  const summary = buildSummary(chain, peak);
  const years = tvlByYear(chain.tvlHistory);

  const [topProtocols, similarChains, inactiveNeighbors, market, dex, fees, hacks, officialBridges] = await Promise.all([
    getTopProtocolsForChain(chain.name).catch(() => [] as ChainProtocolSummary[]),
    getSimilarChains(chain.slug),
    isActive ? Promise.resolve([] as InactiveChain[]) : getSimilarInactiveChains(chain.slug).catch(() => [] as InactiveChain[]),
    getChainTokenMarket(chain.name).catch(() => null),
    getChainDexVolume(chain.name),
    getChainFees(chain.name),
    getChainHacks(chain.name),
    getOfficialBridgesForChain(chain.name),
  ]);

  const newsUrl = chainNewsUrl(chain.slug);
  // The compare picker only knows the top COMPARE_PICKER_LIMIT chains; a chain
  // outside it would be charted with no chip to remove, so only link inside it.
  const rank = chain.rank;
  const compareWith =
    rank !== null && rank <= COMPARE_PICKER_LIMIT
      ? [...similarChains].reverse().find((c) => c.rank < rank) ??
        similarChains.find((c) => c.rank <= COMPARE_PICKER_LIMIT)
      : undefined;
  // Badge only the first (largest) row per token: Jupiter alone can fill three rows.
  const badgedSymbols = new Set<string>();
  const buybackBySlug = new Map<string, BuybackToken>();
  for (const protocol of topProtocols) {
    const buyback = buybackTokenFor(protocol.slug, protocol.parentProtocol);
    if (!buyback || badgedSymbols.has(buyback.symbol)) continue;
    badgedSymbols.add(buyback.symbol);
    buybackBySlug.set(protocol.slug, buyback);
  }

  const tokenLabel = market?.symbol ?? "Token";
  const mcapRatio = market?.mcap && chain.tvl >= MIN_TVL_FOR_MCAP_RATIO ? market.mcap / chain.tvl : null;
  const bridgeTvl = officialBridges.reduce((sum, b) => sum + b.tvl, 0);

  const tiles: ReactNode[] = [
    <StatTile
      key="tvl"
      icon={Coins}
      label="Total value locked"
      value={formatUsdCompact(chain.tvl)}
      delta={isActive ? chain.tvlChange["7d"] : null}
      deltaLabel="7d"
      note={!isActive && peak ? `Peaked at ${formatUsdCompact(peak.tvl)} on ${formatDate(peak.date)}` : undefined}
    />,
    <StatTile
      key="stablecoins"
      icon={CurrencyCircleDollar}
      label="Stablecoin supply"
      value={chain.stablecoinSupply > 0 ? formatUsdCompact(chain.stablecoinSupply) : "No data"}
    />,
  ];
  if (market?.mcap) {
    tiles.push(
      <StatTile
        key="mcap"
        icon={ChartPie}
        label={`${tokenLabel} market cap`}
        value={formatUsdCompact(market.mcap)}
        note={market.price ? `Price ${formatPrice(market.price)}` : undefined}
      />
    );
  }
  if (mcapRatio !== null) {
    tiles.push(
      <StatTile
        key="mcap-tvl"
        icon={Scales}
        label="Market cap / TVL"
        value={formatMultiple(mcapRatio)}
        note={`${tokenLabel} market cap divided by TVL`}
      />
    );
  }
  if (dex?.volume24h) {
    tiles.push(
      <StatTile
        key="dex"
        icon={Swap}
        label="DEX volume (24h)"
        value={formatUsdCompact(dex.volume24h)}
        note={dex.volume30d ? `30 days: ${formatUsdCompact(dex.volume30d)}` : undefined}
      />
    );
  }
  if (fees) {
    const useMonth = fees.fees30d !== null;
    tiles.push(
      <StatTile
        key="fees"
        icon={GasPump}
        label={useMonth ? "Chain fees (30d)" : "Chain fees (24h)"}
        value={formatUsdCompact((useMonth ? fees.fees30d : fees.fees24h) ?? 0)}
        note={
          useMonth && fees.revenue30d !== null
            ? `Revenue (30d): ${formatUsdCompact(fees.revenue30d)}`
            : !useMonth && fees.revenue24h !== null
              ? `Revenue (24h): ${formatUsdCompact(fees.revenue24h)}`
              : undefined
        }
      />
    );
  }
  if (officialBridges.length > 0) {
    tiles.push(
      <StatTile
        key="bridge"
        icon={Bridge}
        label="Official bridge TVL"
        value={formatUsdCompact(bridgeTvl)}
        delta={officialBridges.length === 1 ? officialBridges[0].change7d : null}
        deltaLabel="7d"
        note={officialBridges.length === 1 ? officialBridges[0].name : `${officialBridges.length} official bridges`}
      />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <nav className="flex items-center gap-1.5 text-sm" style={{ color: "var(--text-muted)" }} aria-label="Breadcrumb">
        <Link href="/" className="transition-colors hover:text-[var(--text-primary)]">
          Dashboard
        </Link>
        <span>/</span>
        <Link href="/chains" className="transition-colors hover:text-[var(--text-primary)]">
          All chains
        </Link>
        <span>/</span>
        <span style={{ color: "var(--text-secondary)" }}>{chain.name}</span>
      </nav>

      <div>
        <span
          className="inline-block text-xs font-medium px-2 py-0.5 rounded-full mb-2"
          style={{ color: "var(--text-secondary)", background: "var(--surface-2)" }}
        >
          {isActive ? `Rank #${chain.rank} by TVL` : "No TVL tracked now"}
        </span>
        <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
          <ChainIcon name={chain.name} size={32} />
          {chain.name}
        </h1>
        <p className="text-sm mt-2 max-w-2xl leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {summary}
        </p>
        {newsUrl && (
          <a
            href={newsUrl}
            className="inline-flex items-center gap-1.5 text-sm mt-3 transition-colors hover:text-[var(--text-primary)]"
            style={{ color: "var(--accent)" }}
          >
            Latest {chain.name} news on {SISTER_SITES.cryptocatalyst.name}
            <ArrowRight size={14} weight="bold" />
          </a>
        )}
      </div>

      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${tiles.length >= 3 ? "lg:grid-cols-3" : ""}`}>{tiles}</div>

      {topProtocols.length > 0 && (
        <div>
          <SectionHeading>Top protocols on {chain.name}</SectionHeading>
          <TableCard>
            <HeadRow>
              <Th>Protocol</Th>
              <Th>Category</Th>
              <Th align="right">TVL on {chain.name}</Th>
            </HeadRow>
            <tbody>
              {topProtocols.map((protocol) => {
                const buyback = buybackBySlug.get(protocol.slug);
                return (
                  <Row key={protocol.slug}>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {protocol.url ? (
                          <a
                            href={protocol.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-center gap-2.5"
                          >
                            <ProtocolIcon name={protocol.name} logo={protocol.logo} size={22} />
                            <span
                              className="font-medium transition-colors group-hover:text-[var(--accent)]"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {protocol.name}
                            </span>
                            <ArrowSquareOut
                              size={13}
                              className="opacity-0 transition-opacity group-hover:opacity-100"
                              style={{ color: "var(--text-muted)" }}
                            />
                          </a>
                        ) : (
                          <span className="flex items-center gap-2.5">
                            <ProtocolIcon name={protocol.name} logo={protocol.logo} size={22} />
                            <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                              {protocol.name}
                            </span>
                          </span>
                        )}
                        {buyback && (
                          <a
                            href={buyback.url}
                            title={`${buyback.symbol} buyback history on ${SISTER_SITES.tokenbuybacks.name}`}
                            className="text-xs font-medium px-2 py-0.5 rounded-full transition-colors hover:text-[var(--text-primary)]"
                            style={{ color: "var(--accent)", background: "var(--accent-wash)" }}
                          >
                            {buyback.symbol} buybacks
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3" style={{ color: "var(--text-secondary)" }}>
                      {protocol.category}
                    </td>
                    <NumberCell value={formatUsdCompact(protocol.tvl)} />
                  </Row>
                );
              })}
            </tbody>
          </TableCard>
        </div>
      )}

      <div>
        <SectionHeading>TVL history</SectionHeading>
        <div className="viz-card p-4">
          <TrendChart points={downsample(chain.tvlHistory.map((p) => ({ date: p.date, value: Math.round(p.tvl) })))} />
        </div>
      </div>

      {years.length > 0 && (
        <div>
          <SectionHeading>{chain.name} TVL by year</SectionHeading>
          <SectionIntro>{buildYearSummary(chain.name, years, peak)}</SectionIntro>
          <TableCard>
            <HeadRow>
              <Th>Year</Th>
              <Th align="right">Start</Th>
              <Th align="right">End</Th>
              <Th align="right">Change</Th>
              <Th align="right">High</Th>
              <Th align="right">Low</Th>
            </HeadRow>
            <tbody>
              {years.map((y) => (
                <Row key={y.year}>
                  <td className="py-3 px-3 whitespace-nowrap font-medium" style={{ color: "var(--text-primary)" }}>
                    {y.year}
                    {y.isCurrent && (
                      <span className="ml-1.5 text-xs font-normal" style={{ color: "var(--text-muted)" }}>
                        to date
                      </span>
                    )}
                    {!startsWithYear(y) && (
                      <span className="block text-xs font-normal" style={{ color: "var(--text-muted)" }}>
                        from {formatMonthDay(y.startDate)}
                      </span>
                    )}
                  </td>
                  <NumberCell value={formatUsdCompact(y.start)} />
                  <NumberCell value={formatUsdCompact(y.end)} />
                  <NumberCell
                    value={y.change === null ? "—" : formatPercent(y.change)}
                    color={
                      y.change === null
                        ? "var(--text-muted)"
                        : y.change >= 0
                          ? "var(--delta-good)"
                          : "var(--delta-bad)"
                    }
                  />
                  <NumberCell value={formatUsdCompact(y.high)} sub={formatMonthDay(y.highDate)} />
                  <NumberCell value={formatUsdCompact(y.low)} sub={formatMonthDay(y.lowDate)} />
                </Row>
              ))}
            </tbody>
          </TableCard>
        </div>
      )}

      {dex && dex.topDexes.length > 0 && (
        <div>
          <SectionHeading>Top DEXs on {chain.name}</SectionHeading>
          <SectionIntro>
            Decentralized exchanges on {chain.name} handled{" "}
            {dex.volume24h ? `${formatUsdCompact(dex.volume24h)} in trading volume over the last 24 hours and ` : ""}
            {formatUsdCompact(dex.volume30d ?? 0)} over the last 30 days.
            {dex.change7d !== null &&
              ` Volume over the last 7 days is ${dex.change7d >= 0 ? "up" : "down"} ${formatPercent(Math.abs(dex.change7d), { signed: false })} on the week before.`}
          </SectionIntro>
          <TableCard>
            <HeadRow>
              <Th>DEX</Th>
              <Th align="right">24h volume</Th>
              <Th align="right">30d volume</Th>
            </HeadRow>
            <tbody>
              {dex.topDexes.map((d) => (
                <Row key={d.name}>
                  <td className="py-3 px-3">
                    <span className="flex items-center gap-2.5">
                      <ProtocolIcon name={d.name} logo={d.logo} size={22} />
                      <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                        {d.name}
                      </span>
                    </span>
                  </td>
                  <NumberCell value={d.volume24h === null ? "—" : formatUsdCompact(d.volume24h)} />
                  <NumberCell value={d.volume30d === null ? "—" : formatUsdCompact(d.volume30d)} />
                </Row>
              ))}
            </tbody>
          </TableCard>
        </div>
      )}

      {chain.stablecoinHistory.length > 0 && (
        <div>
          <SectionHeading>Stablecoin supply history</SectionHeading>
          <p className="text-sm mb-3" style={{ color: "var(--text-secondary)" }}>
            A proxy for capital moving in and out of {chain.name} via stablecoins.
          </p>
          <div className="viz-card p-4">
            <TrendChart
              points={downsample(
                chain.stablecoinHistory.map((p) => ({ date: p.date, value: Math.round(p.totalCirculatingUSD) }))
              )}
              color="var(--flow-inflow)"
              washColor="var(--series-tvl-wash)"
            />
          </div>
        </div>
      )}

      {hacks && (
        <div>
          <SectionHeading>Hacks and exploits on {chain.name}</SectionHeading>
          <SectionIntro>{buildHackSummary(chain.name, hacks)}</SectionIntro>
          {hacks.largest.length > 0 && (
            <TableCard>
              <HeadRow>
                <Th>Date</Th>
                <Th>Project</Th>
                <Th>Technique</Th>
                <Th align="right">Stolen</Th>
              </HeadRow>
              <tbody>
                {hacks.largest.map((h) => (
                  <Row key={`${h.name}-${h.date}`}>
                    <td className="py-3 px-3 whitespace-nowrap tabular-nums" style={{ color: "var(--text-secondary)" }}>
                      {formatDate(h.date)}
                    </td>
                    <td className="py-3 px-3 font-medium" style={{ color: "var(--text-primary)" }}>
                      {h.name}
                    </td>
                    <td className="py-3 px-3" style={{ color: "var(--text-secondary)" }}>
                      {h.technique ?? "—"}
                    </td>
                    <NumberCell
                      value={formatUsdCompact(h.amount ?? 0)}
                      sub={h.returned ? `${formatUsdCompact(h.returned)} returned` : undefined}
                    />
                  </Row>
                ))}
              </tbody>
            </TableCard>
          )}
        </div>
      )}

      {similarChains.length > 0 && (
        <div>
          <SectionHeading>Chains with similar TVL</SectionHeading>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {similarChains.map((c) => (
              <ChainLinkCard key={c.slug} slug={c.slug} name={c.name} lead={`#${c.rank}`} value={formatUsdCompact(c.tvl)} />
            ))}
          </div>
        </div>
      )}

      {inactiveNeighbors.length > 0 && (
        <div>
          <SectionHeading>Other chains with no TVL tracked now</SectionHeading>
          <SectionIntro>Chains that once held a similar amount, by peak TVL.</SectionIntro>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {inactiveNeighbors.map((c) => (
              <ChainLinkCard
                key={c.slug}
                slug={c.slug}
                name={c.name}
                value={`Peak ${formatUsdCompact(c.peakTvl)}`}
              />
            ))}
          </div>
        </div>
      )}

      <div className="-mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        {compareWith && (
          <ArrowLink href={`/compare?chains=${chain.slug},${compareWith.slug}&range=1y&metric=indexed`}>
            Compare {chain.name} vs {compareWith.name}
          </ArrowLink>
        )}
        <ArrowLink href="/chains">All chains by TVL</ArrowLink>
        {officialBridges.length > 0 && <ArrowLink href="/bridges">Crypto bridges by TVL</ArrowLink>}
      </div>

      <JsonLd
        data={[
          breadcrumbSchema([
            { name: "Dashboard", url: `${SITE_URL}/` },
            { name: "All chains", url: `${SITE_URL}/chains` },
            { name: chain.name, url: chainUrl },
          ]),
          chainDatasetSchema({
            chainName: chain.name,
            url: chainUrl,
            description: summary,
            tvlHistory: chain.tvlHistory,
            stablecoinHistory: chain.stablecoinHistory,
          }),
        ]}
      />
    </div>
  );
}

function ChainLinkCard({ slug, name, lead, value }: { slug: string; name: string; lead?: string; value: string }) {
  return (
    <Link
      href={`/chain/${slug}`}
      className="viz-card group flex items-center gap-2.5 px-3 py-2.5 transition-colors hover:bg-[var(--surface-2)]"
    >
      {lead && (
        <span className="w-7 shrink-0 text-right text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
          {lead}
        </span>
      )}
      <ChainIcon name={name} size={20} />
      <span
        className="min-w-0 flex-1 truncate text-sm font-medium transition-colors group-hover:text-[var(--accent)]"
        style={{ color: "var(--text-primary)" }}
      >
        {name}
      </span>
      <span className="text-sm tabular-nums" style={{ color: "var(--text-secondary)" }}>
        {value}
      </span>
    </Link>
  );
}
