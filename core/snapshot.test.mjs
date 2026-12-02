import test from "node:test";
import assert from "node:assert/strict";
import { snapshotClaim, SNAPSHOT_MINT, SNAPSHOT_DATE } from "./snapshot.mjs";

test("a saved sparse market retains its four observed hours and cannot establish the close", () => {
  const input = { mint: SNAPSHOT_MINT, date: SNAPSHOT_DATE, claim: "10.0" };
  const r = snapshotClaim(input);
  assert.equal(r.sourceMode, "snapshot");
  assert.deepEqual(
    r.pools[0].bars.map((b) => new Date(1000 * b.t).getUTCHours()),
    [15, 16, 18, 20],
  );
  assert.equal(r.pools[0].open, null);
  assert.equal(r.pools[0].close, null);
  assert.equal(r.coverage.comparable, 0);
  assert.equal(r.status, "insufficient");
  assert.equal(snapshotClaim({ ...input, claim: "-6.2" }).claim, "-6.2");
  assert.throws(() => snapshotClaim({ ...input, date: "2026-11-30" }), {
    status: 400,
  });
});
