import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { noteFailure } from "@/lib/caught";
import { googleNotice, googleStoreReady } from "@/lib/google-store";

export const runtime = "nodejs";

function known(token: string | null): boolean {
  const want = process.env.GOOGLE_PLAY_PUSH_TOKEN ?? "";
  const a = Buffer.from(token ?? "");
  const b = Buffer.from(want);
  return want.length >= 16 && a.length === b.length && timingSafeEqual(a, b);
}

// Google Play tells us about purchases, renewals and refunds through Cloud Pub/Sub (Real-time developer notifications).
// no sign-in: a secret in the address says it's our own subscription calling, and the message is only a nudge to ask
// Google itself (lib/google-store)
export async function POST(req: NextRequest) {
  if (!googleStoreReady() || !known(req.nextUrl.searchParams.get("token"))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const raw = await req.text();
  if (raw.length > 100_000) return NextResponse.json({ error: "too large" }, { status: 413 });
  let data: unknown;
  try {
    data = (JSON.parse(raw) as { message?: { data?: unknown } }).message?.data;
  } catch {}
  if (typeof data !== "string") return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, did: await googleNotice(data) });
  } catch (e) {
    await noteFailure("payments", e);
    return NextResponse.json({ error: "try again" }, { status: 500 }); // Pub/Sub sends it again
  }
}
