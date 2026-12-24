import type { NextRequest } from "next/server";

export const runtime = "nodejs";

// where Google's sign-in returns to when a phone app started it (lib/app/connect): straight on to the app, which
// finishes the job signed in as itself. nothing is read or saved here
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const out = new URLSearchParams();
  const failed = q.get("error") || (/fail|error|denied/i.test(q.get("status") ?? "") ? "error" : "");
  if (failed) out.set("error", failed === "access_denied" ? "declined" : "error");
  else {
    const code = q.get("code");
    const state = q.get("state");
    if (code) out.set("code", code.slice(0, 2000));
    if (state) out.set("trip", state.slice(0, 2000));
  }
  return new Response(null, { status: 302, headers: { location: `ivyward://connected?${out}`, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
