import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { isBot, visitRow, userIdFromCookies, VISIT_SESSION_COOKIE, SESSION_IDLE_S } from "@/lib/visits";
import { VISITOR_COOKIE } from "@/lib/creators";
import { RateLimiter } from "@/lib/rate-limit";
import { clientIp } from "@/lib/link-limits";

export const runtime = "nodejs";

// a script can't fill the visits table (review S4): one network at most 300 page visits in 10 minutes (mobile
// carriers put many people behind one address, so this is generous), and each page counts once per visit session
const perNetwork = new RateLimiter(300, 10 * 60_000);
const perPage = new RateLimiter(1, SESSION_IDLE_S * 1000);

// one page visit, from the beacon every page sends (components/visit-beacon). Anonymous: the browser's random id,
// the page, where it came from, country, device. Always answers 204 so a visit is never slowed or broken by it.
export async function POST(req: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  const ua = req.headers.get("user-agent") ?? "";
  if (isBot(ua)) return done;
  if (!perNetwork.take(clientIp(req))) return done;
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
  if (row && perPage.take(`${row.session}|${row.path}`)) await admin().from("visits").insert(row).then(() => {}, () => {});
  return done;
}
