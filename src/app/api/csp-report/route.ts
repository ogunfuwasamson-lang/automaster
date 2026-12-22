import { NextResponse, type NextRequest } from "next/server";
import { noteFailure } from "@/lib/caught";
import { readReports } from "@/lib/csp";

export const runtime = "nodejs";

// browsers report here what the script policy blocks, or would (lib/csp). Each report is counted by the hour, with the
// latest one's text, on Agents and system › All failures, so someone can see when it's safe to switch the policy on. At
// most 20 a minute, with no query strings and nothing about who was viewing. A browser extension's own scripts aren't
// ours to fix, so they aren't counted
let minute = { at: 0, n: 0 };

export async function POST(req: NextRequest) {
  const now = Date.now();
  if (now - minute.at > 60_000) minute = { at: now, n: 0 };
  if (minute.n >= 20) return new NextResponse(null, { status: 204 });
  const text = (await req.text().catch(() => "")).slice(0, 10_000);
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  for (const r of readReports(body)) {
    if (/^(chrome|moz|safari-web|ms-browser)-extension/i.test(r.blocked)) continue;
    if (++minute.n > 20) break;
    await noteFailure("csp", `${r.directive || "script-src"}: ${r.blocked || "(inline)"} on ${r.page || "?"}`, false);
  }
  return new NextResponse(null, { status: 204 });
}
