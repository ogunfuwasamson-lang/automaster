import "server-only";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { WATCHED } from "@/lib/decision-watch";
import { MAIL_AGENT } from "@/lib/mail-batch";
import { every } from "@/lib/paging";
import { alert } from "@/lib/alerts";
import { VISA_FACTS_CHECKED, visaFactsDue } from "@/lib/destinations";

// once a day (the worker, 07:00 UTC): the planner's daily pass for everyone with something open after (or near) an
// admission: an application waiting on a decision, an offer to answer, or a move in progress. spread over half an
// hour so the queue isn't flooded at once. on the mail queue, which keeps going while the AI is paused: the pass itself
// calls no model, it reminds people and queues the agents' work
export async function scheduleMoveDaily(now = new Date()): Promise<number> {
  const db = admin();
  const rows = await every<{ user_id: string }>((from, to) => db.from("applications").select("user_id").in("status", [...WATCHED, "admitted", "accepted"]).order("id").range(from, to));
  const users = new Set(rows.map((r) => r.user_id));
  const today = now.toISOString().slice(0, 10);
  let n = 0;
  for (const uid of users) {
    const jitter = Math.floor(Math.random() * 30 * 60_000);
    const id = await enqueue({ userId: uid, agent: MAIL_AGENT, task: "move_daily", payload: {}, idempotencyKey: `planner-daily:${uid}:${today}`, runAt: new Date(now.getTime() + jitter) }).catch(() => undefined);
    if (id) n++;
  }
  return n;
}

// Mondays, once the country facts (living costs, work rules, stay after the degree) are due another look: they change
// several times a year, and a stale amount can cost a student their visa
export async function remindVisaFacts(now = new Date()): Promise<boolean> {
  const today = now.toISOString().slice(0, 10);
  if (now.getUTCDay() !== 1 || !visaFactsDue(today)) return false;
  return alert(`visa-facts:${today}`, "The visa money and work rules are due another check", {
    last_checked: VISA_FACTS_CHECKED,
    where: "src/lib/destinations.ts, against each country's official page (the url beside every figure), then the guides in src/content/guides",
    why: "UK, Canada, France and the Netherlands all changed their amounts in the second half of 2026.",
    then: "Set VISA_FACTS_CHECKED to the day you checked. tests/visa-facts.test.ts keeps the app and the guides the same.",
  });
}
