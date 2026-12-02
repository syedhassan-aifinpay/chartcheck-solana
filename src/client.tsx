import { createRoot } from "react-dom/client";
import ChartCheck from "../ui/ChartCheck";

async function start() {
  const response = await fetch(
    "/api/check?mode=archive&mint=So11111111111111111111111111111111111111112&date=2026-12-01&claim=2.8",
  );
  if (!response.ok)
    throw new Error("The example could not be opened. Refresh to try again.");
  const initial = await response.json();
  createRoot(document.getElementById("root")!).render(
    <ChartCheck initial={initial} />,
  );
}

start().catch((error) => {
  const status = document.getElementById("root");
  if (status) status.textContent = error.message;
});
