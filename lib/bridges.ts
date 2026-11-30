import { getProtocolsDigest, type BridgeSummary } from "./protocols";

export type { BridgeSummary };

/** Every bridge with TVL, largest first (built from the cached /protocols digest). */
export async function getBridges(): Promise<BridgeSummary[]> {
  return (await getProtocolsDigest()).bridges;
}

/** The official (canonical) bridges that serve `chainName`, e.g. Arbitrum Bridge for Arbitrum. */
export async function getOfficialBridgesForChain(chainName: string): Promise<BridgeSummary[]> {
  const bridges = await getBridges().catch(() => [] as BridgeSummary[]);
  return bridges.filter((b) => b.kind === "official" && b.servesChain === chainName);
}
