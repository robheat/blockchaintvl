import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "@/components/Link";
import { ArrowRight, ArrowSquareOut, Bridge, Coins, Swap } from "@phosphor-icons/react/ssr";
import { getBridges, type BridgeSummary } from "@/lib/bridges";
import { getChains } from "@/lib/defillama";
import { StatTile } from "@/components/StatTile";
import { ProtocolIcon } from "@/components/ProtocolIcon";
import { JsonLd } from "@/components/JsonLd";
import { HeadRow, NumberCell, Row, TableCard, Th } from "@/components/DataTable";
import { formatPercent, formatUsdCompact, toSlug } from "@/lib/format";
import { breadcrumbSchema, faqSchema, webPageSchema } from "@/lib/schema";
import { socialMetadata } from "@/lib/seo";

export const revalidate = 21600; // CHAIN_DATA_REVALIDATE

const SITE_URL = "https://www.chaintvl.com";
const title = "Crypto Bridges Ranked by TVL";
const description =
  "Crypto bridges ranked by the value they hold: official chain bridges like Arbitrum Bridge and Base Bridge, plus cross-chain bridges and wrapped assets like LayerZero and WBTC. Updated every few hours from DefiLlama.";
// Smaller official bridges are mostly test or abandoned deployments.
const MIN_OFFICIAL_TVL = 100_000;
const CROSS_CHAIN_SHOWN = 50;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/bridges" },
  ...socialMetadata({ title, description, path: "/bridges" }),
};

function changeColor(change: number | null): string {
  if (change === null) return "var(--text-muted)";
  return change >= 0 ? "var(--delta-good)" : "var(--delta-bad)";
}

function BridgeName({ bridge }: { bridge: BridgeSummary }) {
  const inner = (
    <>
      <ProtocolIcon name={bridge.name} logo={bridge.logo} size={22} />
      <span className="font-medium transition-colors group-hover:text-[var(--accent)]" style={{ color: "var(--text-primary)" }}>
        {bridge.name}
      </span>
    </>
  );
  return bridge.url ? (
    <a href={bridge.url} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-2.5">
      {inner}
      <ArrowSquareOut size={13} className="opacity-0 transition-opacity group-hover:opacity-100" style={{ color: "var(--text-muted)" }} />
    </a>
  ) : (
    <span className="flex items-center gap-2.5">{inner}</span>
  );
}

function ChainLink({ name, slugs }: { name: string; slugs: Set<string> }) {
  const slug = toSlug(name);
  return slugs.has(slug) ? (
    <Link href={`/chain/${slug}`} className="transition-colors hover:text-[var(--accent)]" style={{ color: "var(--text-primary)" }}>
      {name}
    </Link>
  ) : (
    <span style={{ color: "var(--text-secondary)" }}>{name}</span>
  );
}

function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-lg font-semibold mb-1" style={{ color: "var(--text-primary)" }}>
      {children}
    </h2>
  );
}

function buildFaqs(official: BridgeSummary[], crossChain: BridgeSummary[], all: BridgeSummary[]) {
  const top = all[0];
  const topOfficial = official[0];
  return [
    {
      question: "What is bridge TVL?",
      answer:
        "Bridge TVL is the dollar value of the assets held in a bridge's contracts. To move a token to another chain, most bridges lock the original on the source chain and issue a representation of it on the destination. The locked assets are what this page counts.",
    },
    {
      question: "Why doesn't ChainTVL show bridge volume?",
      answer:
        "DefiLlama's bridge volume data (deposits and withdrawals per bridge and chain) now requires a paid API plan, and ChainTVL uses only DefiLlama's free data. TVL shows how much value currently sits in each bridge. For how capital is moving between chains, see the Cross-Chain Flows page, which models it from changes in TVL and stablecoin supply.",
    },
    {
      question: "What is an official (canonical) bridge?",
      answer:
        "An official, or canonical, bridge is the one a chain runs for its own users, usually a layer 2's bridge to Ethereum such as the Arbitrum Bridge or Base Bridge. Its TVL is the value users have moved onto that chain through it, held in contracts on the chain it bridges from.",
    },
    ...(top
      ? [
          {
            question: "Which bridge holds the most value?",
            answer: `${top.name}, with ${formatUsdCompact(top.tvl)}.${
              topOfficial ? ` The largest official chain bridge is ${topOfficial.name}, with ${formatUsdCompact(topOfficial.tvl)}.` : ""
            }${crossChain.length > 0 ? ` In total, DefiLlama tracks ${official.length + crossChain.length} bridges holding ${formatUsdCompact(all.reduce((s, b) => s + b.tvl, 0))}.` : ""}`,
          },
        ]
      : []),
    {
      question: "Why are WBTC and other wrapped tokens listed as bridges?",
      answer:
        "DefiLlama counts custodial wrapped assets, such as WBTC, as bridges: a custodian holds the original coins and issues a token for them on another chain. They're listed here with the cross-chain bridges for that reason.",
    },
  ];
}

export default async function BridgesPage() {
  const [bridges, chains] = await Promise.all([getBridges(), getChains()]);
  const chainSlugs = new Set(chains.map((c) => toSlug(c.name)));
  const official = bridges.filter((b) => b.kind === "official" && b.tvl >= MIN_OFFICIAL_TVL);
  const crossChain = bridges.filter((b) => b.kind === "cross-chain");
  const officialTotal = bridges.filter((b) => b.kind === "official").reduce((s, b) => s + b.tvl, 0);
  const crossChainTotal = crossChain.reduce((s, b) => s + b.tvl, 0);
  const faqs = buildFaqs(official, crossChain, bridges);

  return (
    <div className="flex flex-col gap-8">
      <nav className="flex items-center gap-1.5 text-sm" style={{ color: "var(--text-muted)" }} aria-label="Breadcrumb">
        <Link href="/" className="transition-colors hover:text-[var(--text-primary)]">
          Dashboard
        </Link>
        <span>/</span>
        <span style={{ color: "var(--text-secondary)" }}>Bridges</span>
      </nav>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
          Crypto bridges by TVL
        </h1>
        <p className="text-sm mt-2 max-w-3xl leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          The bridges DefiLlama tracks, ranked by the value held in their contracts: official bridges that chains run
          for their own users
          {official.length >= 2 ? ` (${official[0].name}, ${official[1].name})` : ""}, and cross-chain bridges and wrapped
          assets that move tokens between many chains
          {crossChain.length >= 2 ? ` (${crossChain[0].name}, ${crossChain[1].name})` : ""}. DefiLlama&apos;s bridge
          volume data now requires a paid plan, so this page ranks bridges by what they hold rather than what flows
          through them. For a modeled view of capital moving between chains, see{" "}
          <Link href="/flows" style={{ color: "var(--accent)" }} className="hover:underline">
            cross-chain flows
          </Link>
          .
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatTile
          icon={Coins}
          label="Held in bridges"
          value={formatUsdCompact(officialTotal + crossChainTotal)}
          note={`${bridges.length} bridges with TVL`}
        />
        <StatTile
          icon={Bridge}
          label="Official chain bridges"
          value={formatUsdCompact(officialTotal)}
          note={`${bridges.length - crossChain.length} bridges`}
        />
        <StatTile
          icon={Swap}
          label="Cross-chain bridges & wrapped assets"
          value={formatUsdCompact(crossChainTotal)}
          note={`${crossChain.length} bridges`}
        />
      </div>

      <div>
        <SectionHeading>Official chain bridges</SectionHeading>
        <p className="text-sm mb-3 max-w-3xl" style={{ color: "var(--text-secondary)" }}>
          The bridge each chain runs itself, ranked by the value moved onto that chain through it. Bridges holding under $
          {MIN_OFFICIAL_TVL / 1000}K are left out.
        </p>
        <TableCard>
          <HeadRow>
            <Th align="right">#</Th>
            <Th>Bridge</Th>
            <Th>Chain</Th>
            <Th align="right">TVL</Th>
            <Th align="right">7d</Th>
          </HeadRow>
          <tbody>
            {official.map((b, i) => (
              <Row key={b.slug}>
                <td className="py-3 px-3 text-right tabular-nums w-12" style={{ color: "var(--text-muted)" }}>
                  {i + 1}
                </td>
                <td className="py-3 px-3">
                  <BridgeName bridge={b} />
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  {b.servesChain ? <ChainLink name={b.servesChain} slugs={chainSlugs} /> : <span style={{ color: "var(--text-muted)" }}>—</span>}
                </td>
                <NumberCell value={formatUsdCompact(b.tvl)} />
                <NumberCell value={b.change7d === null ? "—" : formatPercent(b.change7d)} color={changeColor(b.change7d)} />
              </Row>
            ))}
          </tbody>
        </TableCard>
      </div>

      <div>
        <SectionHeading>Cross-chain bridges and wrapped assets</SectionHeading>
        <p className="text-sm mb-3 max-w-3xl" style={{ color: "var(--text-secondary)" }}>
          Bridges that connect many chains, plus custodial wrapped tokens such as WBTC, which DefiLlama also counts as
          bridges. &ldquo;Held on&rdquo; is where the bridged assets sit, largest first.
          {crossChain.length > CROSS_CHAIN_SHOWN ? ` Showing the ${CROSS_CHAIN_SHOWN} largest of ${crossChain.length}.` : ""}
        </p>
        <TableCard>
          <HeadRow>
            <Th align="right">#</Th>
            <Th>Bridge</Th>
            <Th>Held on</Th>
            <Th align="right">TVL</Th>
            <Th align="right">7d</Th>
          </HeadRow>
          <tbody>
            {crossChain.slice(0, CROSS_CHAIN_SHOWN).map((b, i) => (
              <Row key={b.slug}>
                <td className="py-3 px-3 text-right tabular-nums w-12" style={{ color: "var(--text-muted)" }}>
                  {i + 1}
                </td>
                <td className="py-3 px-3">
                  <BridgeName bridge={b} />
                </td>
                <td className="py-3 px-3">
                  {b.heldOn.length === 0 ? (
                    <span style={{ color: "var(--text-muted)" }}>—</span>
                  ) : (
                    b.heldOn.map((h, j) => (
                      <span key={h.chain} className="whitespace-nowrap">
                        {j > 0 && <span style={{ color: "var(--text-muted)" }}>, </span>}
                        <ChainLink name={h.chain} slugs={chainSlugs} />
                      </span>
                    ))
                  )}
                </td>
                <NumberCell value={formatUsdCompact(b.tvl)} />
                <NumberCell value={b.change7d === null ? "—" : formatPercent(b.change7d)} color={changeColor(b.change7d)} />
              </Row>
            ))}
          </tbody>
        </TableCard>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-3" style={{ color: "var(--text-primary)" }}>
          Frequently asked questions
        </h2>
        <div className="flex flex-col gap-3">
          {faqs.map((faq) => (
            <details key={faq.question} className="viz-card p-4 group">
              <summary className="cursor-pointer list-none font-medium marker:content-none" style={{ color: "var(--text-primary)" }}>
                {faq.question}
              </summary>
              <p className="text-sm mt-2 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <Link
          href="/flows"
          className="inline-flex items-center gap-1.5 transition-colors hover:text-[var(--text-primary)]"
          style={{ color: "var(--accent)" }}
        >
          Cross-chain flows
          <ArrowRight size={14} weight="bold" />
        </Link>
        <Link
          href="/chains"
          className="inline-flex items-center gap-1.5 transition-colors hover:text-[var(--text-primary)]"
          style={{ color: "var(--accent)" }}
        >
          All chains by TVL
          <ArrowRight size={14} weight="bold" />
        </Link>
      </div>

      <JsonLd
        data={[
          webPageSchema({ path: "/bridges", name: title, description }),
          breadcrumbSchema([
            { name: "Dashboard", url: `${SITE_URL}/` },
            { name: "Bridges", url: `${SITE_URL}/bridges` },
          ]),
          faqSchema(faqs),
        ]}
      />
    </div>
  );
}
