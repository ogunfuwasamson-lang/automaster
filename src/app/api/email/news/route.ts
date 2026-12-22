import { NextResponse, type NextRequest } from "next/server";
import { setOptOut, validUnsubscribe } from "@/lib/broadcast";
import { logEvent } from "@/lib/events";
import { fromOurPage, unsubscribePage } from "@/lib/unsubscribe";

export const runtime = "nodejs";

// the "stop these emails" link in Ivyward's news emails. no sign-in: the link carries a signature for that account.
// opening it asks; the button (or a mail app's one-click unsubscribe, also a POST) turns the emails off.
function account(req: NextRequest): string | null {
  const u = req.nextUrl.searchParams.get("u") ?? "";
  const t = req.nextUrl.searchParams.get("t") ?? "";
  return /^[0-9a-f-]{36}$/i.test(u) && validUnsubscribe(u, t) ? u : null;
}

const SETTINGS = { href: "https://tryivyward.com/settings", label: "Open Settings" };
const KEPT = "Emails about your own applications (a question from a school form, a deadline, a payment) still come, because the agents need you for those.";
const html = (page: string, status = 200) => new NextResponse(page, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
const badLink = () => html(unsubscribePage({ title: "That link didn't work", body: "It may have been cut short by your mail app. Sign in and turn news emails off in Settings.", link: SETTINGS }), 400);

export async function GET(req: NextRequest) {
  if (!account(req)) return badLink();
  return html(unsubscribePage({ title: "Stop Ivyward news emails?", body: KEPT, button: "Stop news emails", link: SETTINGS }));
}

export async function POST(req: NextRequest) {
  const person = fromOurPage(await req.text().catch(() => ""));
  const u = account(req);
  if (!u) return person ? badLink() : NextResponse.json({ error: "invalid link" }, { status: 400 });
  await setOptOut(u, true);
  await logEvent({ userId: u, actor: "user", action: "email.news_off" }).catch(() => {});
  if (!person) return NextResponse.json({ ok: true });
  return html(unsubscribePage({ title: "You won't get Ivyward news emails anymore", body: `${KEPT} You can change this any time in Settings.`, link: SETTINGS }));
}
