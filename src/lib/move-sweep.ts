import "server-only";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { WATCHED } from "@/lib/decision-watch";

// once a day (the worker, 07:00 UTC): the planner's daily pass for everyone with something open after (or near) an
// admission: an application waiting on a decision, an offer to answer, or a move in progress. spread over half an
// hour so the queue isn't flooded at once
export async function scheduleMoveDaily(now = new Date()): Promise<number> {
  const db = admin();
  const users = new Set<string>();
  for (let from = 0; from < 50_000; from += 1000) {
    const { data } = await db.from("applications").select("user_id").in("status", [...WATCHED, "admitted", "accepted"]).range(from, from + 999);
    for (const r of data ?? []) users.add(r.user_id as string);
    if (!data || data.length < 1000) break;
  }
  const today = now.toISOString().slice(0, 10);
  let n = 0;
  for (const uid of users) {
    const jitter = Math.floor(Math.random() * 30 * 60_000);
    const id = await enqueue({ userId: uid, agent: "planner", task: "daily", payload: {}, idempotencyKey: `planner-daily:${uid}:${today}`, runAt: new Date(now.getTime() + jitter) }).catch(() => undefined);
    if (id) n++;
  }
  return n;
}
