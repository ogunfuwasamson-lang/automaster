// the visa and the money from the moment a student has picked a country, worked back from when courses there usually
// start. passports take weeks, and some governments want the money to have sat in the account for a month: after the offer
// is late to hear it. it's the move plan (lib/move-plan) with nothing in it yet, so the two agree, and once a school says yes
// that plan takes over with the school's own dates. every rule and amount is the one in lib/destinations. pure
import { destinationFor, inMoney, ownRule, roughUsd } from "@/lib/destinations";
import { parseTerm, type Term } from "@/lib/intake";
import { visaSteps } from "@/lib/journey-steps";
import { movePlan, shift, type MoveInput } from "@/lib/move-plan";
import type { Profile } from "@/lib/profile";
import { usStudyBlocked, usSuspensionNote } from "@/lib/us-visa-suspension";
import { countryIso, needsVisa } from "@/lib/visa-need";

export type AheadStep = { key: string; title: string; detail: string | null; day: string | null; when: string; href: string | null; away: boolean; cta: string | null };
export type Ahead = {
  id: string; // "uk"
  country: string; // "the United Kingdom"
  visa: string; // "UK Student visa"
  start: string; // "late September 2027"
  money: { amount: string | null; usd: number | null; note: string; url: string | null } | null;
  steps: AheadStep[];
  blocked: string | null; // no new visas for their nationality: what that means, instead of a timeline
  free: boolean; // no student visa needed there with their passport
};
export type Who = { citizenship?: string | null; otherCitizenship?: string | null; residence?: string | null; passportExpiry?: string | null };

// when teaching usually starts, by country and season. a planning assumption: only its month is ever shown
const STARTS: Record<string, Partial<Record<Term["season"], string>>> = {
  us: { Fall: "08-25", Spring: "01-14", Winter: "01-14", Summer: "05-20" },
  canada: { Fall: "09-07", Spring: "05-05", Winter: "01-08", Summer: "05-05" },
  uk: { Fall: "09-20", Spring: "01-20", Winter: "01-20" },
  germany: { Fall: "10-10", Spring: "04-10", Winter: "10-10", Summer: "04-10" },
  australia: { Fall: "07-26", Spring: "02-24", Winter: "07-26", Summer: "02-24" },
  nz: { Fall: "07-15", Spring: "02-24", Winter: "07-15", Summer: "02-24" },
};
const ANYWHERE: Record<Term["season"], string> = { Fall: "09-10", Spring: "01-20", Winter: "01-20", Summer: "05-15" };

export function startOf(country: string, term: Term | null, today: string): string {
  const key = destinationFor(country).key, t = term ?? { season: "Fall" as const, year: Number(today.slice(0, 4)) };
  const md = STARTS[key]?.[t.season] ?? ANYWHERE[t.season];
  const day = `${t.year}-${md}`;
  return day > today ? day : `${Number(today.slice(0, 4)) + (md > today.slice(5) ? 0 : 1)}-${md}`;
}

// the first day to plan from until the school's own is known: the month the offer letter names ("September 2027"), else the
// term they're applying for
export function guessStart(country: string | null | undefined, o: { intake?: string | null; term?: string | null; today: string }): string {
  const m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(20\d\d)\b/i.exec(o.intake ?? "");
  if (m) {
    const mm = String(MONTHS.findIndex((x) => x.toLowerCase().startsWith(m[1].toLowerCase())) + 1).padStart(2, "0");
    const usual = Object.values(STARTS[destinationFor(country).key] ?? ANYWHERE).find((d) => d.startsWith(mm)) ?? `${mm}-15`;
    if (`${m[2]}-${usual}` > o.today) return `${m[2]}-${usual}`;
  }
  return startOf(country ?? "", parseTerm(o.intake) ?? parseTerm(o.term), o.today);
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// "late September 2027": as exact as a date worked back from a guess can be
export function around(day: string, today?: string): string {
  const d = Number(day.slice(8, 10)), y = day.slice(0, 4);
  return `${d <= 10 ? "early" : d <= 20 ? "mid" : "late"} ${MONTHS[Number(day.slice(5, 7)) - 1]}${today && today.slice(0, 4) === y ? "" : ` ${y}`}`;
}

const weeks = (n: number) => (n === 1 ? "a week" : `${n} weeks`);
const sentence = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
// most german public universities charge none
const tuitionOn = (key: string) => (key === "germany" ? "If your course charges tuition, that comes on top." : "Your first year's unpaid tuition comes on top.");

// how a country is named in a link to its timeline: "uk", "jp"
export function aheadId(country: string | null | undefined): string | null {
  const iso = country ? countryIso(country) : null;
  if (!iso) return null;
  const key = destinationFor(country).key;
  return key === "other" ? iso.toLowerCase() : key;
}

const WANTED = /^visa\.(passport|doc|tb|oshc|insurance|fee|form|apply|bio|interview|granted|collect)$|^travel\.flight$/;
// what a step is called before there's an offer to do it with
const TITLE: Record<string, string> = { "travel.flight": "Book your flight, once the visa is granted", "visa.granted": "Have your decision" };

export function aheadPlan(country: string, o: { place?: string | null; term?: string | null; today: string; who: Who }): Ahead | null {
  const dest = destinationFor(country, o.place);
  if (!countryIso(country)) return null;
  const visa = visaSteps(country), start = startOf(country, parseTerm(o.term), o.today);
  const us = dest.key === "us" ? usStudyBlocked(o.who.citizenship, o.who.otherCitizenship) : null;
  const free = needsVisa({ citizenship: o.who.citizenship, otherCitizenship: o.who.otherCitizenship, residence: o.who.residence }, country) === "No";
  const input: MoveInput = {
    today: o.today,
    dest: { id: "ahead", school: o.place ?? "your school", programme: "", country, city: null, status: "accepted", acceptBy: null },
    startDate: start, orientationDate: null, arriveBy: null, months: null, usBlocked: false, passportExpiry: o.who.passportExpiry ?? null, docs: new Set(), marks: new Set(),
    funding: { planned: false, awardsChecked: false, gapUsd: null, hasWork: false, sponsorsAdded: 0, sponsorsSent: 0, sponsorsPledged: 0, waiverAsked: false },
    travel: { homeAirport: null, flightOptions: 0, cheapest: null, flightBooked: false, awaitingPayment: false, stayOptions: 0, pickup: null, pickupNote: null, housingDeadline: null, searching: false },
    settle: { packReady: false, guideReady: false, events: 0, careerReady: false }, practiced: false, visaAnswersReady: false, visaTimes: null,
  };
  const plan = movePlan(input), applyBy = plan.visa.applyBy;
  const step = (key: string, title: string, detail: string | null, day: string | null, href: string | null, cta: string | null): AheadStep => ({ key, title, detail, day, when: !day || key === "visa.passport" || day <= shift(o.today, 7)! ? "Now" : `By ${around(day, o.today)}`, href, away: !!href && /^https?:/.test(href), cta });
  const waits = `Plan on about ${plan.visa.waitWeeks > 1 ? `${weeks(plan.visa.waitWeeks)} for an appointment and ${weeks(plan.visa.processingWeeks)} to decide` : `${weeks(plan.visa.processingWeeks)} for a decision`}. ${dest.visaUrl ? "The official page" : "The embassy's own page"} has today's times.`;
  const steps = plan.tasks
    .filter((t) => WANTED.test(t.key) && !(free && t.key.startsWith("visa.") && t.key !== "visa.passport"))
    .map((t) => step(t.key, TITLE[t.key] ?? t.title, t.key === "visa.apply" || t.key === "visa.form" ? waits : t.key === "visa.passport" ? (t.detail ?? null) : null, t.due, t.key === "visa.passport" ? (t.href ?? null) : (t.official ?? null), t.key === "visa.passport" ? (t.cta ?? null) : t.official ? "Official page" : null));

  // the money the visa asks to see. where it has to have been there for 28 days, that month comes first
  const own = ownRule(dest, o.place), living = own ? null : dest.living, held = living?.held ?? 0;
  const amount = living ? inMoney(living.amount, living.currency) : null, tuition = tuitionOn(dest.key);
  const ready = dest.key === "germany" ? `Have ${amount} ready, usually in a blocked account` : dest.key === "netherlands" ? `Have ${amount} ready for the university to check` : `Have ${amount} ready to show`;
  const show = free
    ? null
    : { amount, usd: living ? roughUsd(living.amount, living.currency) : null, note: own ? `${own}.` : living ? `${sentence(living.note.split(";")[0])}${/tuition/.test(living.note) ? "" : ` ${tuition}`}` : dest.key === "us" ? "The school says how much when it makes your I-20: usually the first year's tuition and living costs." : "The school or the embassy's own page says how much.", url: living?.url ?? (own ? (dest.living?.url ?? null) : null) };
  if (show)
    steps.push(
      step("visa.funds", held ? `Have ${amount} in the account, and leave it there for ${held} days` : amount ? ready : "Be ready to show how you'll pay for your first year", held ? `Counted back from the day you apply. ${tuition}` : amount ? `For living costs. ${tuition}` : null, held ? (plan.tasks.find((t) => t.key === "visa.funds")?.due ?? null) : shift(applyBy, -21), null, null),
    );
  steps.sort((a, b) => Number(b.key === "visa.passport") - Number(a.key === "visa.passport") || (a.day ?? "").localeCompare(b.day ?? ""));
  // the same official page once: beside the amount, or on the step that's done there
  const seen = new Set([show?.url]), there = (s: AheadStep) => Number(s.key === "visa.apply" || s.key === "visa.interview");
  for (const s of steps.filter((x) => x.away).sort((a, b) => there(b) - there(a))) {
    if (seen.has(s.href)) Object.assign(s, { href: null, away: false, cta: null });
    else seen.add(s.href);
  }
  steps.push({ key: "start", title: "Your course starts", detail: null, day: start, when: `Around ${around(start, o.today)}`, href: null, away: false, cta: null });
  return { id: aheadId(country)!, country: dest.key === "other" ? country : dest.name, visa: visa.name, start: around(start), money: us ? null : show, steps: us ? [] : steps, blocked: us ? usSuspensionNote(us) : null, free };
}

// where they're going, as far as they've said: the countries of their live applications, the furthest along first, then
// the ones on their list, or the single countries among the places they chose
const FAR = ["interview", "waitlisted", "under_review", "submitted", "packet_approved", "ready_for_review", "preparing", "shortlisted"];
const ONE: Record<string, string> = { us: "United States", uk: "United Kingdom", canada: "Canada" };
export function goingTo(apps: { country: string | null; status: string; place?: string | null }[], regions: string[] | null | undefined, most = 3): { country: string; place: string | null }[] {
  const by = new Map<string, { country: string; place: string | null; far: number; n: number }>();
  for (const a of apps) {
    const far = FAR.indexOf(a.status), iso = a.country ? countryIso(a.country) : null;
    if (far < 0 || !iso) continue;
    const was = by.get(iso);
    if (!was) by.set(iso, { country: a.country!, place: a.place ?? null, far, n: 1 });
    else by.set(iso, { ...was, n: was.n + 1, ...(far < was.far ? { far, place: a.place ?? null } : {}) });
  }
  // a list alone says little about where they'll go: how many are there comes before which was added first
  const picked = [...by.values()].sort((a, b) => Math.min(a.far, 7) - Math.min(b.far, 7) || b.n - a.n).slice(0, most);
  if (picked.length) return picked.map(({ country, place, far }) => ({ country, place: far < 7 ? place : null }));
  return (regions ?? []).filter((r) => ONE[r]).slice(0, most).map((r) => ({ country: ONE[r], place: null }));
}

// the timelines for one student, a country they can go to first. `also` is one they asked to see from an application's
// page, when it isn't among the first few
export function aheadFor(f: { apps: { status: string; country: string | null; place?: string | null }[]; profile: Profile; details: Record<string, string | null | undefined>; term?: string | null; today: string }, also?: string | null, most = 3): Ahead[] {
  const { identity, preferences, goals } = f.profile;
  const who: Who = { citizenship: identity.citizenship || f.details.passport_country || null, otherCitizenship: identity.other_citizenship, residence: identity.country_of_residence, passportExpiry: f.details.passport_expiry ?? null };
  const all = goingTo(f.apps, preferences.regions, 30);
  return all
    .filter((g, n) => n < most || aheadId(g.country) === also)
    .flatMap((g) => aheadPlan(g.country, { place: g.place, term: goals.target_term ?? f.term, today: f.today, who }) ?? [])
    .sort((a, b) => Number(!!a.blocked) - Number(!!b.blocked));
}

// the home page's line about it: the first country there's something to do for, and what comes up in the next weeks
export type AheadHome = { title: string; line: string; soon: { key: string; title: string; when: string; day: string }[] };
export function aheadHome(plans: Ahead[], today: string, days = 45): AheadHome | null {
  const p = plans.find((x) => x.steps.length);
  if (!p) return null;
  const has = (key: string) => p.steps.find((s) => s.key === key);
  const money = has("visa.funds");
  const first = [has("visa.passport") ? "Check your passport now" : null, money ? `Have the money to show ${money.when.replace(/^[BN]/, (c) => c.toLowerCase())}` : null].filter(Boolean);
  return {
    title: `Your visa and money for ${p.id === "uk" ? "the UK" : p.id === "us" ? "the US" : p.country}`,
    line: first.join(". ") || "Counted back from your first day",
    soon: p.steps.flatMap((s) => (s.day && s.key !== "visa.passport" && s.key !== "start" && s.day >= today && s.day <= shift(today, days)! ? [{ key: s.key, title: s.title, when: s.when, day: s.day }] : [])),
  };
}
