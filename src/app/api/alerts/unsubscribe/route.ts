import { NextResponse, type NextRequest } from "next/server";
import { unsubscribe } from "@/lib/deadline-alerts";
import { fromOurPage, unsubscribePage } from "@/lib/unsubscribe";

// the stop link in the scholarship alert emails. opening it asks (mail scanners open links too); the button, or a mail
// app's one-click unsubscribe, turns the alerts off
const token = (req: NextRequest) => {
  const t = req.nextUrl.searchParams.get("t") ?? "";
  return /^[a-f0-9]{32}$/.test(t) ? t : null;
};

export async function GET(req: NextRequest) {
  if (!token(req)) return NextResponse.redirect(new URL("/alerts?error=1", req.url));
  return new NextResponse(
    unsubscribePage({ title: "Stop scholarship alerts?", body: "You'll stop getting the monthly email about scholarships that close soon.", button: "Stop alerts", link: { href: "https://tryivyward.com/funding", label: "See scholarships" } }),
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  const person = fromOurPage(await req.text().catch(() => ""));
  const t = token(req);
  const ok = !!t && (await unsubscribe(t).catch(() => false));
  // 303: the browser opens the next page with a GET
  if (person) return NextResponse.redirect(new URL(ok ? "/alerts?unsubscribed=1" : "/alerts?error=1", req.url), 303);
  return NextResponse.json({ ok }, { status: ok ? 200 : 400 });
}
