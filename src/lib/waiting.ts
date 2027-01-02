// the dashboard's one list of what's waiting on the applicant: each thing once, each with one button. stops on our
// side (a portal page the agents can't get past) aren't on it: the operator has those. pure.
import { ownDeviceAsk } from "@/lib/app-store";
import { answering } from "@/lib/essay-questions";
import { yourTurn } from "@/lib/portal-progress";
import { refereeTurn, type RefereeAsk } from "@/lib/referees";
import type { Task } from "@/lib/today";

export type WaitItem = { key: string; title: string; body?: string; href: string; action: string; school?: string; urgent?: boolean; minutes?: number };

export type WaitApp = {
  id: string;
  school: string;
  status: string;
  runnerStatus: string | null;
  reason: string | null;
  note: string | null;
  essaysTotal: number;
  essaysApproved: number;
  attested: boolean;
  fee?: number | null;
  questions?: number;
  phoneRefused?: boolean; // the school's site turns phones away as well
};

export type WaitSetup = { id: string; title: string; body?: string | null; href?: string | null; action_label?: string | null; urgent?: boolean | null };

const ESSAY = (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`;

// the phone first, and Chrome on a computer when that's what is left (lib/app-store)
function ownDevice(a: WaitApp) {
  const ask = ownDeviceAsk(a.school, { id: a.id, phoneRefused: a.phoneRefused });
  const phone = ask.href.startsWith("/get-app");
  return { title: ask.title, body: phone ? "This school's application site only trusts your own device. Your agents fill in the form in the app." : "This school's application site only lets your own browser in. Free, about two minutes on a computer.", href: ask.href, action: ask.action };
}

export function appWaiting(a: WaitApp): WaitItem | null {
  const at = `/applications/${a.id}`;
  if (a.status === "ready_for_review" || (a.status === "preparing" && a.essaysTotal > 0 && a.essaysApproved < a.essaysTotal)) {
    const left = a.essaysTotal - a.essaysApproved;
    if (left > 0 && a.status === "ready_for_review") return { key: `approve:${a.id}`, school: a.school, title: `Read and approve ${ESSAY(left)} for ${a.school}`, href: `${at}#essays`, action: "Review" };
    if (left <= 0 && !a.attested) return { key: `sign:${a.id}`, school: a.school, title: `Sign ${a.school}'s application packet`, body: "After you sign, the agents find the application form and submit.", href: `${at}#sign`, action: "Sign", urgent: true };
    // what the agents need before they write (lib/essay-ask): nothing is written until it's answered, or the time is up
    if (a.status === "preparing" && a.questions) return { key: `ask:${a.id}`, school: a.school, title: `Answer ${a.questions === 1 ? "a question" : `${a.questions} questions`} for your ${a.school} essay`, body: "Your agents write it from your answers", href: `${at}#questions`, action: "Answer", minutes: answering(a.questions) };
    return null;
  }
  if (a.status !== "packet_approved") return null;
  if (a.questions && a.questions > 0) return { key: `ask:${a.id}`, school: a.school, title: `Answer ${a.questions === 1 ? "a question" : `${a.questions} questions`} from ${a.school}'s form`, href: `${at}#questions`, action: "Answer", urgent: true };
  if (!yourTurn(a)) return null;
  const base = { key: `run:${a.id}`, school: a.school, urgent: true };
  switch (a.reason) {
    case "account":
      return { ...base, title: `Create your ${a.school} account`, body: "The link, email and password to use are on the application.", href: `${at}#portal`, action: "Show me" };
    case "login":
      return { ...base, title: `Sign in to ${a.school}'s application form once`, href: `${at}#portal`, action: "Open" };
    case "verification":
      return { ...base, title: `Confirm the code ${a.school} emailed you`, href: `${at}#portal`, action: "Open" };
    case "payment":
    case "unpaid":
      return { ...base, title: `Pay ${a.school}'s ${a.fee ? `$${a.fee} ` : ""}application fee`, body: "Everything else is filled in.", href: `${at}?pay=1#pay`, action: "Pay" };
    case "captcha":
    case "blocked":
      return { ...base, ...ownDevice(a) };
    case "phone":
      return { ...base, title: `Carry on with ${a.school}'s form on your phone`, body: "Open the Ivyward app. Your agents fill it in there, and you press Submit.", href: `${at}#form`, action: "Carry on" };
    case "credits":
      return { ...base, title: `Add credits to carry on with ${a.school}`, body: "The agents stopped where they were and start again as soon as you have credits.", href: "/credits", action: "Add credits" };
    case "question":
      return { ...base, title: `Answer a question from ${a.school}'s form`, href: `${at}#questions`, action: "Answer" };
    case "missing":
      return { ...base, title: `Add the details ${a.school}'s form asks for`, href: "/profile?tab=details", action: "Add" };
    case "documents":
      return { ...base, title: `Add a document ${a.school} needs`, href: "/documents", action: "Add" };
    case "personal":
      return { ...base, title: `Fill in your identity details on ${a.school}'s form`, body: "The agents never type a passport or identity number for you. They carry on after.", href: `${at}#portal`, action: "Open" };
    case "closed":
      return { ...base, title: `${a.school} isn't taking applications for this intake`, href: at, action: "See options", urgent: false };
    case "review":
      return { ...base, title: `Check ${a.school}'s application before it goes`, href: `${at}#portal`, action: "Check" };
    case "byhand":
      return { ...base, title: `Fill in ${a.school}'s form yourself`, body: "This school asks for no agents on its site. Your answers are ready to copy.", href: `${at}#portal`, action: "Open" };
    case "test":
      return { ...base, title: `${a.school}'s form is ready to be filled in`, body: "This is a test account, so nothing is sent to a real school.", href: `${at}#portal`, action: "Open", urgent: false };
  }
  return { ...base, title: `${a.school} needs one step from you`, href: `${at}#portal`, action: "Open" };
}

// the whole list: applications first (most urgent first), then setup asks the applications don't already cover
export function waitingList(apps: WaitApp[], setup: WaitSetup[] = []): WaitItem[] {
  return withSetup(apps.map(appWaiting).filter((x): x is WaitItem => !!x), setup);
}

function withSetup(items: WaitItem[], setup: WaitSetup[]): WaitItem[] {
  const device = items.some((i) => /^\/(connect-chrome|get-app)/.test(i.href));
  const there = new Set(items.map((i) => i.href));
  for (const n of setup) {
    if (n.href && /^\/applications\/.*#(questions|essays)$/.test(n.href) && there.has(n.href)) continue; // the application's own step says it
    if (device && /chrome|\/get-app/i.test(`${n.title} ${n.href ?? ""}`)) continue;
    items.push({ key: `setup:${n.id}`, title: n.title, body: n.body ?? undefined, href: n.href ?? "/dashboard", action: n.action_label ?? "Open", urgent: !!n.urgent });
  }
  return items.sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent));
}

// the website's home page (lib/home-screen): the same list, and the steps that used to show only as a word beside an
// application: essays to read, an interview to prepare for, an offer to answer, one they paused. an application whose
// date has passed asks only what to do about that, because signing it now does nothing. apps come soonest date first
export type HomeWait = WaitApp & { closed?: boolean; paused?: boolean; essaysReady?: number; door?: string | null; referees?: RefereeAsk | null };
const DOORS = 3; // accounts to make, listed at once
export function homeTurns(apps: HomeWait[], setup: WaitSetup[] = [], mails = 0): WaitItem[] {
  const before = (a: HomeWait) => ["preparing", "ready_for_review", "packet_approved"].includes(a.status);
  const items: WaitItem[] = [], last: WaitItem[] = [];
  let doors = 0;
  for (const a of apps) {
    const at = `/applications/${a.id}`, own = { school: a.school };
    if (before(a) && a.closed) {
      last.push({ key: `late:${a.id}`, ...own, title: `${a.school}'s date has passed`, body: a.status === "packet_approved" ? "Ask the school if it still takes applications, or move to the next start" : "Move it to the next start, or let it go", href: at, action: "See options" });
      continue;
    }
    if (before(a) && a.paused) {
      last.push({ key: `paused:${a.id}`, ...own, title: `You paused ${a.school}`, body: "Your agents carry on when you resume it", href: `${at}#portal`, action: "Open" });
      continue;
    }
    const w = appWaiting(a);
    if (w) items.push(w);
    else if (a.status === "preparing" && a.essaysReady) items.push({ key: `draft:${a.id}`, ...own, title: `Read ${a.essaysReady === 1 ? "an essay" : `${a.essaysReady} essays`} for ${a.school}`, body: "Written and checked, ready for you", href: `${at}#essays`, action: "Read" });
    // nothing else waits for them on this one: their account on the school's site, while the agents write (lib/open-door)
    else if (a.door && ++doors <= DOORS) items.push({ key: `door:${a.id}`, ...own, title: `Make your ${a.door} account`, body: "The link, the email and a password are ready", href: `${at}#account`, action: "Show me", minutes: 2 });
    else if (a.status === "interview") items.push({ key: `practice:${a.id}`, ...own, title: `Get ready for your ${a.school} interview`, body: "Seven questions, one at a time", href: `/practice?app=${a.id}`, action: "Practise" });
  }
  // the people who write their references: asked once, for the soonest one that's short of them (lib/referees)
  const short = apps.find((a) => before(a) && !a.closed && !a.paused && a.referees);
  if (short) items.push({ key: `referees:${short.id}`, school: short.school, ...refereeTurn(short.referees!, short.school), href: `/applications/${short.id}#references`, action: "Add them", minutes: 2 });
  const offers = apps.filter((a) => a.status === "admitted");
  if (offers.length && !apps.some((a) => a.status === "accepted"))
    items.unshift({ key: `offer:${offers[0].id}`, school: offers[0].school, title: offers.length > 1 ? "Choose between your offers" : `Answer ${offers[0].school}'s offer`, href: offers.length > 1 ? "/move#offers" : `/applications/${offers[0].id}#admission`, action: offers.length > 1 ? "Compare them" : "See the offer", urgent: true });
  if (mails) items.push({ key: "mail:drafts", title: mails === 1 ? "Read an email before it goes" : `Read ${mails} emails before they go`, body: "Your agents wrote them. Nothing is sent until you say so", href: "/messages", action: "Read" });
  return [...withSetup(items, setup), ...last];
}

// the home screen opens with one thing to do: the most urgent item waiting on them, or today's task (lib/today) when
// nothing is stopped. the rest of the list follows, without the same application's step a second time. pure.
const MINUTES: Record<string, number> = { sign: 3, approve: 10, draft: 5, ask: 2, run: 3, setup: 2 };

export function firstThing(waiting: WaitItem[], task: Task | null): { task: Task | null; rest: WaitItem[] } {
  const top = waiting[0];
  // reading and signing an application, or answering for its essay, is already today's task: it isn't an interruption
  const same = task?.id.match(/^(?:sign|ask):(.+)$/)?.[1] ?? null;
  const stopped = top?.urgent && !(same && top.key.endsWith(`:${same}`));
  if (top && (stopped || !task)) {
    const kind = top.key.split(":")[0];
    return {
      task: { id: top.key, title: top.title, why: top.body ?? (kind === "approve" || kind === "draft" ? "Once you approve it, the agents carry on." : "The agents are waiting for this to carry on."), minutes: MINUTES[kind] ?? 3, href: top.href, cta: top.action },
      rest: waiting.slice(1),
    };
  }
  return { task, rest: same ? waiting.filter((w) => !w.key.endsWith(`:${same}`)) : waiting };
}
