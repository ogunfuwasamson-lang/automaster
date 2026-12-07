import { NextResponse, type NextRequest } from "next/server";
import { readReports } from "@/lib/csp";

export const runtime = "nodejs";

// browsers report here what the script policy would block (lib/csp, report-only for now). Each report is one log
// line, at most 60 a minute per server, with no query strings and nothing about who was viewing
let minute = { at: 0, n: 0 };

export async function POST(req: NextRequest) {
  const now = Date.now();
  if (now - minute.at > 60_000) minute = { at: now, n: 0 };
  if (minute.n >= 60) return new NextResponse(null, { status: 204 });
  const text = (await req.text().catch(() => "")).slice(0, 10_000);
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  for (const r of readReports(body)) {
    if (++minute.n > 60) break;
    console.warn(`[csp] ${r.directive || "script-src"} would block ${r.blocked || "(inline)"} on ${r.page || "?"}`);
  }
  return new NextResponse(null, { status: 204 });
}
