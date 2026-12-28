import { NextResponse, type NextRequest } from "next/server";
import { cannotRead, deskOpen, keepReading, openPaper, waiting } from "@/lib/desk";
import { matchRound } from "@/lib/match-round";

export const runtime = "nodejs";
export const maxDuration = 300;

// the reading desk's door (lib/desk): temporary, opened only by its one-time key. to anyone else there's nothing here
export async function POST(req: NextRequest) {
  if (!(await deskOpen(req.headers.get("x-desk-key")).catch(() => false))) return NextResponse.json({ error: "not found" }, { status: 404 });
  const b = (await req.json().catch(() => ({}))) as { do?: string; id?: string; out?: unknown; reason?: string };
  const id = String(b.id ?? "");
  const send = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
  if (b.do === "waiting") return send(await waiting());
  if (b.do === "round") return send(await matchRound(new Date(), 45_000));
  if (!/^[0-9a-f-]{36}$/.test(id)) return send({ error: "which paper?" }, 400);
  if (b.do === "open") {
    const paper = await openPaper(id);
    return paper ? send(paper) : send({ error: "not waiting" }, 409);
  }
  if (b.do === "keep") {
    const r = await keepReading(id, b.out);
    return send(r, r.ok ? 200 : 422);
  }
  if (b.do === "unreadable") return send({ ok: await cannotRead(id, String(b.reason ?? "")) });
  return send({ error: "what?" }, 400);
}
