import "server-only";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { logEvent } from "@/lib/events";
import { notify, resolve } from "@/lib/notify";
import { qkeyOf } from "@/lib/portal-questions";
import { updateProfile } from "@/lib/profile-store";
import { shortName } from "@/lib/school-name";
import { cleanSchool } from "@/lib/match-rules";
import { essayLock } from "@/lib/signed";
import { ESSAY, essayIn, essayKey, START, startersFor, writeAt } from "@/lib/essay-questions";
import { aiStatus } from "@/lib/ai-health";
import { chunks, every } from "@/lib/paging";

// the questions the agents ask before they write an essay, and the one they ask when something is missing: kept, asked,
// answered, and the essay written from the answers (rules in lib/essay-questions). they're rows in portal_questions, so
// they're asked wherever the forms' questions are: the application's page, Ask Ivyward, WhatsApp and the phone apps

export type OwnAnswer = { question: string; answer: string; essay: string; at: string };

// what they've told the agents for any essay, newest first, in their own words: a story told for one school serves the next
export async function ownAnswers(userId: string): Promise<OwnAnswer[]> {
  const { data } = await admin().from("portal_questions").select("question, answer, sheet_key, answered_at").eq("user_id", userId).eq("field_type", ESSAY).eq("status", "answered").order("answered_at", { ascending: false }).limit(40);
  return (data ?? []).flatMap((r) => (r.answer ? [{ question: r.question as string, answer: r.answer as string, essay: essayIn(r.sheet_key as string) ?? "", at: r.answered_at as string }] : []));
}

// every question asked for an essay, answered or not: nobody is asked the same thing twice. a starter nobody answered
// (askStarters) is the one exception: the plan may still want to know
export async function askedBefore(userId: string): Promise<string[]> {
  const { data } = await admin().from("portal_questions").select("question, sheet_key, status").eq("user_id", userId).eq("field_type", ESSAY).order("created_at", { ascending: false }).limit(300);
  return (data ?? []).filter((r) => !(r.sheet_key === essayKey(START) && r.status === "dismissed")).map((r) => r.question as string);
}

// the notices about them end with the application, which is how the home page knows they're the same step (lib/waiting)
const waiting = (applicationId: string) => new RegExp(`^essay-(questions|more):(.*:)?${applicationId}$`);

// one email a day about these, however many schools were planned in it: the day's task and WhatsApp carry the others
async function toldToday(userId: string): Promise<boolean> {
  const { data } = await admin().from("notifications").select("id").eq("user_id", userId).like("dedupe_key", "essay-%").gte("emailed_at", new Date(Date.now() - 20 * 3_600_000).toISOString()).limit(1);
  return !!data?.length;
}

// ask them. again: the draft is there, and one thing is missing
export async function askForEssays(a: { userId: string; applicationId: string; questions: { artifactId: string; ask: string }[]; school: string; again?: boolean; starters?: boolean }): Promise<number> {
  const db = admin();
  let asked = 0, last = "";
  // one by one: a question that's open already (a unique index) costs only itself
  for (const q of a.questions) {
    const { data, error } = await db.from("portal_questions").insert({ user_id: a.userId, application_id: a.applicationId, qkey: `${ESSAY} ${qkeyOf(q.ask)}`.slice(0, 160), question: q.ask, field_type: ESSAY, options: [], sheet_key: essayKey(q.artifactId) }).select("id").single();
    if (error) continue;
    asked++;
    last = data.id as string;
  }
  if (!asked) return 0;
  const school = shortName(cleanSchool(a.school));
  await notify({
    userId: a.userId,
    // one more question is a notice of its own: the first one has been emailed already
    key: a.again ? `essay-more:${last}:${a.applicationId}` : `essay-questions:${a.applicationId}`,
    kind: "setup",
    urgent: true,
    title: a.starters ? `${asked === 1 ? "One question" : `${asked} questions`} for your ${school} essay` : a.again ? `One more question for your ${school} essay` : asked === 1 ? `One question before your ${school} essay` : `${asked} short questions before your ${school} essay`,
    body: a.starters ? "Your agents are resting, and it's on our side. Answer now, and your essay can be written from your own words as soon as they're back. A few lines for each is enough." : a.again ? "Everything in the draft is true. It needs an example only you can give. A few lines is enough." : "Your agents write from your answers, so the essay is about you. A few lines for each is enough, and your first draft comes after.",
    href: `/applications/${a.applicationId}#questions`,
    actionLabel: asked === 1 ? "Answer it" : "Answer them",
    email: !(await toldToday(a.userId).catch(() => false)),
  }).catch(() => {});
  await logEvent({ userId: a.userId, actor: a.again ? "agent:redteam" : "agent:strategist", action: "essay.asked", applicationId: a.applicationId, context: { questions: asked, again: !!a.again } });
  return asked;
}

// nobody can be asked anything while the agents rest, because the questions come with the plan. so three that help any essay
// are asked instead, once, for the application that closes first: when they're back, it's written from the answers.
// for students with nothing of their own on file, whose application hasn't been planned
const REST = 6 * 3_600_000; // a short pause isn't worth a message
export async function askStarters(now = new Date(), most = 60): Promise<number> {
  const ai = await aiStatus();
  if (!ai.down || (ai.since && now.getTime() - Date.parse(ai.since) < REST)) return 0;
  if (now.getUTCHours() < 7 || now.getUTCHours() > 17) return 0; // in the day, where most of them are
  const db = admin();
  type Row = { id: string; user_id: string; target_deadline: string | null; programs: { name: string; degree: string | null; schools: { name: string } } | null; artifacts: { kind: string; current_version: number }[] | null };
  const rows = await every<Row>((a, b) => db.from("applications").select("id, user_id, target_deadline, programs(name, degree, schools(name)), artifacts(kind, current_version)").eq("status", "preparing").order("id").range(a, b) as never);
  const soonest = new Date(now.getTime() + 2 * 86_400_000).toISOString().slice(0, 10);
  const next = new Map<string, Row>();
  for (const r of rows) {
    if (!r.programs || (r.artifacts ?? []).some((x) => x.kind === "strategy" && x.current_version > 0) || (r.target_deadline && r.target_deadline < soonest)) continue;
    const cur = next.get(r.user_id);
    if (!cur || (r.target_deadline ?? "9999") < (cur.target_deadline ?? "9999")) next.set(r.user_id, r);
  }
  let told = 0;
  for (const ids of chunks([...next.keys()], 100)) {
    const [{ data: people }, { data: asked }, { data: paused }] = await Promise.all([
      db.from("profiles").select("id, profile, is_admin").in("id", ids),
      db.from("portal_questions").select("user_id").eq("field_type", ESSAY).in("user_id", ids).limit(1000),
      db.from("ripcords").select("user_id").eq("active", true).eq("scope_kind", "all").in("user_id", ids),
    ]);
    const skip = new Set([...(asked ?? []), ...(paused ?? [])].map((r) => r.user_id as string));
    for (const p of people ?? []) {
      const profile = (p.profile ?? {}) as { stories?: { summary?: string }[]; goals?: { study_level?: string } };
      if (p.is_admin || skip.has(p.id as string) || (profile.stories ?? []).filter((s) => (s.summary ?? "").length > 60).length > 1) continue;
      if (told >= most) return told;
      const r = next.get(p.id as string)!;
      if (await askForEssays({ userId: r.user_id, applicationId: r.id, questions: startersFor(profile.goals?.study_level).map((ask) => ({ artifactId: START, ask })), school: r.programs!.schools.name, starters: true })) told++;
    }
  }
  return told;
}

// the plan is here, with questions of its own: starters nobody has answered give way
export async function dropStarters(userId: string): Promise<void> {
  const { data } = await admin().from("portal_questions").update({ status: "dismissed", answered_at: new Date().toISOString() }).eq("user_id", userId).eq("sheet_key", essayKey(START)).eq("status", "open").select("application_id");
  for (const id of new Set((data ?? []).map((r) => r.application_id as string))) await resolve(userId, waiting(id)).catch(() => {});
}

// a draft that waits for the student. one for each essay: an older one gives way
export async function holdDraft(a: { userId: string; artifactId: string; round: number; hours: number; key: string; parentJobId?: string }): Promise<void> {
  await dropHeld(a.userId, a.artifactId);
  await enqueue({ userId: a.userId, agent: "writer", task: "draft", payload: { artifactId: a.artifactId, round: a.round, hold: true }, runAt: new Date(Date.now() + a.hours * 3_600_000), idempotencyKey: a.key, parentJobId: a.parentJobId });
}
export async function dropHeld(userId: string, artifactId: string): Promise<void> {
  await admin().from("jobs").update({ status: "cancelled", finished_at: new Date().toISOString(), last_error: "another draft takes its place" }).eq("user_id", userId).eq("agent", "writer").eq("task", "draft").eq("status", "queued").contains("payload", { artifactId, hold: true });
}

// have they answered anything for this essay since then?
export async function answeredSince(userId: string, artifactId: string, since: string): Promise<boolean> {
  const { count } = await admin().from("portal_questions").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("sheet_key", essayKey(artifactId)).eq("status", "answered").gt("answered_at", since);
  return !!count;
}

// questions waiting for an answer, over all their essays
export async function openAsks(userId: string): Promise<number> {
  const { count } = await admin().from("portal_questions").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("field_type", ESSAY).eq("status", "open");
  return count ?? 0;
}

// the application whose essay waits for answers, the school that closes soonest first: the one the day's message is about
export async function essayWaiting(userId: string, today = new Date().toISOString().slice(0, 10)): Promise<{ appId: string; school: string; count: number; deadline: string | null } | null> {
  const { data } = await admin().from("portal_questions").select("application_id, applications(status, target_deadline, programs(name, degree, schools(name)))").eq("user_id", userId).eq("field_type", ESSAY).eq("status", "open").limit(200);
  type App = { status: string; target_deadline: string | null; programs: { name: string; degree: string | null; schools: { name: string } } | null };
  const by = new Map<string, { appId: string; school: string; count: number; deadline: string | null }>();
  for (const r of data ?? []) {
    const a = r.applications as unknown as App | null;
    if (!a?.programs || essayLock(a.status) !== "open" || (a.target_deadline && a.target_deadline < today)) continue;
    const at = by.get(r.application_id as string);
    if (at) at.count++;
    else by.set(r.application_id as string, { appId: r.application_id as string, school: a.programs.degree === "Scholarship" ? a.programs.name : cleanSchool(a.programs.schools.name), count: 1, deadline: a.target_deadline });
  }
  return [...by.values()].sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"))[0] ?? null;
}

// signed, or let go: nothing more is asked for its essays, and no draft is written for them
export async function closeAsks(userId: string, applicationId: string): Promise<void> {
  const db = admin();
  await db.from("portal_questions").update({ status: "dismissed", answered_at: new Date().toISOString() }).eq("user_id", userId).eq("application_id", applicationId).eq("field_type", ESSAY).eq("status", "open");
  await resolve(userId, waiting(applicationId)).catch(() => {});
  const { data: arts } = await db.from("artifacts").select("id").eq("application_id", applicationId).eq("user_id", userId);
  for (const a of arts ?? []) await dropHeld(userId, a.id as string);
}

export const linesKey = (artifactId: string, applicationId: string) => `essay-lines:${artifactId}:${applicationId}`;
// something in the draft isn't in their profile and we couldn't take it out cleanly: theirs to change. it isn't ready until
// they have
export async function tellOfLines(userId: string, a: { applicationId: string; artifactId: string; school: string; lines: number }): Promise<void> {
  const school = shortName(cleanSchool(a.school));
  await notify({
    userId,
    key: linesKey(a.artifactId, a.applicationId),
    kind: "setup",
    urgent: true,
    title: a.lines === 1 ? `Check one line in your ${school} essay` : `Check ${a.lines} lines in your ${school} essay`,
    body: "We can't find it in what you've told us, so the essay isn't ready yet. Change the line if it's not right, or take it out.",
    href: `/applications/${a.applicationId}#essays`,
    actionLabel: "Check it",
    email: true,
  }).catch(() => {});
}

const MOST_DRAFTS = 10; // after this many versions it's theirs to change, not ours to write again

// an answer, or "skip": kept with their stories, and the essay goes on. straight away after the last one, a little later
// while some are still open
export async function essayAnswered(userId: string, q: { essay: string; question: string; applicationId: string | null }, answer: string): Promise<void> {
  const db = admin();
  const { essay: artifactId, question } = q;
  if (answer.split(/\s+/).length >= 8) {
    const title = question.replace(/\s*\?+\s*$/, "").slice(0, 90);
    await updateProfile(userId, (p) => ({ ...p, stories: [...p.stories.filter((s) => s.title !== title), { title, summary: answer, metrics: [] }] }));
  }
  if (artifactId === START) {
    await logEvent({ userId, actor: "user", action: "essay.answered", applicationId: q.applicationId, context: { starter: true, skipped: !answer, words: answer ? answer.split(/\s+/).length : 0 } });
    const { count } = await db.from("portal_questions").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("sheet_key", essayKey(START)).eq("status", "open");
    if (!count && q.applicationId) await resolve(userId, waiting(q.applicationId)).catch(() => {});
    return;
  }
  const { data: art } = await db.from("artifacts").select("id, current_version, application_id, applications(status, target_deadline)").eq("id", artifactId).eq("user_id", userId).maybeSingle();
  const app = art?.applications as unknown as { status: string; target_deadline: string | null } | null;
  if (!art || !app) return;
  await logEvent({ userId, actor: "user", action: "essay.answered", applicationId: art.application_id as string, context: { skipped: !answer, words: answer ? answer.split(/\s+/).length : 0 } });
  const open = (k: string, v: string) => db.from("portal_questions").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("field_type", ESSAY).eq("status", "open").eq(k, v);
  const [{ count: left }, { count: inAll }] = await Promise.all([open("sheet_key", essayKey(artifactId)), open("application_id", art.application_id as string)]);
  if (!inAll) await resolve(userId, waiting(art.application_id as string)).catch(() => {});
  if (essayLock(app.status) !== "open") return; // signed: its essays stay as they were signed. the story is kept for the next one

  const { data: held } = await db.from("jobs").select("id, run_at, payload").eq("user_id", userId).eq("agent", "writer").eq("task", "draft").eq("status", "queued").contains("payload", { artifactId, hold: true }).order("run_at").limit(1).maybeSingle();
  const at = writeAt(held ? new Date(held.run_at as string) : null, left ?? 0, app.target_deadline);
  if (held) {
    await db.from("jobs").update({ run_at: at.toISOString(), payload: { ...(held.payload as object), go: !left } }).eq("id", held.id).eq("status", "queued");
    return;
  }
  // it was written without waiting any longer: written again with what they've said now. never over their own words, or a
  // version they've approved
  if (!answer || !art.current_version || art.current_version >= MOST_DRAFTS) return;
  const { data: cur } = await db.from("artifact_versions").select("author, user_approved_at").eq("artifact_id", artifactId).eq("version", art.current_version).maybeSingle();
  if (!cur || /^user/.test((cur.author as string | null) ?? "") || cur.user_approved_at) return;
  await enqueue({ userId, agent: "writer", task: "draft", payload: { artifactId, round: 1, hold: true, go: !left }, runAt: at, idempotencyKey: `answers:${artifactId}:${art.current_version}` });
}
