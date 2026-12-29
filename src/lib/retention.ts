import "server-only";
import { admin } from "@/lib/supabase/admin";
import { chunks } from "@/lib/paging";
import { cutoffs } from "@/lib/retention-rules";

// the daily retention sweep (review S6; periods: lib/retention-rules). In batches, so the first run after a long time
// doesn't hold the tables: a run deletes or clears at most `batches` × 1,000 rows of each kind, and the next day's
// run carries on. Account data is untouched: it stays until the account is deleted.
export async function sweepRetention(now = new Date(), batches = 20): Promise<{ visits: number; aiText: number; jobs: number }> {
  const db = admin();
  const c = cutoffs(now);
  const out = { visits: 0, aiText: 0, jobs: 0 };

  // page visits older than 13 months
  for (let i = 0; i < batches; i++) {
    const { data } = await db.from("visits").select("id").lt("at", c.visits).order("id").limit(1000);
    if (!data?.length) break;
    for (const ids of chunks(data.map((r) => r.id as number))) {
      const { error } = await db.from("visits").delete().in("id", ids);
      if (error) throw new Error(`visits: ${error.message}`);
      out.visits += ids.length;
    }
    if (data.length < 1000) break;
  }

  // the raw prompts and replies of AI calls older than 90 days; the row stays, with its model, tokens and cost
  for (let i = 0; i < batches; i++) {
    const { data } = await db.from("agent_runs").select("id").lt("started_at", c.aiText).or("input.not.is.null,output.not.is.null").order("id").limit(1000);
    if (!data?.length) break;
    for (const ids of chunks(data.map((r) => r.id as string))) {
      const { error } = await db.from("agent_runs").update({ input: null, output: null }).in("id", ids);
      if (error) throw new Error(`agent_runs: ${error.message}`);
      out.aiText += ids.length;
    }
    if (data.length < 1000) break;
  }

  // background jobs that finished more than 90 days ago (queued and running ones are never touched). Their AI calls
  // keep their cost rows; the link to the job goes (job_id set null)
  for (let i = 0; i < batches; i++) {
    const { data } = await db.from("jobs").select("id").in("status", ["done", "failed", "cancelled"]).lt("finished_at", c.jobs).order("id").limit(1000);
    if (!data?.length) break;
    for (const ids of chunks(data.map((r) => r.id as string))) {
      const { error } = await db.from("jobs").delete().in("id", ids);
      if (error) throw new Error(`jobs: ${error.message}`);
      out.jobs += ids.length;
    }
    if (data.length < 1000) break;
  }

  // people who haven't used the Telegram bot for 13 months. before migration 0060 runs the table isn't there
  const { error: chats } = await db.from("telegram_people").delete().lt("last_at", c.visits);
  if (chats && !/telegram_people|does not exist|schema cache/i.test(chats.message)) throw new Error(`telegram_people: ${chats.message}`);

  // the live browser: its pictures and keystrokes go when a session closes; this clears what one that was cut off left
  const { error: keys } = await db.from("live_inputs").delete().lt("created_at", c.live);
  if (keys) throw new Error(`live_inputs: ${keys.message}`);
  const { error: frames } = await db.from("live_sessions").update({ frame: null, status: "ended" }).lt("updated_at", c.live).not("frame", "is", null);
  if (frames) throw new Error(`live_sessions: ${frames.message}`);

  // counts of failed scheduled passes (lib/caught, review R6) older than 90 days: a few rows an hour at most. Before
  // migration 0045 runs the table isn't there, which isn't this sweep's failure
  const { error: old } = await db.from("task_failures").delete().lt("hour", c.jobs);
  if (old && !/task_failures|does not exist|schema cache/i.test(old.message)) throw new Error(`task_failures: ${old.message}`);
  return out;
}
