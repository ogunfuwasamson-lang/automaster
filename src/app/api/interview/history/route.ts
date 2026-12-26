import { NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { loadProfile, completeness } from "@/lib/profile";

// the latest interview conversation, for the chat panel that opens from any page
// what each of the last few conversations was about: the question they asked last in it, or whatever they said last
async function recent(sb: NonNullable<Awaited<ReturnType<typeof requireUser>>>["sb"]) {
  const { data } = await sb.from("interview_turns").select("session_id, content, created_at").eq("role", "user").order("created_at", { ascending: false }).limit(80);
  const by = new Map<string, { sessionId: string; text: string; at: string }>();
  for (const t of (data ?? []) as { session_id: string; content: string; created_at: string }[]) {
    const text = t.content.trim().replace(/\s+/g, " ");
    const cur = by.get(t.session_id);
    if (!cur) by.set(t.session_id, { sessionId: t.session_id, text, at: t.created_at });
    else if (!/\?$/.test(cur.text) && /\?$/.test(text)) cur.text = text;
  }
  return [...by.values()].slice(0, 5).map((x) => ({ ...x, text: x.text.length > 90 ? `${x.text.slice(0, 88).trimEnd()}…` : x.text }));
}

// ?session= opens an earlier conversation; without it, the last one
export async function GET(req: Request) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const want = new URL(req.url).searchParams.get("session");
  if (want && !/^[0-9a-f-]{36}$/i.test(want)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const [{ data: newest }, { data: prof }, { count: referees }, past] = await Promise.all([
    auth.sb.from("interview_turns").select("session_id").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    auth.sb.from("profiles").select("profile, portal_details").single(),
    auth.sb.from("recommenders").select("id", { count: "exact", head: true }),
    recent(auth.sb).catch(() => []),
  ]);
  const last = want ? { session_id: want } : newest;
  let turns: { role: "agent" | "user"; content: string; ask?: unknown }[] = [];
  if (last?.session_id) {
    const rich = await auth.sb.from("interview_turns").select("role, content, meta").eq("session_id", last.session_id).order("created_at");
    const res = rich.error ? await auth.sb.from("interview_turns").select("role, content").eq("session_id", last.session_id).order("created_at") : rich;
    turns = ((res.data ?? []) as { role: "agent" | "user"; content: string; meta?: { ask?: unknown } | null }[]).map((t) => ({ role: t.role, content: t.content, ...(t.meta?.ask ? { ask: t.meta.ask } : {}) }));
  }
  return NextResponse.json({ sessionId: last?.session_id ?? null, turns, completeness: completeness(loadProfile(prof?.profile), prof?.portal_details as Record<string, unknown> | null, referees ?? 0), recent: past });
}
