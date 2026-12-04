import "server-only";
import { admin } from "@/lib/supabase/admin";
import type { MoveTask } from "@/lib/move-plan";

// the move's dates on the applicant's Google Calendar (lib/calendar-sync reads follow-ups): the reply to the offer,
// the deposit, tuition, housing, orientation and the first day, each with the usual reminders. a row per date,
// titled by what it is (so a new due date updates it); done tasks come off the calendar. status "skipped" keeps a
// date on the calendar without showing it as agent work on the dashboard ("Coming up" lists queued follow-ups)
const DATES: Record<string, (school: string) => string> = {
  "funding.accept": (s) => `Reply to ${s}'s offer`,
  "fees.deposit": (s) => `Deposit due: ${s}`,
  "fees.tuition": (s) => `Tuition due: ${s}`,
  "travel.housing": (s) => `Housing applications close: ${s}`,
  "arrival.register": (s) => `Orientation: ${s}`,
  "arrival.first": (s) => `First day of classes: ${s}`,
};

export async function syncMoveDates(userId: string, applicationId: string, school: string, tasks: MoveTask[]): Promise<number> {
  const db = admin();
  const name = school.split(",")[0].trim();
  let changed = 0;
  for (const t of tasks) {
    const label = DATES[t.key];
    if (!label || !t.due || t.state === "waiting") continue;
    const title = label(name);
    const status = t.state === "done" ? "done" : "skipped";
    const { data: row } = await db.from("followups").select("id, deadline, status").eq("user_id", userId).eq("application_id", applicationId).eq("title", title).maybeSingle();
    if (!row) {
      const { error } = await db.from("followups").insert({ user_id: userId, application_id: applicationId, kind: "other", title, school: name, why: t.detail ?? "On your Ivyward plan", deadline: t.due, status });
      if (!error) changed++;
    } else if (row.deadline !== t.due || row.status !== status) {
      await db.from("followups").update({ deadline: t.due, status, updated_at: new Date().toISOString() }).eq("id", row.id);
      changed++;
    }
  }
  return changed;
}
