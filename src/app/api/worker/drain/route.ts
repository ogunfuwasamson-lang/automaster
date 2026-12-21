import { NextResponse, type NextRequest } from "next/server";
import { drain } from "@/lib/jobs";
import { admin } from "@/lib/supabase/admin";
import { aiPausedUntil } from "@/lib/ai-health";
import { cronAuthorized } from "@/lib/cron-auth";
import { caught } from "@/lib/caught";
import { MAIL_AGENT, MAIL_BATCH, MAIL_PARALLEL, REPORT_AGENT, mailDrainNeeded } from "@/lib/mail-batch";

export const runtime = "nodejs";
export const maxDuration = 300;

// extra hands for the general queue: api/worker starts a few of these when more jobs are due than its own drain
// takes (review R4, dec 2026). Each claims up to 5 (the claim skips rows another drain holds), and none starts once
// WORKER_MAX_RUNNING jobs are already running, so slow jobs can't pile up drains
async function handle(req: NextRequest) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const only = req.nextUrl.searchParams.get("only");
  // a pause on AI work (operator, or the provider refusing calls) holds these as it holds the worker's own drain. not
  // the mail queue: no AI writes it (lib/mail-batch)
  if (only !== MAIL_AGENT && (await aiPausedUntil().catch(caught("aiCheck", 0))) > Date.now()) return NextResponse.json({ ran: 0, aiPaused: true });
  // ?only=mail: the morning digests and reminders; ?only=report: the Monday reports. a hundred a call, three at a time
  if (only === MAIL_AGENT || only === REPORT_AGENT) {
    const { count: sending } = await admin().from("jobs").select("id", { count: "exact", head: true }).eq("agent", only).eq("status", "running").gt("locked_at", new Date(Date.now() - 10 * 60_000).toISOString());
    if (!mailDrainNeeded(1, sending ?? 0)) return NextResponse.json({ ran: 0, busy: sending });
    const sent = await drain(`${only}-${process.env.VERCEL_REGION ?? "local"}`, MAIL_BATCH, only, MAIL_PARALLEL);
    return NextResponse.json({ ran: sent.length, queue: only });
  }
  const max = Number(process.env.WORKER_MAX_RUNNING ?? 25) || 25;
  const { count } = await admin()
    .from("jobs")
    .select("id", { count: "exact", head: true })
    .neq("agent", "runner")
    .eq("status", "running")
    .gt("locked_at", new Date(Date.now() - 10 * 60_000).toISOString());
  if ((count ?? 0) >= max) return NextResponse.json({ ran: 0, busy: count });
  const results = await drain(`drain-${process.env.VERCEL_REGION ?? "local"}`, 5);
  return NextResponse.json({ ran: results.length, results });
}

export const POST = handle;
