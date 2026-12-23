import { NextResponse, type NextRequest } from "next/server";
import { BadSignature } from "@/lib/apple-keys";
import { storeNotice } from "@/lib/apple-store";
import { noteFailure } from "@/lib/caught";

export const runtime = "nodejs";

// the App Store's server tells us about purchases, renewals and refunds (App Store Server Notifications, version 2). no
// sign-in: the note itself is signed by Apple, and one that isn't goes nowhere
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > 100_000) return NextResponse.json({ error: "too large" }, { status: 413 });
  let note: unknown;
  try {
    note = (JSON.parse(raw) as { signedPayload?: unknown }).signedPayload;
  } catch {}
  if (typeof note !== "string") return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, did: await storeNotice(note) });
  } catch (e) {
    if (e instanceof BadSignature) return NextResponse.json({ error: "not from the App Store" }, { status: 401 });
    await noteFailure("payments", e);
    return NextResponse.json({ error: "try again" }, { status: 500 }); // Apple sends it again
  }
}
