import { NextResponse } from "next/server";
import { admin } from "@/lib/supabase/admin";
import { workerAlive } from "@/lib/worker-schedule";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// for an outside monitor (UptimeRobot, Better Stack...): 200 when the database answers and the every-minute worker is
// running, 503 when either isn't. it used to say ok whenever the page itself loaded (audit, dec 2026). no names, no
// numbers, no error texts. one look every 15 seconds at most, however often it's called
type Look = { database: boolean; worker: boolean };
let last: { at: number; look: Promise<Look> } | null = null;

async function look(): Promise<Look> {
  try {
    const { data, error } = await admin().from("billing_settings").select("value").eq("key", "cron:creditWarning").abortSignal(AbortSignal.timeout(5_000)).maybeSingle();
    if (error) return { database: false, worker: false };
    return { database: true, worker: workerAlive(data?.value as string | undefined, new Date()) };
  } catch {
    return { database: false, worker: false };
  }
}

export async function GET() {
  const configured = {
    supabase: !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    anthropic: !!process.env.ANTHROPIC_API_KEY,
    cron: !!process.env.CRON_SECRET,
  };
  if (!last || Date.now() - last.at > 15_000) last = { at: Date.now(), look: configured.supabase ? look() : Promise.resolve({ database: false, worker: false }) };
  const now = await last.look;
  const ok = now.database && now.worker;
  return NextResponse.json({ ok, ...now, configured }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
