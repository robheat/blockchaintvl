import Link from "@/components/Link";
import { ArrowRight } from "@phosphor-icons/react/ssr";
import { getChainDirectory, type ChainDirectoryEntry } from "@/lib/chains";
import { ChainIcon } from "@/components/ChainIcon";
import { formatUsdCompact } from "@/lib/format";

const SHOWN_CHAINS = 12;

/**
 * Shown (with a 404 status) for a chain DefiLlama no longer lists at all,
 * e.g. /chain/secret. There's no data left to pick similar chains from, so
 * this points to the largest chains and the full directory instead.
 */
export default async function ChainNotFound() {
  const directory = await getChainDirectory().catch(() => [] as ChainDirectoryEntry[]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
          Chain not found
        </h1>
        <p className="text-sm mt-2 max-w-2xl leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          We don&apos;t have a page for this chain. DefiLlama may have renamed it or stopped tracking it. Here are the
          largest chains by TVL right now, or browse all {directory.length || ""} chains.
        </p>
      </div>

      {directory.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {directory.slice(0, SHOWN_CHAINS).map((c) => (
            <Link
              key={c.slug}
              href={`/chain/${c.slug}`}
              className="viz-card group flex items-center gap-2.5 px-3 py-2.5 transition-colors hover:bg-[var(--surface-2)]"
            >
              <span className="w-7 shrink-0 text-right text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
                #{c.rank}
              </span>
              <ChainIcon name={c.name} size={20} />
              <span
                className="min-w-0 flex-1 truncate text-sm font-medium transition-colors group-hover:text-[var(--accent)]"
                style={{ color: "var(--text-primary)" }}
              >
                {c.name}
              </span>
              <span className="text-sm tabular-nums" style={{ color: "var(--text-secondary)" }}>
                {formatUsdCompact(c.tvl)}
              </span>
            </Link>
          ))}
        </div>
      )}

      <Link
        href="/chains"
        className="inline-flex items-center gap-1.5 text-sm transition-colors hover:text-[var(--text-primary)]"
        style={{ color: "var(--accent)" }}
      >
        All chains by TVL
        <ArrowRight size={14} weight="bold" />
      </Link>
    </div>
  );
}
