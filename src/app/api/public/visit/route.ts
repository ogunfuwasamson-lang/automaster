import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { isBot, visitRow, userIdFromCookies, VISIT_SESSION_COOKIE, SESSION_IDLE_S } from "@/lib/visits";
import { VISITOR_COOKIE } from "@/lib/creators";

export const runtime = "nodejs";

// one page visit, from the beacon every page sends (components/visit-beacon). Anonymous: the browser's random id,
// the page, where it came from, country, device. Always answers 204 so a visit is never slowed or broken by it.
export async function POST(req: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  const ua = req.headers.get("user-agent") ?? "";
  if (isBot(ua)) return done;
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse((await req.text()).slice(0, 4000));
  } catch {
    return done;
  }
  const opts = { path: "/", sameSite: "lax" as const, secure: true, httpOnly: true };
  let visitor = req.cookies.get(VISITOR_COOKIE)?.value;
  if (!visitor || !/^[\w-]{8,40}$/.test(visitor)) {
    visitor = randomBytes(16).toString("base64url");
    done.cookies.set(VISITOR_COOKIE, visitor, { ...opts, httpOnly: false, maxAge: 365 * 86400 });
  }
  let session = req.cookies.get(VISIT_SESSION_COOKIE)?.value;
  const newSession = !session || !/^[\w-]{8,40}$/.test(session);
  if (newSession) session = randomBytes(12).toString("base64url");
  done.cookies.set(VISIT_SESSION_COOKIE, session!, { ...opts, maxAge: SESSION_IDLE_S }); // each page keeps the session open

  const row = visitRow(body, {
    visitor,
    session: session!,
    newSession,
    userId: userIdFromCookies(req.cookies.getAll()),
    ua,
    country: req.headers.get("cf-ipcountry") ?? req.headers.get("x-vercel-ip-country"),
    ownHost: req.nextUrl.hostname === "localhost" ? "tryivyward.com" : req.nextUrl.hostname,
  });
  if (row) await admin().from("visits").insert(row).then(() => {}, () => {});
  return done;
}
