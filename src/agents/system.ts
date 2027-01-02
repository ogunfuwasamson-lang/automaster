import "server-only";
import * as z from "zod/v4";
import type { Handler } from "./index";
import { runStructured } from "@/lib/llm";
import { logEvent } from "@/lib/events";
import { sendBest } from "@/lib/best-matches";
import { runDigest } from "@/lib/digest";
import { checkInbox } from "@/lib/inbox";
import { admin } from "@/lib/supabase/admin";
import { readPasted, remind, say } from "@/lib/followups";
import { notify } from "@/lib/notify";
import { runWeekly } from "@/lib/weekly";
import { staleDigest, staleReport } from "@/lib/mail-batch";
import type { Job } from "@/lib/queue";
import { operatorEmail } from "@/lib/operator";

// a reminder Ivyward AI set (an event tomorrow, in an hour, a deadline in two days), or a note the operator queued for
// one applicant: the bell, an email and their chat
async function reminder(job: Job) {
  const p = job.payload as { followupId?: string; when?: string; title?: string; body?: string; href?: string; label?: string };
  if (p.followupId) return remind(job.user_id, p.followupId, p.when ?? "day");
  if (p.title) {
    await notify({ userId: job.user_id, key: `remind:${job.id}`, kind: "reminder", urgent: true, title: p.title, body: p.body, href: p.href ?? "/dashboard", actionLabel: p.label ?? "Open", email: true });
    await say(job.user_id, `Reminder: ${p.title}${p.body ? `. ${p.body}` : ""}`);
  }
  return { reminded: true };
}

const monday: Handler = async (job) => (staleReport(job.created_at) ? { skipped: "too late: the next Monday has its own" } : runWeekly(job.user_id));

// smoke test for the whole loop: queue -> worker -> claude -> agent_runs -> events.
const PingOut = z.object({ status: z.literal("ok"), note: z.string() });

export const system: Record<string, Handler> = {
  "system.ping": async (job) => {
    const { output, runId } = await runStructured({
      userId: job.user_id,
      agent: "system",
      jobId: job.id,
      system: "you are a health check. reply with status ok and a five word note.",
      prompt: "ping",
      tier: "cheap",
      schema: PingOut,
      maxTokens: 200,
    });
    await logEvent({ userId: job.user_id, actor: "agent:system", action: "system.pinged", agentRunId: runId, context: output });
    return output;
  },
  // the morning digest: deterministic, no model call
  "system.digest": async (job) => runDigest(job.user_id),
  // school emails: read, classify, queue what needs the applicant
  // a check that waited behind others is redundant once a newer one has run: skip it (no mail read, no AI)
  "system.inbox": async (job) => {
    const { count } = !job.created_at ? { count: 0 } : await admin().from("jobs").select("id", { count: "exact", head: true }).eq("user_id", job.user_id).eq("agent", "system").eq("task", "inbox").eq("status", "done").gt("finished_at", job.created_at!);
    if (count) return { skipped: "a newer inbox check already ran" };
    return checkInbox(job.user_id, job.id);
  },
  // a school's email they pasted or shared while the agents were out
  "system.pasted": async (job) => readPasted(job.user_id, String((job.payload as { mailId?: string }).mailId ?? ""), job.id),
  // the monday report from Ivyward AI
  "system.weekly": monday,
  // the mail queue (lib/mail-batch): no AI writes these, so they go out while AI is paused
  "mail.digest": async (job) => (staleDigest(job.created_at) ? { skipped: "too late in the day: the next morning's covers it" } : runDigest(job.user_id)),
  "mail.remind": reminder,
  // their two best programmes and scholarships, once per campaign (lib/best-matches). dry: what it would say, unsent
  "mail.best_matches": async (job) => {
    const p = job.payload as { campaign?: string; dry?: boolean; team?: boolean };
    return p.campaign ? { result: await sendBest(job.user_id, { campaign: p.campaign, dry: !!p.dry, team: !!p.team }) } : { skipped: "no campaign" };
  },
  // the Monday report, written by a model: a queue of its own ("mail.weekly" is how it was queued until 22 dec 2026)
  "report.weekly": monday,
  "mail.weekly": monday,
  // the admin email check (lib/mailer mailCheck): a test through each provider to the operator's alert address
  "system.mail_check": async () => {
    const to = await operatorEmail();
    return { result: to ? await (await import("@/lib/mailer")).mailCheck(to) : "no operator address: set ADMIN_ALERT_EMAIL" };
  },
  // reminders queued before 22 dec 2026
  "system.remind": reminder,
};
