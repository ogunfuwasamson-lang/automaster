import { NextResponse, type NextRequest } from "next/server";
import { every } from "@/lib/paging";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { PHONE_ID, WABA_ID, registerNumber, status, submitTemplate, subscribeApp, whatsappReady } from "@/lib/whatsapp";

// staff: where WhatsApp stands, and the two setup steps that go through the API. the PIN is typed by the founder in
// the admin page and passed straight to Meta; it isn't stored or logged.
const Body = z.discriminatedUnion("action", [z.object({ action: z.literal("register"), pin: z.string().regex(/^\d{6}$/) }), z.object({ action: z.literal("subscribe") }), z.object({ action: z.literal("templates") })]);

async function staff() {
  const auth = await requireUser();
  if (!auth) return false;
  const { data } = await admin().from("profiles").select("is_admin").eq("id", auth.user.id).single();
  return !!data?.is_admin;
}

export async function GET() {
  if (!(await staff())) return NextResponse.json({ error: "not found" }, { status: 404 });
  const db = admin();
  const [{ count: active }, { count: pending }, { count: sent }] = await Promise.all([
    db.from("whatsapp_contacts").select("user_id", { count: "exact", head: true }).eq("status", "active"),
    db.from("whatsapp_contacts").select("user_id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("events").select("id", { count: "exact", head: true }).eq("action", "whatsapp.sent").gte("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString()),
  ]);
  const env = { token: whatsappReady(), appSecret: !!process.env.WHATSAPP_APP_SECRET, verifyToken: !!process.env.WHATSAPP_VERIFY_TOKEN };
  return NextResponse.json({ phoneId: PHONE_ID(), wabaId: WABA_ID(), env, contacts: { active: active ?? 0, pending: pending ?? 0 }, sentThisWeek: sent ?? 0, funnel: await funnel(), week: await week(), meta: env.token ? await status() : null });
}

// the last 7 days of the messages we start (founder's plan, 6 dec 2026): how many of each, the share answered within
// 24 hours (they wrote to us after it), the steps people did from the chat, and STOPs
const STEPS: Record<string, string> = {
  "packet.approved": "signed",
  "artifact.approved": "approved a draft",
  "document.uploaded": "sent a document",
  "application.prepare_requested": "started an application",
  "profile.portal_answer": "answered a form question",
  "share.sent": "shared Ivyward",
};
async function week() {
  const db = admin();
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [sent, replied, steps, { count: stops }] = await Promise.all([
    every<{ user_id: string; created_at: string; context: unknown }>((a, b) => db.from("events").select("user_id, created_at, context").eq("action", "whatsapp.sent").gte("created_at", since).order("id").range(a, b)),
    every<{ user_id: string; created_at: string }>((a, b) => db.from("events").select("user_id, created_at").eq("action", "whatsapp.replied").gte("created_at", since).order("id").range(a, b)),
    every<{ action: string; context: unknown; channel: string | null }>((a, b) => db.from("events").select("action, context, channel").in("action", Object.keys(STEPS)).gte("created_at", since).order("id").range(a, b)),
    db.from("events").select("id", { count: "exact", head: true }).eq("action", "whatsapp.stopped").gte("created_at", since),
  ]);
  const byKind: Record<string, number> = {};
  for (const e of sent) {
    const c = (e.context ?? {}) as { template?: string; kind?: string };
    const k = c.kind === "followup" ? "follow-up in an open chat" : c.kind === "sign_pdf" ? "application to sign, as a PDF" : (c.template ?? "other").replace(/_/g, " ");
    byKind[k] = (byKind[k] ?? 0) + 1;
  }
  const replies = new Map<string, number[]>();
  for (const r of replied) replies.set(r.user_id as string, [...(replies.get(r.user_id as string) ?? []), Date.parse(r.created_at as string)]);
  const answered = sent.filter((e) => {
    const t = Date.parse(e.created_at as string);
    return (replies.get(e.user_id as string) ?? []).some((x) => x > t && x - t < 86_400_000);
  }).length;
  const fromChat: Record<string, number> = {};
  for (const e of steps) {
    if (e.channel !== "whatsapp" && (e.context as { via?: string } | null)?.via !== "whatsapp") continue;
    const k = STEPS[e.action as string];
    fromChat[k] = (fromChat[k] ?? 0) + 1;
  }
  return { started: sent.length, byKind, answered, steps: fromChat, stops: stops ?? 0 };
}

// starting on WhatsApp, last 30 days: said hi, confirmed an email, finished setup, started an application there.
// counted from the numbers themselves (whatsapp_flows, leaving out numbers linked from Settings) and from events
async function funnel() {
  const db = admin();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [{ count: hello }, { count: confirmed }, { count: done }, started, { count: voice }] = await Promise.all([
    db.from("whatsapp_flows").select("phone", { count: "exact", head: true }).gte("started_at", since).is("state->>linked", null),
    db.from("whatsapp_flows").select("phone", { count: "exact", head: true }).gte("started_at", since).is("state->>linked", null).not("user_id", "is", null),
    db.from("whatsapp_flows").select("phone", { count: "exact", head: true }).gte("started_at", since).is("state->>linked", null).not("finished_at", "is", null),
    every<{ user_id: string }>((a, b) => db.from("events").select("user_id").eq("action", "application.prepare_requested").eq("channel", "whatsapp").gte("created_at", since).order("id").range(a, b)),
    db.from("events").select("id", { count: "exact", head: true }).eq("action", "whatsapp.voice_note").gte("created_at", since),
  ]);
  return { hello: hello ?? 0, confirmed: confirmed ?? 0, done: done ?? 0, started: new Set(started.map((e) => e.user_id)).size, voice: voice ?? 0 };
}

export async function POST(req: NextRequest) {
  if (!(await staff())) return NextResponse.json({ error: "not found" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "The PIN is 6 digits." }, { status: 400 });
  try {
    if (parsed.data.action === "register") await registerNumber(parsed.data.pin);
    else if (parsed.data.action === "subscribe") await subscribeApp();
    else {
      // the templates Ivyward defines that Meta doesn't have yet go for review (as agents/whatsapp "templates")
      const { TEMPLATE_DEFS } = await import("@/lib/whatsapp-rules");
      const before = await status();
      const have = new Set(Array.isArray(before.templates) ? before.templates.map((t) => t.name) : []);
      const submitted: Record<string, string> = {};
      for (const t of TEMPLATE_DEFS) if (!have.has(t.name)) submitted[t.name] = await submitTemplate(t).then((r) => r.status ?? "submitted", (e) => String(e).slice(0, 200));
      return NextResponse.json({ ok: true, submitted });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e).replace(/^Error: /, "").slice(0, 300) }, { status: 502 });
  }
}
