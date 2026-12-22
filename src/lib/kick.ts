import "server-only";
import { appUrl } from "@/lib/gmail";
import { caught } from "@/lib/caught";

type Path = "/api/runner/work" | "/api/worker/drain" | "/api/worker/drain?only=mail" | "/api/worker/drain?only=report";

// where a function runs: form filling has a machine of its own when RUNNER_URL is set (deploy/agent37/README.md), so
// three browsers don't slow the site down. Everything else runs here
export function kickTarget(path: Path, own: string, runner = process.env.RUNNER_URL): string {
  const there = path === "/api/runner/work" && /^https:\/\/[a-z0-9.-]+$/i.test(runner ?? "") ? runner! : own;
  return `${there}${path}`;
}

// start one of the worker's functions (the portal worker, an extra drain) at the app's configured address, never the
// request's own host: a request's Host header is the caller's to set, and the worker secret would go wherever it
// pointed (review S1, dec 2026). Fire and forget: the function runs on after the 8 seconds
export async function kick(path: Path): Promise<void> {
  const own = appUrl();
  const target = kickTarget(path, own);
  const send = (url: string) => fetch(url, { method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, signal: AbortSignal.timeout(8000) });
  if (target === `${own}${path}`) return send(target).then(() => undefined, () => undefined);
  // the forms machine: no answer within 8 seconds means it's working. an error means it's down or being updated, so
  // this machine does the work rather than leave it waiting
  const failed = await send(target).then(
    (r) => (r.ok ? null : new Error(`forms machine answered ${r.status}`)),
    (e: unknown) => ((e as { name?: string })?.name === "TimeoutError" ? null : e),
  );
  if (!failed) return;
  await caught("formsMachine", undefined)(failed);
  await send(`${own}${path}`).then(() => undefined, () => undefined);
}
