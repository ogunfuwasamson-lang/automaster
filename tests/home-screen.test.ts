import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Decision } from "@/lib/app/decide";
import { soonestFirst, type Ask } from "@/lib/app/home";
import { LOOKS, type Look } from "@/lib/app/looks";
import { brief, type School } from "@/lib/app/shared";
import { agoOf, amountOf, costOf, helloAt, limitNotes } from "@/lib/home-data";
import { CARD_STEPS, closes, homeScreen, onCard, type Card, type HomeApp, type HomeInput, type HomeMatch, type HomeMove, type Part, type Row, type Screen } from "@/lib/home-screen";
import type { StageId } from "@/lib/journey-map";
import { bigOf, crestOf, cutOf, movingTo, NIGHT, pictureOf, placeOf, PLACES, roadAt, STEPS, STOPS, THINGS, thingAt, thingFor, thingOf, SCENES, type Scene } from "@/lib/look-art";
import { homeTurns, type HomeWait } from "@/lib/waiting";

// the signed-in home page, at every stage a student can be at. the schools and people here are made up

const school = (name: string, more: Partial<School> = {}): School => ({ id: name, name: `${name} University`, short: name, city: null, country: "Canada", look: "clocktower", ...more });
const ask = (key: string, more: Partial<Ask> = {}): Ask => {
  const [kind, id] = key.split(":");
  return { key, kind, title: `Do ${key}`, body: null, action: "Open", href: `/applications/${id}`, minutes: 2, urgent: false, school: null, applicationId: null, deadline: null, days: null, alt: null, ...more };
};
const app = (id: string, more: Partial<HomeApp> = {}): HomeApp => ({ id, school: school(id), programme: "MSc Finance", status: "preparing", turn: "agents", day: "2027-01-22", days: 20, sent: null, essays: { total: 2, done: 0 }, form: null, ours: false, running: false, ...more });
const match = (id: string, more: Partial<HomeMatch> = {}): HomeMatch => ({ id, school: school(id), programme: "MSc Finance", chance: { band: "likely", line: "You meet the grade and English rules. One thing is missing: the GRE." }, date: "2027-01-28", days: 26, sure: true, note: null, ...more });
const decision = (id: string, more: Partial<Decision> = {}): Decision => ({ id, kind: "other", title: "", body: null, todo: null, options: [], from: [], free: false, yes: "Yes", no: "No", said: "Saved", link: null, linkLabel: null, site: null, name: null, paper: null, due: null, outcome: null, doubt: false, urgency: 5, school: null, applicationId: null, ...more });

const base: HomeInput = {
  today: "2027-01-02",
  hello: "Good morning",
  name: "Ada",
  stage: "apply",
  agents: { down: false, paused: false, since: null },
  asks: [],
  decisions: {},
  questions: {},
  apps: [],
  matches: [],
  matchesTotal: 0,
  awards: [],
  awardsTotal: 0,
  small: { cv: false, transcript: false, sharpen: 0, basics: false, story: false, gmail: false, chapter: null },
  calendar: 0,
  credits: { balance: 25, free: true },
  finding: null,
  fresh: { programmes: [], awards: [], more: 0 },
  offers: [],
  move: null,
  road: "shortlist",
  working: [],
  did: [],
  didToday: 0,
  report: null,
  coming: [],
  notes: [],
};
const screen = (more: Partial<HomeInput>) => homeScreen({ ...base, ...more });
const part = (s: Screen, id: string): Part | undefined => s.parts.find((p) => p.id === id);
const titles = (s: Screen, id: string) => (part(s, id)?.rows ?? []).map((r) => r.title);
const every = (s: Screen): Row[] => s.parts.flatMap((p) => [...(p.rows ?? []), ...(p.tiles ?? [])]);
const cards = (s: Screen, id = "apps"): Card[] => part(s, id)?.cards ?? [];

describe("before the first application", () => {
  it("opens with the best match, what it takes, and a button that starts it", () => {
    const s = screen({ matches: [match("Halden"), match("Corran"), match("Ashby")] });
    expect(s.kind).toBe("start");
    expect(s.hero.title).toBe("Start with Halden");
    expect(s.hero.lines).toEqual(["MSc Finance in Canada. You meet the grade and English rules.", "It closes in 26 days, and your free credits cover it."]);
    expect(s.hero.act).toEqual({ do: "start", label: "Start this application", applicationId: "Halden" });
    expect(s.hero.also).toEqual({ label: "See it first", href: "/shortlist/Halden" });
    expect(part(s, "matches")).toMatchObject({ title: "More on your shortlist", slot: "wide", more: { href: "/shortlist" } });
    expect(cards(s, "matches").map((c) => [c.school.short, c.programme, c.badge?.text, c.corner?.text, c.now])).toEqual([["Corran", "MSc Finance, Canada", "Likely", "26 days", "Closes on 28 January"], ["Ashby", "MSc Finance, Canada", "Likely", "26 days", "Closes on 28 January"]]);
    // and what starting one sets off, with the promise that matters
    expect(part(s, "how")).toMatchObject({ night: true, rows: [{}, {}, { title: "They fill in the form", detail: "Nothing is sent until you sign" }] });
  });

  it("says what speaks for it only when it does, and never a score", () => {
    for (const chance of [null, { band: null, line: "Add your grades, and we'll say how likely it is." }, { band: "ambitious" as const, line: "They take few of the people who apply." }]) expect(screen({ matches: [match("Halden", { chance })] }).hero.lines[0]).toMatch(/^MSc Finance[^.]*\.$/);
    const s = screen({ matches: [match("Halden"), match("Corran", { chance: null })], apps: [app("Ashby")], fresh: { programmes: [match("Garran")], awards: [], more: 0 } });
    expect(JSON.stringify(s)).not.toMatch(/Fits you|out of 10/);
    expect(cards(screen({ matches: [match("A"), match("B", { chance: null })] }), "matches").map((c) => c.badge)).toEqual([null]);
  });

  it("says a date is the school's only when it is", () => {
    const line = (m: Partial<HomeMatch>) => screen({ matches: [match("Halden", m)] }).hero.lines[1];
    expect(line({ sure: false })).toBe("It may close on 28 January, so check the date, and your free credits cover it.");
    expect(line({ date: null, days: null, note: "No fixed date" })).toMatch(/^It takes applications until places run out/);
    expect(line({ date: null, days: null, note: "Date not out yet" })).toMatch(/^Its closing date isn't out yet/);
    expect(line({ days: 0 })).toMatch(/^It closes today/);
    const card = (m: Partial<HomeMatch>) => cards(screen({ matches: [match("A"), match("B", m)] }), "matches")[0];
    expect(card({ sure: false })).toMatchObject({ corner: null, now: "28 January, check the date" });
    expect(card({ date: null, days: null, note: "No fixed date" }).now).toBe("Open until places run out");
    expect(card({ days: -2 })).toMatchObject({ corner: null, now: "Its date isn't out yet" });
    expect(card({ cost: "About $12,000 a year" }).note).toBe("About $12,000 a year");
  });

  it("asks for a CV before it offers to start, once", () => {
    const s = screen({ matches: [match("Halden")], small: { ...base.small, cv: true }, asks: [ask("setup:1", { title: "Add your CV", href: "/documents" }), ask("setup:2", { title: "Connect Gmail", href: "/settings" })] });
    expect(s.hero.act).toEqual({ do: "go", label: "Add your CV", href: "/documents" });
    expect(s.hero.also?.label).toBe("No CV? Answer a few questions instead");
    expect(every(s).filter((r) => /\bCV\b/.test(r.title))).toEqual([]);
    expect(titles(s, "needs-you")).toEqual(["Connect Gmail"]);
  });

  it("is honest about credits", () => {
    const hero = (balance: number | null, free: boolean) => screen({ matches: [match("Halden")], credits: { balance, free } }).hero;
    expect(hero(4, true)).toMatchObject({ act: { do: "go", label: "Get credits", href: "/credits" } });
    expect(hero(4, true).lines[1]).toBe("It closes in 26 days. Starting takes 10 credits, and you have 4.");
    expect(hero(30, false).lines[1]).toBe("It closes in 26 days. It uses 10 of your 30 credits.");
    expect(hero(null, true).lines[1]).toBe("It closes in 26 days."); // the wallet couldn't be read: no promise
  });

  it("shows the search while it runs, and says so when it found nothing", () => {
    const s = screen({ finding: { planning: false, places: ["Canada", "the UK"], programmes: 12, done: 5 } });
    expect(s).toMatchObject({ kind: "finding", finding: true });
    expect(part(s, "steps")!.steps).toEqual([
      { text: "Read what you told us", state: "done" },
      { text: "Planned a search in Canada and the UK", state: "done" },
      { text: "Reading programme pages, 5 of 12", state: "now" },
    ]);
    expect(screen({ finding: { planning: true, places: [], programmes: 0, done: 0 } }).parts[0].steps![1]).toEqual({ text: "Planning your search", state: "now" });
    const none = screen({});
    expect(none).toMatchObject({ kind: "none", hero: { title: "Nothing fits yet", act: { label: "Change what you want" } } });
    // out of AI, nothing is being looked for: it says that, and not that there are none
    expect(screen({ agents: { ...base.agents, down: true }, finding: { planning: true, places: [], programmes: 0, done: 0 } }).hero.title).toBe("Your agents are resting");
  });
});

describe("applications under way", () => {
  const asks = [ask("run:a", { title: "Add the details Halden's form asks for", school: school("Halden", { look: "blocks" }), applicationId: "a", days: 7, minutes: 3, action: "Add", href: "/profile?tab=details", urgent: true }), ask("draft:b", { title: "Read 2 pieces for Corran", days: 9, applicationId: "b", school: school("Corran") }), ask("setup:1", { title: "Add your transcript", href: "/documents" })];

  it("opens with the first thing that waits for them, in its school's colours", () => {
    const s = screen({ apps: [app("a", { turn: "you" }), app("b"), app("c", { turn: "school", status: "submitted", sent: "2026-12-20" })], asks, working: [{ title: "Writing an essay", detail: "Halden" }], didToday: 4 });
    expect(s.kind).toBe("busy");
    expect(s.hero).toMatchObject({ hello: "Good morning, Ada", title: "Add the details Halden's form asks for", lines: ["About 3 minutes. It closes in 7 days."], act: { do: "go", label: "Add", href: "/profile?tab=details" }, backdrop: { look: "blocks" } });
    expect(part(s, "needs-you")).toMatchObject({ title: "Also your turn", slot: "side", count: 2 });
    expect(titles(s, "needs-you")).toEqual(["Read two essays for Corran", "Add your transcript"]);
    expect(part(s, "needs-you")!.rows![0]).toMatchObject({ detail: "About 2 minutes", due: { text: "closes in 9 days", hot: false } });
    expect(part(s, "agents")).toMatchObject({ title: "One agent at work", night: true, rows: [{ title: "Writing an essay", detail: "Halden" }], foot: { href: "/agents" } });
  });

  it("puts every application on a card: theirs first, then the nearest date, then what the schools have", () => {
    const s = screen({
      apps: [app("sent", { turn: "school", status: "submitted", sent: "2026-12-20" }), app("late", { days: -3 }), app("far", { days: 90 }), app("b"), app("a", { turn: "you", days: 7, status: "packet_approved" }), app("no", { status: "rejected" })],
      asks,
      matches: [match("Garran")],
    });
    expect(part(s, "apps")).toMatchObject({ title: "Your applications", count: 4, slot: "wide" }); // not the one whose date has passed, nor the one turned down
    expect(cards(s).map((c) => [c.key, c.badge?.text, c.corner?.text ?? null, c.now])).toEqual([
      ["app:a", "Your turn", "7 days", "Add the details Halden's form asks for"],
      ["app:b", "Your turn", "20 days", "Read two essays for Corran"],
      ["app:far", "With your agents", "90 days", "Writing your essays"],
      ["app:sent", "With the school", null, "Deciding since 20 December"],
    ]);
    expect(cards(s)[0].corner?.hot).toBe(true);
  });

  it("fills a short row with the next ones to start, and says they aren't started", () => {
    const s = screen({ apps: [app("a")], asks: [asks[0]], matches: [match("Garran", { cost: "About $9,000 a year" }), match("Ashby")], fresh: { programmes: [match("Garran"), match("Eastmere")], awards: [], more: 0 } });
    expect(part(s, "apps")!.count).toBe(1);
    expect(cards(s).slice(1).map((c) => [c.school.short, c.badge?.text, c.now, c.note, c.steps])).toEqual([["Garran", "Not started", "You could start this next", "Closes on 28 January", undefined], ["Ashby", "Not started", "You could start this next", "Closes on 28 January", undefined]]);
    expect(titles(s, "new")).toEqual(["Eastmere University"]); // not shown twice
  });

  it("shows how far each one has got", () => {
    const at = (more: Partial<HomeApp>) => {
      const c = cards(screen({ apps: [app("a", more)] }))[0];
      return [CARD_STEPS[c.steps!.at], c.steps!.part, c.now];
    };
    expect(at({})).toEqual(["Essays", 0, "Writing your essays"]);
    expect(at({ essays: { total: 4, done: 1 } })).toEqual(["Essays", 0.25, "1 of 4 essays approved"]);
    expect(at({ status: "ready_for_review", essays: { total: 2, done: 2 } })[0]).toBe("Sign");
    expect(at({ status: "packet_approved", form: { at: 4, of: 8 } })).toEqual(["Form", 0.5, "On page 4 of 8 of the form"]);
    expect(at({ status: "packet_approved", ours: true })).toEqual(["Form", 0, "A problem on our side. We're on it"]);
    expect(at({ status: "submitted", turn: "school", sent: null })).toEqual(["Answer", 0, "Deciding now"]);
  });

  it("drops a school's name where the card already says it", () => {
    expect(onCard("Add the details Halden's form asks for", "Halden")).toBe("Add the details its form asks for");
    expect(onCard("Read two essays for Halden", "Halden")).toBe("Read two essays");
    expect(onCard("Get ready for your Halden interview", "Halden")).toBe("Get ready for your interview");
    expect(onCard("Halden emailed you", "Halden")).toBe("They emailed you");
    expect(onCard("Read an essay for St. John's (Online)", "St. John's (Online)")).toBe("Read an essay"); // a name with signs in it
  });

  it("says what the agents did when none is at work, and nothing when there's nothing", () => {
    const quiet = screen({ apps: [app("a")], did: [{ text: "Wrote an essay", when: "Halden, 2 hours ago" }], didToday: 1 });
    expect(part(quiet, "agents")).toMatchObject({ title: "What your agents did today", rows: [{ title: "Wrote an essay", detail: "Halden, 2 hours ago" }] });
    expect(part(screen({ apps: [app("a")] }), "agents")).toBeUndefined();
    const long = screen({ apps: [app("a")], working: [{ title: "Reading 2 programmes", detail: "Deadlines, tests, fees and funding, on the schools' own pages" }] });
    expect(part(long, "agents")!.rows![0].detail).toBe("Deadlines, tests, fees and funding"); // one line, cut where it still reads
  });

  it("lists the next dates in order, without the ones that have gone", () => {
    const coming = [{ id: "1", title: "Open day", detail: null, day: "2027-01-10", at: null, href: "/x", away: false, state: "agents" as const }, { id: "2", title: "Old webinar", detail: null, day: "2026-11-15", at: null, href: "/x", away: false, state: "done" as const }];
    const s = screen({ apps: [app("b"), app("a", { day: "2027-01-09", days: 7 }), app("c", { turn: "school", status: "submitted", day: "2027-01-04", days: 2 })], coming });
    expect(titles(s, "dates")).toEqual(["a closes", "Open day", "b closes"]); // one that's already in has no date left to meet
  });

  it("counts everything that waits for them, the first one included", () => {
    expect(screen({ apps: [app("a")], asks }).count).toBe(3);
  });

  it("never asks for the same thing twice", () => {
    const s = screen({ apps: [app("a")], asks: asks.slice(0, 1).concat(asks[2]), small: { ...base.small, transcript: true, sharpen: 2 } });
    expect(every(s).filter((r) => /transcript/i.test(r.title))).toHaveLength(1);
    const keys = every(s).map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("asks a form's one question in its own words, and a long one by its name only", () => {
    const one = ask("ask:a", { title: "Answer a question from Halden's form", applicationId: "a", body: null, minutes: 1, days: 30 });
    expect(screen({ apps: [app("a")], asks: [one], questions: { a: ["Have you studied in Canada before? *"] } }).hero.lines[0]).toBe("“Have you studied in Canada before?”");
    expect(screen({ apps: [app("a")], asks: [one], questions: { a: ["x".repeat(120)] } }).hero.lines[0]).toBe("About a minute. It closes in 30 days.");
  });

  it("has something worth doing on a day with nothing waiting", () => {
    const s = screen({ apps: [app("a")], small: { ...base.small, transcript: true }, calendar: 3 });
    expect(s).toMatchObject({ kind: "quiet", count: 0, hero: { title: "Nothing for you today", act: null } });
    expect(titles(s, "idle")).toEqual(["Add your transcript", "Put your dates on your calendar", "Practise an interview"]);
    expect(part(s, "idle")!.slot).toBe("side");
  });

  it("says what the visa and the money need before there's an offer, in words and not as a day", () => {
    const soon = [{ key: "visa.funds", title: "Have CA$23,448 ready to show", when: "By late April", day: "2027-04-27" }, { key: "visa.doc", title: "Get your letter of acceptance", when: "By mid May", day: "2027-05-18" }];
    const ahead = { title: "Your visa and money for Canada", line: "Check your passport now. Have the money to show by late April", soon };
    const s = screen({ apps: [app("a", { day: "2027-05-01", days: 21 })], today: "2027-04-10", ahead });
    expect(part(s, "idle")!.rows![0]).toMatchObject({ title: ahead.title, detail: ahead.line, href: "/journey#ahead", picture: { thing: "passport" } });
    expect(part(s, "dates")!.rows!.map((r) => [r.title, r.detail, r.picture])).toEqual([
      ["Have CA$23,448 ready to show", "By late April", { thing: "coins" }],
      ["a closes", "MSc Finance", { day: "2027-05-01" }],
      ["Get your letter of acceptance", "By mid May", { thing: "passport" }],
    ]);
    expect(every(screen({ apps: [app("a")], ahead: null })).some((r) => r.href === "/journey#ahead")).toBe(false);
  });
});

describe("when the agents stop", () => {
  it("says it's on our side, and what the student can still do", () => {
    const s = screen({ agents: { down: true, paused: false, since: null }, apps: [app("a"), app("b", { turn: "you", status: "packet_approved", days: 5 })], asks: [ask("draft:a", { title: "Read an essay for Halden", applicationId: "a" })] });
    expect(s).toMatchObject({ kind: "resting", hero: { title: "Your agents are resting", act: null, backdrop: { scene: "asleep" } } });
    expect(s.hero.lines.join(" ")).toMatch(/our side/);
    expect(part(s, "needs-you")?.title).toBe("Don't wait for them");
    // a form the agents fill in on the student's own device waits for the agents too
    expect(cards(s).map((c) => [c.key, c.badge?.text, c.now])).toEqual([["app:a", "Your turn", "Read an essay for Halden"], ["app:b", "Waiting", "The form, signed and next"]]);
  });

  it("a school's yes still comes first", () => {
    const yes = ask("decide:1", { title: "Did Halden admit you?", school: school("Halden") });
    const s = screen({ agents: { down: true, paused: false, since: null }, apps: [app("a")], asks: [yes], decisions: { "decide:1": decision("1", { outcome: "admitted" }) } });
    expect(s.hero.title).toBe("Did Halden admit you?");
    expect(s.hero.act).toMatchObject({ do: "answer" });
  });

  it("when the student paused them, says since when and how to wake them", () => {
    const s = screen({ agents: { down: false, paused: true, since: "2026-12-30" }, apps: [app("a")] });
    expect(s).toMatchObject({ kind: "paused", hero: { title: "Everything's paused", lines: ["You paused your agents on 30 December.", "Nothing is filled in or sent until you wake them."], act: { do: "wake", label: "Wake them up" } } });
    expect(cards(s)[0]).toMatchObject({ badge: { text: "Waiting" }, now: "Two essays, part written" });
    expect(part(s, "agents")).toBeUndefined(); // nobody is at work
  });
});

describe("after a yes", () => {
  const offers = [
    { id: "a", school: school("Halden", { look: "blocks" }), yearUsd: 31000, aidUsd: 0, replyBy: "2027-02-10", replyDays: 39 },
    { id: "b", school: school("Corran", { look: "spire" }), yearUsd: 24500, aidUsd: 8000, replyBy: "2027-01-11", replyDays: 9 },
  ];

  it("puts two offers side by side, the one to answer first leading", () => {
    const s = screen({ stage: "offers", offers, apps: [app("a", { status: "admitted", turn: "you" }), app("b", { status: "admitted", turn: "you" })], asks: [ask("offer:a")] });
    expect(s).toMatchObject({ kind: "offers", hero: { title: "Two yeses. Where will you go?", lines: ["Corran needs your answer in 9 days."], backdrop: { look: "spire" }, act: { href: "/move#offers" } } });
    expect(cards(s, "offers").map((c) => [c.school.short, c.now, c.note, c.corner?.text, c.badge?.text ?? null])).toEqual([["Corran", "$24,500 a year, all in", "After $8,000 of aid", "Answer by 11 Jan", "Costs you less"], ["Halden", "$31,000 a year, all in", "No aid yet", "Answer by 10 Feb", null]]);
    expect(titles(s, "needs-you")).toEqual([]); // the offer itself isn't listed again
  });

  it("names no cheaper one until both costs are known", () => {
    const s = screen({ stage: "offers", offers: [offers[0], { ...offers[1], yearUsd: null }], apps: [app("a", { status: "admitted" })] });
    expect(cards(s, "offers").some((c) => c.badge)).toBe(false);
    expect(cards(s, "offers").find((c) => c.school.short === "Corran")!.now).toBe("Your agents are adding up the costs");
  });

  const move: HomeMove = {
    city: "Toronto", school: "Halden", first: "2027-09-08", days: 112, orientation: "2027-09-01", land: "2027-08-29", from: { code: "LOS", city: "Lagos" }, to: { code: "YYZ", city: "Toronto" },
    next: [{ key: "visa", title: "Apply for the study permit", detail: null, due: "2027-01-20", href: "/move", away: false, late: false }],
    steps: 25, tracks: [{ label: "Money", main: "$27,000 a year to find", status: "needs", href: "/move#money" }, { label: "Visa", main: "Apply by 6 Jan", status: "late", href: "/move#visa" }], feed: [], doing: ["Comparing flights"], offers: 0,
  };
  it("counts the days to the first class, and puts the move's steps first", () => {
    const s = screen({ stage: "move", move, apps: [app("a", { status: "accepted" })], asks: [ask("run:b", { title: "Pay Corran's application fee" })], road: "visa" });
    expect(s).toMatchObject({ kind: "move", hero: { big: { n: 112, label: "days to your first class" }, pass: { from: { code: "LOS" }, to: { code: "YYZ" }, dates: [["Land by", "29 Aug"], ["Orientation", "1 Sep"], ["First class", "8 Sep"]] } } });
    expect(part(s, "needs-you")).toMatchObject({ title: "Your turn this month", foot: { label: "Your whole plan", note: "25 steps" } });
    expect(part(s, "tracks")!.tiles!.map((r) => [r.detail, r.side?.pill?.text])).toEqual([["Money", "Your turn"], ["Visa", "Late"]]);
    expect(every(s).some((r) => r.title === "Pay Corran's application fee")).toBe(true);
  });
  it("keeps another offer to answer in their list, and says who's still deciding when nothing else waits", () => {
    const apps = [app("a", { status: "accepted" }), app("c", { turn: "school", status: "submitted" })];
    const two = screen({ stage: "move", move: { ...move, offers: 1 }, apps, asks: [ask("run:b", { title: "Pay Corran's application fee" })] });
    expect(part(two, "others")).toMatchObject({ title: "Also your turn", count: 2 });
    expect(titles(two, "others")).toEqual(["Pay Corran's application fee", "One more offer to answer"]);
    expect(part(screen({ stage: "move", move, apps }), "others")).toMatchObject({ title: "Your other applications", rows: [{ title: "One still deciding" }] });
  });
  it("opens with the skyline only for the city it's of, and elsewhere with their school's landmark", () => {
    expect(movingTo("Toronto", "blocks")).toEqual({ scene: "city" });
    expect(movingTo("Leeds", "blocks")).toEqual({ look: "blocks" });
    expect(screen({ stage: "move", move: { ...move, city: "Leeds", look: "blocks" }, apps: [app("a", { status: "accepted" })] }).hero.backdrop).toEqual({ look: "blocks" });
  });
  it("asks for the first day while nobody knows it, and never welcomes them to a city they haven't left for", () => {
    const s = screen({ stage: "move", move: { ...move, first: null, orientation: null, land: null, days: null, unknown: true }, apps: [app("a", { status: "accepted" })] });
    expect(s.hero).toMatchObject({ title: "You're going to Toronto", act: { do: "go", label: "Add your first day", href: "/move#start" }, pass: { dates: [] } });
    expect(s.hero.big).toBeUndefined();
  });
  it("after the first class it's a welcome, not a minus number", () => {
    const s = screen({ stage: "move", move: { ...move, days: -3 }, apps: [app("a", { status: "accepted" })] });
    expect(s.hero).toMatchObject({ title: "Welcome to Toronto", act: { label: "Your plan" } });
    expect(s.hero.big).toBeUndefined();
  });
});

describe("every stage", () => {
  const stages: Record<string, Partial<HomeInput>> = {
    start: { matches: [match("A"), match("B")] },
    none: {},
    finding: { finding: { planning: true, places: [], programmes: 0, done: 0 } },
    busy: { apps: [app("a")], asks: [ask("run:a", { applicationId: "a" }), ask("draft:b")] },
    quiet: { apps: [app("a")] },
    down: { apps: [app("a")], agents: { down: true, paused: false, since: null } },
    paused: { apps: [app("a")], agents: { down: false, paused: true, since: null } },
  };
  it("has a title, a way forward and no words the student wouldn't know", () => {
    for (const [name, more] of Object.entries(stages)) {
      const s = screen(more), all = JSON.stringify(s);
      expect(s.hero.title.length, name).toBeGreaterThan(5);
      expect(s.parts.length + (s.hero.act ? 1 : 0), name).toBeGreaterThan(0);
      expect(all, name).not.toMatch(/\bportal\b|\brecon\b|red team|\brunner\b|\bcloser\b|\bprogram\b/i);
      expect(all, name).not.toMatch(/undefined|NaN/);
    }
  });
  it("has one list beside the opening, and at most four boxes under the schools", () => {
    for (const [name, more] of Object.entries(stages)) {
      const s = screen({ awards: [{ id: "1", name: "An award", amount: null, date: null, days: null }], ...more });
      expect(s.parts.filter((p) => p.slot === "side"), name).toHaveLength(1);
      expect(s.parts.filter((p) => p.slot === "third").length, name).toBeLessThanOrEqual(4);
      expect(new Set(s.parts.map((p) => p.id)).size, name).toBe(s.parts.length);
    }
  });
});

describe("what waits for them", () => {
  // the founder's own page, 2 jan 2027: "Read three essays for Georgetown" and "Read four essays for Georgetown"
  it("says which programme, when one school is there twice", () => {
    const at = school("Georgetown");
    const two = [app("a", { school: at, programme: "MS Business Analytics" }), app("b", { school: at, programme: "MS Finance" }), app("c", { school: school("Halden") })];
    const asks = [ask("approve:c", { applicationId: "c", days: 9 }), ask("approve:a", { applicationId: "a", days: 9 }), ask("approve:b", { applicationId: "b" })];
    const s = screen({ apps: two, asks });
    expect((part(s, "needs-you")?.rows ?? []).map((r) => r.detail)).toEqual(["MS Business Analytics", "MS Finance"]);
    expect(screen({ apps: two, asks: [asks[1]] }).hero.lines[0]).toBe("MS Business Analytics.");
    // once, or the other one turned down: how long it takes says more
    for (const apps of [[two[0], two[2]], [two[0], { ...two[1], status: "rejected" }, two[2]]]) expect(part(screen({ apps, asks: asks.slice(0, 2) }), "needs-you")?.rows?.[0].detail).toBe("About 2 minutes");
  });
  const w = (id: string, more: Partial<HomeWait> = {}): HomeWait => ({ id, school: `${id} University`, status: "packet_approved", runnerStatus: "needs_you", reason: "missing", note: null, essaysTotal: 2, essaysApproved: 2, attested: true, ...more });
  const keys = (x: { key: string }[]) => x.map((i) => i.key);

  it("leads with an offer, and puts a missed date and a paused one last", () => {
    expect(keys(homeTurns([w("a", { closed: true }), w("b", { paused: true }), w("c"), w("d", { status: "admitted" })], [{ id: "1", title: "Connect Gmail" }], 2))).toEqual(["offer:d", "run:c", "mail:drafts", "setup:1", "late:a", "paused:b"]);
  });
  it("an application whose date has passed asks only what to do about that", () => {
    const [item] = homeTurns([w("a", { closed: true, status: "ready_for_review", attested: false })]);
    expect(item.title).toBe("a University's date has passed");
  });
  it("lists an essay to read and an interview to get ready for", () => {
    expect(homeTurns([w("a", { status: "preparing", runnerStatus: "idle", essaysApproved: 0, essaysReady: 2 }), w("b", { status: "interview", runnerStatus: "idle" })]).map((x) => x.title)).toEqual(["Read 2 essays for a University", "Get ready for your b University interview"]);
  });
  it("asks once for the people who write references, for the soonest application that's short of them", () => {
    const short = { need: 2, more: 2, sure: true };
    const writing = { status: "preparing", runnerStatus: "idle", essaysApproved: 0, referees: short };
    const items = homeTurns([w("a", { ...writing, closed: true }), w("b", writing), w("c", { ...writing, referees: { need: 1, more: 1, sure: false } })]).filter((x) => x.key.startsWith("referees"));
    expect(items).toMatchObject([{ key: "referees:b", title: "Name two people for your references", body: "b University asks for two. Letters take weeks, so ask early", href: "/applications/b#references" }]);
  });
  it("offers stop being a question once one is accepted", () => {
    expect(homeTurns([w("a", { status: "admitted" }), w("b", { status: "accepted" })])).toEqual([]);
  });

  it("the nearest date comes first. a stopped application counts as a week nearer, one with no date as a month away", () => {
    const order = soonestFirst([ask("draft:a", { days: 12 }), ask("setup:1"), ask("run:b", { days: 15, urgent: true }), ask("late:c", { days: -2 }), ask("draft:d", { days: 60 }), ask("offer:e", { days: 40 })]);
    expect(keys(order)).toEqual(["offer:e", "run:b", "draft:a", "setup:1", "draft:d", "late:c"]);
  });
});

describe("its smaller words", () => {
  it("says how soon something closes, and nothing about a day that's gone", () => {
    expect([0, 1, 9, -1, null].map(closes)).toEqual(["It closes today", "It closes tomorrow", "It closes in 9 days", null, null]);
  });
  it("greets by the time of day in Lagos", () => {
    expect(["T04:00:00Z", "T12:00:00Z", "T17:30:00Z", "T23:30:00Z"].map((t) => helloAt(new Date(`2027-01-02${t}`)))).toEqual(["Good morning", "Good afternoon", "Good evening", "Good morning"]);
  });
  it("says what an award pays in a few words", () => {
    const a = { amount_note: null, amount_usd: null, full_funding: false, sponsor: "The Halden Fund" };
    expect(amountOf({ ...a, full_funding: true })).toBe("Full funding");
    expect(amountOf({ ...a, amount_usd: 12000 })).toBe("Up to $12,000");
    expect(amountOf(a)).toBe("The Halden Fund");
  });
  it("says what a programme costs only when the school's words say what the figure covers", () => {
    expect(costOf({ tuition_usd: 24012, funding_signals: { summary: null, tuition_basis: "a_year" } })).toBe("About $24,000 a year");
    expect(costOf({ tuition_usd: 48000, duration_months: 24, funding_signals: { summary: null, tuition_basis: "whole_programme" } })).toBe("About $24,000 a year");
    expect(costOf({ tuition_usd: 48000, funding_signals: { summary: null, tuition_basis: "whole_programme" } })).toBe("About $48,000 in all");
    expect(costOf({ tuition_usd: 0, funding_signals: { summary: "No tuition fees (a semester contribution applies)" } })).toBe("No tuition fees");
    expect(costOf({ tuition_usd: 24000, funding_signals: null })).toBeNull();
  });
  it("says when something was done without naming an hour", () => {
    const now = new Date("2027-01-02T12:00:00Z");
    expect(["11:59:30", "11:38:00", "11:02:00", "08:10:00"].map((t) => agoOf(`2027-01-02T${t}Z`, now))).toEqual(["just now", "22 minutes ago", "58 minutes ago", "4 hours ago"]);
    expect(agoOf("2027-01-02T11:00:00Z", now)).toBe("an hour ago");
  });
  it("cuts a long line before a bracket, not inside it", () => {
    expect(brief("CAD 23,448 to live on (for one person, outside Quebec, for one year of study)", 46)).toBe("CAD 23,448 to live on");
  });
  it("explains work that waits, and not while everything rests on our side", () => {
    const who = { free: true, pack: true, down: false };
    expect(limitNotes([], who)).toEqual([]);
    expect(limitNotes(["budget: the agents need credits"], who)[0]).toMatchObject({ link: { href: "/unlock" } });
    expect(limitNotes(["hold: busy today", "hold: busy today"], who)[0].text).toBe("Your agents are busy today. 2 tasks carry on tomorrow.");
    expect(limitNotes(["hold: busy today"], { ...who, down: true })).toEqual([]);
  });
});

describe("the road and the pictures", () => {
  const file = (src: string) => existsSync(`public${src}`);
  it("knows every stop, what comes after it, and the end", () => {
    const stops: StageId[] = ["profile", "shortlist", "apply", "submitted", "admitted", "funding", "visa", "fees", "travel", "arrival"];
    expect(STOPS.map((s) => s.id)).toEqual(stops);
    for (const id of stops) {
      const r = roadAt(id);
      expect(r.step, id).toBeLessThan(STEPS.length);
      expect(file(r.picture), id).toBe(true);
    }
    expect(roadAt("visa")).toMatchObject({ step: 3, stop: 6, at: "You're at your visa", next: "your school fees" });
    expect(roadAt("arrival").next).toBeNull();
    expect(roadAt(null)).toMatchObject({ step: 5, stop: 10, at: "You made it", next: null });
  });
  it("has a file for every school look, scene and object", () => {
    for (const look of LOOKS as readonly Look[]) {
      const p = pictureOf({ look });
      expect([p.tall, p.wide, crestOf(look), cutOf(look)].every(file), look).toBe(true);
    }
    for (const scene of Object.keys(SCENES) as Scene[]) {
      const p = pictureOf({ scene });
      expect([p.tall, p.wide].every(file), scene).toBe(true);
    }
    expect(THINGS.filter((t) => !file(thingOf(t)) || !file(bigOf(t)))).toEqual([]);
    expect(file(NIGHT)).toBe(true);
    expect(Object.values(PLACES).filter((p) => !file(p))).toEqual([]);
    for (const region of ["us", "uk", "canada", "europe", "australia_nz"]) expect(file(placeOf(region)!.picture), region).toBe(true);
    expect([placeOf("asia"), placeOf(null)]).toEqual([null, null]);
    for (const kind of ["decide", "sign", "approve", "draft", "ask", "run", "setup", "cv", "basics", "transcript", "doc", "sharpen", "story", "gmail", "chapter", "practice", "mail", "late", "paused", "offer"]) expect(THINGS).toContain(thingFor(kind));
  });
  it("puts the right object beside an update, by where it leads", () => {
    const leads: [string | null, string][] = [["/documents", "docs"], ["/messages?t=1", "envelope"], ["/api/mail/connect", "envelope"], ["/applications/a1", "pen"], ["/shortlist/p1", "telescope"], ["/move#visa", "suitcase"], ["/credits", "coins"], ["/dashboard?chat=open", "chat"], ["/somewhere-new", "bell"], [null, "bell"]];
    expect(leads.map(([href]) => thingAt(href))).toEqual(leads.map(([, thing]) => thing));
  });
});
