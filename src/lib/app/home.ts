import "server-only";
import { cache } from "react";
import type { Auth } from "@/lib/app/http";
import { agentLines, type AgentLine, type Work } from "@/lib/app/agent-lines";
import { decisionOf, inOrder, type DecisionRow } from "@/lib/app/decide";
import { brief, daysLeft, essayCount, firstNameOf, initialsOf, schoolBook, todayIso, type ArtRow, type Book, type School } from "@/lib/app/shared";
import { loadAhead } from "@/lib/ahead-data";
import { aiStatus } from "@/lib/ai-health";
import { billingState } from "@/lib/billing";
import { CHANCE_COLUMNS, chanceOf, factsOf, type Chance, type ChanceFacts } from "@/lib/chance";
import type { Task } from "@/lib/today";
import { loadToday } from "@/lib/today-data";
import { firstThing, homeTurns, waitingList, type WaitApp, type WaitItem } from "@/lib/waiting";
import { openQuestions } from "@/lib/portal-questions";
import { ourSide } from "@/lib/portal-progress";
import { doorOf, type DoorState } from "@/lib/open-door";
import { refereesOn, refereesShort } from "@/lib/referees-data";
import { dashboardNudge } from "@/lib/nudge";
import { loadProfile } from "@/lib/profile";
import { describe, actorLabel } from "@/lib/activity";

// the word and the reason, without the parts a list has no room for
const wordOf = (c: Chance): Pick<Chance, "band" | "line"> => ({ band: c.band, line: c.line });

// Home, and what stands behind it. homeData reads it once; homeView words it for a phone, and the website's own page
// (lib/home-data, then lib/home-screen) words it for a browser

export type HomeState = "paused" | "setup" | "first_night" | "busy" | "quiet" | "offers" | "move";
export type Ask = {
  key: string;
  // decide | sign | approve | draft | ask | run | setup | cv | basics | transcript | doc | sharpen | story | gmail | chapter
  kind: string;
  title: string;
  body: string | null;
  action: string;
  href: string; // a path on the website: the app opens the screen that stands for it
  minutes: number;
  urgent: boolean;
  school: School | null;
  applicationId: string | null;
  deadline: string | null;
  days: number | null;
  alt: { label: string; href: string } | null;
};

export type HomeApp = {
  id: string;
  status: string;
  fit_score?: number | null;
  submitted_at?: string | null;
  target_deadline: string | null;
  attested_at: string | null;
  runner_status: string | null;
  runner_note: string | null;
  runner_state: { reason?: string | null; phoneRefused?: boolean; stepOf?: { at: number; of: number } | null; uploads?: string[]; paused?: boolean } & DoorState | null;
  programs: { name: string; degree: string | null; app_fee_usd: number | null; schools: { id: string; name: string; city: string | null; country: string | null } };
  artifacts: ArtRow[];
};
// a task's second line on a phone: one short line, under a title that already says what to do. the website has room for
// the whole reason (lib/today, lib/waiting)
const LINES: [RegExp, string][] = [
  [/^sign:/, "It's written and fact-checked"],
  [/^cv$/, "Every match is scored from it"],
  [/^sharpen$/, "They decide your matches and your funding"],
  [/^doc:/, "Your agents can't submit without it"],
  [/^basics$/, "Every form asks for them first"],
  [/^transcript$/, "Almost every school asks for it"],
  [/^story$/, "Your essays are written from it"],
  [/^gmail$/, "Your agents read the codes schools send"],
  [/^chapter:/, "Answered once, used on every form"],
];
export const taskLine = (key: string, why?: string | null): string | null => LINES.find(([re]) => re.test(key))?.[1] ?? brief(why);
const MINUTES: Record<string, number> = { sign: 10, approve: 10, draft: 5, ask: 1, run: 3, setup: 2 };
const OPEN = ["shortlisted", "preparing", "ready_for_review", "packet_approved"];
const SHOWN = 12;

// jobs running or due now: not work parked for a later day
export async function workingNow(sb: Auth["sb"]): Promise<{ rows: Work[]; count: number }> {
  const { data, count } = await sb
    .from("jobs")
    .select("agent, task, status, payload", { count: "exact" })
    .in("status", ["queued", "running"])
    .lte("run_at", new Date().toISOString())
    .order("created_at", { ascending: true })
    .limit(200);
  const rows = ((data ?? []) as { agent: string; task: string; status: string; payload: { applicationId?: string; artifactId?: string; versionId?: string; round?: number; userNotes?: string } | null }[]).map((j) => ({
    agent: j.agent,
    task: j.task,
    status: j.status,
    applicationId: j.payload?.applicationId ?? null,
    artifactId: j.payload?.artifactId ?? null,
    versionId: j.payload?.versionId ?? null,
    round: j.payload?.round ?? null,
    notes: !!j.payload?.userNotes?.trim(),
  }));
  // essay work names the essay, not the application: look the applications up
  const arts = [...new Set(rows.filter((r) => !r.applicationId && r.artifactId).map((r) => r.artifactId!))];
  const vers = [...new Set(rows.filter((r) => !r.applicationId && r.versionId).map((r) => r.versionId!))];
  if (arts.length || vers.length) {
    const [a, v] = await Promise.all([
      arts.length ? sb.from("artifacts").select("id, application_id").in("id", arts) : Promise.resolve({ data: [] }),
      vers.length ? sb.from("artifact_versions").select("id, artifacts(application_id)").in("id", vers) : Promise.resolve({ data: [] }),
    ]);
    const byArt = new Map(((a.data ?? []) as { id: string; application_id: string }[]).map((x) => [x.id, x.application_id]));
    const byVer = new Map(((v.data ?? []) as unknown as { id: string; artifacts: { application_id: string } | null }[]).map((x) => [x.id, x.artifacts?.application_id ?? null]));
    for (const r of rows) r.applicationId ??= (r.artifactId && byArt.get(r.artifactId)) || (r.versionId && byVer.get(r.versionId)) || null;
  }
  return { rows, count: count ?? rows.length };
}

export const workApps = (apps: Pick<HomeApp, "id" | "runner_state" | "runner_status" | "programs">[], book: Book) =>
  apps.map((a) => ({ id: a.id, school: book.of(a.programs.schools), at: a.runner_state?.stepOf?.at ?? null, of: a.runner_state?.stepOf?.of ?? null, uploads: a.runner_state?.uploads?.length ?? 0, live: a.runner_status === "running" }));

// what waits for them, read once for a page: Home lists it, and the menu's number counts it
export const waitingNow = cache(async ({ sb, user }: Auth) => {
  const [approvals, appsQ, draftsQ, setupQ, asks, mails] = await Promise.all([
    sb.from("approvals").select("id, title, kind, summary, payload, urgency, application_id").eq("status", "pending").order("urgency", { ascending: false }).limit(40),
    sb
      .from("applications")
      .select("id, status, fit_score, submitted_at, target_deadline, attested_at, runner_status, runner_note, runner_state, programs(name, degree, app_fee_usd, schools(id, name, city, country)), artifacts(kind, current_version, artifact_versions(version, critique, user_approved_at))")
      .not("status", "in", "(researching,dropped,withdrawn)")
      .order("target_deadline", { ascending: true, nullsFirst: false }),
    sb.from("events").select("id, application_id, context, created_at").eq("action", "artifact.ready_for_user").order("created_at", { ascending: false }).limit(4),
    sb.from("notifications").select("id, title, body, href, action_label, urgent, dedupe_key").eq("kind", "setup").is("resolved_at", null).order("urgent", { ascending: false }).limit(6),
    openQuestions(user.id).catch(() => []),
    // emails the agents wrote that wait for the student to read and send
    sb.from("messages").select("id", { count: "exact", head: true }).eq("direction", "out").in("status", ["draft", "pending_approval", "failed"]),
  ]);
  const apps = (appsQ.data ?? []) as unknown as HomeApp[];
  const asked = new Map<string, number>();
  for (const q of asks) if (q.application_id) asked.set(q.application_id, (asked.get(q.application_id) ?? 0) + 1);
  const setup = (setupQ.data ?? []).filter((x) => x.dedupe_key !== "calendar:connect");
  const rows: WaitApp[] = apps.map((a) => {
    const e = essayCount(a.artifacts);
    return { id: a.id, school: a.programs.schools.name, status: a.status, runnerStatus: a.runner_status, reason: a.runner_state?.reason ?? null, phoneRefused: !!a.runner_state?.phoneRefused, note: a.runner_note, essaysTotal: e.total, essaysApproved: e.done, attested: !!a.attested_at, fee: a.programs.app_fee_usd, questions: asked.get(a.id) ?? 0 };
  });
  return { approvals: (approvals.data ?? []) as DecisionRow[], apps, drafts: draftsQ.data ?? [], setup, asks, rows, mails: mails.error ? 0 : (mails.count ?? 0) };
});

// the website's list of what waits for them, and how many things that is: the number beside Home on every page
export async function turnsNow(auth: Auth) {
  const [now, ai, people, levelQ] = await Promise.all([waitingNow(auth), aiStatus().catch(() => ({ down: false, since: null })), refereesOn(auth.user.id).catch(() => null), auth.sb.from("profiles").select("level:profile->goals->>study_level").eq("id", auth.user.id).maybeSingle()]);
  const today = todayIso();
  const going = now.apps.filter((a) => ["preparing", "ready_for_review", "packet_approved"].includes(a.status) && (daysLeft(a.target_deadline, today) ?? 0) >= 0).map((a) => a.id);
  const short = people ? await refereesShort(auth.user.id, going, ((levelQ.data as { level?: string | null } | null)?.level ?? null) as "undergraduate" | "masters" | "phd" | null, people).catch(() => null) : null;
  const byId = new Map(now.apps.map((a) => [a.id, a]));
  const all = homeTurns(
    now.rows.map((r) => {
      const a = byId.get(r.id)!;
      const days = daysLeft(a.target_deadline, today);
      return { ...r, closed: days !== null && days < 0, paused: !!a.runner_state?.paused, door: a.status === "packet_approved" ? null : (doorOf({ status: a.status, award: a.programs.degree === "Scholarship", school: r.school, st: a.runner_state })?.site ?? null), essaysReady: a.status === "preparing" ? essayCount(a.artifacts).ready : 0, referees: short?.get(r.id) ?? null };
    }),
    now.setup,
    now.mails,
  );
  // a form the agents fill in on the student's own device can't be done while the agents rest
  const items = ai.down ? all.filter((w) => !/^\/(get-app|connect-chrome)|#form$/.test(w.href)) : all;
  return { ...now, items, count: items.length + now.approvals.length };
}

// one thing for them to do, in the words the apps and the website share. web: the website sends them to the app, or to
// Chrome, for a school whose site only lets their own device in. the app is that device
export function askMaker(apps: HomeApp[], book: Book, today = todayIso(), web = false) {
  const byId = new Map(apps.map((a) => [a.id, a]));
  return (w: WaitItem | Task): Ask => {
    const key = "key" in w ? w.key : w.id;
    const [kind, ref] = key.split(":");
    const a = byId.get(ref ?? "") ?? null;
    const task = "why" in w ? w : null;
    const item = "key" in w ? w : null;
    if (!web && a && !a.runner_state?.phoneRefused && (/^\/(connect-chrome|get-app)/.test(w.href) || a.runner_state?.reason === "phone"))
      return { key, kind, title: `Finish ${book.of(a.programs.schools).short}'s form with your agents`, body: "Their site only lets your own phone in", action: "Start", href: `/applications/${a.id}#form`, minutes: 5, urgent: true, school: book.of(a.programs.schools), applicationId: a.id, deadline: a.target_deadline ?? null, days: daysLeft(a.target_deadline, today), alt: null };
    return {
      key,
      kind,
      title: shorten(w.title, a, book),
      body: taskLine(key, task?.why ?? item?.body),
      action: task?.cta ?? item?.action ?? "Open",
      href: w.href,
      minutes: task?.minutes ?? item?.minutes ?? MINUTES[kind] ?? 2,
      urgent: !!item?.urgent,
      school: a ? book.of(a.programs.schools) : null,
      applicationId: a?.id ?? null,
      deadline: a?.target_deadline ?? null,
      days: daysLeft(a?.target_deadline, today),
      alt: task?.alt ?? null,
    };
  };
}

// snooze: when they last said "not now" to an offer of credits on the website (a cookie)
export async function homeData(auth: Auth, snooze: number | null = null) {
  const { sb, user } = auth;
  const uid = user.id;
  const now = new Date();
  const today = todayIso();
  const since = new Date(now.getTime() - 86_400_000).toISOString();
  const [prof, docs, waits, cords, unread, notes, weekly, work, book, todayData, ai, bill, freshApps, freshAwards, later, run] = await Promise.all([
    sb.from("profiles").select("profile, portal_details, full_name, is_admin").single(),
    sb.from("documents").select("id", { count: "exact", head: true }),
    waitingNow(auth),
    sb.from("ripcords").select("id, created_at").eq("active", true).eq("scope_kind", "all").order("created_at", { ascending: false }).limit(1),
    sb.from("messages").select("id", { count: "exact", head: true }).eq("direction", "in").is("read_at", null),
    sb.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null).is("resolved_at", null),
    sb.from("digests").select("id, content, created_at").eq("content->>kind", "weekly").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    workingNow(sb),
    schoolBook(sb),
    loadToday(uid).catch(() => null),
    aiStatus().catch(() => ({ down: false, since: null })),
    billingState(uid).catch(() => null),
    sb.from("applications").select(`id, fit_score, target_deadline, created_at, programs(${CHANCE_COLUMNS}, schools(id, name, city, country, region))`).gte("created_at", since).in("status", ["shortlisted", "researching"]).order("fit_score", { ascending: false, nullsFirst: false }).limit(20),
    sb.from("user_funding").select("id, created_at, funding_opportunities(name, amount_note, deadline)").gte("created_at", since).limit(20),
    sb.from("jobs").select("id", { count: "exact", head: true }).eq("agent", "recon").eq("task", "research_program").eq("status", "queued").gt("run_at", new Date(now.getTime() + 15 * 60_000).toISOString()),
    shortlistRun(sb, now),
  ]);
  const { apps, approvals, drafts, setup } = waits;
  const profile = loadProfile(prof.data?.profile);
  const name = firstNameOf(prof.data?.portal_details, profile.identity.full_name ?? prof.data?.full_name, profile.identity.citizenship);
  const paused = !!cords.data?.length;

  const waiting = waitingList(waits.rows, setup);
  for (const d of drafts) {
    const a = apps.find((x) => x.id === d.application_id);
    if (!a || !["preparing", "ready_for_review"].includes(a.status) || waiting.some((w) => w.key.endsWith(`:${a.id}`))) continue;
    waiting.push({ key: `draft:${a.id}`, school: a.programs.schools.name, title: `Read a new draft for ${a.programs.schools.name}: ${(d.context as { title?: string } | null)?.title ?? "essay"}`, href: `/applications/${a.id}#essays`, action: "Read it" });
  }

  const byId = new Map(apps.map((a) => [a.id, a]));
  const move = todayData?.move ?? null;
  const lead = move?.plan ? { task: null, rest: waiting } : firstThing(waiting, todayData?.task ?? null);
  const askOf = askMaker(apps, book, today);
  const first = lead.task ? askOf(lead.task) : lead.rest.length ? askOf(lead.rest[0]) : null;
  const rest = (lead.task ? lead.rest : lead.rest.slice(1)).filter((w) => w.key !== first?.key);
  const decisions = approvals.map((d) => {
    const a = byId.get(d.application_id ?? "");
    return decisionOf(d, a ? book.of(a.programs.schools) : null);
  });
  const asking = inOrder(first, rest.map(askOf), decisions, today);

  const places = [...new Set(run?.places ?? [])];
  const lines: AgentLine[] = agentLines(work.rows, workApps(apps, book), places);
  const stage = todayData?.map.current ?? null;
  const report = weekly.data ? (weekly.data.content as { headline?: string; week_of?: string }) : null;
  const nudge = await dashboardNudge(uid, snooze).catch(() => null);

  const started = apps.length > 0;
  const state: HomeState = paused
    ? "paused"
    : !profile.goals.study_level && !docs.count && !started
      ? "setup"
      : move?.plan?.accepted
        ? "move"
        : move?.plan
          ? "offers"
          : !started && (run || !freshApps.data?.length)
            ? "first_night"
            : asking.length
              ? "busy"
              : "quiet";

  const view = {
    today,
    name,
    initials: initialsOf(profile.identity.full_name ?? prof.data?.full_name, user.email),
    state,
    lead: (asking[0] ?? null) as Ask | null,
    next: asking.slice(1, 1 + SHOWN),
    more: Math.max(0, asking.length - 1 - SHOWN),
    decisions,
    agents: { count: lines.length, tasks: work.count, paused, pausedAt: (cords.data?.[0]?.created_at as string | undefined) ?? null, down: ai.down, lines: lines.slice(0, 4) },
    finding: run,
    fresh: {
      programmes: ((freshApps.data ?? []) as unknown as { id: string; fit_score: number | null; target_deadline: string | null; programs: (Omit<ChanceFacts, "school"> & { schools: Parameters<Book["of"]>[0] & { region?: string | null } }) | null }[])
        .filter((a) => a.programs && a.programs.degree !== "Scholarship")
        .map((a) => ({ id: a.id, school: book.of(a.programs!.schools), programme: a.programs!.name.split(" (")[0], fit: a.fit_score == null ? null : Number(a.fit_score), chance: wordOf(chanceOf(profile, factsOf(a.programs!), today)), deadline: a.target_deadline })),
      awards: ((freshAwards.data ?? []) as unknown as { id: string; funding_opportunities: { name: string; amount_note: string | null; deadline: string | null } | null }[]).filter((x) => x.funding_opportunities).map((x) => ({ id: x.id, name: x.funding_opportunities!.name, amount: x.funding_opportunities!.amount_note, deadline: x.funding_opportunities!.deadline })),
      upcoming: later.count ?? 0,
    },
    deadlines: apps
      .filter((a) => OPEN.includes(a.status) && (daysLeft(a.target_deadline, today) ?? -1) >= 0)
      .slice(0, 8)
      .map((a) => ({ applicationId: a.id, school: book.of(a.programs.schools), date: a.target_deadline!, days: daysLeft(a.target_deadline, today)!, status: a.status })),
    journey: todayData ? { stage: stage?.id ?? null, label: stage?.label ?? null, title: stage?.title ?? null, done: todayData.map.done, total: todayData.map.stages.length } : null,
    move: move?.plan && move.destination ? { accepted: move.plan.accepted, school: move.destination.school, city: move.settings?.city ?? move.destination.city, country: move.destination.country, days: move.plan.countdown?.days ?? null, label: move.plan.countdown?.label ?? null, line: move.plan.status.text } : null,
    report: report?.headline ? { id: weekly.data!.id as string, headline: report.headline, weekOf: report.week_of ?? null, at: weekly.data!.created_at as string } : null,
    credits: bill ? { balance: bill.creditsKnown ? bill.credits : null, held: bill.held, pro: bill.pro } : null,
    unread: { messages: unread.count ?? 0, updates: notes.count ?? 0 },
    // no prices here: in an iPhone app they're Apple's to show
    nudge: nudge ? { title: nudge.headline, body: nudge.body, href: nudge.href ?? "/credits" } : null,
    counts: { applications: apps.length, stopped: apps.filter((a) => ourSide({ status: a.status, runnerStatus: a.runner_status, reason: a.runner_state?.reason ?? null, note: a.runner_note })).length },
  };
  return { view, now: waits, profile, details: (prof.data?.portal_details ?? {}) as Record<string, string | undefined>, staff: !!prof.data?.is_admin, book, move, today: todayData, ai, bill, work, run, nudge, decisions, weekly: weekly.data ?? null };
}

export const homeView = async (auth: Auth) => (await homeData(auth)).view;

// the website lists what closes first at the top. something that has stopped the agents counts as a week nearer than it
// is, and something with no date as a month away
export const soonestFirst = (asks: Ask[]): Ask[] => {
  const at = (a: Ask) => (a.kind === "offer" ? -99 : a.kind === "late" || a.kind === "paused" ? 9999 : (a.days ?? 30) - (a.urgent ? 7 : 0));
  return asks.map((a, n) => ({ a, n })).sort((x, y) => at(x.a) - at(y.a) || x.n - y.n).map((x) => x.a);
};

// "Read and sign your Kingsbridge University application" reads better on a phone as "Read and sign Kingsbridge"
function shorten(title: string, a: HomeApp | null, book: Book): string {
  if (!a) return title;
  const full = a.programs.schools.name;
  const short = book.of(a.programs.schools).short;
  return title
    .split(title.includes(full) ? full : full.split(",")[0]).join(short)
    .replace(/^Read and sign your (.+) application$/, "Read and sign $1")
    .replace(/^Sign (.+?)'s application packet$/, "Sign $1")
    .replace(/^Read and approve (\d+) (pieces?) for (.+)$/, "Read $1 $2 for $3");
}

const REGION: Record<string, string> = { us: "the US", usa: "the US", united_states: "the US", canada: "Canada", uk: "the UK", united_kingdom: "the UK", europe: "Europe", australia_nz: "Australia and New Zealand", asia: "Asia", africa: "Africa", middle_east: "the Middle East", latin_america: "Latin America" };
export const regionName = (r: string) => REGION[r] ?? r.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

// a search in progress: the latest planning job and what it queued (the same reading as the website's Home)
export async function shortlistRun(sb: Auth["sb"], now = new Date()) {
  const { data } = await sb.from("jobs").select("task, status, created_at, run_at, result").eq("agent", "recon").neq("task", "scholarships").order("created_at", { ascending: false }).limit(80);
  const soon = new Date(now.getTime() + 15 * 60_000).toISOString();
  const list = ((data ?? []) as { task: string; status: string; created_at: string; run_at: string; result: { regions?: unknown[] } | null }[]).filter((j) => j.status !== "queued" || j.run_at <= soon);
  const plan = list.find((j) => j.task === "discover");
  if (!plan) return null;
  const mine = list.filter((j) => j.created_at >= plan.created_at);
  const open = (j: { status: string }) => j.status === "queued" || j.status === "running";
  if (!mine.some(open)) return null;
  const regions = mine.filter((j) => j.task === "discover_region");
  const programmes = mine.filter((j) => j.task === "research_program");
  return {
    planning: open(plan),
    places: (plan.result?.regions ?? []).filter((r): r is string => typeof r === "string").map(regionName),
    regions: plan.result?.regions?.length ?? (regions.length || 1),
    regionsLeft: regions.filter(open).length,
    programmes: programmes.length,
    programmesDone: programmes.filter((j) => !open(j)).length,
  };
}

// "Agents at work": what's running, and what was done in the last day
export async function agentsView({ sb }: Auth) {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const [work, book, appsQ, events, cords, ai, run, scheduled] = await Promise.all([
    workingNow(sb),
    schoolBook(sb),
    sb.from("applications").select("id, runner_status, runner_state, programs(name, degree, app_fee_usd, schools(id, name, city, country))").not("status", "in", "(dropped,withdrawn)").limit(300),
    sb.from("events").select("id, actor, action, created_at, context, application_id").gte("created_at", since).not("action", "like", "guard.%").order("created_at", { ascending: false }).limit(120),
    sb.from("ripcords").select("id, created_at").eq("active", true).eq("scope_kind", "all").order("created_at", { ascending: false }).limit(1),
    aiStatus().catch(() => ({ down: false, since: null })),
    shortlistRun(sb),
    sb.from("messages").select("id, subject, to_email, send_after, thread_id").eq("status", "scheduled").order("send_after").limit(20),
  ]);
  const apps = (appsQ.data ?? []) as unknown as HomeApp[];
  const byId = new Map(apps.map((a) => [a.id, a]));
  const lines = agentLines(work.rows, workApps(apps, book), run?.places ?? []);
  return {
    paused: !!cords.data?.length,
    pausedAt: (cords.data?.[0]?.created_at as string | undefined) ?? null,
    down: ai.down,
    tasks: work.count,
    now: lines,
    sending: (scheduled.data ?? []).map((m) => ({ id: m.id as string, subject: (m.subject as string | null) ?? "An email", to: m.to_email as string | null, at: m.send_after as string | null })),
    done: (events.data ?? []).flatMap((e) => {
      const text = describe(e as Parameters<typeof describe>[0]);
      if (!text) return [];
      const a = byId.get(e.application_id as string);
      return [{ id: String(e.id), at: e.created_at as string, by: actorLabel(e.actor as string), text: text.charAt(0).toUpperCase() + text.slice(1), school: a ? book.of(a.programs.schools) : null, href: a ? `/applications/${a.id}` : null }];
    }).slice(0, 60),
  };
}

// the road from the profile to the first day
export async function journeyView({ sb, user }: Auth) {
  const [data, book, appsQ, ahead] = await Promise.all([loadToday(user.id), schoolBook(sb), sb.from("applications").select("id, programs(schools(id, name, city, country))").limit(300), loadAhead(user.id).catch(() => [])]);
  const schools = new Map(((appsQ.data ?? []) as unknown as { id: string; programs: { schools: Parameters<Book["of"]>[0] } | null }[]).filter((a) => a.programs).map((a) => [a.id, book.of(a.programs!.schools)]));
  const m = data.map;
  return {
    done: m.done,
    current: m.current?.id ?? null,
    destination: m.destination ? { applicationId: m.destination.id, school: schools.get(m.destination.id) ?? null, acceptBy: m.destination.acceptBy } : null,
    task: data.task,
    stages: m.stages.map((s) => ({
      id: s.id,
      label: s.label,
      title: s.title,
      summary: s.summary,
      brief: s.brief,
      state: s.state,
      attention: s.attention,
      href: s.href ?? null,
      cta: s.cta ?? null,
      items: s.items.map((i) => ({ ...i, school: schools.get(i.id) ?? null })),
      steps: (s.steps ?? []).map((x) => ({ id: x.id, label: x.label, href: x.href ?? null, done: x.done, auto: !!x.auto })),
    })),
    ahead: m.destination ? [] : ahead, // the visa and the money for the countries they've picked, before there's an offer
  };
}
