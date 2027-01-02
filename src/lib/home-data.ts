import "server-only";
import { describe } from "@/lib/activity";
import { aheadFor, aheadHome } from "@/lib/ahead";
import { placeOf } from "@/lib/ahead-data";
import { inOrder } from "@/lib/app/decide";
import { askMaker, homeData, soonestFirst, turnsNow, type Ask } from "@/lib/app/home";
import type { Auth } from "@/lib/app/http";
import type { Look } from "@/lib/app/looks";
import { brief, daysLeft, essayCount, todayIso, type Book } from "@/lib/app/shared";
import { pickProgrammes, type BestProgramme } from "@/lib/best-rules";
import { CHANCE_COLUMNS, chanceOf, factsOf, type ChanceFacts } from "@/lib/chance";
import { applicantOf, pickDeadline, standing, type Round } from "@/lib/deadline";
import { calendarAccount, gcalReady } from "@/lib/gcal";
import type { HomeApp, HomeAward, HomeInput, HomeMatch, HomeMove, HomeOffer, Note } from "@/lib/home-screen";
import { cleanName, cleanSchool } from "@/lib/match-rules";
import type { MoveData } from "@/lib/move-data";
import { trackTiles } from "@/lib/move-ui";
import type { MoveTask } from "@/lib/move-plan";
import { ourSide } from "@/lib/portal-progress";
import { tuitionFree, tuitionOf, type FeeRow } from "@/lib/tuition";
import { turnOf } from "@/lib/who-next";

// the website's home page, read once: everything the phone apps read (lib/app/home), plus what a wide screen has room for.
// lib/home-screen turns it into the page

type School = Parameters<Book["of"]>[0];
type Listed = { id: string; target_deadline: string | null; programs: Omit<ChanceFacts, "school"> & { degree: string | null; tuition_usd: number | null; duration_months: number | null; deadlines: Round[] | null; funding_signals: FeeRow["funding_signals"]; schools: School & { region?: string | null } } | null };
type Matched = { id: string; status: string | null; fit: string | null; funding_opportunities: { name: string; sponsor: string | null; amount_note: string | null; amount_usd: number | null; full_funding: boolean | null; deadline: string | null } | null };

const OPEN = ["shortlisted", "preparing", "ready_for_review", "packet_approved"];
const DAY = 86_400_000;

// "Full costs", "Up to $12,000", or the start of what the funder says
export function amountOf(o: { amount_note: string | null; amount_usd: number | null; full_funding: boolean | null; sponsor: string | null }): string | null {
  if (o.full_funding) return "Full funding";
  const said = brief(o.amount_note, 46);
  if (said) return said;
  return o.amount_usd ? `Up to $${Math.round(o.amount_usd).toLocaleString("en-US")}` : brief(o.sponsor, 46);
}

// what a card says it costs, when the school's words make clear what the figure covers (lib/tuition)
export function costOf(p: FeeRow): string | null {
  if (tuitionFree(p)) return "No tuition fees";
  const t = tuitionOf(p), usd = (n: number) => `$${(Math.round(n / 100) * 100).toLocaleString("en-US")}`;
  if (!t || t.per === "unknown") return null;
  return t.yearUsd ? `About ${usd(t.yearUsd)} a year` : `About ${usd(t.usd)} in all`;
}

// "3 hours ago": the server doesn't know the student's clock, and this is the same on every one
export const agoOf = (iso: string, now: Date) => {
  const m = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60_000)), h = Math.round(m / 60);
  return m < 2 ? "just now" : m < 60 ? `${m} minutes ago` : h === 1 ? "an hour ago" : `${h} hours ago`;
};

// the server runs in UTC and most students are an hour or a few ahead, so it stays broad
export const helloAt = (now: Date) => {
  const h = (now.getUTCHours() + 1) % 24;
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

// snooze: when they last said "not now" to an offer of credits. read: the weekly report they've already opened. notice: a
// line for the top of the page, after coming back from connecting a calendar
export async function loadHome(auth: Auth, o: { snooze: number | null; read?: string | null; notice?: Note | null } = { snooze: null }) {
  const { sb, user } = auth;
  const now = new Date(), today = todayIso();
  const since = new Date(now.getTime() - DAY).toISOString();
  const [d, turns, listedQ, awardsQ, didQ, comingQ, waitingQ] = await Promise.all([
    homeData(auth, o.snooze),
    turnsNow(auth),
    sb.from("applications").select(`id, target_deadline, programs(${CHANCE_COLUMNS}, schools(id, name, city, country, region))`, { count: "exact" }).eq("status", "shortlisted").order("created_at").limit(200),
    sb.from("user_funding").select("id, status, fit, funding_opportunities(name, sponsor, amount_note, amount_usd, full_funding, deadline)").limit(500),
    sb.from("events").select("id, actor, action, created_at, context, application_id").gte("created_at", since).neq("actor", "user").not("action", "like", "guard.%").order("created_at", { ascending: false }).limit(200),
    // from the schools' emails: what's coming up, and forms the agents are filling in or need help with
    sb.from("followups").select("id, title, school, kind, status, event_start, deadline, url, why, result_note, application_id").or(`event_start.gte.${now.toISOString()},status.in.(queued,working,needs_you)`).order("event_start", { ascending: true, nullsFirst: false }).limit(5),
    sb.from("jobs").select("last_error").eq("status", "queued").or('last_error.ilike."budget:%",last_error.ilike."hold:%"').limit(500),
  ]);
  const { book, move, profile, details } = d;
  const byId = new Map(d.now.apps.map((a) => [a.id, a]));

  // ---- what waits for them ----
  const askOf = askMaker(d.now.apps, book, today, true);
  const pending = d.today?.map.pendingAdmission ?? null;
  const items = turns.items.map(askOf).map((a): Ask => (a.kind === "offer" && pending && a.applicationId === pending.id ? { ...a, title: `Confirm your ${a.school!.short} offer`, body: "Add the letter, and your agents start on funding and your visa", action: "Add the letter", href: `/applications/${pending.id}#admission`, minutes: 2 } : a));
  // a paper a school needs before anything can be sent is theirs too, though no application has stopped for it yet
  const task = d.today?.task ?? null;
  if (task?.id.startsWith("doc:") && !items.some((a) => a.applicationId === task.id.slice(4) && (a.kind !== "referees" || task.href.endsWith("#references")))) items.push(askOf(task));
  const mine = soonestFirst(items);
  const asks = inOrder(mine[0] ?? null, mine.slice(1), d.decisions, today);

  // ---- their applications ----
  const asked = new Map(d.now.rows.map((r) => [r.id, r.questions ?? 0]));
  const apps = d.now.apps.map((a): HomeApp => {
    const e = essayCount(a.artifacts);
    const v = { status: a.status, runnerStatus: a.runner_status, reason: a.runner_state?.reason ?? null, note: a.runner_note };
    const days = daysLeft(a.target_deadline, today);
    return {
      id: a.id,
      school: book.of(a.programs.schools),
      programme: cleanName(a.programs.name) || null,
      status: a.status,
      turn: turnOf({ ...v, paused: !!a.runner_state?.paused, essaysTotal: e.total, essaysApproved: e.done, essaysReady: a.status === "preparing" ? e.ready : 0, closed: days !== null && days < 0, asked: asked.get(a.id) ?? 0 }).who,
      day: a.target_deadline,
      days,
      sent: a.submitted_at?.slice(0, 10) ?? null,
      essays: { total: e.total, done: e.done },
      form: a.runner_state?.stepOf ?? null,
      ours: ourSide(v),
      running: a.runner_status === "running",
    };
  });

  // ---- what they could start ----
  const who = applicantOf(profile);
  const listed = ((listedQ.data ?? []) as unknown as Listed[]).filter((r) => r.programs?.schools && r.programs.degree !== "Scholarship");
  const chances = new Map(listed.map((r) => [r.id, chanceOf(profile, factsOf(r.programs!), today)]));
  const matchOf = (r: Listed): HomeMatch => {
    const p = r.programs!, day = r.target_deadline;
    const due = day ? null : pickDeadline(p.deadlines, today, who, p.schools);
    const s = day ? standing(p.deadlines, day) : null;
    return { id: r.id, school: book.of(p.schools), programme: cleanName(p.name), chance: chances.get(r.id) ?? null, date: day, days: daysLeft(day, today), sure: !day || (!!s && s.sure && !s.form), note: due ? (due.state === "rolling" ? "No fixed date" : "Date not out yet") : null, cost: costOf(p) };
  };
  // the same order as the email and the WhatsApp message that say which to start with (lib/best-rules)
  const rows = listed.map((r): BestProgramme => {
    const p = r.programs!, s = r.target_deadline ? (standing(p.deadlines, r.target_deadline) ?? { sure: false, form: false }) : {};
    return { id: r.id, name: p.name, school: cleanSchool(p.schools.name), country: p.schools.country ?? null, deadline: r.target_deadline, ...s, band: chances.get(r.id)?.band ?? null, funding: null, free: tuitionFree(p) };
  });
  const listedBy = new Map(listed.map((r) => [r.id, r]));
  const matches = pickProgrammes(rows, today, 8).map((r) => matchOf(listedBy.get(r.id!)!));

  const FIT: Record<string, number> = { strong: 0, possible: 1, long_shot: 2 };
  const awards = ((awardsQ.data ?? []) as unknown as Matched[])
    .filter((x) => x.funding_opportunities && !["declined", "lost", "awarded", "applied"].includes(x.status ?? ""))
    .map((x): HomeAward & { rank: number } => ({ id: x.id, name: x.funding_opportunities!.name, amount: amountOf(x.funding_opportunities!), date: x.funding_opportunities!.deadline, days: daysLeft(x.funding_opportunities!.deadline, today), rank: FIT[x.fit ?? ""] ?? 3 }))
    .filter((x) => x.days === null || x.days >= 0)
    // one they can still make, and the better fit, first. a date that's three days off is no place to start
    .sort((a, b) => Number(a.days === null || a.days < 4) - Number(b.days === null || b.days < 4) || a.rank - b.rank || (a.days ?? 9999) - (b.days ?? 9999));

  // ---- new since yesterday ----
  const fresh = {
    programmes: d.view.fresh.programmes.map((p): HomeMatch => ({ id: p.id, school: p.school, programme: cleanName(p.programme), chance: p.chance, date: p.deadline, days: daysLeft(p.deadline, today), sure: true, note: null })),
    awards: d.view.fresh.awards.map((a): HomeAward => ({ id: a.id, name: a.name, amount: brief(a.amount, 46), date: a.deadline, days: daysLeft(a.deadline, today) })),
    more: d.view.fresh.upcoming,
  };

  const dated = d.now.apps.filter((a) => OPEN.includes(a.status) && (daysLeft(a.target_deadline, today) ?? -1) >= 0).length;
  const onCalendar = gcalReady() && dated ? !!(await calendarAccount(user.id).catch(() => null)) : true;

  const questions: Record<string, string[]> = {};
  for (const q of d.now.asks) if (q.application_id) (questions[q.application_id] ??= []).push(q.question);

  // the last few things the agents did, in words, with the time in the last day
  const doneToday = (didQ.data ?? []).flatMap((e) => {
    const text = describe(e as Parameters<typeof describe>[0]);
    return text ? [{ text: text.charAt(0).toUpperCase() + text.slice(1), at: e.created_at as string, app: e.application_id as string | null }] : [];
  });
  const did = doneToday
    .map((e) => {
      const school = e.app ? byId.get(e.app) : null;
      const short = school ? book.of(school.programs.schools).short : null;
      const when = [short && !e.text.includes(short) ? short : null, agoOf(e.at, now)].filter(Boolean).join(", ");
      return { text: e.text, when: when.charAt(0).toUpperCase() + when.slice(1), key: `${e.text}|${short ?? ""}` };
    })
    .filter((e, n, all) => all.findIndex((x) => x.key === e.key) === n)
    .slice(0, 3)
    .map(({ text, when }) => ({ text, when }));

  const t = d.today?.input ?? null;
  const offers = move?.plan && !move.plan.accepted ? offersOf(move, d.now.apps, book) : [];
  const thisWeek = d.weekly && Date.parse(d.weekly.created_at as string) > now.getTime() - 7 * DAY;

  const input: HomeInput = {
    today,
    hello: helloAt(now),
    name: d.view.name,
    stage: d.view.state === "setup" ? "setup" : move?.plan?.accepted ? "move" : offers.length ? "offers" : "apply",
    agents: { down: d.ai.down, paused: d.view.agents.paused, since: d.view.agents.pausedAt?.slice(0, 10) ?? null },
    asks,
    decisions: Object.fromEntries(d.decisions.map((x) => [`decide:${x.id}`, x])),
    questions,
    apps,
    matches,
    matchesTotal: listedQ.count ?? matches.length,
    awards,
    awardsTotal: awards.length,
    small: {
      cv: !t?.hasCv,
      transcript: !t?.hasTranscript,
      sharpen: t?.sharpenOpen ?? 0,
      basics: (t?.basicsMissing ?? 0) > 0,
      story: !!t?.story?.open && apps.some((a) => a.status === "preparing"),
      gmail: !!t && !t.gmail && apps.some((a) => ["preparing", "ready_for_review", "packet_approved"].includes(a.status)),
      chapter: t?.nextChapter?.open ? t.nextChapter : null,
    },
    calendar: onCalendar ? 0 : dated,
    credits: { balance: d.view.credits?.balance ?? null, free: !!d.bill && !d.bill.pro && !d.bill.expiring },
    finding: d.run ? { planning: d.run.planning, places: d.run.places, programmes: d.run.programmes, done: d.run.programmesDone } : null,
    fresh,
    offers,
    move: move?.plan?.accepted ? moveOf(move, details, today, book.of(schoolsOf(d.now.apps).get(move.destination?.id ?? "") ?? { id: move.destination?.id ?? "", name: move.destination?.school ?? "", country: move.destination?.country }).look) : null,
    road: d.today ? (d.today.map.current?.id ?? null) : "profile",
    working: d.view.agents.down || d.view.agents.paused ? [] : d.view.agents.lines.map((l) => ({ title: l.title, detail: [l.school && !l.title.includes(l.school.short) ? l.school.short : null, l.detail].filter(Boolean).join(", ") || null })),
    did,
    didToday: doneToday.length,
    report: thisWeek && d.view.report && d.view.report.id !== o.read ? { id: d.view.report.id, headline: d.view.report.headline } : null,
    coming: (comingQ.error ? [] : (comingQ.data ?? [])).map((f) => {
      // a form waiting for their yes is asked above; one on a site that isn't the school's is opened from the email
      const open = f.status === "needs_you" && f.url && !/^(waiting for your yes|opens on )/.test(f.result_note ?? "") ? (f.url as string) : null;
      const day = (f.event_start as string | null)?.slice(0, 10) ?? (f.deadline as string | null);
      return { id: f.id as string, title: f.title as string, detail: [f.school, brief(f.why as string | null, 60)].filter(Boolean).join(". ") || null, day, at: f.event_start as string | null, href: open ?? (f.application_id ? `/applications/${f.application_id}` : "/messages"), away: !!open, state: f.status === "needs_you" ? "you" : f.status === "done" ? "done" : "agents" };
    }),
    // the visa and the money for where they're going, until a school's yes gives the move plan its dates
    ahead: d.today?.map.destination || move?.plan?.accepted ? null : aheadHome(aheadFor({ apps: [...d.now.apps, ...listed.map((r) => ({ status: "shortlisted", programs: r.programs }))].flatMap((a) => placeOf(a) ?? []), profile, details, today }), today),
    notes: [...(o.notice ? [o.notice] : []), ...limitNotes((waitingQ.data ?? []).map((j) => String(j.last_error ?? "")), { free: !d.bill?.pro, pack: d.bill?.pricing.model === "pack", down: d.ai.down })],
  };
  return { input, staff: d.staff, stuck: byId.size ? d.view.counts.stopped : 0, nudge: d.nudge && !d.ai.down ? d.nudge : null, weekly: d.weekly, unread: d.view.unread };
}

// work that waits for credits, next month, tomorrow or a person (lib/credit-rules), in a line each. while everything
// rests on our side, none of these is what they're waiting for
export function limitNotes(errors: string[], who: { free: boolean; pack: boolean; down: boolean }): Note[] {
  const forCredit = (e: string) => /^budget: (the agents|starter|this month's free allowance)/.test(e);
  const research = (e: string) => e.startsWith("budget: this month's programme research");
  const ceiling = (e: string) => e.startsWith("budget: this application is waiting");
  const n = (f: (e: string) => boolean) => errors.filter(f).length;
  const things = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  const locked = n(forCredit), later = n(research), held = n(ceiling), parked = n((e) => e.startsWith("budget:") && !forCredit(e) && !research(e) && !ceiling(e)), busy = n((e) => e.startsWith("hold: busy"));
  const out: Note[] = [];
  if (locked) out.push({ text: "Your agents need credits to carry on.", link: { label: "Get credits, or invite a friend and you both get some", href: "/unlock" } });
  if (parked) out.push({ text: `You've reached this month's limit for some of your agents' work. ${things(parked, "task")} ${parked === 1 ? "carries" : "carry"} on from the 1st.`, ...(who.free ? { link: { label: who.pack ? "Get credits to carry on now" : "See Pro", href: "/credits" } } : {}) });
  if (held) out.push({ text: "One of your applications is waiting for a quick check by the Ivyward team. Nothing is lost, and it carries on after." });
  if (later) out.push({ text: `This month's programme research is done. ${things(later, "more programme")} ${later === 1 ? "is" : "are"} checked next month.` });
  if (busy && !who.down) out.push({ text: `Your agents are busy today. ${things(busy, "task")} ${busy === 1 ? "carries" : "carry"} on tomorrow.` });
  return out;
}

const schoolsOf = (apps: { id: string; programs: { schools: School } }[]) => new Map(apps.map((a) => [a.id, a.programs.schools]));
function offersOf(m: MoveData, apps: { id: string; programs: { schools: School } }[], book: Book): HomeOffer[] {
  const at = schoolsOf(apps);
  return m.offers.rows.filter((r) => r.verified && r.status === "admitted").map((r) => ({ id: r.id, school: book.of(at.get(r.id) ?? { id: r.id, name: r.school, country: r.country }), yearUsd: r.netYearUsd, aidUsd: r.aidUsd, replyBy: r.acceptBy, replyDays: r.replyDays }));
}

const goTo = (t: MoveTask) => ((t.cta === "Open the official page" || t.cta === "Read the rules") && t.official ? { href: t.official, away: true } : { href: t.href ?? "/move", away: false });
function moveOf(m: MoveData, details: Record<string, string | undefined>, today: string, look: Look): HomeMove | null {
  const p = m.plan, d = m.destination;
  if (!p || !d) return null;
  const city = m.settings?.city || d.city || d.school.split(",")[0];
  const fares = m.trips.flights.filter((f) => f.price != null && f.source !== "links").sort((a, b) => Number(a.price) - Number(b.price));
  const cheapest = fares[0] ? `${(fares[0].currency ?? "USD").toUpperCase() === "USD" ? "$" : `${fares[0].currency} `}${Math.round(Number(fares[0].price)).toLocaleString("en-US")}` : null;
  const home = m.settings?.home_airport ?? null, there = m.settings?.dest_airport ?? null;
  return {
    city,
    look,
    school: d.school,
    first: p.startDate,
    days: p.startDate ? daysLeft(p.startDate, today) : (p.countdown?.days ?? null),
    unknown: !!p.guessed,
    orientation: p.orientation,
    land: p.arriveBy,
    from: home ? { code: home, city: details.city || m.citizenship || "Home" } : null,
    to: there ? { code: there, city } : null,
    next: p.next.map((t) => ({ key: t.key, title: t.title, detail: brief(t.detail, 64), due: t.due, late: t.state === "late", ...goTo(t) })),
    steps: p.tasks.filter((t) => t.state !== "done").length,
    tracks: trackTiles({ plan: p, today, gapUsd: m.gapUsd, cheapest, homeAirport: home, city, events: m.city.events.length }).map((t) => ({ label: t.label, main: t.main, status: t.track === "funding" && t.status === "ok" && (m.gapUsd ?? 0) > 0 ? ("needs" as const) : t.status, href: `/move#${t.hash}` })), // money still to find isn't "on track"
    feed: m.feed.map((f) => ({ what: f.what, note: brief(f.note, 64), when: f.when, href: f.href })),
    doing: p.agentsOn.map((t) => t.title),
    offers: m.offers.rows.filter((r) => r.verified && r.status === "admitted").length,
  };
}
