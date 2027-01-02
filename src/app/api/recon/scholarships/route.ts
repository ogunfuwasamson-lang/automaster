import { NextResponse, after } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { drain } from "@/lib/jobs";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST() {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { count } = await admin()
    .from("jobs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.user.id)
    .in("task", ["scholarships", "awards"])
    .in("agent", ["recon", "funding"])
    .in("status", ["queued", "running"]);
  if (count) return NextResponse.json({ error: "already hunting" }, { status: 409 });
  // the checked catalogue first, which takes seconds and no model. it asks for a wider search itself when it finds too little
  await enqueue({ userId: auth.user.id, agent: "funding", task: "awards" });
  after(() => drain("inline-scholarships", 1).catch(() => {}));
  return NextResponse.json({ ok: true });
}
