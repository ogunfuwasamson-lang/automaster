// the move: everything between "admitted" and the first weeks in the new city, as dated tasks (founder, 4 dec 2026:
// the agents plan the next moves themselves instead of waiting for clicks). each task says who's doing it (the
// agents, the applicant, the school, the embassy), when it's due (worked back from the programme's first day), and
// whether it's done: ticked by the applicant, or by what the agents saw (an email, a document, a booking). the
// journey map (lib/journey-map) shows the same tasks at its last five stops, so there's one plan. pure, so it's tested.
//
// the visa is worked back from its own clock (redesign, 4 dec 2026): the decision is wanted by the best time to book
// the flight (a month before landing), so the appointment (biometrics or the interview) is due that many weeks of
// processing earlier, and applying is due the wait for a slot before that. the times are the ones the visa agent read
// on the official pages, else the destination's planning buffer. when the decision is running behind, the flight
// becomes a fare that can be changed instead of waiting for the visa, and when it may come after landing, it's late.
// once they've applied, the decision is counted from that day, and not from today: counted from today it moved on a day
// every day, and told students who had done everything on time that their visa may come too late (rehearsal with made-up
// students, 2 jan 2027: tests/move-rehearsal). being at the school means it came
import { FEE_STEPS, TRAVEL_STEPS, arrivalSteps, visaSteps } from "@/lib/journey-steps";
import { destinationFor, inMoney, ownRule } from "@/lib/destinations";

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
  theirs: boolean; // the school's own day, from its pages or the offer. false: a day this plan worked out
  owner: Owner;
  state: TaskState;
  href?: string; // where to do it in Ivyward
  official?: string; // the government's or school's own page
  auto?: boolean; // done by what the agents saw, not a tick
  cta?: string; // the applicant's button for it: what doing it looks like
};

export type MoveInput = {
  today: string;
  dest: { id: string; school: string; programme: string; country: string | null; city: string | null; status: string; acceptBy: string | null; acceptedAt?: string | null; offerAt?: string | null };
  startDate: string | null;
  orientationDate: string | null;
  guess?: string | null; // when courses there usually begin, for the days until somebody has the real one (lib/ahead guessStart)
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
  visaTimes?: { wait: string | null; processing: string | null } | null; // as the official pages word them (move_plans.facts.visa)
  days?: Record<string, string>; // the day each mark was made: "visa.apply" on 2027-07-12
};

export type VisaTiming = {
  word: "visa" | "permit";
  applyBy: string | null; // apply, and book the appointment
  apptBy: string | null; // biometrics or the interview
  decisionBy: string | null; // the decision, in time to book the flight
  expected: string | null; // when the decision is likely, from the day they applied or from where things stand today (null once granted)
  overdue: boolean; // that day has passed and nobody has said it came
  behind: boolean; // it's likely after the best time to book the flight
  hold: { amount: string; days: number } | null; // the money isn't in yet, and applying waits for it
  waitWeeks: number;
  processingWeeks: number;
  checked: boolean; // the times come from the official pages, not the planning buffer
  applied: boolean; // they've applied (or booked or had the appointment)
  risk: "ok" | "tight" | "late"; // tight: time to apply (within two weeks), or running behind; late: may come after landing
};

export type MoveStatus = { tone: "ok" | "soon" | "late" | "choose"; text: string };

export type MovePlan = {
  accepted: boolean;
  startDate: string | null; // the first day of class, when it's known
  orientation: string | null;
  arriveBy: string | null;
  guessed: string | null; // the first day isn't known, and the tasks' dates are worked back from this one
  countdown: { days: number; label: string } | null;
  tasks: MoveTask[];
  tracks: { id: Track; label: string; done: number; total: number }[];
  next: MoveTask[]; // what the applicant should do next, most pressing first
  agentsOn: MoveTask[]; // what the agents are doing now
  visa: VisaTiming;
  status: MoveStatus; // one sentence: how the move stands
};

export const TRACK_LABEL: Record<Track, string> = { funding: "Funding and fees", visa: "Visa", travel: "Travel and housing", settle: "Settling in" };
const STAGE_TRACK: Record<MoveStage, Track> = { funding: "funding", fees: "funding", visa: "visa", travel: "travel", arrival: "settle" };

const DAY = 86_400_000;
const ms = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const shift = (date: string | null, days: number): string | null => (date ? iso(ms(date) + days * DAY) : null);
const later = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b);
const earlier = (a: string | null, b: string | null) => (!a ? b : !b ? a : a < b ? a : b);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayLabel = (d: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : d;
};
const short = (school: string) => school.split(",")[0].replace(/\s*\([^)]*\)/g, "").trim();
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

// "8 weeks on average", "about 4 weeks", "15 working days", "2-3 weeks", "3 months": the longest, in whole weeks
export function weeksOf(text: string | null | undefined): number | null {
  if (!text) return null;
  let best: number | null = null;
  for (const m of text.toLowerCase().matchAll(/(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(working |business |calendar )?(day|week|month)s?\b/g)) {
    const n = Number(m[2] ?? m[1]);
    const w = m[4] === "month" ? n * 4.35 : m[4] === "week" ? n : n / (m[3] && m[3] !== "calendar " ? 5 : 7);
    if (Number.isFinite(w) && w > 0 && w < 80) best = Math.max(best ?? 0, w);
  }
  return best == null ? null : Math.ceil(best);
}

export function movePlan(i: MoveInput): MovePlan {
  const accepted = i.dest.status === "accepted";
  const known = i.startDate ?? i.orientationDate, guessed = known ? null : (i.guess ?? null);
  const S = known ?? guessed;
  const orient = i.orientationDate ?? S;
  const arriveBy = i.arriveBy ?? shift(orient, -3);
  const dest = destinationFor(i.dest.country, i.dest.city || i.dest.school);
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
  const add = (t: Omit<MoveTask, "key" | "track" | "state" | "theirs"> & { done: boolean; doing?: boolean; waiting?: boolean; hard?: boolean }) => {
    const { done, doing, waiting, hard, ...rest } = t;
    const due = t.due && !hard && started && t.due < started ? catchUp : t.due;
    // only the applicant's own tasks can be late: the agents', the school's and the embassy's are theirs to chase
    const late = !done && !waiting && t.owner === "you" && !!due && due < i.today;
    const state: TaskState = done ? "done" : waiting ? "waiting" : late ? "late" : doing ? "doing" : "todo";
    tasks.push({ ...rest, due, theirs: !!hard && !!due, key: `${t.stage}.${t.step}`, track: STAGE_TRACK[t.stage], state });
  };
  // before an offer is accepted, the move itself waits: funding work and the reply come first
  const afterAccept = !accepted;

  // ---- the visa's clock ----
  const word: VisaTiming["word"] = /permit/i.test(visa.name) ? "permit" : "visa";
  const readWait = weeksOf(i.visaTimes?.wait);
  const readProcessing = weeksOf(i.visaTimes?.processing);
  const waitWeeks = readWait ?? dest.visaWeeks.wait;
  const processingWeeks = readProcessing ?? dest.visaWeeks.processing;
  const bookBy = shift(arriveBy, -30);
  const decisionBy = bookBy;
  const apptBy = shift(decisionBy, -processingWeeks * 7);
  const planned = shift(apptBy, -waitWeeks * 7);
  const on = (...keys: string[]) => keys.filter(has).map((k) => i.days?.[k]?.slice(0, 10)).filter((d): d is string => !!d).sort()[0] ?? null;
  // the money some governments want to have sat in the account first: in by a month and a week before applying, and where
  // it's late going in, applying waits for it
  const held = dest.living?.held && !ownRule(dest, i.dest.city || i.dest.school) ? dest.living.held : 0;
  const prepBy = shift(planned, -7), fundsBy = held ? shift(planned, -held - 7) : prepBy;
  const fundsIn = has("visa.funds") ? on("visa.funds") : later(started && fundsBy && fundsBy < started ? catchUp : fundsBy, i.today);
  const waitForMoney = held && !!fundsIn && !!planned && shift(fundsIn, held)! > planned;
  const applyBy = waitForMoney ? shift(fundsIn, held) : planned;
  const arrived = has("arrival.register") || has("arrival.first");
  const granted = has("visa.granted") || arrived; // they're there
  const apptDone = has("visa.bio") || has("visa.interview");
  const applied = apptDone || has("visa.apply") || has("visa.form") || has("visa.booked");
  // where the application is handed in at the embassy, the day they applied is the appointment
  const atDesk = has("visa.apply") && /embassy|consulate/i.test(visa.steps.find((s) => s.id === "apply")?.label ?? "");
  const since = apptDone ? on("visa.bio", "visa.interview") : atDesk ? on("visa.apply") : on("visa.apply", "visa.form", "visa.booked");
  const left = (apptDone || atDesk ? 0 : waitWeeks) + processingWeeks; // weeks, from that day
  const expected = granted || !decisionBy ? null : applied ? shift(since ?? i.today, left * 7) : later(decisionBy, shift(later(i.today, waitForMoney ? applyBy : null), left * 7));
  const overdue = applied && !!expected && expected < i.today;
  const likely = overdue ? i.today : expected; // an answer that's late comes today at the earliest
  const behind = !!likely && !!decisionBy && likely > decisionBy;
  const gone = !!S && i.today > S; // the course has started: too late to warn about landing
  const risk: VisaTiming["risk"] = granted || i.usBlocked || !arriveBy || gone ? "ok" : likely && likely > shift(arriveBy, -7)! ? "late" : behind || (!applied && !!applyBy && applyBy <= shift(i.today, 14)!) ? "tight" : "ok";
  const amount = dest.living && !ownRule(dest, i.dest.city || i.dest.school) ? inMoney(dest.living.amount, dest.living.currency) : null;
  const hold = waitForMoney && amount && !applied && !granted && !has("visa.funds") ? { amount, days: held } : null;
  const timing: VisaTiming = { word, applyBy, apptBy, decisionBy, expected, overdue, behind, hold, waitWeeks, processingWeeks, checked: readWait != null || readProcessing != null, applied, risk };
  const visaDue: Record<string, string | null> = { doc: prepBy, funds: fundsBy, tb: prepBy, oshc: prepBy, insurance: prepBy, collect: shift(decisionBy, 7), fee: applyBy, form: applyBy, apply: applyBy, bio: apptBy, interview: apptBy, granted: applied ? expected : later(decisionBy, expected) }; // the embassy's step sits where it's likely, not where it was planned

  // ---- funding and fees ----
  add({ stage: "funding", step: "accept", title: accepted ? `Offer accepted: ${school}` : `Accept your offer${i.dest.acceptBy ? ` by ${dayLabel(i.dest.acceptBy)}` : ""}`, detail: accepted ? undefined : "Compare your offers, then accept the one you choose.", due: accepted ? null : i.dest.acceptBy, owner: "you", done: accepted || has("funding.accept"), href: "/move#offers", hard: true, cta: accepted ? undefined : "Compare and accept" });
  add({ stage: "funding", step: "plan", title: `Your agents ask ${school} for more funding`, detail: "Aid reconsideration, assistantships and the school's own awards. Drafts wait for you in Messages.", due: shift(S, -120), owner: "agents", done: i.funding.planned || has("funding.plan"), doing: !i.funding.planned, auto: i.funding.planned, href: `/applications/${i.dest.id}#funding` });
  add({ stage: "funding", step: "awards", title: "Outside scholarships for admitted students", detail: "Awards from governments, foundations and companies for your country, field and destination.", due: shift(S, -110), owner: "agents", done: i.funding.awardsChecked || has("funding.awards"), doing: !i.funding.awardsChecked, auto: i.funding.awardsChecked, href: "/move#money" });
  const gap = i.funding.gapUsd;
  add({ stage: "funding", step: "gap", title: gap == null ? "Your funding gap" : gap <= 0 ? "Your costs are covered" : `About ${usd(gap)} a year still to find`, detail: gap == null ? "Your agents are adding up tuition, living costs and aid." : gap > 0 ? "Tuition and living costs, less your aid, your own budget and pledges." : "Tuition and living costs are covered by your aid, budget and pledges.", due: shift(S, -120), owner: "agents", done: gap != null && gap <= 0, doing: gap == null, href: "/move#money" });
  if (i.funding.hasWork || i.funding.sponsorsAdded) {
    const s = i.funding;
    add({ stage: "funding", step: "sponsors", title: s.sponsorsPledged ? `${s.sponsorsPledged} pledge${s.sponsorsPledged === 1 ? "" : "s"} towards your studies` : s.sponsorsSent ? `Asked ${s.sponsorsSent} ${s.sponsorsSent === 1 ? "person" : "people"} you've worked with for support` : s.sponsorsAdded ? "Read and send your emails to the people you've worked with" : "Ask your employer or a former boss to help", detail: s.sponsorsSent ? "Your agents read the replies and tell you." : s.sponsorsAdded ? "Your agents wrote each one from your profile; they go from your own email." : "Many employers fund staff education. Add who to ask; you read every email before it goes.", due: shift(S, -100), owner: "you", done: s.sponsorsSent > 0 || has("funding.sponsors"), href: "/move#sponsors", cta: s.sponsorsAdded ? "Read and send" : "Add who to ask" });
  }
  if (gap != null && gap > 0) add({ stage: "funding", step: "waiver", title: "Ask the school to waive or defer the deposit", detail: "Your agents draft it; it goes on your tap.", due: i.dest.acceptBy ?? shift(S, -100), owner: "agents", done: i.funding.waiverAsked || has("funding.waiver"), href: "/move#money" });
  add({ stage: "fees", step: "deposit", title: FEE_STEPS[0].label, detail: i.funding.waiverAsked ? "Your agents asked the school to waive or defer it." : undefined, due: accepted ? (i.dest.acceptBy ?? shift(S, -90)) : i.dest.acceptBy, owner: "you", done: has("fees.deposit"), href: "/move#money", hard: !!i.dest.acceptBy, cta: "See what's due" });
  add({ stage: "fees", step: "tuition", title: FEE_STEPS[1].label, due: shift(S, -14), owner: "you", done: has("fees.tuition"), waiting: afterAccept, href: "/move#money", cta: "See what's due" });

  // what to show for living costs, on the step that asks for it
  const own = ownRule(dest, i.dest.city || i.dest.school);
  const proof = own ? `${own}. First-year tuition comes on top.` : amount ? `${amount} to live on (${dest.living!.note}), plus your first year's unpaid tuition.` : undefined;

  // ---- the visa ----
  const visaWait = afterAccept || i.usBlocked;
  if (i.usBlocked && dest.key === "us") add({ stage: "visa", step: "suspended", title: "New US student visas are suspended for your nationality", detail: "Read what this means before you pay a deposit.", due: null, owner: "embassy", done: false, waiting: true, official: "https://travel.state.gov/en/newsroom/visas/2026/suspension-of-visa-issuance-to-foreign-nationals-to-protect-the-security-of-the-united-states.html" });
  const expiry = i.passportExpiry && /^\d{4}-\d{2}-\d{2}/.test(i.passportExpiry) ? i.passportExpiry.slice(0, 10) : null;
  const mustLast = S ? shift(S, Math.round((i.months ?? 12) * 30.5) + 183) : null;
  const passportBy = earlier(shift(S, -150), shift(prepBy, -7)); // before anything the visa needs
  if (expiry && mustLast && expiry < mustLast) add({ stage: "visa", step: "passport", title: `Renew your passport: it expires ${dayLabel(expiry)} ${expiry.slice(0, 4)}`, detail: "It should last your whole programme and six months more. Renewals take weeks, so start now.", due: passportBy, owner: "you", done: has("visa.passport"), href: "/profile/chapters/basics", cta: "Update your passport" });
  else if (!expiry) add({ stage: "visa", step: "passport", title: "Check your passport lasts your whole programme", detail: "Add its expiry date and your agents check it. Renewals take weeks.", due: passportBy, owner: "you", done: has("visa.passport"), href: "/profile/chapters/basics", cta: "Add the expiry date" });
  for (const v of visa.steps) {
    const owner: Owner = v.id === "doc" ? "school" : v.id === "granted" ? "embassy" : "you";
    const done =
      (arrived && v.id !== "collect") ||
      has(`visa.${v.id}`) ||
      (v.id === "doc" && (i.docs.has("visa_document") || has("visa.docissued"))) ||
      (v.id === "funds" && i.docs.has("financial") && has("visa.funds")) ||
      (v.id === "granted" && granted);
    const doing = (v.id === "interview" || v.id === "apply" || v.id === "bio") && has("visa.booked");
    const answers = v.id === "form" && i.visaAnswersReady;
    const title = answers ? `${v.label}: your answer sheet is ready` : v.id === "funds" && held ? `Have ${amount} in the account, and leave it there for ${held} days` : v.label;
    const official = v.href ?? (v.id === "granted" ? undefined : v.id === "funds" && dest.living ? dest.living.url : dest.visaUrl || undefined);
    const detail = v.id === "apply" ? `${timing.checked ? "It takes" : "Plan on"} about ${processingWeeks} week${processingWeeks === 1 ? "" : "s"} to decide after your appointment, and about ${waitWeeks} for a slot.` : v.id === "granted" && overdue ? `It was likely by ${dayLabel(expected!)}. Tick it when it comes.` : v.id === "granted" && expected && decisionBy && expected > decisionBy ? `Later than the ${dayLabel(decisionBy)} your agents planned for, at today's times.` : v.id === "funds" ? proof : undefined;
    add({ stage: "visa", step: v.id, title, detail, due: visaDue[v.id] ?? applyBy, owner, done, doing, waiting: visaWait && v.id !== "doc", official, href: "/move#visa", auto: done && !has(`visa.${v.id}`), cta: owner !== "you" ? undefined : answers ? "Open your answers" : v.id === "funds" ? "What counts" : official ? "Open the official page" : "See how" });
  }
  if (dest.key === "us" || visa.steps.some((s) => s.id === "interview")) add({ stage: "visa", step: "practice", title: "Practise your visa interview", detail: "A mock interview with Ivyward AI, with notes on each answer.", due: shift(apptBy, -7), owner: "you", done: i.practiced || has("visa.practice"), waiting: visaWait, href: "/practice?kind=visa", cta: "Practise now" });

  // ---- travel and housing ----
  // they've applied, and the decision is running behind the best time to book: a fare that can move, rather than wait for
  // the visa. before they've applied there's no day to book for, and the visa is what needs them
  const changeable = !granted && applied && behind;
  const flyBy = changeable ? later(bookBy, shift(since ?? i.today, 7)) : granted ? later(bookBy, shift(on("visa.granted"), 7)) : shift(arriveBy, -25);
  add({ stage: "travel", step: "airport", title: i.travel.homeAirport ? `Flying from ${i.travel.homeAirport}` : "Tell your agents where you're flying from", detail: i.travel.homeAirport ? undefined : "Your home airport and when you want to land. Then they watch fares for you.", due: shift(S, -75), owner: "you", done: !!i.travel.homeAirport, waiting: afterAccept, href: "/move#travel", cta: "Add your airport" });
  add({ stage: "travel", step: "options", title: i.travel.flightOptions ? `Flight options${i.travel.cheapest ? ` from ${i.travel.cheapest}` : ""}${arriveBy ? `, landing by ${dayLabel(arriveBy)}` : ""}` : `Your agents look for flights${arriveBy ? ` landing by ${dayLabel(arriveBy)}` : ""}`, detail: "Compared daily; you hear when a fare drops.", due: shift(S, -60), owner: "agents", done: i.travel.flightOptions > 0, doing: i.travel.searching || (!!i.travel.homeAirport && !i.travel.flightOptions), waiting: afterAccept || !i.travel.homeAirport, href: "/move#travel" });
  add({
    stage: "travel",
    step: "flight",
    title: i.travel.awaitingPayment ? "Pay for your flight on the provider's page" : changeable ? "Book a changeable fare" : granted ? "Book your flight" : TRAVEL_STEPS[1].label,
    detail: i.travel.awaitingPayment ? undefined : changeable ? `${overdue ? `Your ${word} hasn't come yet` : `Your ${word} is likely around ${dayLabel(expected!)}`}. A ticket you can change lets you move the date if it's late.` : granted ? undefined : "Your agents keep watching fares until then.",
    due: flyBy,
    owner: "you",
    done: i.travel.flightBooked || has("travel.flight"),
    doing: i.travel.awaitingPayment,
    waiting: afterAccept || (!granted && !changeable && !i.travel.awaitingPayment),
    href: "/move#travel",
    cta: i.travel.awaitingPayment ? "Pay for it" : "Compare flights",
  });
  add({ stage: "travel", step: "housing", title: TRAVEL_STEPS[0].label, detail: i.travel.housingDeadline ? `${school}'s housing applications close ${dayLabel(i.travel.housingDeadline)}.` : "School housing fills early: apply as soon as you accept.", due: i.travel.housingDeadline ?? shift(S, -75), owner: "you", done: has("travel.housing"), waiting: afterAccept, href: "/move#travel", hard: !!i.travel.housingDeadline, cta: "See your options" });
  add({ stage: "travel", step: "stay", title: i.travel.stayOptions ? "First nights near campus: options ready" : "First nights near campus", detail: "Somewhere to stay while you settle, near the school.", due: shift(arriveBy, -21), owner: "agents", done: has("travel.stay"), doing: i.travel.stayOptions > 0, waiting: afterAccept, href: "/move#travel" });
  add({ stage: "travel", step: "pickup", title: i.travel.pickup === "offered" ? `${school} offers an airport pickup` : i.travel.pickup === "none" ? "Getting from the airport" : "Airport pickup", detail: i.travel.pickupNote ?? (i.travel.pickup == null ? "Your agents check whether the school meets new students at the airport." : undefined), due: shift(arriveBy, -14), owner: i.travel.pickup === "offered" ? "you" : "agents", done: has("travel.pickup") || i.travel.pickup === "none", doing: i.travel.pickup == null, waiting: afterAccept, href: "/move#travel", auto: i.travel.pickup === "none", cta: i.travel.pickup === "offered" ? "Sign up" : undefined });
  add({ stage: "travel", step: "arrival", title: TRAVEL_STEPS[2].label, due: shift(arriveBy, -7), owner: "you", done: has("travel.arrival"), waiting: afterAccept, href: "/move#settle", cta: "Plan your arrival" });

  // ---- settling in ----
  add({ stage: "arrival", step: "pack", title: "Your pre-departure pack", detail: "A packing list for the weather, a first-month budget, and how to pay tuition from home.", due: shift(arriveBy, -30), owner: "agents", done: i.settle.packReady, waiting: afterAccept, auto: i.settle.packReady, href: "/move#settle" });
  add({ stage: "arrival", step: "guide", title: `Your ${city} guide`, detail: "Transit, a SIM, a bank, groceries and places near campus.", due: shift(arriveBy, -14), owner: "agents", done: i.settle.guideReady, waiting: afterAccept, auto: i.settle.guideReady, href: "/move#settle" });
  for (const a of arrivalSteps(i.dest.country).filter((x) => x.id !== "first")) add({ stage: "arrival", step: a.id, title: a.label, due: a.id === "register" ? (orient ?? S) : a.within != null ? shift(arriveBy, a.within) : shift(S, a.by ?? 21), hard: a.id === "register" && !!i.orientationDate, owner: "you", done: has(`arrival.${a.id}`), waiting: afterAccept, official: a.href, href: "/move#settle", cta: a.href ? "Open the official page" : "See how" });
  add({ stage: "arrival", step: "work", title: "What your visa lets you work", detail: dest.work, due: S, owner: "you", done: has("arrival.work"), waiting: afterAccept, official: dest.workUrl || undefined, href: "/move#settle", cta: "Read the rules" });
  add({ stage: "arrival", step: "career", title: "A head start on internships", detail: "Recruiting dates, career fairs and a CV in the local format.", due: shift(S, 14), owner: "agents", done: i.settle.careerReady, waiting: afterAccept, auto: i.settle.careerReady, href: "/move#settle" });
  add({ stage: "arrival", step: "events", title: i.settle.events ? `${i.settle.events} ${i.settle.events === 1 ? "thing" : "things"} on in ${city} this week` : `What's on in ${city}`, detail: "Concerts, conferences in your field, career fairs and student groups, every week.", due: shift(arriveBy, -7), owner: "agents", done: false, doing: i.settle.events > 0, waiting: afterAccept, href: "/move#city" });
  add({ stage: "arrival", step: "first", title: "Your first day in class", due: S, hard: !!i.startDate, owner: "you", done: has("arrival.first") || (!!S && S < i.today && has("arrival.register")), waiting: afterAccept, href: "/move#settle" });

  // what the applicant does next: their own open tasks, late ones first, then by date (no date last)
  const open = (t: MoveTask) => t.state === "late" || t.state === "todo";
  const mine = tasks.filter((t) => open(t) && t.owner === "you").sort((a, b) => Number(b.state === "late") - Number(a.state === "late") || (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  const next = mine.slice(0, 3);
  const agentsOn = tasks.filter((t) => t.state === "doing" && t.owner === "agents");
  const tracks = (Object.keys(TRACK_LABEL) as Track[]).map((id) => {
    const xs = tasks.filter((t) => t.track === id);
    return { id, label: TRACK_LABEL[id], done: xs.filter((t) => t.state === "done").length, total: xs.length };
  });
  const target = guessed ? null : (arriveBy ?? S);
  const countdown = target && accepted ? { days: Math.round((ms(target) - ms(i.today)) / DAY), label: city } : null;

  // the one sentence on the boarding pass and the dashboard
  const late = mine.filter((t) => t.state === "late");
  const applyDue = tasks.find((t) => t.key === "visa.apply" || t.key === "visa.form")?.due ?? applyBy;
  const week = mine.filter((t) => t.due && t.due <= shift(i.today, 7)!);
  const things = (n: number, verb: [string, string]) => (n === 1 ? `One thing ${verb[0]}` : `${n} things ${verb[1]}`);
  // some countries let a student in only so long before the course starts
  const opens = dest.enterFrom && S ? shift(earlier(orient, S), dest.key === "uk" && (i.months ?? 12) <= 6 ? -7 : -dest.enterFrom) : null;
  const tooSoon = !!i.arriveBy && !!opens && i.arriveBy < opens && i.today < i.arriveBy;
  const say = (): MoveStatus => {
    if (!accepted) return { tone: "choose", text: i.dest.acceptBy ? `Choose where you're going: ${school} needs your answer by ${dayLabel(i.dest.acceptBy)}.` : "Choose where you're going, and your agents plan the move from there." };
    if (guessed) return { tone: "soon", text: "Add your first day of class, and your plan gets its real dates." };
    if (late.length) return { tone: "late", text: `${things(late.length, ["is", "are"])} late: ${late[0].title}.` };
    if (tooSoon) return { tone: "late", text: `${dest.name.replace(/^t/, "T")} lets you in from ${dayLabel(opens!)}, and you plan to land on ${dayLabel(i.arriveBy!)}. Choose a later day.` };
    if (hold) return { tone: risk === "late" ? "late" : "soon", text: `Put ${hold.amount} in your account now: it has to be there for ${hold.days} days before you apply.` };
    if (risk === "late") return { tone: "late", text: !applied ? `Your ${word} may come after you need to fly. Apply as soon as you can.` : overdue ? `Your ${word} hasn't come yet. Ask where it is, and book a fare you can change.` : `Your ${word} may come after you need to fly. Book a fare you can change.` };
    if (overdue && !gone) return { tone: "soon", text: `Your ${word} was likely by ${dayLabel(expected!)}. Tell your agents when it comes.` };
    if (risk === "tight") return { tone: "soon", text: applied || !applyDue ? `Your ${word} is likely around ${dayLabel(expected!)}: book a fare you can change.` : behind ? `The ${word} timing is tight: apply by ${dayLabel(applyDue)}.` : `Your ${word} is next: apply by ${dayLabel(applyDue)}.` };
    if (week.length) return { tone: "ok", text: `On track. ${things(week.length, ["needs", "need"])} you this week.` };
    return { tone: "ok", text: next[0]?.due ? `On track. Nothing needs you this week; next is ${dayLabel(next[0].due)}.` : "On track. Nothing needs you this week." };
  };
  const status = say();
  return { accepted, startDate: i.startDate, orientation: guessed ? null : orient, arriveBy: guessed ? i.arriveBy : arriveBy, guessed, countdown, tasks, tracks, next, agentsOn, visa: timing, status };
}

// the tasks due soon that the applicant hasn't done: what reminders are about
export function dueSoon(p: MovePlan, today: string, withinDays = 3): MoveTask[] {
  const until = shift(today, withinDays)!;
  return p.tasks.filter((t) => t.owner === "you" && (t.state === "todo" || t.state === "late") && t.due && t.due <= until);
}
