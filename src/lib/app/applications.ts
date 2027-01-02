import "server-only";
import { nameParts, type NameParts } from "@/lib/names";
import type { Auth } from "@/lib/app/http";
import { answersOf, countAnswers, lookAgain } from "@/lib/app/answers";
import { essayKey, theirTurn, unmatched, waitsForThem } from "@/lib/essay-questions";
import { daysLeft, essayCount, NOT_ESSAYS, schoolBook, sentence, todayIso, type ArtRow, type School, isId } from "@/lib/app/shared";
import { admin } from "@/lib/supabase/admin";
import { admissionState } from "@/lib/admission-state";
import { planFor } from "@/lib/app-plan";
import { waiverLine, wayIn } from "@/lib/fee-waiver";
import { toAsk } from "@/lib/ask";
import { ATTESTATION } from "@/lib/attest";
import { paymentNeeded } from "@/lib/billing";
import { calendarAccount, gcalReady } from "@/lib/gcal";
import { applicantOf, pickDeadline, type Round } from "@/lib/deadline";
import { closedNow } from "@/lib/deadline-check";
import { decisionWindow } from "@/lib/decision-watch";
import { checklistFor } from "@/lib/doc-data";
import { BASICS, basicField, basicsToAsk } from "@/lib/form-basics";
import { canReadMail } from "@/lib/gmail";
import { instructions } from "@/lib/instructions";
import { stepsOf } from "@/lib/home-screen";
import { CONFIRM, doorOf, madeIt } from "@/lib/open-door";
import { noEssays } from "@/lib/no-essays";
import type { PortalDetails } from "@/lib/portal-fields";
import { onTheirDevice, ourSide, portalLines, portalSentence, yourTurn, type RunView } from "@/lib/portal-progress";
import { getProfile } from "@/lib/profile-store";
import { levelOf } from "@/lib/profile";
import { loadSheet, previewSheet } from "@/lib/runner";
import { essayLock } from "@/lib/signed";
import { turnOf, type Turn } from "@/lib/who-next";

// the applications tab, one application, everything a school gets, and the record of what it got. whose turn it is, the
// dates and the sentences come from the same lib/ rules as the website's pages

type RawSchool = { id: string; name: string; city: string | null; country: string | null; state?: string | null; region?: string | null };
type Program = { id: string; name: string; degree: string | null; url: string | null; app_fee_usd: number | null; fee_waiver: string | null; deadlines: Round[] | null; schools: RawSchool };
type State = RunView & { reason?: string | null; paused?: boolean; last_url?: string; phoneBack?: boolean; confirmed?: string };

export type Action = { label: string; href: string };
export type Pass = {
  id: string;
  school: School;
  programme: string;
  award: boolean; // a scholarship application rather than a degree
  status: string;
  who: Turn["who"];
  line: string;
  deadline: string | null;
  days: number | null;
  sentAt: string | null;
  page: { at: number; of: number } | null;
  steps: { at: number; part: number }; // how far it has got: lib/home-screen, CARD_STEPS
  action: Action | null;
  tilt: "won" | "lost" | null;
};

// what a tap on the pass offers when it's their turn, and where it takes them
export function actionFor(a: { id: string; url?: string | null; status: string; reason: string | null; who: Turn["who"]; ready: number; left: number; asked: number; closed: boolean }): Action | null {
  const to = (hash: string, label: string) => ({ label, href: `/applications/${a.id}${hash}` });
  if (a.who !== "you") return a.asked > 0 ? to("#questions", "Answer it") : null;
  if (a.closed) return to("", "Choose what to do");
  if (a.asked > 0 && a.status === "packet_approved") return to("#questions", "Answer it");
  if (a.asked > 0 && a.status === "preparing") return to("#questions", a.asked === 1 ? "Answer it" : "Answer them");
  if (a.status === "preparing" || a.status === "ready_for_review") return a.left > 0 ? to("#essays", "Read it") : to("#sign", "Sign it");
  if (a.status === "interview") return to("", "Pick a time");
  if (a.status === "admitted") return { label: "Answer them", href: "/move" };
  if (a.status !== "packet_approved") return null;
  switch (a.reason) {
    case "payment":
    case "unpaid":
      return to("#portal", "Pay the fee");
    case "credits":
      return to("?pay=1", "Add credits");
    case "question":
      return to("#questions", "Answer it");
    case "missing":
      return to("#portal", "Add them");
    case "documents":
      return to("#documents", "Add it");
    case "verification":
      return to("#portal", "Enter the code");
    case "captcha":
    case "blocked":
      return to("#form", "Finish it here");
    case "phone":
      return to("#form", "Carry on");
    case "byhand":
      return a.url ? { label: "Open their site", href: a.url } : to("#portal", "Fill it in");
    case "test":
      return { label: "Watch a form being filled in", href: "/help" };
    default:
      return to("#portal", "Do it now");
  }
}

const programmeName = (p: { name: string; degree: string | null }) => p.name.split(" (")[0] || p.degree || "Application";

export async function applicationsView({ sb, user }: Auth) {
  const today = todayIso();
  const [book, appsQ, asked, cords] = await Promise.all([
    schoolBook(sb),
    sb
      .from("applications")
      .select("id, status, submitted_at, runner_status, runner_note, runner_state, target_deadline, programs(name, degree, schools(id, name, city, country)), artifacts(kind, current_version, artifact_versions(version, critique, user_approved_at))")
      .not("status", "in", "(researching,shortlisted,dropped)")
      .order("target_deadline", { ascending: true, nullsFirst: false }),
    admin().from("portal_questions").select("application_id").eq("user_id", user.id).eq("status", "open").limit(500),
    sb.from("ripcords").select("id").eq("active", true).eq("scope_kind", "all").limit(1),
  ]);
  const open = new Map<string, number>();
  for (const q of asked.data ?? []) if (q.application_id) open.set(q.application_id as string, (open.get(q.application_id as string) ?? 0) + 1);
  type Row = { id: string; status: string; submitted_at: string | null; runner_status: string | null; runner_note: string | null; runner_state: State | null; target_deadline: string | null; programs: { name: string; degree: string | null; schools: RawSchool }; artifacts: ArtRow[] };
  const items: Pass[] = ((appsQ.data ?? []) as unknown as Row[]).map((a) => {
    const e = essayCount(a.artifacts);
    const st = a.runner_state ?? {};
    const days = daysLeft(a.target_deadline, today);
    const before = ["preparing", "ready_for_review", "packet_approved"].includes(a.status);
    const closed = before && days !== null && days < 0;
    const n = open.get(a.id) ?? 0;
    const turn = turnOf({ status: a.status, runnerStatus: a.runner_status, reason: st.reason ?? null, note: a.runner_note, paused: a.runner_status === "idle" && !!st.paused, essaysTotal: e.total, essaysApproved: e.done, essaysReady: e.ready, closed, asked: n });
    return {
      id: a.id,
      school: book.of(a.programs.schools),
      programme: programmeName(a.programs),
      award: a.programs.degree === "Scholarship",
      status: a.status,
      who: n > 0 && turn.who === "agents" ? "you" : turn.who,
      line: n > 0 && before ? `${n === 1 ? "One question" : `${n} questions`} left` : sentence(turn.text),
      deadline: a.target_deadline,
      days: before ? days : null,
      sentAt: a.submitted_at,
      page: a.status === "packet_approved" && a.runner_status === "running" && st.stepOf ? st.stepOf : null,
      steps: stepsOf({ status: a.status, essays: e, form: st.stepOf ?? null }),
      action: actionFor({ id: a.id, status: a.status, reason: st.reason ?? null, who: n > 0 && turn.who === "agents" ? "you" : turn.who, ready: e.ready, left: e.total - e.done, asked: n, closed }),
      tilt: ["admitted", "accepted"].includes(a.status) ? "won" : a.status === "rejected" ? "lost" : null,
    };
  });
  // how many wait because the school's site turns automated browsers away: one way round them for all (blocked-banner)
  const blocked = ((appsQ.data ?? []) as unknown as Row[]).filter((r) => r.status === "packet_approved" && (r.runner_status === "needs_you" || r.runner_status === "failed") && (["captcha", "blocked", "account"].includes(r.runner_state?.reason ?? "") || /blocks? (automated|cloud)|bot check/i.test(r.runner_note ?? ""))).length;
  return {
    today,
    paused: !!cords.data?.length,
    blocked,
    items,
    counts: {
      all: items.length,
      you: items.filter((i) => i.who === "you").length,
      agents: items.filter((i) => i.who === "agents").length,
      school: items.filter((i) => i.who === "school").length,
      done: items.filter((i) => i.who === "done").length,
    },
  };
}

type Version = { id: string; version: number; content: string; author: string; critique: Critique | null; user_approved_at: string | null; created_at: string };
type Critique = { status?: string; round?: number; score?: number; summary?: string; claims?: { claim?: string; basis?: string }[]; unsupported_claims?: unknown[]; issues?: { severity?: string; issue?: string; fix?: string }[]; hit_round_cap?: boolean; edited_by_user?: boolean; strong?: boolean; cut?: unknown[] };
type Art = { id: string; kind: string; title: string; prompt: string | null; word_limit: number | null; current_version: number; artifact_versions: Version[] };

const words = (s: string) => (s.match(/\S+/g) ?? []).length;
// the opening, cut at a sentence when there's one early enough
export function opening(text: string, max = 150): string {
  const t = text.replace(/\s+/g, " ").trim();
  const first = /^.{40,}?[.!?](?=\s|$)/.exec(t)?.[0] ?? t;
  return first.length <= max ? first : `${t.slice(0, max).replace(/\s+\S*$/, "")}...`;
}

const COLS =
  "id, status, target_deadline, angle, portal_url, attested_at, submitted_at, packet_snapshot, runner_status, runner_note, runner_updated_at, runner_state, runner_mode, fee_waiver_status, fee_waived_usd, programs(id, name, degree, url, app_fee_usd, fee_waiver, deadlines, schools(id, name, city, state, country, region)), artifacts(id, kind, title, prompt, word_limit, current_version, artifact_versions(id, version, content, author, critique, user_approved_at, created_at))";

async function loadOne({ sb, user }: Auth, id: string) {
  if (!isId(id)) return null;
  const { data } = await sb.from("applications").select(COLS).eq("id", id).maybeSingle();
  if (!data) return null;
  const a = data as unknown as { id: string; status: string; target_deadline: string | null; angle: string | null; portal_url: string | null; attested_at: string | null; submitted_at: string | null; runner_status: string | null; runner_note: string | null; runner_updated_at: string | null; runner_state: State | null; runner_mode: string | null; fee_waiver_status: string | null; fee_waived_usd: number | null; programs: Program; artifacts: Art[] };
  const { data: jobs } = await sb.from("jobs").select("agent, payload").in("agent", ["strategist", "writer", "redteam", "closer"]).in("status", ["queued", "running"]).eq("user_id", user.id).limit(200);
  // a draft that waits for the student's answers isn't the agents at work (lib/essay-questions)
  const busy = ((jobs ?? []) as { agent: string; payload: { applicationId?: string; artifactId?: string; versionId?: string } | null }[]).filter((j) => !waitsForThem(j.payload) && (j.payload?.applicationId === id || a.artifacts.some((e) => e.id === j.payload?.artifactId || e.artifact_versions.some((v) => v.id === j.payload?.versionId))));
  return { a, busy };
}

function essayOf(e: Art, busy: { payload: { artifactId?: string; versionId?: string } | null }[]) {
  const cur = e.artifact_versions.find((v) => v.version === e.current_version) ?? null;
  const c = cur?.critique ?? null;
  const working = busy.some((j) => j.payload?.artifactId === e.id || e.artifact_versions.some((v) => v.id === j.payload?.versionId));
  const text = cur?.content ?? "";
  return {
    id: e.id,
    title: e.title,
    kind: e.kind,
    prompt: e.prompt,
    version: e.current_version,
    versions: e.artifact_versions.length,
    words: words(text),
    limit: e.word_limit,
    opening: text ? opening(text) : null,
    state: (cur?.user_approved_at ? "approved" : working ? "working" : !text ? "waiting" : theirTurn(c) || c?.hit_round_cap || cur?.author === "user" ? "ready" : "checking") as "approved" | "working" | "waiting" | "ready" | "checking",
    text,
    critique: c,
    lines: unmatched(cur), // said in it, and not in what they've told us
  };
}

// one application, whole
export async function applicationView(auth: Auth, id: string) {
  const { sb, user } = auth;
  const one = await loadOne(auth, id);
  if (!one) return null;
  const { a, busy } = one;
  const today = todayIso();
  const p = a.programs;
  const signed = a.status === "packet_approved";
  const [book, asked, cords, prof, me, docs, told, pay, mailOk, threads, admission, calendar, closed, sheet, account] = await Promise.all([
    schoolBook(sb),
    admin().from("portal_questions").select("id, question, options, field_type, sheet_key").eq("user_id", user.id).eq("application_id", id).eq("status", "open").order("created_at"),
    sb.from("ripcords").select("id").eq("active", true).eq("scope_kind", "all").limit(1),
    sb.from("profiles").select("portal_details").eq("id", user.id).maybeSingle(),
    getProfile(user.id).catch(() => null),
    checklistFor(user.id, id).catch(() => null),
    instructions(id).catch(() => []),
    signed ? paymentNeeded(user.id, id).catch(() => null) : null,
    signed ? canReadMail(user.id).catch(() => true) : true,
    sb.from("threads").select("id, messages(id, direction, status, read_at, purpose, created_at)").eq("application_id", id).limit(50),
    a.status === "admitted" ? admissionState(user.id, id).catch(() => null) : null,
    gcalReady() ? calendarAccount(user.id).catch(() => null) : null,
    ["shortlisted", "preparing", "ready_for_review"].includes(a.status) ? closedNow(id).catch(() => null) : null,
    (signed ? loadSheet(user.id, id) : previewSheet(user.id, id)).catch(() => null),
    admin().from("portal_accounts").select("login_email, portal_host, status").eq("user_id", user.id).eq("application_id", id).limit(1).maybeSingle(),
  ]);
  const st = a.runner_state ?? {};
  const school = book.of(p.schools);
  const award = p.degree === "Scholarship";
  const name = award ? p.name : p.schools.name;
  const paused = a.runner_status === "idle" && !!st.paused;
  const pausedAll = !!cords.data?.length;
  const view = { status: a.status, runnerStatus: a.runner_status, reason: st.reason ?? null, note: a.runner_note, paused, pausedAll, school: school.short, fee: p.app_fee_usd, st };
  const essays = a.artifacts.filter((x) => !NOT_ESSAYS.includes(x.kind)).sort((x, y) => x.title.localeCompare(y.title)).map((e) => essayOf(e, busy));
  const approved = essays.filter((e) => e.state === "approved").length;
  const left = essays.length - approved;
  const questions = (asked.data ?? []).map((q) => toAsk({ id: q.id as string, question: q.question as string, options: (q.options as string[]) ?? [], field_type: q.field_type as string | null, school: school.short, application_id: id }));
  const days = daysLeft(a.target_deadline, today);
  const way = wayIn(a.programs.fee_waiver, { citizenship: me?.identity.citizenship });
  const before = ["preparing", "ready_for_review", "packet_approved"].includes(a.status);
  const due = award ? null : pickDeadline(p.deadlines, today, applicantOf(me), p.schools);
  const turn = turnOf({ status: a.status, runnerStatus: a.runner_status, reason: st.reason ?? null, note: a.runner_note, paused, essaysTotal: essays.length, essaysApproved: approved, essaysReady: essays.filter((e) => e.state === "ready").length, closed: before && (!!closed || (days !== null && days < 0)), asked: questions.length });
  const who = questions.length && turn.who === "agents" ? "you" : turn.who;
  const details = (prof.data?.portal_details ?? {}) as PortalDetails;
  const names = nameParts(me?.identity.full_name, me?.identity.citizenship);
  const groups = sheet ? answersOf(sheet) : [];
  const heard = decisionWindow({ status: ["submitted", "under_review", "interview", "waitlisted"].includes(a.status) ? a.status : "submitted", level: me ? levelOf(me) : "masters", submittedAt: a.submitted_at ?? (before ? today : null), deadline: a.target_deadline });
  const msgs = ((threads.data ?? []) as unknown as { id: string; messages: { id: string; direction: string; status: string; read_at: string | null; purpose: string | null; created_at: string }[] }[]).flatMap((t) => t.messages.filter((m) => m.status !== "cancelled").map((m) => ({ ...m, thread: t.id })));
  const letter = msgs.filter((m) => m.direction === "out" && m.status === "draft").sort((x, y) => (y.created_at ?? "").localeCompare(x.created_at ?? ""))[0];
  const brief = a.artifacts.find((x) => x.kind === "strategy");
  const planText = brief?.artifact_versions.find((v) => v.version === brief.current_version)?.content ?? null;
  const planning = busy.some((j) => j.agent === "strategist");
  const door = doorOf({ status: a.status, closed: before && (!!closed || (days !== null && days < 0)), award, school: school.short, st });
  const other = yourTurn(view) && !["credits", "unpaid"].includes(st.reason ?? "");

  return {
    id,
    today,
    school,
    programme: programmeName(p),
    degree: p.degree,
    award,
    url: p.url,
    status: a.status,
    who,
    // the big line, and what comes after it
    headline: headlineFor({ status: a.status, essays: essays.length, left, ready: essays.filter((e) => e.state === "ready").length, questions: questions.length, line: turn.text, school: school.short, planning, closed: !!closed }),
    line: lineFor(a.status, view, turn.text, essays.length, left, school.short, questions.length),
    action: actionFor({ id, url: a.portal_url ?? p.url, status: a.status, reason: st.reason ?? null, who, ready: essays.filter((e) => e.state === "ready").length, left, asked: questions.length, closed: !!closed }),
    deadline: { date: a.target_deadline, days: before ? days : null, state: a.target_deadline ? "set" : due?.state === "not_out" ? "not_out" : due?.state === "rolling" ? "rolling" : "unknown", like: due?.state === "not_out" ? due.like.date : null },
    closed: closed ? { line: closed.line, next: closed.later ? { date: closed.later.date, start: closed.later.start } : null } : null,
    decision: heard,
    sentAt: a.submitted_at,
    signedAt: a.attested_at,
    essays: essays.map((e) => ({ id: e.id, title: e.title, kind: e.kind, words: e.words, limit: e.limit, opening: e.opening, state: e.state, lines: e.lines.length, asks: (asked.data ?? []).filter((q) => q.sheet_key === essayKey(e.id)).length })),
    lock: essayLock(a.status),
    plan: planText ? { angle: a.angle, ready: true } : { angle: a.angle, ready: false },
    planning,
    answers: countAnswers(groups),
    documents: docs ? { done: docs.done, total: docs.total, missing: docs.missing.length, rows: docs.rows } : null,
    // way: how the school's own rules let them have it waived, if they do, and the words it comes from (lib/fee-waiver)
    fee: { usd: p.app_fee_usd, waiver: a.fee_waiver_status, waived: a.fee_waived_usd, way: way.way, said: waiverLine(way) },
    questions,
    // the school's own form: where it stands, and who has it
    form: ["packet_approved", "submitted"].includes(a.status)
      ? {
          state: a.runner_status ?? "idle",
          sentence: portalSentence(view),
          stages: portalLines(view),
          page: st.stepOf ?? null,
          ours: ourSide(view),
          yours: yourTurn(view),
          reason: st.reason ?? null,
          paused,
          pausedAll,
          where: a.runner_mode ?? "cloud",
          onDevice: onTheirDevice(a.runner_mode),
          url: a.portal_url ?? p.url,
          at: a.runner_updated_at,
          account: account.data ? { email: account.data.login_email as string, host: account.data.portal_host as string } : null,
          missing: signed ? (sheet?.missing ?? []) : [],
          mail: mailOk,
        }
      : null,
    // their account on the school's site, theirs to make while the essays are written (lib/open-door). what to make it with
    // comes from POST /api/applications/{id}/account, never from here
    door: before ? { ...(door ? { site: door.site, url: door.url, confirm: door.confirm && CONFIRM[door.confirm] } : { site: null, url: null, confirm: null }), made: madeIt(st) } : null,
    // needed before it can go: only shown once nothing else on the form is waiting for them
    credits: pay && pay.kind !== "request" && !other ? { kind: pay.kind, label: pay.label, note: pay.note } : null,
    sign: ["preparing", "ready_for_review"].includes(a.status) && left === 0 && (essays.length > 0 || a.status === "ready_for_review"),
    // the first page of every form: asked once, before the first signature
    basics: ["preparing", "ready_for_review"].includes(a.status) ? basicsFor(details, names, me?.identity.country_of_residence ?? null) : [],
    steps: planFor({ status: a.status, essaysTotal: essays.length, essaysApproved: approved, essaysWorking: essays.some((e) => e.state === "working") || busy.length > 0, attested: !!a.attested_at, runnerStatus: ourSide(view) ? "running" : a.runner_status, runnerNote: portalSentence(view), openQuestions: questions.filter((q) => !q.essay).length, essayQuestions: questions.filter((q) => q.essay).length, fee: p.app_fee_usd, waiver: a.fee_waiver_status, way: way.way, deadline: a.target_deadline }),
    told: told.map((t) => ({ id: t.id, text: t.text, at: t.at })),
    mail: msgs.length ? { thread: msgs[msgs.length - 1].thread, sent: msgs.filter((m) => m.direction === "out" && m.status === "sent").length, replies: msgs.filter((m) => m.direction === "in").length, unread: msgs.filter((m) => m.direction === "in" && !m.read_at).length, toRead: msgs.filter((m) => m.direction === "out" && ["draft", "pending_approval", "failed"].includes(m.status)).length } : null,
    // the newest letter about this application that waits for them: staying on a waitlist, asking what was missing
    letter: letter ? { id: letter.id, purpose: letter.purpose ?? "other" } : null,
    admission: admission ? { confirmed: admission.verified, checking: admission.busy, mail: admission.mail } : null,
    calendar: calendar !== null && days !== null && days >= 0 && before,
    shareable: !["researching", "dropped", "withdrawn"].includes(a.status),
    name,
  };
}

function basicsFor(d: PortalDetails, names: NameParts, lives: string | null) {
  // a wrong guess at a legal name is worse than an empty box, so one that can't be told apart is left for them to type
  const start: Record<string, string | null> = { legal_first_name: names.given, legal_last_name: names.family, country: lives };
  return basicsToAsk(d).map((key) => {
    const f = basicField(key);
    return { key, label: f?.label ?? key, kind: f?.kind ?? "text", options: f?.options ?? [], hint: f?.hint ?? null, needed: !!BASICS.find((b) => b.key === key)?.needed, start: start[key] ?? null };
  });
}

const num = (n: number) => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][n] ?? String(n);

export function headlineFor(x: { status: string; essays: number; left: number; ready: number; questions: number; line: string; school: string; planning: boolean; closed: boolean }): string {
  if (x.closed) return "This round has closed";
  switch (x.status) {
    case "preparing":
    case "ready_for_review":
      // ready with no essays: the school asks for none (lib/no-essays)
      if (!x.left && (x.essays || x.status === "ready_for_review")) return "Ready for your signature";
      if (x.questions && x.status === "preparing") return x.questions === 1 ? "One question before your essay" : `${sentence(num(x.questions))} questions before your essay`;
      if (x.ready) return x.left === 1 && x.essays > 1 ? "Read the last essay, then sign" : x.ready === 1 ? "Read the essay, then sign" : `Read ${num(x.ready)} essays, then sign`;
      return x.planning || !x.essays ? `Finding out what ${x.school} asks for` : "Your essays are being written";
    case "packet_approved":
      return x.questions ? `${x.school} asks ${x.questions === 1 ? "one more thing" : `${num(x.questions)} more things`}` : sentence(x.line);
    case "submitted":
    case "under_review":
      return `${x.school} has it`;
    case "interview":
      return `${x.school} wants to meet you`;
    case "waitlisted":
      return "You're on the waiting list";
    case "admitted":
      return `${x.school} said yes`;
    case "accepted":
      return `You're going to ${x.school}`;
    case "rejected":
      return `${x.school} said no`;
    default:
      return sentence(x.line);
  }
}

export function lineFor(status: string, view: Parameters<typeof portalSentence>[0], turn: string, essays: number, left: number, school: string, questions = 0): string {
  if (["packet_approved", "submitted", "under_review"].includes(status)) return portalSentence(view);
  if (status === "preparing" && questions) return "Then your agents write it, and you read it.";
  if (["preparing", "ready_for_review"].includes(status)) return !left && (essays || status === "ready_for_review") ? `Once you sign, your agents take it to ${school}.` : essays ? "Sign, and your agents send it." : "Essays, short answers and documents. We'll tell you when there's something to read.";
  return sentence(`${turn}.`);
}

// everything the school gets, to read before signing
export async function packetView(auth: Auth, id: string) {
  const one = await loadOne(auth, id);
  if (!one) return null;
  const { a, busy } = one;
  const signed = !!a.attested_at;
  const [book, sheet, docs, prof, me, refs, closed, none] = await Promise.all([
    schoolBook(auth.sb),
    (signed && a.status === "packet_approved" ? loadSheet(auth.user.id, id) : previewSheet(auth.user.id, id)).catch(() => null),
    checklistFor(auth.user.id, id).catch(() => null),
    auth.sb.from("profiles").select("portal_details").eq("id", auth.user.id).maybeSingle(),
    getProfile(auth.user.id).catch(() => null),
    auth.sb.from("recommenders").select("id, name, email").order("created_at").limit(10),
    // signing is refused once its round has closed (lib/approve-packet), so the phone says so before it asks for a fingerprint
    ["preparing", "ready_for_review"].includes(a.status) ? closedNow(id).catch(() => null) : null,
    ["preparing", "ready_for_review"].includes(a.status) ? noEssays(id).catch(() => null) : null,
  ]);
  const groups = sheet ? answersOf(sheet) : [];
  const essays = a.artifacts.filter((x) => !NOT_ESSAYS.includes(x.kind)).sort((x, y) => x.title.localeCompare(y.title)).map((e) => essayOf(e, busy));
  const names = nameParts(me?.identity.full_name, me?.identity.citizenship);
  const d = (prof.data?.portal_details ?? {}) as PortalDetails;
  const legal = [d.legal_first_name, d.legal_middle_name, d.legal_last_name].filter(Boolean).join(" ") || me?.identity.full_name || null;
  return {
    id,
    school: book.of(a.programs.schools),
    programme: programmeName(a.programs),
    status: a.status,
    signedAt: a.attested_at,
    counts: { essays: essays.length, answers: countAnswers(groups), documents: docs?.done ?? sheet?.files.filter((f) => !f.key.startsWith("essay:")).length ?? 0 },
    essays: essays.map((e) => ({ id: e.id, title: e.title, words: e.words, limit: e.limit, state: e.state, opening: e.opening, kind: e.kind })),
    look: lookAgain(groups),
    groups,
    documents: docs?.rows ?? [],
    referees: (refs.data ?? []).map((r) => ({ id: r.id as string, name: r.name as string })),
    missing: sheet?.missing ?? [],
    basics: basicsFor(d, names, me?.identity.country_of_residence ?? null),
    attestation: ATTESTATION,
    name: legal,
    // signing with an essay still unread isn't possible: say how many are left
    left: essays.filter((e) => e.state !== "approved").length,
    // no essays and nothing to wait for. "unsure": the school's pages didn't settle it, so they look at its application page
    // and say so (noEssay with approve_packet)
    noEssays: none,
    closed: closed ? { line: closed.line, next: closed.later ? { date: closed.later.date, start: closed.later.start } : null } : null,
    saves: signed ? `/api/applications/${id}/record` : null,
  };
}

const bare = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}$%]/gu, "");
// the longest run of words two texts share, as the essay writes it: four words or more, or two with a number in them
function shared(essay: string, claim: string): string | null {
  const words = [...essay.matchAll(/\S+/g)].map((m) => ({ at: m.index, end: m.index + m[0].length, w: bare(m[0]) }));
  const c = claim.split(/\s+/).map(bare).filter(Boolean);
  let best: [number, number] | null = null;
  for (let i = 0; i < words.length; i++)
    for (let j = 0; j < c.length; j++) {
      let n = 0;
      while (words[i + n]?.w && words[i + n].w === c[j + n]) n++;
      const run = words.slice(i, i + n);
      if ((n >= 4 || (n >= 2 && run.some((x) => /\d/.test(x.w)))) && n > (best ? best[1] : 0)) best = [i, n];
    }
  if (!best) return null;
  return essay.slice(words[best[0]].at, words[best[0] + best[1] - 1].end).replace(/[.,;:!?'")\]]+$/, "");
}
/** The words in an essay that a fact in their profile stands behind, and which fact. Only what's word for word in both. */
export function factsIn(essay: string, claims: { claim?: string; basis?: string }[]) {
  const out: { text: string; from: string }[] = [];
  for (const c of claims.slice(0, 30)) {
    const text = c.claim && c.basis ? shared(essay, c.claim) : null;
    if (text && !out.some((o) => o.text.includes(text) || text.includes(o.text))) out.push({ text, from: c.basis!.trim().slice(0, 160) });
  }
  return out;
}
/** What a suggestion is about, when it quotes the essay. */
export function quotedIn(essay: string, note: string): string | null {
  for (const m of note.matchAll(/["“'‘]([^"“”'‘’]{8,200})["”'’]/g)) {
    const q = m[1].replace(/[.,;:]+$/, "");
    if (essay.includes(q)) return q;
  }
  return null;
}

// what they asked for before a version was written, in their own words: the last request since the version before it
export function askedFor(wishes: { context: { notes?: string } | null; created_at: string }[], versions: { version: number; created_at: string }[], v: { version: number; created_at: string }): string | null {
  const before = versions.filter((o) => o.version < v.version).reduce((m, o) => (o.created_at > m ? o.created_at : m), "");
  const w = wishes.filter((x) => x.created_at > before && x.created_at <= v.created_at).at(-1);
  const said = w?.context?.notes?.replace(/^Only this part: \u201C[^\u201D]*\u201D\.\s*/, "").replace(/\s+/g, " ").trim();
  return said ? (said.length > 90 ? `${said.slice(0, 88).trimEnd()}…` : said) : null;
}

// one essay to read, with what the check found and the versions before it
export async function essayView({ sb, user }: Auth, artifactId: string) {
  if (!isId(artifactId)) return null;
  const { data } = await sb.from("artifacts").select("id, kind, title, prompt, word_limit, current_version, application_id, artifact_versions(id, version, content, author, critique, user_approved_at, created_at)").eq("id", artifactId).maybeSingle();
  if (!data) return null;
  const e = data as unknown as Art & { application_id: string };
  const [book, app, jobs, asks] = await Promise.all([
    schoolBook(sb),
    sb.from("applications").select("id, status, programs(name, degree, schools(id, name, city, country)), artifacts(id, kind, title, current_version, artifact_versions(version, user_approved_at))").eq("id", e.application_id).maybeSingle(),
    sb.from("jobs").select("payload").in("agent", ["writer", "redteam", "closer"]).in("status", ["queued", "running"]).eq("user_id", user.id).limit(200),
    sb.from("events").select("context, created_at").eq("application_id", e.application_id).eq("action", "artifact.revision_requested").order("created_at").limit(60),
  ]);
  if (!app.data) return null;
  const x = app.data as unknown as { id: string; status: string; programs: { name: string; degree: string | null; schools: RawSchool }; artifacts: (ArtRow & { id: string; title: string })[] };
  const o = essayOf(e, (jobs.data ?? []).filter((j) => !waitsForThem(j.payload)) as never);
  const wishes = ((asks.data ?? []) as { context: { title?: string; notes?: string } | null; created_at: string }[]).filter((w) => w.context?.title === e.title && w.context?.notes);
  const all = x.artifacts.filter((y) => !NOT_ESSAYS.includes(y.kind)).sort((p, q) => p.title.localeCompare(q.title));
  const done = (y: ArtRow) => !!y.artifact_versions.find((v) => v.version === y.current_version)?.user_approved_at;
  const at = all.findIndex((y) => y.id === e.id);
  const next = [...all.slice(at + 1), ...all.slice(0, Math.max(at, 0))].find((y) => !done(y));
  return {
    id: e.id,
    applicationId: x.id,
    school: book.of(x.programs.schools),
    programme: programmeName(x.programs),
    at: at + 1,
    of: all.length,
    title: e.title,
    prompt: e.prompt,
    text: o.text,
    words: o.words,
    limit: o.limit,
    state: o.state,
    version: o.version,
    lock: essayLock(x.status),
    // what the check found. claims: how many it couldn't find in their profile; facts: words in the essay it could
    check: o.critique
      ? {
          passed: o.critique.status === "ready",
          summary: o.critique.summary ?? null,
          claims: o.lines.length,
          strong: o.critique.strong ?? null, // true and as good as we can make it; false: true, and could be stronger
          cut: (o.critique.cut ?? []).map(String), // lines we took out, because they aren't in what they've told us
          facts: factsIn(o.text, o.critique.claims ?? []),
          suggestions: (o.critique.issues ?? []).filter((i) => i.fix || i.issue).slice(0, 4).map((i) => ({ text: (i.fix || i.issue)!, serious: ["critical", "major", "high"].includes(i.severity ?? ""), about: quotedIn(o.text, `${i.issue ?? ""} ${i.fix ?? ""}`) })),
        }
      : null,
    versions: [...e.artifact_versions].sort((p, q) => q.version - p.version).slice(0, 20).map((v) => ({ version: v.version, by: v.author === "user" ? "you" : "agents", at: v.created_at, words: words(v.content), text: v.content, approved: !!v.user_approved_at, asked: askedFor(wishes, e.artifact_versions, v) })),
    next: next ? { id: next.id, title: next.title } : null,
    last: all.every((y) => y.id === e.id || done(y)),
  };
}

// the plan behind the essays: the angle, and the brief they're written from
export async function planView(auth: Auth, id: string) {
  const one = await loadOne(auth, id);
  if (!one) return null;
  const { a, busy } = one;
  const book = await schoolBook(auth.sb);
  const text = (kind: string) => {
    const x = a.artifacts.find((y) => y.kind === kind);
    return x?.artifact_versions.find((v) => v.version === x.current_version)?.content ?? null;
  };
  return { id, school: book.of(a.programs.schools), programme: programmeName(a.programs), angle: a.angle, brief: text("strategy"), funding: text("funding_plan"), fee: text("fee_plan"), working: busy.some((j) => j.agent === "strategist"), lock: essayLock(a.status) };
}

const HAPPENED: Record<string, string> = {
  "packet.approved": "You signed it",
  "runner.moved_to_chrome": "Moved to your Chrome",
  "runner.moved_to_phone": "Moved to your phone",
  "runner.account_created": "Your account was made on their site",
  "runner.account_made": "You made your account on their site",
  "runner.submitted": "Sent, with your signature",
  "runner.answers_changed": "Their form changed some answers",
  "fee_waiver.granted": "The application fee was waived",
  "fee_waiver.denied": "They kept the application fee",
  "funding.offered": "Funding offered",
  "application.admitted": "They said yes",
  "application.rejected": "They said no",
  "runner.instruction": "You left a note for your agents",
};

// what a school received, page by page, and how it went
export async function recordView(auth: Auth, id: string) {
  const one = await loadOne(auth, id);
  if (!one || !one.a.attested_at) return null;
  const { a, busy } = one;
  const [book, sheet, events, files] = await Promise.all([
    schoolBook(auth.sb),
    loadSheet(auth.user.id, id).catch(() => null),
    admin().from("events").select("id, action, context, created_at").eq("user_id", auth.user.id).eq("application_id", id).in("action", Object.keys(HAPPENED)).order("created_at", { ascending: false }).limit(60),
    auth.sb.from("documents").select("id, kind, filename").eq("status", "extracted").limit(50),
  ]);
  const st = a.runner_state ?? {};
  const sheetFiles = (sheet?.files ?? []).filter((f) => !f.key.startsWith("essay:"));
  return {
    id,
    school: book.of(a.programs.schools),
    programme: programmeName(a.programs),
    status: a.status,
    sentAt: a.submitted_at,
    signedAt: a.attested_at,
    pages: st.formPages?.length ?? null,
    groups: sheet ? answersOf(sheet) : [],
    essays: a.artifacts.filter((x) => !NOT_ESSAYS.includes(x.kind)).sort((x, y) => x.title.localeCompare(y.title)).map((e) => essayOf(e, busy)).map((e) => ({ id: e.id, title: e.title, words: e.words, limit: e.limit })),
    files: sheetFiles.map((f) => ({ label: sentence(f.label), name: f.filename, id: ((files.data ?? []).find((d) => f.url.includes(d.id as string))?.id as string | undefined) ?? null })),
    fee: { usd: a.programs.app_fee_usd, waiver: a.fee_waiver_status, waived: a.fee_waived_usd },
    number: st.confirmed ?? null,
    history: (events.data ?? []).map((e) => {
      const c = (e.context ?? {}) as { text?: string; checks?: string[]; via?: string };
      return { id: String(e.id), at: e.created_at as string, text: HAPPENED[e.action as string], detail: e.action === "runner.instruction" ? (c.text ?? null) : e.action === "runner.answers_changed" ? (c.checks ?? []).join(". ") || null : null };
    }),
    pdf: `/api/applications/${id}/record`,
  };
}
