// the move: everything between "admitted" and the first weeks in the new city, as dated tasks (founder, 4 dec 2026:
// the agents plan the next moves themselves instead of waiting for clicks). each task says who's doing it (the
// agents, the applicant, the school, the embassy), when it's due (worked back from the programme's first day), and
// whether it's done: ticked by the applicant, or by what the agents saw (an email, a document, a booking). the
// journey map (lib/journey-map) shows the same tasks at its last five stops, so there's one plan. pure, so it's tested.
import { FEE_STEPS, TRAVEL_STEPS, arrivalSteps, visaSteps } from "@/lib/journey-steps";
import { destinationFor } from "@/lib/destinations";

export type Track = "funding" | "visa" | "travel" | "settle";
export type MoveStage = "funding" | "fees" | "visa" | "travel" | "arrival"; // the journey map's stops
export type Owner = "agents" | "you" | "school" | "embassy";
export type TaskState = "done" | "doing" | "todo" | "late" | "waiting";

export type MoveTask = {
  key: string; // "visa.doc": the journey's tick key for the destination, without its application id
  stage: MoveStage;
  step: string;
  track: Track;
  title: string;
  detail?: string;
  due: string | null; // YYYY-MM-DD
  owner: Owner;
  state: TaskState;
  href?: string; // where to do it in Ivyward
  official?: string; // the government's or school's own page
  auto?: boolean; // done by what the agents saw, not a tick
};

export type MoveInput = {
  today: string;
  dest: { id: string; school: string; programme: string; country: string | null; city: string | null; status: string; acceptBy: string | null; acceptedAt?: string | null; offerAt?: string | null };
  startDate: string | null;
  orientationDate: string | null;
  arriveBy: string | null;
  months: number | null;
  usBlocked: boolean;
  passportExpiry: string | null;
  docs: Set<string>; // document kinds on file
  marks: Set<string>; // ticks and what the agents saw: "visa.doc", "visa.booked", "travel.flight"...
  funding: { planned: boolean; awardsChecked: boolean; gapUsd: number | null; hasWork: boolean; sponsorsAdded: number; sponsorsSent: number; sponsorsPledged: number; waiverAsked: boolean };
  travel: { homeAirport: string | null; flightOptions: number; cheapest: string | null; flightBooked: boolean; awaitingPayment: boolean; stayOptions: number; pickup: "offered" | "none" | null; pickupNote: string | null; housingDeadline: string | null; searching: boolean };
  settle: { packReady: boolean; guideReady: boolean; events: number; careerReady: boolean };
  practiced: boolean;
  visaAnswersReady: boolean;
};

export type MovePlan = {
  accepted: boolean;
  startDate: string | null;
  arriveBy: string | null;
  countdown: { days: number; label: string } | null;
  tasks: MoveTask[];
  tracks: { id: Track; label: string; done: number; total: number }[];
  next: MoveTask[]; // what the applicant should do next, most pressing first
  agentsOn: MoveTask[]; // what the agents are doing now
};

export const TRACK_LABEL: Record<Track, string> = { funding: "Funding and fees", visa: "Visa", travel: "Travel and housing", settle: "Settling in" };
const STAGE_TRACK: Record<MoveStage, Track> = { funding: "funding", fees: "funding", visa: "visa", travel: "travel", arrival: "settle" };

const DAY = 86_400_000;
const ms = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const shift = (date: string | null, days: number): string | null => (date ? iso(ms(date) + days * DAY) : null);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayLabel = (d: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : d;
};
const short = (school: string) => school.split(",")[0].replace(/\s*\([^)]*\)/g, "").trim();
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

// who does each of the visa steps (lib/journey-steps ids), and how long before the first day it's due
const VISA_TIMING: Record<string, { owner: Owner; before: number }> = {
  doc: { owner: "school", before: 90 },
  funds: { owner: "you", before: 75 },
  tb: { owner: "you", before: 75 },
  oshc: { owner: "you", before: 70 },
  fee: { owner: "you", before: 70 },
  form: { owner: "you", before: 70 },
  bio: { owner: "you", before: 55 },
  apply: { owner: "you", before: 65 },
  interview: { owner: "you", before: 60 },
  granted: { owner: "embassy", before: 21 },
};

export function movePlan(i: MoveInput): MovePlan {
  const accepted = i.dest.status === "accepted";
  const S = i.startDate ?? i.orientationDate;
  const orient = i.orientationDate ?? S;
  const arriveBy = i.arriveBy ?? shift(orient, -3);
  const dest = destinationFor(i.dest.country);
  const visa = visaSteps(i.dest.country);
  const school = short(i.dest.school);
  const city = i.dest.city || school;
  const has = (k: string) => i.marks.has(k);
  const tasks: MoveTask[] = [];
  // a task whose ideal date had already passed when the offer was accepted gets a week from accepting to catch up
  // (an applicant isn't behind on the day they say yes). a school's own deadline (hard) is never moved
  const startedAt = i.dest.acceptedAt ?? i.dest.offerAt ?? null; // the plan starts when they accept, or before that when the offer came
  const started = startedAt ? startedAt.slice(0, 10) : null;
  const catchUp = shift(started, 7);
  const add = (t: Omit<MoveTask, "key" | "track" | "state"> & { done: boolean; doing?: boolean; waiting?: boolean; hard?: boolean }) => {
    const { done, doing, waiting, hard, ...rest } = t;
    const due = t.due && !hard && started && t.due < started ? catchUp : t.due;
    // only the applicant's own tasks can be late: the agents', the school's and the embassy's are theirs to chase
    const late = !done && !waiting && t.owner === "you" && !!due && due < i.today;
    const state: TaskState = done ? "done" : waiting ? "waiting" : late ? "late" : doing ? "doing" : "todo";
    tasks.push({ ...rest, due, key: `${t.stage}.${t.step}`, track: STAGE_TRACK[t.stage], state });
  };
  // before an offer is accepted, the move itself waits: funding work and the reply come first
  const afterAccept = !accepted;

  // ---- funding and fees ----
  add({ stage: "funding", step: "accept", title: accepted ? `Offer accepted: ${school}` : `Accept your offer${i.dest.acceptBy ? ` by ${dayLabel(i.dest.acceptBy)}` : ""}`, detail: accepted ? undefined : "Compare your offers, then accept the one you choose.", due: accepted ? null : i.dest.acceptBy, owner: "you", done: accepted || has("funding.accept"), href: "/move#offers", hard: true });
  add({ stage: "funding", step: "plan", title: `Your agents ask ${school} for more funding`, detail: "Aid reconsideration, assistantships and the school's own awards. Drafts wait for you in Messages.", due: shift(S, -120), owner: "agents", done: i.funding.planned || has("funding.plan"), doing: !i.funding.planned, auto: i.funding.planned, href: `/applications/${i.dest.id}#funding` });
  add({ stage: "funding", step: "awards", title: "Outside scholarships for admitted students", detail: "Awards from governments, foundations and companies for your country, field and destination.", due: shift(S, -110), owner: "agents", done: i.funding.awardsChecked || has("funding.awards"), doing: !i.funding.awardsChecked, auto: i.funding.awardsChecked, href: "/move#funding" });
  const gap = i.funding.gapUsd;
  add({ stage: "funding", step: "gap", title: gap == null ? "Your funding gap" : gap <= 0 ? "Your costs are covered" : `About ${usd(gap)} a year still to find`, detail: gap == null ? "Your agents are adding up tuition, living costs and aid." : gap > 0 ? "Tuition and living costs, less your aid, your own budget and pledges." : "Tuition and living costs are covered by your aid, budget and pledges.", due: shift(S, -120), owner: "agents", done: gap != null && gap <= 0, doing: gap == null, href: "/move#funding" });
  if (i.funding.hasWork || i.funding.sponsorsAdded) {
    const s = i.funding;
    add({ stage: "funding", step: "sponsors", title: s.sponsorsPledged ? `${s.sponsorsPledged} pledge${s.sponsorsPledged === 1 ? "" : "s"} towards your studies` : s.sponsorsSent ? `Asked ${s.sponsorsSent} ${s.sponsorsSent === 1 ? "person" : "people"} you've worked with for support` : "Ask your employer or a former boss to help", detail: s.sponsorsSent ? "Your agents read the replies and tell you." : "Many employers fund staff education. Add who to ask; you read every email before it goes.", due: shift(S, -100), owner: "you", done: s.sponsorsSent > 0 || has("funding.sponsors"), href: "/move#sponsors" });
  }
  if (gap != null && gap > 0) add({ stage: "funding", step: "waiver", title: "Ask the school to waive or defer the deposit", detail: "Your agents draft it; it goes on your tap.", due: i.dest.acceptBy ?? shift(S, -100), owner: "agents", done: i.funding.waiverAsked || has("funding.waiver"), href: "/move#funding" });
  add({ stage: "fees", step: "deposit", title: FEE_STEPS[0].label, due: accepted ? (i.dest.acceptBy ?? shift(S, -90)) : i.dest.acceptBy, owner: "you", done: has("fees.deposit"), href: `/applications/${i.dest.id}`, hard: !!i.dest.acceptBy });
  add({ stage: "fees", step: "tuition", title: FEE_STEPS[1].label, due: shift(S, -14), owner: "you", done: has("fees.tuition"), waiting: afterAccept, href: `/applications/${i.dest.id}` });

  // ---- the visa ----
  const visaWait = afterAccept || i.usBlocked;
  if (i.usBlocked && dest.key === "us") add({ stage: "visa", step: "suspended", title: "New US student visas are suspended for your nationality", detail: "Read what this means before you pay a deposit.", due: null, owner: "embassy", done: false, waiting: true, official: "https://travel.state.gov/en/newsroom/visas/2026/suspension-of-visa-issuance-to-foreign-nationals-to-protect-the-security-of-the-united-states.html" });
  const expiry = i.passportExpiry && /^\d{4}-\d{2}-\d{2}/.test(i.passportExpiry) ? i.passportExpiry.slice(0, 10) : null;
  const mustLast = S ? shift(S, Math.round((i.months ?? 12) * 30.5) + 183) : null;
  if (expiry && mustLast && expiry < mustLast) add({ stage: "visa", step: "passport", title: `Renew your passport: it expires ${dayLabel(expiry)} ${expiry.slice(0, 4)}`, detail: "It should last your whole programme and six months more. Renewals take weeks, so start now.", due: shift(S, -150), owner: "you", done: has("visa.passport"), href: "/profile/chapters/basics" });
  else if (!expiry) add({ stage: "visa", step: "passport", title: "Check your passport lasts your whole programme", detail: "Add its expiry date to your profile and your agents check it.", due: shift(S, -150), owner: "you", done: has("visa.passport"), href: "/profile/chapters/basics" });
  for (const v of visa.steps) {
    const timing = VISA_TIMING[v.id] ?? { owner: "you" as Owner, before: 60 };
    const done =
      has(`visa.${v.id}`) ||
      (v.id === "doc" && (i.docs.has("visa_document") || has("visa.docissued"))) ||
      (v.id === "funds" && i.docs.has("financial") && has("visa.funds")) ||
      (v.id === "granted" && has("visa.granted"));
    const doing = (v.id === "interview" || v.id === "apply" || v.id === "bio") && has("visa.booked");
    const title = v.id === "doc" ? `${v.label}` : v.id === "form" && i.visaAnswersReady ? `${v.label}: your answer sheet is ready` : v.label;
    add({ stage: "visa", step: v.id, title, due: shift(S, -timing.before), owner: timing.owner, done, doing, waiting: visaWait && v.id !== "doc", official: v.href ?? (v.id === "granted" ? undefined : dest.visaUrl || undefined), href: "/move#visa", auto: done && !has(`visa.${v.id}`) });
  }
  if (dest.key === "us" || visa.steps.some((s) => s.id === "interview")) add({ stage: "visa", step: "practice", title: "Practise your visa interview", detail: "A mock interview with Ivyward AI, with notes on each answer.", due: shift(S, -62), owner: "you", done: i.practiced || has("visa.practice"), waiting: visaWait, href: "/practice?kind=visa" });

  // ---- travel and housing ----
  const visaGranted = has("visa.granted");
  add({ stage: "travel", step: "airport", title: i.travel.homeAirport ? `Flying from ${i.travel.homeAirport}` : "Tell your agents where you're flying from", detail: i.travel.homeAirport ? undefined : "Your home airport and when you want to land. Then they watch fares for you.", due: shift(S, -75), owner: "you", done: !!i.travel.homeAirport, waiting: afterAccept, href: "/move#travel" });
  add({ stage: "travel", step: "options", title: i.travel.flightOptions ? `Flight options${i.travel.cheapest ? ` from ${i.travel.cheapest}` : ""}${arriveBy ? `, landing by ${dayLabel(arriveBy)}` : ""}` : `Your agents look for flights${arriveBy ? ` landing by ${dayLabel(arriveBy)}` : ""}`, detail: "Compared daily; you hear when a fare drops.", due: shift(S, -60), owner: "agents", done: i.travel.flightOptions > 0, doing: i.travel.searching || (!!i.travel.homeAirport && !i.travel.flightOptions), waiting: afterAccept || !i.travel.homeAirport, href: "/move#travel" });
  add({ stage: "travel", step: "flight", title: i.travel.awaitingPayment ? "Pay for your flight on the provider's page" : TRAVEL_STEPS[1].label, detail: visaGranted ? undefined : "Once the visa is granted. Your agents keep watching fares until then.", due: shift(arriveBy, -30), owner: "you", done: i.travel.flightBooked || has("travel.flight"), doing: i.travel.awaitingPayment, waiting: afterAccept || (!visaGranted && !i.travel.awaitingPayment), href: "/move#travel" });
  add({ stage: "travel", step: "housing", title: TRAVEL_STEPS[0].label, detail: i.travel.housingDeadline ? `${school}'s housing applications close ${dayLabel(i.travel.housingDeadline)}.` : "School housing fills early: apply as soon as you accept.", due: i.travel.housingDeadline ?? shift(S, -75), owner: "you", done: has("travel.housing"), waiting: afterAccept, href: "/move#travel", hard: !!i.travel.housingDeadline });
  add({ stage: "travel", step: "stay", title: i.travel.stayOptions ? "First nights near campus: options ready" : "First nights near campus", detail: "Somewhere to stay while you settle, near the school.", due: shift(arriveBy, -21), owner: "agents", done: has("travel.stay"), doing: i.travel.stayOptions > 0, waiting: afterAccept, href: "/move#travel" });
  add({ stage: "travel", step: "pickup", title: i.travel.pickup === "offered" ? `${school} offers an airport pickup` : i.travel.pickup === "none" ? "Getting from the airport" : "Airport pickup", detail: i.travel.pickupNote ?? (i.travel.pickup == null ? "Your agents check whether the school meets new students at the airport." : undefined), due: shift(arriveBy, -14), owner: i.travel.pickup === "offered" ? "you" : "agents", done: has("travel.pickup") || i.travel.pickup === "none", doing: i.travel.pickup == null, waiting: afterAccept, href: "/move#travel", auto: i.travel.pickup === "none" });
  add({ stage: "travel", step: "arrival", title: TRAVEL_STEPS[2].label, due: shift(arriveBy, -7), owner: "you", done: has("travel.arrival"), waiting: afterAccept, href: "/move#travel" });

  // ---- settling in ----
  add({ stage: "arrival", step: "pack", title: "Your pre-departure pack", detail: "A packing list for the weather, a first-month budget, and how to pay tuition from home.", due: shift(arriveBy, -30), owner: "agents", done: i.settle.packReady, waiting: afterAccept, auto: i.settle.packReady, href: "/move#settle" });
  add({ stage: "arrival", step: "guide", title: `Your ${city} guide`, detail: "Transit, a SIM, a bank, groceries and places near campus.", due: shift(arriveBy, -14), owner: "agents", done: i.settle.guideReady, waiting: afterAccept, auto: i.settle.guideReady, href: "/move#settle" });
  const arrive = arrivalSteps(i.dest.country);
  const seen = new Set(arrive.map((a) => a.id));
  const extras = dest.arrival.filter((a) => !seen.has(a.id));
  for (const a of arrive.filter((x) => x.id !== "first")) add({ stage: "arrival", step: a.id, title: a.label, due: a.id === "register" ? (orient ?? S) : shift(S, 30), owner: "you", done: has(`arrival.${a.id}`), waiting: afterAccept, official: a.href, href: "/move#settle" });
  for (const a of extras) add({ stage: "arrival", step: a.id, title: a.label, due: shift(S, 21), owner: "you", done: has(`arrival.${a.id}`), waiting: afterAccept, official: a.href, href: "/move#settle" });
  add({ stage: "arrival", step: "work", title: "What your visa lets you work", detail: dest.work, due: S, owner: "you", done: has("arrival.work"), waiting: afterAccept, official: dest.workUrl || undefined, href: "/move#settle" });
  add({ stage: "arrival", step: "career", title: "A head start on internships", detail: "Recruiting dates, career fairs and a CV in the local format.", due: shift(S, 14), owner: "agents", done: i.settle.careerReady, waiting: afterAccept, auto: i.settle.careerReady, href: "/move#settle" });
  add({ stage: "arrival", step: "events", title: i.settle.events ? `${i.settle.events} ${i.settle.events === 1 ? "thing" : "things"} on in ${city} this week` : `What's on in ${city}`, detail: "Concerts, conferences in your field, career fairs and student groups, every week.", due: shift(arriveBy, -7), owner: "agents", done: false, doing: i.settle.events > 0, waiting: afterAccept, href: "/move#city" });
  add({ stage: "arrival", step: "first", title: "Your first day in class", due: S, owner: "you", done: has("arrival.first") || (!!S && S < i.today && has("arrival.register")), waiting: afterAccept, href: "/move" });

  // what the applicant does next: their own open tasks, late ones first, then by date (no date last)
  const open = (t: MoveTask) => t.state === "late" || t.state === "todo";
  const next = tasks.filter((t) => open(t) && t.owner === "you").sort((a, b) => Number(b.state === "late") - Number(a.state === "late") || (a.due ?? "9999").localeCompare(b.due ?? "9999")).slice(0, 3);
  const agentsOn = tasks.filter((t) => t.state === "doing" && t.owner === "agents");
  const tracks = (Object.keys(TRACK_LABEL) as Track[]).map((id) => {
    const xs = tasks.filter((t) => t.track === id);
    return { id, label: TRACK_LABEL[id], done: xs.filter((t) => t.state === "done").length, total: xs.length };
  });
  const target = arriveBy ?? S;
  const countdown = target && accepted ? { days: Math.round((ms(target) - ms(i.today)) / DAY), label: city } : null;
  return { accepted, startDate: S, arriveBy, countdown, tasks, tracks, next, agentsOn };
}

// the tasks due soon that the applicant hasn't done: what reminders are about
export function dueSoon(p: MovePlan, today: string, withinDays = 3): MoveTask[] {
  const until = shift(today, withinDays)!;
  return p.tasks.filter((t) => t.owner === "you" && (t.state === "todo" || t.state === "late") && t.due && t.due <= until);
}
