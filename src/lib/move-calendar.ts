import "server-only";
import { admin } from "@/lib/supabase/admin";
import type { MoveTask } from "@/lib/move-plan";

// the move's dates on the applicant's Google Calendar (lib/calendar-sync reads follow-ups): the reply to the offer,
// the deposit, tuition, housing, orientation and the first day, each with the usual reminders. a row per date,
// titled by what it is (so a new due date updates it); done tasks come off the calendar. status "skipped" keeps a
// date on the calendar without showing it as agent work on the dashboard ("Coming up" lists queued follow-ups).
// a day the school gave is called its deadline; a day the plan worked out is called the plan's, since nothing closes then
type Title = (school: string) => string;
const DATES: Record<string, { theirs: Title; plan: Title | null }> = {
  "funding.accept": { theirs: (s) => `Reply to ${s}'s offer`, plan: null },
  "fees.deposit": { theirs: (s) => `Deposit due: ${s}`, plan: (s) => `Your plan: pay the deposit to ${s}` },
  "fees.tuition": { theirs: (s) => `Tuition due: ${s}`, plan: (s) => `Your plan: pay tuition to ${s}` },
  "travel.housing": { theirs: (s) => `Housing applications close: ${s}`, plan: (s) => `Your plan: book where you'll live, near ${s}` },
  "arrival.register": { theirs: (s) => `Orientation: ${s}`, plan: (s) => `Your plan: arrive and register at ${s}` },
  "arrival.first": { theirs: (s) => `First day of classes: ${s}`, plan: null },
};

export async function syncMoveDates(userId: string, applicationId: string, school: string, tasks: MoveTask[]): Promise<number> {
  const db = admin();
  const name = school.split(",")[0].trim();
  let changed = 0;
  for (const t of tasks) {
    const names = DATES[t.key];
    const title = (t.theirs ? names?.theirs : names?.plan)?.(name);
    if (!title || !t.due || t.state === "waiting") continue;
    const status = t.state === "done" ? "done" : "skipped";
    // either name: once the school's own day is known, the plan's row takes it
    const { data: row } = await db.from("followups").select("id, title, deadline, status").eq("user_id", userId).eq("application_id", applicationId).in("title", [names.theirs(name), ...(names.plan ? [names.plan(name)] : [])]).limit(1).maybeSingle();
    if (!row) {
      const { error } = await db.from("followups").insert({ user_id: userId, application_id: applicationId, kind: "other", title, school: name, why: t.detail ?? "On your Ivyward plan", deadline: t.due, status });
      if (!error) changed++;
    } else if (row.deadline !== t.due || row.status !== status || row.title !== title) {
      await db.from("followups").update({ title, deadline: t.due, status, updated_at: new Date().toISOString() }).eq("id", row.id);
      changed++;
    }
  }
  return changed;
}
