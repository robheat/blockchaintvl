import type { Metadata } from "next";
import Link from "@/components/Link";
import { getChainDirectory, getInactiveChains, INACTIVE_CHAIN_MIN_PEAK_TVL, type InactiveChain } from "@/lib/chains";
import { chainAlias } from "@/lib/chain-aliases";
import { ChainIcon } from "@/components/ChainIcon";
import { JsonLd } from "@/components/JsonLd";
import { formatDate, formatUsdCompact } from "@/lib/format";
import { breadcrumbSchema, itemListSchema, webPageSchema } from "@/lib/schema";
import { socialMetadata } from "@/lib/seo";

export const revalidate = 21600; // CHAIN_DATA_REVALIDATE

const SITE_URL = "https://www.chaintvl.com";
const description =
  "Full list of every blockchain DefiLlama tracks with nonzero total value locked, ranked by TVL, with a page for each chain's TVL history, stablecoin supply and top protocols.";

function titleFor(count: number): string {
  return count > 0 ? `List of All ${count} Blockchains by TVL` : "List of All Blockchains by TVL";
}

export async function generateMetadata(): Promise<Metadata> {
  const title = titleFor((await getChainDirectory().catch(() => [])).length);
  return {
    title,
    description,
    alternates: { canonical: "/chains" },
    ...socialMetadata({ title, description, path: "/chains" }),
  };
}

export default async function ChainsPage() {
  const [chains, inactive] = await Promise.all([
    getChainDirectory(),
    getInactiveChains().catch(() => [] as InactiveChain[]),
  ]);
  const title = titleFor(chains.length);

  return (
    <div className="flex flex-col gap-6">
      <nav className="flex items-center gap-1.5 text-sm" style={{ color: "var(--text-muted)" }} aria-label="Breadcrumb">
        <Link href="/" className="transition-colors hover:text-[var(--text-primary)]">
          Dashboard
        </Link>
        <span>/</span>
        <span style={{ color: "var(--text-secondary)" }}>All chains</span>
      </nav>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
          All {chains.length} blockchains by TVL
        </h1>
        <p className="text-sm mt-1 max-w-2xl" style={{ color: "var(--text-secondary)" }}>
          Every chain DefiLlama tracks with nonzero total value locked, ranked by current TVL. Each chain has its own
          page with TVL history, stablecoin supply and its top DeFi protocols.
        </p>
      </div>

      <div className="viz-card overflow-x-auto">
        <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: "1px solid var(--gridline)", background: "var(--surface-2)" }}>
              <th
                className="py-2.5 px-3 text-right text-xs font-medium uppercase tracking-wide w-12"
                style={{ color: "var(--text-secondary)" }}
              >
                #
              </th>
              <th
                className="py-2.5 px-3 text-left text-xs font-medium uppercase tracking-wide"
                style={{ color: "var(--text-secondary)" }}
              >
                Chain
              </th>
              <th
                className="py-2.5 px-3 text-right text-xs font-medium uppercase tracking-wide"
                style={{ color: "var(--text-secondary)" }}
              >
                TVL
              </th>
            </tr>
          </thead>
          <tbody>
            {chains.map((chain) => {
              const alias = chainAlias(chain.slug)?.title;
              return (
                <tr
                  key={chain.slug}
                  style={{ borderBottom: "1px solid var(--gridline)" }}
                  className="transition-colors hover:bg-[var(--surface-2)]"
                >
                  <td className="py-2.5 px-3 text-right tabular-nums" style={{ color: "var(--text-muted)" }}>
                    {chain.rank}
                  </td>
                  <td className="py-2.5 px-3">
                    <Link href={`/chain/${chain.slug}`} className="group flex items-center gap-2.5">
                      <ChainIcon name={chain.name} size={20} />
                      <span
                        className="font-medium transition-colors group-hover:text-[var(--accent)]"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {chain.name}
                      </span>
                      {alias && (
                        <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                          {alias}
                        </span>
                      )}
                    </Link>
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums" style={{ color: "var(--text-primary)" }}>
                    {formatUsdCompact(chain.tvl)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {inactive.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
            Chains with no TVL tracked now
          </h2>
          <p className="text-sm mt-1 mb-3 max-w-2xl" style={{ color: "var(--text-secondary)" }}>
            {inactive.length} chains that once held at least ${INACTIVE_CHAIN_MIN_PEAK_TVL / 1_000_000}M in DeFi TVL
            but have none tracked by DefiLlama today, by peak TVL. Their pages keep the full history.
          </p>
          <div className="viz-card overflow-x-auto">
            <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--gridline)", background: "var(--surface-2)" }}>
                  <th
                    className="py-2.5 px-3 text-left text-xs font-medium uppercase tracking-wide"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Chain
                  </th>
                  <th
                    className="py-2.5 px-3 text-right text-xs font-medium uppercase tracking-wide"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Peak TVL
                  </th>
                  <th
                    className="py-2.5 px-3 text-right text-xs font-medium uppercase tracking-wide"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Peaked
                  </th>
                </tr>
              </thead>
              <tbody>
                {inactive.map((chain) => (
                  <tr
                    key={chain.slug}
                    style={{ borderBottom: "1px solid var(--gridline)" }}
                    className="transition-colors hover:bg-[var(--surface-2)]"
                  >
                    <td className="py-2.5 px-3">
                      <Link href={`/chain/${chain.slug}`} className="group flex items-center gap-2.5">
                        <ChainIcon name={chain.name} size={20} />
                        <span
                          className="font-medium transition-colors group-hover:text-[var(--accent)]"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {chain.name}
                        </span>
                      </Link>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums" style={{ color: "var(--text-primary)" }}>
                      {formatUsdCompact(chain.peakTvl)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap" style={{ color: "var(--text-secondary)" }}>
                      {formatDate(chain.peakDate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <JsonLd
        data={[
          webPageSchema({ path: "/chains", name: title, description }),
          breadcrumbSchema([
            { name: "Dashboard", url: `${SITE_URL}/` },
            { name: "All chains", url: `${SITE_URL}/chains` },
          ]),
          itemListSchema({
            name: title,
            items: chains.map((c) => ({ name: `${c.name} TVL`, url: `${SITE_URL}/chain/${c.slug}` })),
          }),
        ]}
      />
    </div>
  );
}
