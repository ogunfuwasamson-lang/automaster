import { describe, expect, it } from "vitest";
import { guessStart } from "@/lib/ahead";
import { dayLabel, dueSoon, movePlan, shift, type MoveInput, type MovePlan } from "@/lib/move-plan";
import { trackTiles, visaDay, visaNote } from "@/lib/move-ui";

// a rehearsal of everything after an admission, before real offers arrive (2 jan 2027): made-up students go from the yes to
// their first weeks, a day at a time, and the plan is read the way they would read it. it found a decision day that moved on
// a day every day, a warning that ended with "apply as soon as you can" to someone at their desk in class, and bank money
// due a week before applying where the rule is 28 days in the account

type Student = { from: string; school: string; country: string; city: string; start: string; orientation?: string; accepted: string; acceptBy?: string; months?: number; passport?: string };
const STUDENTS: Record<string, Student> = {
  uk: { from: "Ghana", school: "University of Leeds", country: "United Kingdom", city: "Leeds", start: "2027-09-27", orientation: "2027-09-20", accepted: "2027-03-20", acceptBy: "2027-04-30" },
  canada: { from: "Kenya", school: "University of Toronto", country: "Canada", city: "Toronto", start: "2027-09-09", orientation: "2027-09-01", accepted: "2027-04-10", acceptBy: "2027-04-15", months: 16, passport: "2032-02-01" },
  us: { from: "India", school: "Boston University", country: "United States", city: "Boston", start: "2027-09-02", orientation: "2027-08-27", accepted: "2027-04-14", acceptBy: "2027-04-15", months: 20, passport: "2028-06-01" },
  germany: { from: "South Africa", school: "Technical University of Munich", country: "Germany", city: "Munich", start: "2027-10-18", accepted: "2027-05-10", months: 24, passport: "2033-01-01" },
  australia: { from: "Indonesia", school: "University of Melbourne", country: "Australia", city: "Melbourne", start: "2027-07-26", orientation: "2027-07-19", accepted: "2027-03-01", acceptBy: "2027-03-20", months: 24, passport: "2031-01-01" },
  france: { from: "Senegal", school: "Sciences Po", country: "France", city: "Paris", start: "2027-09-06", accepted: "2027-04-20", months: 20, passport: "2031-01-01" },
  netherlands: { from: "Indonesia", school: "TU Delft", country: "Netherlands", city: "Delft", start: "2027-09-06", orientation: "2027-08-30", accepted: "2027-04-20", months: 24, passport: "2031-01-01" },
  ireland: { from: "Nigeria", school: "University College Dublin", country: "Ireland", city: "Dublin", start: "2027-09-13", accepted: "2027-04-20", months: 12, passport: "2031-01-01" },
  nz: { from: "Fiji", school: "University of Auckland", country: "New Zealand", city: "Auckland", start: "2027-07-19", accepted: "2027-02-20", months: 12, passport: "2031-01-01" },
  china: { from: "Pakistan", school: "Tsinghua University", country: "China", city: "Beijing", start: "2027-09-13", accepted: "2027-05-20", months: 24, passport: "2032-01-01" },
  japan: { from: "Vietnam", school: "University of Tokyo", country: "Japan", city: "Tokyo", start: "2027-10-01", accepted: "2027-04-20", months: 24, passport: "2032-01-01" },
};

const planOn = (s: Student, today: string, days: Record<string, string>, more: Partial<MoveInput> = {}): MovePlan => {
  const has = (k: string) => k in days;
  return movePlan({
    today,
    dest: { id: "a", school: s.school, programme: "MSc", country: s.country, city: s.city, status: "accepted", acceptBy: s.acceptBy ?? null, acceptedAt: `${s.accepted}T10:00:00Z` },
    startDate: s.start, orientationDate: s.orientation ?? null, arriveBy: null, months: s.months ?? 12, usBlocked: false,
    passportExpiry: has("visa.passport") ? "2036-01-01" : (s.passport ?? null),
    docs: new Set(has("visa.doc") ? ["visa_document"] : []), marks: new Set(Object.keys(days)), days,
    funding: { planned: true, awardsChecked: true, gapUsd: 0, hasWork: false, sponsorsAdded: 0, sponsorsSent: 0, sponsorsPledged: 0, waiverAsked: false },
    travel: { homeAirport: has("travel.airport") ? "ACC" : null, flightOptions: has("travel.airport") ? 3 : 0, cheapest: "$640", flightBooked: has("travel.flight"), awaitingPayment: false, stayOptions: 2, pickup: "none", pickupNote: null, housingDeadline: null, searching: false },
    settle: { packReady: today > shift(s.start, -40)!, guideReady: today > shift(s.start, -25)!, events: 0, careerReady: today > s.start },
    practiced: has("visa.practice"), visaAnswersReady: true, visaTimes: null,
    ...more,
  });
};

// from the yes to five weeks after the first class. each thing of theirs is done `early` days before it's due; the school and
// the embassy answer on the day the plan gives them, unless `never` holds one back
function walk(s: Student, o: { early?: number; never?: string; until?: string } = {}) {
  const days: Record<string, string> = {}, seen: { day: string; plan: MovePlan }[] = [];
  for (let d = s.accepted; d <= (o.until ?? shift(s.start, 35)!); d = shift(d, 1)!) {
    const plan = planOn(s, d, days);
    seen.push({ day: d, plan });
    for (const t of plan.tasks) {
      if (t.state === "done" || t.state === "waiting" || !t.due || t.key === o.never) continue;
      if (d >= (t.owner === "you" ? shift(t.due, -(o.early ?? 2))! : t.due)) days[t.key] ??= d;
    }
  }
  return { days, seen, last: seen.at(-1)! };
}
const gap = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const all = Object.entries(STUDENTS);

describe("a student who does each thing when it's due", () => {
  it.each(all)("%s: is never told they're late, and ends with nothing left to do", (_, s) => {
    const { seen, last } = walk(s);
    for (const { day, plan } of seen) {
      expect(plan.status.tone, `${day}: ${plan.status.text}`).not.toBe("late");
      expect(plan.tasks.some((t) => t.state === "late"), day).toBe(false);
      expect(dueSoon(plan, day, 3).length, day).toBeLessThanOrEqual(3);
      for (const t of plan.tasks) expect(`${t.title} ${t.detail ?? ""} ${plan.status.text}`).not.toMatch(/undefined|null|NaN|Invalid/);
    }
    expect(last.plan.tasks.filter((t) => t.state !== "done").map((t) => t.key)).toEqual(["arrival.events"]);
  });
  it.each(all)("%s: once they've applied, the decision's day stays where it is", (_, s) => {
    const { seen, days } = walk(s);
    const applied = days["visa.apply"] ?? days["visa.form"], seenOn = days["visa.bio"] ?? days["visa.interview"];
    const after = seen.filter((x) => x.day > applied && x.plan.visa.expected);
    // it may be counted again from the appointment, and never for any other reason
    expect(new Set(after.map((x) => x.plan.visa.expected)).size).toBeLessThanOrEqual(seenOn && seenOn > applied ? 2 : 1);
    for (const x of after) expect(x.plan.status.text).not.toMatch(/apply/i);
  });
  it.each(all)("%s: every link is a government's, or a body that speaks for one", (_, s) => {
    for (const t of planOn(s, s.accepted, {}).tasks) if (t.official) expect(t.official, t.title).toMatch(/^https:\/\/[^/]*(\.gov|gov\.uk|gov\.au|govt\.nz|gouv\.fr|canada\.ca|ind\.nl|government\.nl|irishimmigration\.ie|citizensinformation\.ie|auswaertiges-amt\.de|make-it-in-germany\.com|daad\.de|campusfrance\.org|fmjfee\.com|nhs\.uk|state\.gov|dhs\.gov|visaforchina\.(cn|org))/);
  });
});

describe("the rules with a day in them", () => {
  const due = (k: string, key: string, more: Partial<MoveInput> = {}) => planOn(STUDENTS[k], STUDENTS[k].accepted, {}, more).tasks.find((t) => t.key === key)!.due!;
  const lands = (k: string) => planOn(STUDENTS[k], STUDENTS[k].accepted, {}).arriveBy!;
  it("the uk: the money has been in the account for 28 days on the day they apply", () => {
    const { days } = walk(STUDENTS.uk, { early: 0 });
    expect(gap(days["visa.funds"], days["visa.apply"])).toBeGreaterThanOrEqual(28);
    expect(planOn(STUDENTS.uk, "2027-04-01", {}).tasks.find((t) => t.key === "visa.funds")!.title).toBe("Have £10,827 in the account, and leave it there for 28 days");
  });
  it("arriving: germany gives two weeks to register, the netherlands five days, china a day and then thirty", () => {
    expect(gap(lands("germany"), due("germany", "arrival.address"))).toBeLessThan(14);
    expect(gap(lands("netherlands"), due("netherlands", "arrival.address"))).toBeLessThan(5);
    expect(gap(lands("china"), due("china", "arrival.police"))).toBe(1);
    expect(gap(lands("china"), due("china", "arrival.permit"))).toBeLessThan(30);
  });
  it("the us: they check in with the school by the first day, when the school may end the record of someone who hasn't", () => {
    expect(due("us", "arrival.permit") <= STUDENTS.us.start).toBe(true);
  });
  it("the us and the uk let a student in from a month before, and the plan says so to someone landing sooner", () => {
    const early = planOn(STUDENTS.us, STUDENTS.us.accepted, {}, { arriveBy: "2027-07-10" });
    expect(early.status).toMatchObject({ tone: "late", text: expect.stringContaining("The United States lets you in from 28 Jul, and you plan to land on 10 Jul") });
    expect(planOn(STUDENTS.canada, STUDENTS.canada.accepted, {}, { arriveBy: "2027-07-10" }).status.text).not.toContain("lets you in");
  });
});

describe("when things don't go to plan", () => {
  it("a late yes from the uk: the money goes in now, and applying waits for its 28 days", () => {
    const s = { ...STUDENTS.uk, accepted: "2027-08-10", acceptBy: undefined };
    const p = planOn(s, "2027-08-11", {});
    expect(p.status).toEqual({ tone: "late", text: "Put £10,827 in your account now: it has to be there for 28 days before you apply." });
    const funds = p.tasks.find((t) => t.key === "visa.funds")!.due!, apply = p.tasks.find((t) => t.key === "visa.apply")!.due!;
    expect(gap(funds, apply)).toBeGreaterThanOrEqual(28);
    // once it's in, they count from that day
    const rest = Object.fromEntries(["fees.deposit", "visa.passport", "visa.doc", "visa.tb", "travel.airport", "travel.housing"].map((k) => [k, "2027-08-15"]));
    const later = planOn(s, "2027-08-20", { ...rest, "visa.funds": "2027-08-12" });
    expect(later.visa.applyBy).toBe("2027-09-09");
    expect(later.status.text).toContain("Apply as soon as you can");
  });
  it.each(all)("%s: an answer that hasn't come is asked about, and nobody who has applied is told to apply", (_, s) => {
    const { seen, days } = walk(s, { never: "visa.granted", until: shift(s.orientation ?? s.start, -4)! });
    const applied = days["visa.apply"] ?? days["visa.form"];
    const waiting = seen.filter((x) => x.day > applied && x.plan.visa.overdue && !x.plan.tasks.some((t) => t.state === "late"));
    expect(waiting.length).toBeGreaterThan(5);
    expect(waiting[0].plan.status.text).toMatch(new RegExp(`^Your (visa|permit) was likely by ${dayLabel(waiting[0].plan.visa.expected!)}\\. Tell your agents when it comes\\.$`));
    for (const x of seen.filter((y) => y.day > applied)) expect(x.plan.status.text).not.toMatch(/apply/i);
    // close to the flight it says what to do about it
    expect(seen.at(-1)!.plan.status).toMatchObject({ tone: "late", text: expect.stringMatching(/hasn't come yet\. Ask where it is, and book a fare you can change\./) });
  });
  it("the visa tab and the boarding pass say the same, in every case", () => {
    const s = STUDENTS.uk, o = { country: "the United Kingdom", school: "University of Leeds" };
    const note = (day: string, days: Record<string, string>, more: Partial<Student> = {}) => visaNote(planOn({ ...s, ...more }, day, days), o);
    const tile = (p: MovePlan, today: string) => trackTiles({ plan: p, today, gapUsd: 0, cheapest: null, homeAirport: null, city: "Leeds", events: 0 }).find((t) => t.track === "visa")!;
    expect(note("2027-04-01", {})).toBeNull(); // nothing to do about it yet
    const inTime = { "visa.funds": "2027-06-07" };
    expect(note("2027-07-05", inTime)).toBe("Your visa is next. The United Kingdom takes about 3 weeks to decide after your appointment, and a slot takes about 2 (planning figures until your agents check the published times). Apply by 14 Jul, and the decision is likely by 18 Aug, in time to book your flight.");
    expect(note("2027-08-11", {}, { accepted: "2027-08-10", acceptBy: undefined })).toBe("Put £10,827 in your account now. It has to be there for 28 days before you can apply, so the earliest is 14 Sep. If it runs late, your agents can ask University of Leeds about starting a term later.");
    const applied = { ...inTime, "visa.apply": "2027-07-12" };
    expect(note("2027-07-20", applied)).toBeNull();
    expect(visaDay(planOn(s, "2027-07-20", applied))).toEqual({ label: "Visa decision", value: "about 16 Aug", date: "2027-08-16" });
    expect(tile(planOn(s, "2027-07-20", applied), "2027-07-20")).toMatchObject({ main: "You've applied", detail: "Decision about 16 Aug" });
    expect(note("2027-08-17", applied)).toBe("Your visa was likely by 16 Aug. Tick it here when it comes.");
    expect(visaDay(planOn(s, "2027-08-17", applied))).toMatchObject({ value: "any day now" });
    expect(tile(planOn(s, "2027-08-17", applied), "2027-08-17")).toMatchObject({ detail: "Has it come yet?" });
    expect(note("2027-09-12", applied)).toMatch(/^Your visa was likely by 16 Aug, and it hasn't come\. Ask the embassy or the visa centre where it is/);
    expect(note("2027-09-12", { ...applied, "visa.granted": "2027-08-20" })).toBeNull();
  });
  it.each(all)("%s: on the day they say yes nobody has read the first day yet, and the plan still has its dates", (_, s) => {
    const guess = guessStart(s.country, { term: "fall-2027", today: s.accepted });
    const p = planOn(s, s.accepted, {}, { startDate: null, orientationDate: null, guess });
    expect(p).toMatchObject({ startDate: null, orientation: null, arriveBy: null, countdown: null, guessed: guess });
    expect(p.status).toEqual({ tone: "soon", text: "Add your first day of class, and your plan gets its real dates." });
    for (const t of p.tasks.filter((x) => x.owner === "you" && x.state !== "done")) expect(t.due, t.key).toBeTruthy();
    expect(p.tasks.filter((t) => t.theirs).map((t) => t.key)).toEqual(s.acceptBy ? ["fees.deposit"] : []); // no day of ours passes for the school's
    expect(visaDay(p)).toBeNull();
    // with nothing to go on at all it has steps and no dates, as it used to
    expect(planOn(s, s.accepted, {}, { startDate: null, orientationDate: null }).visa.applyBy).toBeNull();
  });
  it("the first day is guessed from the month in the offer letter, before the term they applied for", () => {
    const o = { term: "fall-2027", today: "2027-03-01" };
    expect(guessStart("United Kingdom", { ...o, intake: "September 2027" })).toBe("2027-09-20");
    expect(guessStart("United Kingdom", { ...o, intake: "January 2028" })).toBe("2028-01-20");
    expect(guessStart("France", { ...o, intake: "Oct 2027 start" })).toBe("2027-10-15");
    expect(guessStart("Canada", { ...o, intake: "Winter 2028" })).toBe("2028-01-08");
    expect(guessStart("Canada", { ...o, intake: "September 2026" })).toBe("2027-09-07"); // gone: the term's own
    expect(guessStart(null, { ...o, term: null })).toBe("2027-09-10");
  });
  it("someone who never ticked the visa isn't warned about it once they're at the school", () => {
    const { days } = walk(STUDENTS.canada, { never: "visa.granted", until: "2027-08-31" });
    const there = planOn(STUDENTS.canada, "2027-09-03", { ...days, "arrival.register": "2027-09-02" });
    expect(there.tasks.find((t) => t.key === "visa.granted")!.state).toBe("done");
    expect(there.status.tone).toBe("ok");
    expect(planOn(STUDENTS.canada, "2027-09-20", days).status.text).not.toMatch(/permit/);
  });
  it("a week behind on everything: what's late is named, and it never piles up into a wall of reminders", () => {
    for (const [, s] of all) {
      const { seen } = walk(s, { early: -7 });
      expect(seen.some((x) => x.plan.status.tone === "late")).toBe(true);
      for (const x of seen) expect(dueSoon(x.plan, x.day, 3).length, x.day).toBeLessThanOrEqual(6);
    }
  });
});
