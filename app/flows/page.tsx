import type { Metadata } from "next";
import Link from "@/components/Link";
import { TrendDown, TrendUp } from "@phosphor-icons/react/ssr";
import { getChainDirectory, getFlowChangeMetrics, WINDOWS, type Window, type FlowMetric } from "@/lib/chains";
import { computeReallocation } from "@/lib/flows";
import { FlowSankey } from "@/components/FlowSankey";
import { FilterPill } from "@/components/FilterPill";
import { JsonLd } from "@/components/JsonLd";
import { formatUsdCompact, toSlug } from "@/lib/format";
import { breadcrumbSchema } from "@/lib/schema";
import { socialMetadata } from "@/lib/seo";

export const revalidate = 900;

const flowsTitle = "Cross-Chain Flows";
const flowsDescription =
  "See which blockchains are gaining and losing TVL and stablecoin supply, visualized as a cross-chain capital flow diagram. Filter by 24h, 7d, or 30d.";

export const metadata: Metadata = {
  title: flowsTitle,
  description: flowsDescription,
  alternates: {
    // Canonical to the bare /flows URL: the window/metric query params
    // produce several near-duplicate URLs for the same underlying page,
    // and we want ranking signal consolidated on one of them.
    canonical: "/flows",
  },
  ...socialMetadata({ title: flowsTitle, description: flowsDescription, path: "/flows" }),
};

const METRICS: { key: FlowMetric; label: string }[] = [
  { key: "tvl", label: "TVL" },
  { key: "stablecoin", label: "Stablecoin supply" },
];

function isWindow(value: string | undefined): value is Window {
  return !!value && (WINDOWS as string[]).includes(value);
}

function isMetric(value: string | undefined): value is FlowMetric {
  return value === "tvl" || value === "stablecoin";
}

export default async function FlowsPage({
  searchParams,
}: {
  searchParams: Promise<{ window?: string; metric?: string }>;
}) {
  const params = await searchParams;
  const window: Window = isWindow(params.window) ? params.window : "7d";
  const metric: FlowMetric = isMetric(params.metric) ? params.metric : "tvl";

  const [metrics, directory] = await Promise.all([
    getFlowChangeMetrics(window, metric),
    getChainDirectory().catch(() => []),
  ]);
  const reallocation = computeReallocation(metrics);
  const { links, totalOutflow, totalInflow } = reallocation;
  // Stablecoin-mode names come from a different DefiLlama list than chain pages,
  // so only link a label whose slug is a real chain page.
  const chainSlugs = new Set(directory.map((c) => c.slug));
  const nodes = reallocation.nodes.map((n) => {
    const slug = toSlug(n.name);
    return !n.synthetic && chainSlugs.has(slug) ? { ...n, href: `/chain/${slug}` } : n;
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
          Cross-chain flows
        </h1>
        <p className="text-sm mt-1 max-w-2xl" style={{ color: "var(--text-secondary)" }}>
          Chains losing share on the left, chains gaining share on the right. Link widths are a{" "}
          <strong style={{ color: "var(--text-primary)" }}>modeled reallocation</strong> of the net
          change, not literal bridge-transaction routes, since DefiLlama&apos;s bridge-volume API now
          requires a paid plan. Widths are proportional to each chain&apos;s share of total outflow and
          inflow for the window. For the value held in bridges themselves, see{" "}
          <Link href="/bridges" style={{ color: "var(--accent)" }} className="hover:underline">
            crypto bridges by TVL
          </Link>
          .
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="flex gap-2">
          {WINDOWS.map((w) => (
            <FilterPill key={w} href={`/flows?window=${w}&metric=${metric}`} active={w === window}>
              {w}
            </FilterPill>
          ))}
        </div>
        <div className="flex gap-2">
          {METRICS.map((m) => (
            <FilterPill key={m.key} href={`/flows?window=${window}&metric=${m.key}`} active={m.key === metric}>
              {m.label}
            </FilterPill>
          ))}
        </div>
      </div>

      <div className="viz-card p-4">
        <FlowSankey nodes={nodes} links={links} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm" style={{ color: "var(--text-secondary)" }}>
        <div className="viz-card p-4 flex items-center gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
            style={{ background: "rgba(230, 103, 103, 0.12)" }}
          >
            <TrendDown size={18} weight="bold" color="var(--flow-outflow)" />
          </span>
          <div>
            <div style={{ color: "var(--text-muted)" }}>Total outflow (losing chains)</div>
            <div className="text-lg font-semibold" style={{ color: "var(--flow-outflow)" }}>
              {formatUsdCompact(totalOutflow)}
            </div>
          </div>
        </div>
        <div className="viz-card p-4 flex items-center gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
            style={{ background: "var(--accent-wash)" }}
          >
            <TrendUp size={18} weight="bold" color="var(--flow-inflow)" />
          </span>
          <div>
            <div style={{ color: "var(--text-muted)" }}>Total inflow (gaining chains)</div>
            <div className="text-lg font-semibold" style={{ color: "var(--flow-inflow)" }}>
              {formatUsdCompact(totalInflow)}
            </div>
          </div>
        </div>
      </div>

      <JsonLd
        data={breadcrumbSchema([
          { name: "Dashboard", url: "https://www.chaintvl.com/" },
          { name: "Cross-Chain Flows", url: "https://www.chaintvl.com/flows" },
        ])}
      />
    </div>
  );
}
