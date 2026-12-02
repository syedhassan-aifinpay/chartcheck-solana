import type { ClaimResult, ClaimInput } from "./provider.mjs";
export const SNAPSHOT_MINT: string;
export const SNAPSHOT_DATE: string;
export const SNAPSHOT_CAPTURED: string;
export function snapshotClaim(
  input: ClaimInput,
): Omit<ClaimResult, "sourceMode"> & { sourceMode: "snapshot" };
