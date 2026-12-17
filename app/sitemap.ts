import type { MetadataRoute } from "next";
import { getChainDirectory, getInactiveChains } from "@/lib/chains";
import { LEGAL_EFFECTIVE_DATE } from "@/lib/legal";

export const revalidate = 21600; // CHAIN_DATA_REVALIDATE

const BASE_URL = "https://www.chaintvl.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [chains, inactive] = await Promise.all([
    getChainDirectory().catch(() => []),
    getInactiveChains().catch(() => []),
  ]);
  const now = new Date();
  const legalModified = new Date(`${LEGAL_EFFECTIVE_DATE}T00:00:00Z`);

  // No lastModified on chain pages: stamping every one "now" on each rebuild
  // told crawlers all ~370 pages had just changed, so they re-fetched them
  // constantly, and every fetch of a page older than its revalidate window is a
  // rebuild and an ISR write on Vercel. "daily" is closer to how much they move.
  const chainEntries: MetadataRoute.Sitemap = chains.map((chain) => ({
    url: `${BASE_URL}/chain/${chain.slug}`,
    changeFrequency: "daily",
    priority: 0.6,
  }));
  // Chains with no TVL today but a real history (see getInactiveChains). Their
  // data no longer changes, so no lastModified.
  const inactiveEntries: MetadataRoute.Sitemap = inactive.map((chain) => ({
    url: `${BASE_URL}/chain/${chain.slug}`,
    changeFrequency: "monthly",
    priority: 0.3,
  }));

  return [
    {
      url: BASE_URL,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1,
    },
    {
      url: `${BASE_URL}/chains`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/flows`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/bridges`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/compare`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/privacy`,
      lastModified: legalModified,
      changeFrequency: "yearly",
      priority: 0.2,
    },
    {
      url: `${BASE_URL}/terms`,
      lastModified: legalModified,
      changeFrequency: "yearly",
      priority: 0.2,
    },
    ...chainEntries,
    ...inactiveEntries,
  ];
}
