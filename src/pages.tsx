import { createRoot } from "react-dom/client";
import ChartCheck, { type Form } from "../ui/ChartCheck";
import {
  archivedClaim,
  checkClaim,
  SOL_MINT,
  EXAMPLE_DATE,
} from "../core/provider.mjs";

// The public edition calls only CoinGecko's keyless API. Optional account keys
// belong to the Node server and are never part of a static build.
async function publicLookup(form: Form, signal: AbortSignal) {
  if (form.mode === "archive") {
    if (form.mint !== SOL_MINT || form.date !== EXAMPLE_DATE) {
      throw Error(
        "The saved case covers SOL on 1 December 2026. Select live data for other dates or tokens.",
      );
    }
    return archivedClaim({ claim: form.claim });
  }
  if (form.mode !== "live") throw Error("Unknown data source.");
  return checkClaim(form, {
    fetchImpl: (resource, init = {}) => {
      const combined = init.signal
        ? AbortSignal.any([signal, init.signal])
        : signal;
      return fetch(resource, { ...init, signal: combined });
    },
  });
}

createRoot(document.getElementById("root")!).render(
  <ChartCheck
    initial={archivedClaim({ claim: "2.8" })}
    lookup={publicLookup}
  />,
);
