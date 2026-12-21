import "server-only";
import { appUrl } from "@/lib/gmail";

// start one of the worker's functions (the portal worker, an extra drain) at the app's configured address, never the
// request's own host: a request's Host header is the caller's to set, and the worker secret would go wherever it
// pointed (review S1, dec 2026). Fire and forget: the function runs on after the 8 seconds
export function kick(path: "/api/runner/work" | "/api/worker/drain" | "/api/worker/drain?only=mail" | "/api/worker/drain?only=report"): Promise<void> {
  return fetch(`${appUrl()}${path}`, { method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, signal: AbortSignal.timeout(8000) }).then(
    () => undefined,
    () => undefined,
  );
}
