import "server-only";
import { admin } from "@/lib/supabase/admin";
import { alert } from "@/lib/alerts";
import { applicantOf, closedLine, daysTo, pickDeadline, redate, signedBucket, type Applicant, type Pick, type Round } from "@/lib/deadline";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { chunks, every } from "@/lib/paging";
import { ourSide, yourTurn } from "@/lib/portal-progress";
import { cleanSchool } from "@/lib/match-rules";

// deadlines, kept right after the day they were found (audit, 22 dec 2026: 216 live applications showed a date that had
// passed, and one in four signed ones was for a round that had closed). every night each application's date is chosen
// again from the school's rounds; and before the agents draft, or the applicant signs, it's checked once more.

const today = () => new Date().toISOString().slice(0, 10);
const LIVE = ["researching", "shortlisted", "preparing", "ready_for_review", "packet_approved"];
const BY_HAND = "application.deadline_from_page"; // the applicant's own date: from the school's page, or what the school told them

type Row = {
  id: string;
  user_id: string;
  status: string;
  target_deadline: string | null;
  runner_note: string | null;
  runner_status: string | null;
  reason?: string | null;
  program_id: string;
  programs: { name: string; kind: string | null; deadlines: Round[] | null; schools: { name: string; country: string | null; region: string | null } } | null;
};
const COLS = "id, user_id, status, target_deadline, runner_note, runner_status, reason:runner_state->>reason, program_id, programs(name, kind, deadlines, schools(name, country, region))";

export type Closed = { school: string; date: string; round: string; later: { date: string; round: string; start: string | null } | null; line: string };

// the dates applicants gave us themselves, newest first per application
async function byHand(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const part of chunks(ids)) {
    const { data } = await admin().from("events").select("application_id, context, created_at").eq("action", BY_HAND).in("application_id", part).order("created_at", { ascending: false }).limit(1000);
    for (const e of data ?? []) {
      const d = (e.context as { deadline?: string } | null)?.deadline;
      if (d && !out.has(e.application_id as string)) out.set(e.application_id as string, d);
    }
  }
  return out;
}

type ProfileBits = { id: string; term: string | null; goals: { target_term?: string | null } | null; identity: { citizenship?: string | null; other_citizenship?: string | null } | null };
const PROFILE = "id, term:target_term, goals:profile->goals, identity:profile->identity";
const whoOf = (p: ProfileBits | null | undefined): Applicant => {
  const a = applicantOf(p);
  return { ...a, term: a.term ?? p?.term ?? null };
};

const pickFor = (r: Row, who: Applicant, day: string): Pick => pickDeadline(r.programs?.deadlines, day, who, { country: r.programs?.schools.country, region: r.programs?.schools.region });

// one application, as of now: is the round it's for still open? null when it is (or when the school's dates aren't
// known). a scholarship's date comes from its own record, so it isn't judged here
export async function closedNow(applicationId: string): Promise<Closed | null> {
  const db = admin();
  const { data } = await db.from("applications").select(COLS).eq("id", applicationId).maybeSingle();
  const r = data as unknown as Row | null;
  if (!r?.programs || r.programs.kind === "scholarship") return null;
  const { data: p } = await db.from("profiles").select(PROFILE).eq("id", r.user_id).maybeSingle();
  const day = today();
  const pick = pickFor(r, whoOf(p as unknown as ProfileBits), day);
  if (pick.state !== "closed") return null;
  const cur = r.target_deadline;
  if (cur && cur >= day) {
    if (pick.later?.date === cur) return null; // they chose the next start
    if ((await byHand([r.id])).get(r.id) === cur) return null; // the school told them it's open
  }
  return { school: cleanSchool(r.programs.schools.name), date: pick.date, round: pick.round, later: pick.later, line: closedLine(cleanSchool(r.programs.schools.name), pick) };
}

// the agents were about to work on a school that has closed: say so instead, once
export async function sayClosed(userId: string, applicationId: string, c: Closed): Promise<void> {
  await notify({
    userId,
    key: `closed:${applicationId}`,
    kind: "reminder",
    urgent: true,
    title: `${c.school} has closed for your start`,
    body: `${c.line} Your agents have stopped work on it. ${c.later ? "Open it to move to the next start. " : ""}If the school has told you it still takes applications, open it and say so.`,
    href: `/applications/${applicationId}`,
    actionLabel: "Choose what to do",
  }).catch(() => {});
}

// every live application, once a night: its date chosen again. people hear only about applications they're working on
export async function redateApplications(): Promise<{ checked: number; changed: number }> {
  const db = admin();
  const day = today();
  const rows = (await every<unknown>((a, b) => db.from("applications").select(COLS).in("status", LIVE).order("id").range(a, b))) as Row[];
  const people = new Map<string, ProfileBits>();
  for (const ids of chunks([...new Set(rows.map((r) => r.user_id))])) {
    const { data, error } = await db.from("profiles").select(PROFILE).in("id", ids);
    if (error) throw new Error(error.message);
    for (const p of (data ?? []) as unknown as ProfileBits[]) people.set(p.id, p);
  }
  const hand = await byHand(rows.filter((r) => r.target_deadline && r.target_deadline >= day).map((r) => r.id));
  let changed = 0;
  for (const r of rows) {
    if (!r.programs || r.programs.kind === "scholarship") continue;
    const who = people.get(r.user_id);
    if (!who) continue;
    const pick = pickFor(r, whoOf(who), day);
    const hasDates = (r.programs.deadlines ?? []).some((d) => /\d{4}-\d{2}-\d{2}/.test(d?.date ?? ""));
    const to = redate(r.target_deadline, pick, day, { hasDates, byHand: hand.get(r.id) });
    if (!to) continue;
    // only if nobody changed it since it was read
    const q = db.from("applications").update({ target_deadline: to.date }).eq("id", r.id);
    const { data: done, error } = await (r.target_deadline ? q.eq("target_deadline", r.target_deadline) : q.is("target_deadline", null)).select("id");
    if (error) throw new Error(error.message);
    if (!done?.length) continue;
    changed++;
    await logEvent({ userId: r.user_id, actor: "system", action: "application.deadline_changed", applicationId: r.id, programId: r.program_id, context: { from: r.target_deadline, to: to.date, why: to.why, round: "round" in pick ? pick.round : null } }).catch(() => "");
    if (!["preparing", "ready_for_review", "packet_approved"].includes(r.status)) continue;
    const school = cleanSchool(r.programs.schools.name);
    if (to.why === "closed" && pick.state === "closed") await sayClosed(r.user_id, r.id, { school, date: pick.date, round: pick.round, later: pick.later, line: closedLine(school, pick) });
    else if (to.date && (to.why === "next_round" || to.why === "corrected")) {
      const long = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
      await notify({
        userId: r.user_id,
        key: `redate:${r.id}`,
        kind: "info",
        title: `${school}: your deadline is ${long(to.date)}`,
        body: to.why === "next_round" ? `The round on ${long(r.target_deadline!)} has closed, so your agents are working to the next one.` : `We had ${long(r.target_deadline!)} before. The school's dates show a different round is the one for you.`,
        href: `/applications/${r.id}`,
        actionLabel: "Open the application",
      }).catch(() => {});
    }
  }
  return { checked: rows.length, changed };
}

// signed, not in yet, and the deadline within two weeks: the applicant hears at 14, 7, 3 and 1 days, and the team gets
// one list a day. nobody was told before: 8 of 18 signed applications passed their date while they waited
export async function remindSigned(): Promise<number> {
  const db = admin();
  const day = today();
  const to = new Date(Date.parse(`${day}T00:00:00Z`) + 14 * 86_400_000).toISOString().slice(0, 10);
  const rows = (await every<unknown>((a, b) => db.from("applications").select(COLS).eq("status", "packet_approved").gte("target_deadline", day).lte("target_deadline", to).order("id").range(a, b))) as Row[];
  const list: string[] = [];
  // while the AI is down nobody is "working on it": say so, and not to wait
  const down = await import("@/lib/ai-health").then((m) => m.aiDown()).catch(() => false);
  for (const r of rows.sort((a, b) => a.target_deadline!.localeCompare(b.target_deadline!))) {
    const days = daysTo(r.target_deadline!, day);
    const bucket = signedBucket(days);
    if (!bucket || !r.programs) continue;
    const school = cleanSchool(r.programs.schools.name);
    const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
    // whose stop it is, said truthfully: a "stuck" run is ours, and it used to read as the applicant's
    const view = { status: r.status, runnerStatus: r.runner_status, reason: r.reason ?? null, note: r.runner_note };
    const yours = yourTurn(view);
    const why = yours ? "Your agents need one step from you before they can finish it. " : ourSide(view) ? "Your agents are stuck on this school's site and we're working on it. " : down ? "The agents are paused on our side right now. " : "Your agents are still working on it. ";
    const wait = days > 3 && !down && !ourSide(view) ? "If it isn't in two days before the deadline, " : "Please don't wait for them: ";
    await notify({
      userId: r.user_id,
      key: `signed-due:${r.id}:${bucket}`,
      kind: "reminder",
      urgent: true,
      title: `${school} closes ${when} and your application isn't in yet`,
      body: `${why}${wait}fill in the school's application form yourself. Your essays and details are on the application page, ready to copy, and one tap there tells us it's done.`,
      href: `/applications/${r.id}#portal`,
      actionLabel: "Finish this application",
      email: true,
    }).catch(() => {});
    list.push(`${school}, ${when} (${r.runner_status ?? "idle"}${r.runner_note ? `: ${r.runner_note.slice(0, 90)}` : ""}) /applications/${r.id}`);
  }
  if (list.length) await alert(`signed-due:${day}`, `${list.length} signed application${list.length === 1 ? "" : "s"} close within 14 days and ${list.length === 1 ? "isn't" : "aren't"} in yet`, Object.fromEntries(list.slice(0, 40).map((l, i) => [`${i + 1}`, l])));
  return list.length;
}

// the applicant moves an application to the programme's next start
export async function moveToNextStart(userId: string, applicationId: string): Promise<{ ok: true; date: string } | { ok: false; error: string }> {
  const c = await closedNow(applicationId);
  if (!c?.later) return { ok: false, error: "the school hasn't given a date for its next start yet" };
  const { data } = await admin().from("applications").update({ target_deadline: c.later.date }).eq("id", applicationId).eq("user_id", userId).select("id");
  if (!data?.length) return { ok: false, error: "not found" };
  await logEvent({ userId, actor: "user", action: "application.next_start", applicationId, context: { from: c.date, to: c.later.date, start: c.later.start } });
  await import("@/lib/notify").then((n) => n.resolve(userId, `closed:${applicationId}`)).catch(() => {});
  return { ok: true, date: c.later.date };
}

// "the school told me it's still open": the date they were given stands until it passes
export async function setOwnDeadline(userId: string, applicationId: string, date: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (date < today()) return { ok: false, error: "that date has already passed" };
  const { data } = await admin().from("applications").update({ target_deadline: date }).eq("id", applicationId).eq("user_id", userId).select("id");
  if (!data?.length) return { ok: false, error: "not found" };
  await logEvent({ userId, actor: "user", action: BY_HAND, applicationId, context: { deadline: date, source: "applicant" } });
  await import("@/lib/notify").then((n) => n.resolve(userId, `closed:${applicationId}`)).catch(() => {});
  return { ok: true };
}
