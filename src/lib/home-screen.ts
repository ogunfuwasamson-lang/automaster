import type { AheadHome } from "@/lib/ahead";
import type { Decision } from "@/lib/app/decide";
import type { Ask } from "@/lib/app/home";
import type { Look } from "@/lib/app/looks";
import type { School } from "@/lib/app/shared";
import { BAND, type Chance } from "@/lib/chance-words";
import { CREDITS } from "@/lib/credit-prices";
import type { StageId } from "@/lib/journey-map";
import { movingTo, thingFor, type Backdrop, type Thing } from "@/lib/look-art";
import type { TileStatus } from "@/lib/move-ui";
import { NO_CV_PROMPT } from "@/lib/today";
import type { Turn } from "@/lib/who-next";

// the signed-in home page: what it opens with, and what comes under it, for every stage a student can be at (design
// approved by the founder, 31 dec 2026). one thing leads; what's theirs is on white, whoever else has it is on grey.
// lib/home-data reads the facts, components/home draws the answer. pure, so each stage is tested (tests/home-screen)

export type HomeApp = {
  id: string;
  school: School;
  programme: string | null;
  status: string;
  turn: Turn["who"];
  day: string | null; // when it closes
  days: number | null;
  sent: string | null; // the day it went in
  essays: { total: number; done: number };
  form: { at: number; of: number } | null;
  ours: boolean; // stopped on our side
  running: boolean;
};
export type HomeMatch = { id: string; school: School; programme: string; chance: Pick<Chance, "band" | "line"> | null; date: string | null; days: number | null; sure: boolean; note: string | null; cost?: string | null };
export type HomeAward = { id: string; name: string; amount: string | null; date: string | null; days: number | null; own?: string | null };
export type HomeOffer = { id: string; school: School; yearUsd: number | null; aidUsd: number; replyBy: string | null; replyDays: number | null };
export type HomeMove = {
  city: string;
  look?: Look; // their school's, for the picture the page opens with
  school: string;
  first: string | null; // the first day of class
  days: number | null; // to the first class, or to landing when that's all we know
  unknown?: boolean; // nobody knows the first day yet: the plan's dates are worked back from a usual one
  orientation: string | null;
  land: string | null;
  from: { code: string; city: string } | null;
  to: { code: string; city: string } | null;
  next: { key: string; title: string; detail: string | null; due: string | null; href: string; away: boolean; late: boolean }[];
  steps: number;
  tracks: { label: string; main: string; status: TileStatus; href: string }[];
  feed: { what: string; note: string | null; when: string; href: string }[];
  doing: string[];
  offers: number; // other offers still open
};
export type Note = { text: string; link?: { label: string; href: string }; tone?: "go" | "stop" };
export type Coming = { id: string; title: string; detail: string | null; day: string | null; at: string | null; href: string; away: boolean; state: "agents" | "you" | "done" };

export type HomeInput = {
  today: string;
  hello: string;
  name: string | null;
  stage: "setup" | "offers" | "move" | "apply"; // where the move plan stands (lib/app/home)
  agents: { down: boolean; paused: boolean; since: string | null };
  asks: Ask[]; // everything waiting for them, first things first
  decisions: Record<string, Decision>; // by the ask's key
  questions: Record<string, string[]>; // what a school's form asks, by application
  apps: HomeApp[];
  matches: HomeMatch[]; // not started, best first
  matchesTotal: number;
  awards: HomeAward[];
  awardsTotal: number;
  small: { cv: boolean; transcript: boolean; sharpen: number; basics: boolean; story: boolean; gmail: boolean; chapter: { id: string; title: string; open: number } | null }; // what's still missing
  calendar: number; // dates that could go on their calendar, 0 when it's connected or there are none
  credits: { balance: number | null; free: boolean };
  finding: { planning: boolean; places: string[]; programmes: number; done: number } | null;
  fresh: { programmes: HomeMatch[]; awards: HomeAward[]; more: number };
  offers: HomeOffer[];
  move: HomeMove | null;
  road: StageId | null; // the stop they're at; null when every one is done
  working: { title: string; detail: string | null }[]; // what the agents have in hand this minute
  did: { text: string; when: string }[]; // the last few things they did today, newest first
  didToday: number;
  report: { id: string; headline: string } | null;
  coming: Coming[];
  ahead?: AheadHome | null; // the visa and the money, before there's an offer (lib/ahead)
  notes: Note[];
};

// ---- what the page draws ----

export type Picture = { crest: Look } | { thing: Thing } | { day: string } | null;
export type Side = { top?: string; under?: string; hot?: boolean; pill?: { text: string; tone: "you" | "ok" | "done" } } | null;
export type Row = {
  key: string;
  title: string;
  detail: string | null;
  due?: { text: string; hot: boolean } | null; // when it closes, after the detail
  picture: Picture;
  side: Side;
  href: string | null;
  away?: boolean; // another site
  decision?: Decision; // answered right here
  opens?: "sharpen" | "report"; // opens on this page
};
export type Link = { label: string; href: string };
export type Step = { text: string; state: "done" | "now" | "next" };
// a school as a card in its own colours: an application and how far it has got, a programme to start, or an offer
export const CARD_STEPS = ["Essays", "Sign", "Form", "Sent", "Answer"] as const;
export type Card = {
  key: string;
  href: string;
  school: School;
  programme: string | null;
  badge: { text: string; you: boolean } | null;
  corner: { text: string; hot: boolean } | null;
  now: string; // the one thing to know about it
  note?: string | null;
  steps?: { at: number; part: number }; // which of CARD_STEPS it's at, and how much of that one is done (0 to 1)
};
export type Part = {
  id: string;
  title: string;
  slot: "side" | "wide" | "third"; // on a computer: beside the opening, right across, or one of up to three in a row
  night?: boolean; // the agents' house after dark
  count?: number;
  note?: string;
  rows?: Row[];
  shown?: number; // how many rows before "show more"
  poster?: boolean; // with only one row, draw it large
  brief?: boolean; // a phone shows the first two rows
  steps?: Step[];
  cards?: Card[];
  tiles?: Row[];
  more?: Link;
  foot?: Link & { note?: string };
};
export type Act =
  | { do: "go"; label: string; href: string }
  | { do: "start"; label: string; applicationId: string }
  | { do: "wake"; label: string }
  | { do: "answer"; decision: Decision };
export type Pass = { from: { code: string; city: string } | null; to: { code: string; city: string }; dates: [string, string][] };
export type Hero = { backdrop: Backdrop; hello: string; title: string; lines: string[]; act: Act | null; also: Link | null; big?: { n: number; label: string }; pass?: Pass };
export type Screen = { kind: Kind; hero: Hero; notes: Note[]; parts: Part[]; road: StageId | null; count: number; finding: boolean };
export type Kind = "start" | "finding" | "none" | "busy" | "quiet" | "resting" | "paused" | "offers" | "move";

// ---- words ----

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
export const Word = (n: number) => WORDS[n] ?? String(n);
const word = (n: number) => Word(n).toLowerCase();
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const shortDay = (iso: string) => `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]}`;
export const longDay = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTH[Number(iso.slice(5, 7)) - 1]}`;
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/[\s,;:(&-]+\S*$/, "")}…`);
// a line that must fit on one: cut at a comma where there is one, so it still reads as finished
const oneLine = (s: string | null, n = 46): string | null => {
  if (!s || s.length <= n) return s;
  const at = s.slice(0, n + 1).lastIndexOf(", ");
  return at > 14 ? s.slice(0, at) : clip(s, n);
};
const stop = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const nameOf = (s: School) => (s.name.length <= 30 ? s.name : s.short);
// "It closes in 26 days". nothing for a day that's gone: the page says what to do about those instead
export const closes = (days: number | null): string | null => (days === null || days < 0 ? null : days === 0 ? "It closes today" : days === 1 ? "It closes tomorrow" : `It closes in ${days} days`);
const daysLeft = (days: number | null): string | null => (days === null ? null : days < 0 ? "Passed" : days === 0 ? "Today" : days === 1 ? "1 day" : `${days} days`);
const SOON = 7;
const hot = (days: number | null) => days !== null && days >= 0 && days <= SOON;
const about = (m: number) => (m <= 0 ? null : m === 1 ? "About a minute" : `About ${m} minutes`);
const lower = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);

const dateSide = (date: string | null, days: number | null, sure = true): Side => (date && days !== null && days >= 0 ? { top: shortDay(date), under: sure ? daysLeft(days)! : "check it", hot: sure && hot(days) } : null);
const corner = (days: number | null): Card["corner"] => (days === null || days < 0 ? null : { text: daysLeft(days)!, hot: hot(days) });

// ---- rows ----

const fitRow = (m: HomeMatch): Row => ({
  key: `match:${m.id}`,
  title: nameOf(m.school),
  detail: m.chance?.band ? `${BAND[m.chance.band].word}: ${clip(m.programme, 44)}` : clip(m.programme, 54),
  picture: { crest: m.school.look },
  side: m.date && m.days !== null && m.days >= 0 ? { top: shortDay(m.date), hot: hot(m.days) } : null,
  href: `/shortlist/${m.id}`,
});
const awardRow = (a: HomeAward): Row => ({
  key: `award:${a.id}`,
  title: clip(a.name, 72),
  detail: a.amount,
  picture: { thing: "medal" },
  side: dateSide(a.date, a.days),
  href: `/shortlist/awards/${a.id}`,
});
// "Read 2 pieces for Halden" is how the list counts them; on the page they're essays
const titleOf = (a: Ask) => a.title.replace(/^Read (\d+) pieces? for /, (_, n: string) => `Read ${n === "1" ? "an essay" : `${word(Number(n))} essays`} for `);

// two programmes at one school: "Read three essays for Georgetown" twice doesn't say which is which, so the programme does
function whichOf(a: Ask, i: HomeInput): string | null {
  const mine = i.apps.find((x) => x.id === a.applicationId);
  const twin = mine?.programme && i.apps.some((x) => x.id !== mine.id && x.school.short === mine.school.short && !DONE.includes(x.status));
  return twin ? clip(mine.programme!, 54) : null;
}

// one line under the title: how long it takes, and when it closes. why it's asked is on the page it opens
function askRow(a: Ask, i: HomeInput): Row {
  const d = i.decisions[a.key];
  const plain = a.kind === "late" || a.kind === "paused";
  const q = questionOf(a, i);
  const open = !plain && a.days !== null && a.days >= 0;
  const first = d ? a.body : (q ?? whichOf(a, i) ?? (plain ? a.body : open ? about(a.minutes) : (about(a.minutes) ?? a.body)));
  const closing = open ? closes(a.days)!.replace(/^It /, "") : null;
  return {
    key: a.key,
    title: titleOf(a),
    detail: first ?? (closing ? null : a.body),
    due: closing ? { text: first ? closing : capital(closing), hot: hot(a.days) } : null,
    picture: a.school ? { crest: a.school.look } : { thing: thingFor(a.kind) },
    side: null,
    href: a.href,
    ...(d ? { decision: d } : {}),
  };
}
const capital = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
// the question itself, when a school's form asks just one and it's short enough to read at a glance
const questionOf = (a: Ask, i: HomeInput): string | null => {
  const qs = a.applicationId && /^(ask|run)$/.test(a.kind) ? (i.questions[a.applicationId] ?? []) : [];
  const q = qs.length === 1 ? qs[0].replace(/\s+/g, " ").replace(/\s*[*:]+$/, "").trim() : "";
  return q && q.length <= 90 ? q : null;
};

// on a school's own card its name is already there: "Add the details Halden's form asks for" is "Add the details its form
// asks for", and "Read an essay for Halden" is "Read an essay"
export function onCard(title: string, name: string): string {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return capital(
    title
      .replace(new RegExp(` for ${n}$`), "")
      .replace(new RegExp(`\\byour ${n} `), "your ")
      .replace(new RegExp(`${n} emailed`), "they emailed")
      .replace(new RegExp(`${n}'s `, "g"), "its ")
      .replace(new RegExp(`^${n} `), "it ")
      .replace(new RegExp(` ${n}$`), " it"),
  );
}

// where an application stands, when it's the agents' turn or the school's
function nowOf(a: HomeApp, resting: boolean): string {
  if (a.turn === "school") return a.status === "waitlisted" ? "You're on its waiting list" : a.status === "under_review" ? "Reading your application" : a.sent ? `Deciding since ${longDay(a.sent)}` : "Deciding now";
  if (a.status === "packet_approved") {
    if (a.ours && !resting) return "A problem on our side. We're on it";
    if (a.form && a.form.of > 1 && a.form.at <= a.form.of) return resting ? `The form, from page ${a.form.at}` : `On page ${a.form.at} of ${a.form.of} of the form`;
    return resting ? "The form, signed and next" : a.running ? "Filling in the form" : "Signed. The form is next";
  }
  if (!a.essays.total) return resting ? "Its plan" : "Finding out what it asks for";
  if (a.essays.done) return `${a.essays.done} of ${a.essays.total} essays approved`;
  return resting ? `${Word(a.essays.total)} ${a.essays.total === 1 ? "essay" : "essays"}, part written` : "Writing your essays";
}
// how far along the five steps it is: its essays, their signature, the form, sent, the answer
export function stepsOf(a: Pick<HomeApp, "status" | "essays" | "form">): NonNullable<Card["steps"]> {
  const share = (n: number, of: number) => (of > 0 ? Math.min(1, Math.max(0, n / of)) : 0);
  if (a.status === "preparing") return { at: 0, part: share(a.essays.done, a.essays.total) };
  if (a.status === "ready_for_review") return a.essays.total && a.essays.done < a.essays.total ? { at: 0, part: share(a.essays.done, a.essays.total) } : { at: 1, part: 0 };
  if (a.status === "packet_approved") return { at: 2, part: a.form && a.form.of > 1 ? share(a.form.at, a.form.of) : 0 };
  return { at: 4, part: 0 };
}
function appCard(a: HomeApp, i: HomeInput, ask: Ask | undefined, waits: boolean): Card {
  const you = !!ask && !waits;
  return {
    key: `app:${a.id}`,
    href: `/applications/${a.id}`,
    school: a.school,
    programme: a.programme,
    badge: you ? { text: "Your turn", you: true } : { text: a.turn === "school" ? "With the school" : waits ? "Waiting" : "With your agents", you: false },
    corner: a.turn === "school" ? null : corner(a.days),
    now: you ? onCard(titleOf(ask), a.school.short) : nowOf(a, waits),
    steps: stepsOf(a),
  };
}
// spare: it fills a short row of applications, so it says it's the next one to start
function matchCard(m: HomeMatch, spare = false): Card {
  const open = m.date && m.days !== null && m.days >= 0;
  const when = open ? (m.sure ? `Closes on ${longDay(m.date!)}` : `${longDay(m.date!)}, check the date`) : m.note === "No fixed date" ? "Open until places run out" : "Its date isn't out yet";
  return {
    key: `match:${m.id}`,
    href: `/shortlist/${m.id}`,
    school: m.school,
    programme: [clip(m.programme, 54), m.school.country].filter(Boolean).join(", "),
    badge: spare ? { text: "Not started", you: false } : m.chance?.band ? { text: BAND[m.chance.band].word, you: false } : null,
    corner: open && m.sure ? corner(m.days) : null,
    now: spare ? "You could start this next" : when,
    note: spare ? when : (m.cost ?? null),
  };
}

const SIDE = 4; // a longer list beside the opening folds

// what sharpens their matches or saves the agents a stop, a few minutes each. one the list above already asks for isn't
// asked twice
function littleRows(i: HomeInput, asks: Ask[], withCv = true): (Row & { minutes: number })[] {
  const s = i.small;
  const asked = (re: RegExp) => asks.some((a) => re.test(`${a.title} ${a.href}`));
  const row = (key: string, title: string, detail: string, minutes: number, href: string, more: Partial<Row> = {}) => ({ key, title, detail, minutes, picture: { thing: thingFor(key) } as Picture, side: null, href, ...more });
  return [
    s.cv && withCv && !asked(/\bCV\b/) ? row("cv", "Add your CV", "Your agents write from it", 1, "/documents") : null,
    s.transcript && !asked(/transcript/i) ? row("transcript", "Add your transcript", "A photo works", 2, "/documents") : null,
    s.sharpen ? row("sharpen", s.sharpen === 1 ? "Answer one question" : `Answer ${word(s.sharpen)} questions`, "Budget, tests and funding", 1, "/dashboard#sharpen", { opens: "sharpen" }) : null,
    s.basics && !asked(/form details|basics|phone|date of birth/i) ? row("basics", "Add the basics", "Every form asks for your phone and date of birth", 1, "/profile/chapters/basics") : null,
    s.gmail && !asked(/gmail/i) ? row("gmail", "Connect Gmail", "Your agents read the codes schools send", 1, "/settings") : null,
    s.story ? row("story", "Tell one story for your essays", "A moment you're proud of, in your own words", 5, `/dashboard?chat=open&say=${encodeURIComponent("Let's do my profile chapter: Your story")}`) : null,
    s.chapter && !asked(/quick question/i) ? row("chapter", `Answer ${word(Math.min(5, s.chapter.open))} quick ${s.chapter.open === 1 ? "question" : "questions"}`, clip(s.chapter.title, 40), Math.max(1, Math.round(Math.min(5, s.chapter.open) * 0.4)), `/profile/chapters/${s.chapter.id}`) : null,
  ].filter((x): x is Row & { minutes: number } => !!x);
}
const little = (i: HomeInput, asks: Ask[], slot: Part["slot"], most = slot === "side" ? SIDE : 3, withCv = true): Part[] => {
  const rows = littleRows(i, asks, withCv).slice(0, most);
  const total = rows.reduce((n, r) => n + r.minutes, 0);
  return rows.length ? [{ id: "little", title: `${Word(total)} ${total === 1 ? "minute" : "minutes"}, better matches`, slot, rows }] : [];
};

// ---- parts ----

function turnPart(title: string, asks: Ask[], i: HomeInput, slot: Part["slot"] = "side"): Part[] {
  const rows = asks.map((a) => askRow(a, i));
  return rows.length ? [{ id: "needs-you", title, slot, count: rows.length, rows, shown: SIDE }] : [];
}
const byDay = (a: HomeApp, b: HomeApp) => (a.days ?? 9999) - (b.days ?? 9999);
const DONE = ["rejected", "declined"];
const CARDS = 4; // what a computer shows across
// every application under way, as a card: what's theirs first, then what closes soonest, then what's with the schools. a
// short row is filled with programmes they could start next
function appsPart(i: HomeInput, resting = false): Part[] {
  const ask = new Map<string, Ask>();
  for (const a of i.asks) if (a.applicationId && !ask.has(a.applicationId)) ask.set(a.applicationId, a);
  const live = i.apps.filter((a) => a.status !== "shortlisted" && !DONE.includes(a.status) && !(a.days !== null && a.days < 0 && a.turn !== "school"));
  if (!live.length) return [];
  // while the agents rest, a form they'd fill in on the student's own device waits for them as well
  const rank = (a: HomeApp) => (ask.has(a.id) ? 0 : a.turn === "school" ? 2 : 1);
  const cards = [...live].sort((a, b) => rank(a) - rank(b) || byDay(a, b)).map((a) => appCard(a, i, ask.get(a.id), resting && !ask.has(a.id) && a.turn !== "school"));
  const next = cards.length < CARDS ? i.matches.slice(0, CARDS - cards.length).map((m) => matchCard(m, true)) : [];
  return [{ id: "apps", title: "Your applications", slot: "wide", count: live.length, cards: [...cards, ...next].slice(0, 12), more: { label: "See all", href: "/applications" } }];
}
// the ones shown as cards to start next aren't shown again as news
const nextUp = (i: HomeInput): Set<string> => {
  const live = appsPart(i)[0]?.count ?? CARDS;
  return new Set(live < CARDS ? i.matches.slice(0, CARDS - live).map((m) => m.id) : []);
};
function agentsPart(i: HomeInput, title?: string): Part[] {
  const n = i.working.length;
  const rows = (n ? i.working.slice(0, 3).map((w) => ({ title: w.title, detail: oneLine(w.detail) })) : i.did.slice(0, 3).map((d) => ({ title: d.text, detail: d.when }))).map((r, k): Row => ({ key: `agents:${k}`, ...r, picture: null, side: null, href: null }));
  if (!rows.length && !i.didToday) return [];
  return [{ id: "agents", title: title ?? (n ? `${n === 1 ? "One agent" : `${Word(n)} agents`} at work` : "What your agents did today"), slot: "third", night: true, rows, foot: { label: "Everything they did today", href: "/agents", ...(i.didToday ? { note: `${i.didToday}` } : {}) } }];
}
const reportRow = (r: NonNullable<HomeInput["report"]>): Row => ({ key: `report:${r.id}`, title: "Read your week", detail: clip(r.headline, 70), picture: { thing: "calendar" }, side: null, href: `/dashboard?report=${r.id}`, opens: "report" });
// what came in since yesterday; on a day with nothing new, the ones they haven't started, so there's always a next one
function newPart(i: HomeInput, week = true): Part[] {
  const shown = nextUp(i);
  const report = week && i.report ? [reportRow(i.report)] : [];
  const programmes = i.fresh.programmes.filter((m) => !shown.has(m.id));
  const fresh = [...programmes.slice(0, 2).map(fitRow), ...i.fresh.awards.slice(0, programmes.length ? 1 : 2).map(awardRow)];
  if (fresh.length) return [{ id: "new", title: "New for you today", slot: "third", brief: true, rows: [...fresh, ...report].slice(0, 3), more: { label: "See all", href: programmes.length ? "/shortlist" : "/shortlist?view=scholarships" } }];
  const more = [...i.matches.filter((m) => !shown.has(m.id)).slice(0, 2).map(fitRow), ...i.awards.slice(0, 1).map(awardRow)];
  if (more.length) return [{ id: "new", title: "Worth a look", slot: "third", brief: true, rows: [...more, ...report].slice(0, 3), more: { label: "See all", href: "/shortlist" } }];
  return report.length ? [{ id: "new", title: "New for you today", slot: "third", rows: report }] : [];
}
// one list of days: what closes, and what the schools' emails say is coming up
function datesPart(i: HomeInput): Part[] {
  const open = i.coming.filter((c) => !c.day && c.state === "you").map((c): Row => ({ key: `coming:${c.id}`, title: c.title, detail: c.detail, picture: { thing: "envelope" }, side: null, href: c.href, away: c.away }));
  const events = i.coming.filter((c) => c.day && c.day >= i.today).map((c) => ({ day: c.day!, row: { key: `coming:${c.id}`, title: c.title, detail: c.detail, picture: { day: c.day! }, side: null, href: c.href, away: c.away } as Row }));
  const closing = i.apps
    .filter((a) => a.day && a.days !== null && a.days >= 0 && a.turn !== "school" && a.status !== "accepted")
    .map((a) => ({ day: a.day!, row: { key: `closes:${a.id}`, title: `${a.school.short} closes`, detail: a.programme, picture: { day: a.day! }, side: null, href: `/applications/${a.id}` } as Row }));
  // worked back from a guess at the first day, so it says "by late April" and never a day of its own
  const visa = (i.ahead?.soon ?? []).map((s) => ({ day: s.day, row: { key: `ahead:${s.key}`, title: s.title, detail: s.when, picture: { thing: s.key === "visa.funds" ? "coins" : s.key === "travel.flight" ? "plane" : "passport" }, side: null, href: "/journey#ahead" } as Row }));
  const rows = [...open, ...[...events, ...closing, ...visa].sort((a, b) => a.day.localeCompare(b.day)).map((x) => x.row)].slice(0, 3);
  return rows.length ? [{ id: "dates", title: "Next dates", slot: "third", brief: true, rows }] : [];
}
function awardsPart(i: HomeInput): Part[] {
  const rows = i.awards.slice(0, 3).map(awardRow);
  return rows.length ? [{ id: "awards", title: rows.length > 1 ? "Scholarships for you" : "A scholarship for you", slot: "third", poster: true, rows, ...(i.awardsTotal > rows.length ? { more: { label: `All ${i.awardsTotal}`, href: "/shortlist?view=scholarships" } } : {}) }] : [];
}
// before the first one is started: what starting it sets off
const howPart = (i: HomeInput): Part[] =>
  i.agents.down
    ? []
    : [
        {
          id: "how",
          title: "When you start one",
          slot: "third",
          night: true,
          rows: [["They read the school's page", "Dates, tests, fees and papers"], ["They draft your essays", "From your CV and your answers"], ["They fill in the form", "Nothing is sent until you sign"]].map(([title, detail], k): Row => ({ key: `how:${k}`, title, detail, picture: null, side: null, href: null })),
          foot: { label: "Meet your agents", href: "/agents" },
        },
      ];
// a day with nothing waiting: what's worth ten minutes
function idlePart(i: HomeInput, asks: Ask[]): Part[] {
  const rows: Row[] = [
    ...littleRows(i, asks).slice(0, 2),
    ...(i.ahead ? [{ key: "ahead", title: i.ahead.title, detail: i.ahead.line, picture: { thing: "passport" } as Picture, side: null, href: "/journey#ahead" }] : []),
    ...(i.calendar ? [{ key: "calendar", title: "Put your dates on your calendar", detail: `${i.calendar === 1 ? "One closing date" : `${i.calendar} closing dates`}, with reminders`, picture: { thing: "calendar" } as Picture, side: null, href: "/api/calendar/connect?then=/dashboard" }] : []),
    { key: "practice", title: "Practise an interview", detail: "Seven questions, one at a time", picture: { thing: "mic" }, side: null, href: "/practice" },
    ...(i.report ? [reportRow(i.report)] : []),
  ];
  return [{ id: "idle", title: "If you have ten minutes", slot: "side", rows: rows.slice(0, SIDE) }];
}

// ---- the page for each stage ----

function heroOf(a: Ask, i: HomeInput, look: Look): Hero {
  const d = i.decisions[a.key];
  const q = questionOf(a, i);
  const which = d ? null : whichOf(a, i);
  const first = q ? `“${q}”` : which ? stop(which) : a.body ? stop(a.body) : null;
  const then = [a.kind === "late" || a.kind === "paused" ? null : about(a.minutes), closes(a.days)].filter(Boolean).map((x) => stop(x!)).join(" ");
  return {
    backdrop: { look: a.school?.look ?? look },
    hello: helloOf(i),
    title: titleOf(a),
    lines: [first, d ? null : then || null].filter((x): x is string => !!x),
    act: d ? { do: "answer", decision: d } : { do: "go", label: a.action, href: a.href },
    also: a.alt,
  };
}
const helloOf = (i: HomeInput) => (i.name ? `${i.hello}, ${i.name}` : i.hello);
// good news from a school comes before everything, whatever stage they're at
const isNews = (a: Ask | undefined, i: HomeInput) => {
  const d = a && i.decisions[a.key];
  return !!d && !d.doubt && (d.kind === "confirm_acceptance" || d.outcome === "admitted" || d.outcome === "interview");
};

export function homeScreen(i: HomeInput): Screen {
  const base = { notes: i.notes, road: i.road, count: i.asks.length, finding: !!i.finding };
  const live = i.apps.filter((a) => a.status !== "shortlisted" && !DONE.includes(a.status));
  const look: Look = [...live].sort(byDay)[0]?.school.look ?? i.matches[0]?.school.look ?? "clocktower";

  if (i.agents.paused) {
    const since = i.agents.since ? `You paused your agents on ${longDay(i.agents.since)}.` : "You paused your agents.";
    return {
      ...base,
      kind: "paused",
      hero: { backdrop: { scene: "asleep" }, hello: helloOf(i), title: "Everything's paused", lines: [since, i.agents.down ? "When you wake them, they start as soon as a problem on our side is over." : "Nothing is filled in or sent until you wake them."], act: { do: "wake", label: "Wake them up" }, also: null },
      parts: [...(i.asks.length ? turnPart("You can still do these", i.asks, i) : idlePart(i, i.asks)), ...appsPart(i, true), ...datesPart(i), ...newPart(i, i.asks.length > 0)],
    };
  }

  if (i.stage === "move" && i.move) return { ...base, ...moveScreen(i, i.move) };
  if (i.stage === "offers" && i.offers.length) return { ...base, ...offersScreen(i) };
  if (!live.length) return { ...base, ...startScreen(i, look) };

  if (i.agents.down && !isNews(i.asks[0], i)) {
    return {
      ...base,
      kind: "resting",
      hero: { backdrop: { scene: "asleep" }, hello: helloOf(i), title: "Your agents are resting", lines: ["It's on our side. They start again by themselves, and nothing is lost."], act: null, also: null },
      parts: [...(i.asks.length ? turnPart("Don't wait for them", i.asks, i) : idlePart(i, i.asks)), ...appsPart(i, true), ...datesPart(i), ...newPart(i, i.asks.length > 0)],
    };
  }

  const [first, ...rest] = i.asks;
  if (!first) {
    return {
      ...base,
      kind: "quiet",
      hero: { backdrop: { scene: "gate" }, hello: helloOf(i), title: "Nothing for you today", lines: ["Your agents have all they need. We'll tell you when that changes."], act: null, also: null },
      parts: [...idlePart(i, []), ...appsPart(i), ...agentsPart(i), ...datesPart(i), ...newPart(i, false)],
    };
  }
  return {
    ...base,
    kind: "busy",
    hero: heroOf(first, i, look),
    parts: [...(rest.length ? turnPart("Also your turn", rest, i) : idlePart(i, i.asks)), ...appsPart(i), ...agentsPart(i), ...datesPart(i), ...newPart(i, rest.length > 0)],
  };
}

type Built = Pick<Screen, "kind" | "hero" | "parts">;

function startScreen(i: HomeInput, look: Look): Built {
  const news = isNews(i.asks[0], i) ? i.asks[0] : null;
  const [best, ...others] = i.matches;
  // when the page opens by asking for their CV, the list under it doesn't ask again
  const asks = (news ? i.asks.slice(1) : i.asks).filter((a) => news || !best || !i.small.cv || !/\bCV\b/.test(a.title));

  if (!best && i.finding && !i.agents.down) {
    const f = i.finding, n = f.places.length;
    const steps: Step[] = [
      { text: "Read what you told us", state: "done" },
      { text: f.planning ? "Planning your search" : n ? `Planned a search in ${n > 3 ? `${n} places` : n > 1 ? `${f.places.slice(0, -1).join(", ")} and ${f.places[n - 1]}` : f.places[0]}` : "Planned your search", state: f.planning ? "now" : "done" },
      { text: f.programmes ? `Reading programme pages, ${f.done} of ${f.programmes}` : "Reading programme pages", state: f.planning ? "next" : "now" },
    ];
    return {
      kind: "finding",
      hero: { backdrop: { scene: "house" }, hello: helloOf(i), title: "Finding your programmes", lines: ["Usually within the hour. You can close this page: we'll tell you when the first ones are in."], act: null, also: null },
      parts: [{ id: "steps", title: "What they're doing", slot: "side", steps }, ...turnPart("Your turn", asks, i, "third"), ...awardsPart(i), ...little(i, asks, "third")],
    };
  }

  if (!best) {
    const small = little(i, asks, "side");
    const hero: Hero = i.agents.down
      ? { backdrop: { scene: "asleep" }, hello: helloOf(i), title: "Your agents are resting", lines: ["It's on our side. They start on your programmes by themselves."], act: null, also: null }
      : { backdrop: { scene: "gate" }, hello: helloOf(i), title: "Nothing fits yet", lines: ["Add a country or a subject, and your agents look again."], act: { do: "go", label: "Change what you want", href: "/profile?tab=overview&fill=1#missing" }, also: { label: "See your shortlist", href: "/shortlist" } };
    return { kind: "none", hero: news ? heroOf(news, i, look) : hero, parts: [...(asks.length ? [...turnPart("Your turn", asks, i), ...little(i, asks, "third")] : small.length ? small : idlePart(i, asks)), ...howPart(i), ...awardsPart(i), ...datesPart(i)].slice(0, 4) };
  }

  const shown = (news ? i.matches : others).slice(0, 8);
  const cards = shown.map((m) => matchCard(m));
  const more: Part[] = cards.length ? [{ id: "matches", title: "More on your shortlist", slot: "wide", cards, more: { label: "See all", href: "/shortlist" } }] : [];
  const waits = turnPart(news ? "Also your turn" : "Your turn", asks, i), small = little(i, asks, waits.length ? "third" : "side", undefined, false);
  const week: Part[] = i.report ? [{ id: "new", title: "New for you today", slot: "third", rows: [reportRow(i.report)] }] : [];
  return {
    kind: "start",
    hero: news ? heroOf(news, i, look) : bestHero(best, i),
    parts: [...(waits.length ? waits : small.length ? small : idlePart(i, asks)), ...more, ...[...(waits.length ? small : []), ...howPart(i), ...awardsPart(i), ...(waits.length || small.length ? week : []), ...datesPart(i)].slice(0, 3)],
  };
}

// the one to start with. what speaks for it is said only when it's so (lib/chance), a date only when the school's own page
// has it, and the button asks for a CV first when there's nothing to write from
function bestHero(m: HomeMatch, i: HomeInput): Hero {
  const place = [m.school.city, m.school.country].filter(Boolean).join(", ");
  const meets = /^You meet [^.]+\./.exec(m.chance?.line ?? "")?.[0];
  const what = `${clip(m.programme, 60)}${place ? ` in ${place}` : ""}.${meets ? ` ${meets}` : ""}`;
  const open = m.date && m.days !== null && m.days >= 0;
  const when = open ? (m.sure ? closes(m.days)! : `It may close on ${longDay(m.date!)}, so check the date`) : m.note === "No fixed date" ? "It takes applications until places run out" : "Its closing date isn't out yet";
  const have = i.credits.balance, short = have !== null && have < CREDITS.application;
  const base = { backdrop: { look: m.school.look } as Backdrop, hello: helloOf(i), title: `Start with ${m.school.short}`, also: { label: "See it first", href: `/shortlist/${m.id}` } };
  const rest = i.agents.down ? ["Your agents are resting. They start on it as soon as they're back."] : [];
  if (i.small.cv) return { ...base, lines: [what, `${when}. Add your CV first: your agents write from it.`], act: { do: "go", label: "Add your CV", href: "/documents" }, also: { label: "No CV? Answer a few questions instead", href: `/dashboard?chat=open&say=${encodeURIComponent(NO_CV_PROMPT)}` } };
  if (short) return { ...base, lines: [what, `${when}. Starting takes ${CREDITS.application} credits, and you have ${have}.`], act: { do: "go", label: "Get credits", href: "/credits" } };
  const pays = have === null ? "" : i.credits.free ? ", and your free credits cover it" : `. It uses ${CREDITS.application} of your ${have} credits`;
  return { ...base, lines: [what, `${when}${pays}.`, ...rest], act: { do: "start", label: "Start this application", applicationId: m.id } };
}

function offersScreen(i: HomeInput): Built {
  const asks = i.asks.filter((a) => a.kind !== "offer");
  const open = [...i.offers].sort((a, b) => (a.replyDays ?? 9999) - (b.replyDays ?? 9999));
  const next = open[0], n = open.length;
  const cheapest = n > 1 && open.every((o) => o.yearUsd !== null) ? [...open].sort((a, b) => a.yearUsd! - b.yearUsd!) : [];
  const best = cheapest.length && cheapest[0].yearUsd! < cheapest[1].yearUsd! ? cheapest[0].id : null;
  const reply = next.replyDays === null || next.replyDays < 0 ? null : next.replyDays === 0 ? "today" : next.replyDays === 1 ? "tomorrow" : `in ${next.replyDays} days`;
  const cards = open.map((o): Card => ({
    key: `offer:${o.id}`,
    href: "/move#offers",
    school: o.school,
    programme: null,
    badge: o.id === best ? { text: "Costs you less", you: true } : null,
    corner: o.replyBy ? { text: `Answer by ${shortDay(o.replyBy)}`, hot: hot(o.replyDays) } : null,
    now: o.yearUsd === null ? "Your agents are adding up the costs" : `${usd(o.yearUsd)} a year, all in`,
    note: o.aidUsd > 0 ? `After ${usd(o.aidUsd)} of aid` : "No aid yet",
  }));
  const hero: Hero = {
    backdrop: { look: next.school.look },
    hello: helloOf(i),
    title: n > 1 ? `${Word(n)} yeses. Where will you go?` : `${next.school.short} said yes`,
    lines: [n > 1 ? (reply ? `${next.school.short} needs your answer ${reply}.` : "Your agents put them side by side for you.") : reply ? `It needs your answer ${reply}. Accept it, and your agents plan the move.` : "Accept it, and your agents plan the move."],
    act: { do: "go", label: n > 1 ? "Compare them" : "See the offer", href: "/move#offers" },
    also: null,
  };
  const deciding = i.apps.filter((a) => a.turn === "school").map((a): Row => ({ key: `school:${a.id}`, title: nameOf(a.school), detail: nowOf(a, false), picture: { crest: a.school.look }, side: null, href: `/applications/${a.id}` }));
  return {
    kind: "offers",
    hero,
    parts: [
      ...(asks.length ? turnPart("Also your turn", asks, i) : idlePart(i, asks)),
      { id: "offers", title: n > 1 ? "Your offers" : "Your offer", slot: "wide", cards },
      ...(i.agents.down ? [] : agentsPart(i)),
      ...datesPart(i),
      ...(deciding.length ? [{ id: "schools", title: "Still deciding", slot: "third" as const, poster: true, rows: deciding, shown: 3 }] : []),
    ],
  };
}

const PILL: Record<TileStatus, NonNullable<NonNullable<Side>["pill"]>> = { late: { text: "Late", tone: "you" }, needs: { text: "Your turn", tone: "you" }, ok: { text: "On track", tone: "ok" }, later: { text: "Later", tone: "done" } };

const TRACK: Record<string, Thing> = { Money: "coins", Visa: "passport", Travel: "plane", "Settling in": "book" };

function moveScreen(i: HomeInput, m: HomeMove): Built {
  const news = isNews(i.asks[0], i) ? i.asks[0] : null;
  const asks = news ? i.asks.slice(1) : i.asks;
  const counting = m.days !== null && m.days >= 0;
  const label = m.first ? (m.days === 1 ? "day to your first class" : "days to your first class") : `${m.days === 1 ? "day" : "days"} to ${m.city}`;
  const dates = ([["Land by", m.land], ["Orientation", m.orientation], ["First class", m.first]] as [string, string | null][]).filter((x): x is [string, string] => !!x[1]).map(([k, v]): [string, string] => [k, shortDay(v)]);
  const hero: Hero = {
    backdrop: movingTo(m.city, m.look),
    hello: helloOf(i),
    title: counting ? `${m.days} ${label}` : m.unknown ? `You're going to ${m.city}` : `Welcome to ${m.city}`,
    lines: counting ? [] : m.unknown ? ["When is your first day of class? It's in your offer letter, and your plan's dates are worked back from it."] : ["Your first weeks, one step at a time."],
    act: counting ? null : m.unknown ? { do: "go", label: "Add your first day", href: "/move#start" } : { do: "go", label: "Your plan", href: "/move" },
    also: null,
    ...(counting ? { big: { n: m.days!, label } } : {}),
    ...(m.to ? { pass: { from: m.from, to: m.to, dates } } : {}),
  };
  const month = new Date(Date.parse(`${i.today}T00:00:00Z`) + 31 * 86_400_000).toISOString().slice(0, 10);
  const soon = m.next.length > 0 && m.next.every((t) => t.late || (t.due !== null && t.due <= month));
  const steps: Row[] = m.next.map((t) => ({ key: `move:${t.key}`, title: t.title, detail: t.detail, picture: t.due ? { day: t.due } : { thing: "suitcase" }, side: t.late ? { pill: { text: "Late", tone: "you" } } : null, href: t.href, away: t.away }));
  const extra: Row[] = news ? [askRow(news, i)] : [];
  const deciding = i.apps.filter((a) => a.turn === "school").length;
  const spare: Row[] = m.offers
    ? [{ key: "offers", title: `${Word(m.offers)} more ${m.offers === 1 ? "offer" : "offers"} to answer`, detail: m.offers === 1 ? "Turn it down when you're sure" : "Turn them down when you're sure", picture: { thing: "cap" }, side: null, href: "/applications" }]
    : deciding && !asks.length
      ? [{ key: "deciding", title: `${Word(deciding)} still deciding`, detail: "We'll tell you when they answer", picture: { thing: "cap" }, side: null, href: "/applications" }]
      : [];
  const waiting = [...asks.map((a) => askRow(a, i)), ...spare];
  const feed = m.feed.slice(0, 3).map((f) => ({ title: f.what, detail: f.note ?? f.when }));
  const lines = (feed.length ? feed : i.agents.down ? [] : m.doing.slice(0, 3).map((t) => ({ title: t, detail: null }))).map((r, k): Row => ({ key: `agents:${k}`, ...r, picture: null, side: null, href: null }));
  return {
    kind: "move",
    hero,
    parts: [
      steps.length || extra.length
        ? { id: "needs-you", title: soon ? "Your turn this month" : "Your turn next", slot: "side", rows: [...extra, ...steps], shown: SIDE, foot: { label: "Your whole plan", href: "/move", ...(m.steps ? { note: `${m.steps} ${m.steps === 1 ? "step" : "steps"}` } : {}) } }
        : { id: "needs-you", title: "Nothing for you right now", slot: "side", note: "We'll tell you when the next step is yours.", foot: { label: "Your whole plan", href: "/move" } },
      { id: "tracks", title: "Getting you there", slot: "wide", tiles: m.tracks.map((t) => ({ key: `track:${t.label}`, title: t.main, detail: t.label, picture: { thing: TRACK[t.label] ?? "suitcase" }, side: { pill: PILL[t.status] }, href: t.href })) },
      ...(lines.length || i.agents.down
        ? [{ id: "agents", title: i.agents.down ? "Your agents are resting" : feed.length ? "What your agents did" : "With your agents", slot: "third" as const, night: true, rows: lines, ...(i.agents.down ? { note: "It's on our side, and they start again by themselves." } : {}), foot: { label: "Everything they did", href: "/agents" } }]
        : []),
      ...(waiting.length ? [{ id: "others", title: asks.length || m.offers ? "Also your turn" : "Your other applications", slot: "third" as const, poster: true, ...(waiting.length > 1 ? { count: waiting.length } : {}), rows: waiting, shown: 3 }] : []),
      ...datesPart(i),
    ],
  };
}
