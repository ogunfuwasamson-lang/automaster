import "server-only";
import { admin } from "@/lib/supabase/admin";
import { loadMove } from "@/lib/move-data";
import { dayLabel, dueSoon } from "@/lib/move-plan";
import type { AfterNudge } from "@/lib/whatsapp-rules";

// what's worth a WhatsApp message after (or near) an admission, for the hourly sweep (lib/whatsapp-server): the
// decision watch's question, an offer's reply date, a move step due or late, a fare drop, a sponsor's reply.
// pickNudge (lib/whatsapp-rules) chooses one, with everything else waiting on the applicant, inside the same budget
export async function afterNudgeFor(userId: string, today: string): Promise<AfterNudge> {
  const db = admin();
  const [{ data: dec }, { count: admits }] = await Promise.all([
    db.from("approvals").select("application_id, applications(programs(schools(name)))").eq("user_id", userId).eq("kind", "decision_check").eq("status", "pending").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("applications").select("id", { count: "exact", head: true }).eq("user_id", userId).in("status", ["admitted", "accepted"]),
  ]);
  const out: AfterNudge = {};
  if (dec?.application_id) {
    const school = (dec.applications as unknown as { programs: { schools: { name: string } } } | null)?.programs.schools.name ?? "your school";
    out.decision = { appId: dec.application_id as string, school };
  }
  if (!admits) return out;
  const m = await loadMove(userId);
  const reply = m.offers.rows.filter((r) => r.status === "admitted" && r.verified && r.replyDays != null && r.replyDays >= 0 && r.replyDays <= 7).sort((a, b) => a.replyDays! - b.replyDays!)[0];
  if (reply?.acceptBy) out.reply = { appId: reply.id, school: reply.school, date: reply.acceptBy, days: reply.replyDays! };
  if (m.plan?.accepted && m.destination) {
    const step = dueSoon(m.plan, today, 3).sort((a, b) => Number(b.state === "late") - Number(a.state === "late") || (a.due ?? "").localeCompare(b.due ?? ""))[0];
    if (step?.due) out.step = { key: step.key, city: m.settings?.city || m.destination.city || m.destination.school.split(",")[0], when: step.state === "late" ? `now (it was due ${dayLabel(step.due)})` : step.due === today ? "today" : `on ${dayLabel(step.due)}`, title: step.title, late: step.state === "late" };
    const since = `${today}T00:00:00Z`;
    const [{ data: drop }, { data: replied }] = await Promise.all([
      db.from("events").select("context").eq("user_id", userId).eq("action", "travel.price_drop").gte("created_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("events").select("context").eq("user_id", userId).in("action", ["sponsor.replied", "sponsor.pledged"]).gte("created_at", new Date(Date.parse(since) - 86_400_000).toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const now = (drop?.context as { now?: number } | null)?.now;
    if (now) out.fare = { city: m.settings?.city || m.destination.city || "your city", price: `USD ${Math.round(now).toLocaleString("en-US")}`, day: today };
    const cid = (replied?.context as { contactId?: string } | null)?.contactId;
    const who = cid ? m.sponsors.find((s) => s.id === cid) : null;
    if (who) out.sponsor = { contactId: who.id, name: who.name };
  }
  return out;
}
