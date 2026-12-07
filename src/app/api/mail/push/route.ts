import { NextResponse, type NextRequest } from "next/server";
import { onPush, pushReady, pushTokenOk } from "@/lib/gmail-push";
import { parsePush } from "@/lib/gmail-push-rules";

export const runtime = "nodejs";

// Pub/Sub's push subscription posts Gmail's notifications here (lib/gmail-push, docs/GMAIL_PUSH.md). The address
// carries GMAIL_PUSH_TOKEN; anything else is refused. A 2xx answer acknowledges the notification, so whatever the body
// holds, it's answered once read: a bad one would only come back again
export async function POST(req: NextRequest) {
  if (!pushReady() || !pushTokenOk(req.nextUrl.searchParams.get("token"))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const push = parsePush(await req.json().catch(() => null));
  if (push) await onPush(push.email).catch((e) => console.error("gmail push failed", e));
  return new NextResponse(null, { status: 204 });
}
