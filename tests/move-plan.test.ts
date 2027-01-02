import { describe, it, expect } from "vitest";
import { movePlan, dueSoon, shift, weeksOf, type MoveInput } from "@/lib/move-plan";
import { decisionWindow, askDue, heardFrom, windowLine, type WatchApp } from "@/lib/decision-watch";
import { compareOffers, fundingGap, offerRow, type Offer } from "@/lib/offers";
import { destinationFor, roughUsd, ALL_OFFICIAL_SENDERS } from "@/lib/destinations";

const base = (o: Partial<MoveInput> = {}): MoveInput => ({
  today: "2027-05-01",
  dest: { id: "a1", school: "University of Toronto", programme: "MSc Data Science", country: "Canada", city: "Toronto", status: "accepted", acceptBy: "2027-04-15" },
  startDate: "2027-09-08",
  orientationDate: "2027-09-01",
  arriveBy: null,
  months: 16,
  usBlocked: false,
  passportExpiry: "2031-01-01",
  docs: new Set(),
  marks: new Set(),
  funding: { planned: true, awardsChecked: false, gapUsd: null, hasWork: true, sponsorsAdded: 0, sponsorsSent: 0, sponsorsPledged: 0, waiverAsked: false },
  travel: { homeAirport: null, flightOptions: 0, cheapest: null, flightBooked: false, awaitingPayment: false, stayOptions: 0, pickup: null, pickupNote: null, housingDeadline: null, searching: false },
  settle: { packReady: false, guideReady: false, events: 0, careerReady: false },
  practiced: false,
  visaAnswersReady: false,
  ...o,
});
const task = (p: ReturnType<typeof movePlan>, key: string) => p.tasks.find((t) => t.key === key);

describe("the move plan", () => {
  it("works dates back from the first day, and lands a few days before orientation", () => {
    const p = movePlan(base());
    expect(p.arriveBy).toBe("2027-08-29");
    // the visa works back from the best time to book (a month before landing): Canada's planning buffer is 3 weeks
    // for a slot and 8 to decide
    expect(p.visa).toMatchObject({ decisionBy: "2027-07-30", apptBy: "2027-06-04", applyBy: "2027-05-14", waitWeeks: 3, processingWeeks: 8, checked: false });
    expect(task(p, "visa.doc")?.due).toBe("2027-05-07");
    expect(task(p, "visa.apply")?.due).toBe("2027-05-14");
    expect(task(p, "visa.bio")?.due).toBe("2027-06-04");
    expect(task(p, "visa.granted")).toMatchObject({ owner: "embassy", due: "2027-07-30" });
    expect(task(p, "fees.tuition")?.due).toBe("2027-08-25");
    expect(p.countdown).toEqual({ days: 120, label: "Toronto" });
  });

  it("uses the destination's own visa steps and their ids, so old ticks still count", () => {
    const p = movePlan(base({ marks: new Set(["visa.apply", "visa.bio"]) }));
    expect(task(p, "visa.apply")?.state).toBe("done");
    expect(task(p, "visa.bio")?.state).toBe("done");
    expect(p.tasks.some((t) => t.key === "visa.fee")).toBe(false); // the SEVIS fee is a US step
    const us = movePlan(base({ dest: { ...base().dest, country: "United States", city: "Boston" } }));
    expect(task(us, "visa.fee")).toBeTruthy();
    expect(task(us, "visa.practice")).toBeTruthy();
  });

  it("before an offer is accepted, the move waits and the reply comes first", () => {
    const p = movePlan(base({ dest: { ...base().dest, status: "admitted", acceptBy: "2027-05-10" } }));
    expect(p.accepted).toBe(false);
    expect(p.countdown).toBeNull();
    expect(task(p, "funding.accept")).toMatchObject({ state: "todo", due: "2027-05-10", owner: "you" });
    expect(task(p, "travel.flight")?.state).toBe("waiting");
    expect(p.next[0].key).toBe("funding.accept");
  });

  it("marks late tasks and puts them first in what to do next", () => {
    const p = movePlan(base({ today: "2027-07-01" }));
    expect(task(p, "visa.funds")?.state).toBe("late");
    expect(p.next[0].state).toBe("late");
    expect(p.next.every((t) => t.owner === "you")).toBe(true);
  });

  it("gives a week to catch up on what was due before the offer was accepted, and never calls the agents late", () => {
    const p = movePlan(base({ today: "2027-07-01", dest: { ...base().dest, acceptedAt: "2027-06-30T10:00:00Z" } }));
    expect(task(p, "visa.funds")).toMatchObject({ due: "2027-07-07", state: "todo" });
    // a school's own deadline stays where it is
    expect(movePlan(base({ today: "2027-07-01", dest: { ...base().dest, status: "admitted", acceptBy: "2027-06-28", acceptedAt: null } })).tasks.find((t) => t.key === "funding.accept")?.state).toBe("late");
    const agents = movePlan(base({ today: "2027-08-20" })).tasks.filter((t) => t.owner !== "you");
    expect(agents.some((t) => t.state === "late")).toBe(false);
    // before they accept, the week counts from when the offer came
    const pre = movePlan(base({ today: "2027-07-01", passportExpiry: null, dest: { ...base().dest, status: "admitted", acceptBy: "2027-07-20", acceptedAt: null, offerAt: "2027-06-29T09:00:00Z" } }));
    expect(task(pre, "visa.passport")).toMatchObject({ due: "2027-07-06", state: "todo" });
    expect(movePlan(base({ today: "2027-07-10", passportExpiry: null, dest: { ...base().dest, status: "admitted", acceptBy: "2027-07-20", acceptedAt: null, offerAt: "2027-06-29T09:00:00Z" } })).tasks.find((t) => t.key === "visa.passport")?.state).toBe("late");
  });

  it("uses the times the official pages publish, and says when the timing is tight", () => {
    const p = movePlan(base({ today: "2027-04-25", dest: { ...base().dest, acceptBy: null }, visaTimes: { wait: "about 4 weeks", processing: "8 weeks on average" } }));
    expect(p.visa).toMatchObject({ waitWeeks: 4, processingWeeks: 8, checked: true, applyBy: "2027-05-07", risk: "tight" });
    expect(p.status).toEqual({ tone: "soon", text: "Your permit is next: apply by 7 May." });
    expect(task(p, "visa.apply")?.detail).toBe("It takes about 8 weeks to decide after your appointment, and about 4 for a slot.");
    // on time, the flight waits for the permit
    expect(task(p, "travel.flight")).toMatchObject({ title: "Book your flight once the visa is granted", state: "waiting", due: "2027-08-04" });
  });

  it("books a fare that can change when the permit runs behind, and calls it late when it may come after landing", () => {
    const p = movePlan(base({ today: "2027-06-20", dest: { ...base().dest, acceptBy: null } }));
    expect(p.visa.expected).toBe("2027-09-05");
    expect(p.visa.risk).toBe("late");
    expect(task(p, "visa.granted")).toMatchObject({ due: "2027-09-05", detail: "Later than the 30 Jul your agents planned for, at today's times." });
    expect(p.status.tone).toBe("late");
    // before they've applied the permit is what needs them, and not a ticket
    expect(task(p, "travel.flight")).toMatchObject({ title: "Book your flight once the visa is granted", state: "waiting" });
    // once they have, the decision is counted from that day, whatever day it is now
    const applied = (today: string) => movePlan(base({ today, dest: { ...base().dest, acceptBy: null }, marks: new Set(["visa.apply"]), days: { "visa.apply": "2027-06-18" } }));
    for (const day of ["2027-06-20", "2027-07-01"]) {
      expect(applied(day).visa.expected).toBe("2027-09-03");
      expect(task(applied(day), "travel.flight")).toMatchObject({ title: "Book a changeable fare", state: "todo", due: "2027-07-30", detail: expect.stringMatching(/likely around 3 Sep/) });
    }
    // once it's granted, booking is plain
    expect(task(movePlan(base({ today: "2027-06-20", marks: new Set(["visa.granted"]) })), "travel.flight")?.title).toBe("Book your flight");
  });

  it("reads published times in days, weeks or months, and keeps the longest", () => {
    expect(weeksOf("8 weeks on average")).toBe(8);
    expect(weeksOf("about 4 weeks for processing")).toBe(4);
    expect(weeksOf("2-3 weeks")).toBe(3);
    expect(weeksOf("15 working days")).toBe(3);
    expect(weeksOf("45 days")).toBe(7);
    expect(weeksOf("up to 3 months")).toBe(14);
    expect(weeksOf("CAD 150")).toBeNull();
    expect(weeksOf(null)).toBeNull();
  });

  it("gives each of the applicant's tasks one button, and says in a sentence how the move stands", () => {
    const p = movePlan(base({ today: "2027-04-20", passportExpiry: null, dest: { ...base().dest, acceptBy: null } }));
    for (const t of p.tasks.filter((x) => x.owner === "you" && x.step !== "first" && x.state !== "done")) expect(t.cta, t.key).toBeTruthy();
    expect(p.tasks.filter((x) => x.owner === "agents").every((t) => !t.cta)).toBe(true);
    expect(task(p, "visa.passport")?.cta).toBe("Add the expiry date");
    expect(movePlan(base({ dest: { ...base().dest, status: "admitted", acceptBy: "2027-05-10" } })).status).toEqual({ tone: "choose", text: "Choose where you're going: University of Toronto needs your answer by 10 May." });
    const calm = movePlan(base({ today: "2027-03-01", dest: { ...base().dest, acceptBy: null } }));
    expect(calm.status.tone).toBe("ok");
    expect(calm.status.text).toMatch(/^On track\./);
  });

  it("documents and what the agents saw tick tasks on their own", () => {
    const p = movePlan(base({ docs: new Set(["visa_document"]), marks: new Set(["visa.granted"]) }));
    expect(task(p, "visa.doc")).toMatchObject({ state: "done", auto: true });
    expect(task(p, "visa.granted")?.state).toBe("done");
    // a flight waits for the visa; once it's granted, booking is the next step
    expect(task(p, "travel.flight")?.state).not.toBe("waiting");
  });

  it("warns about a passport that won't last the programme, and asks for the date when it's missing", () => {
    expect(task(movePlan(base({ passportExpiry: "2028-06-01" })), "visa.passport")?.title).toMatch(/Renew your passport/);
    expect(task(movePlan(base({ passportExpiry: null })), "visa.passport")?.title).toMatch(/Check your passport/);
    expect(task(movePlan(base({ passportExpiry: "2031-01-01" })), "visa.passport")).toBeUndefined();
  });

  it("flags the US suspension and holds the US visa steps", () => {
    const p = movePlan(base({ usBlocked: true, dest: { ...base().dest, country: "United States", city: "Boston" } }));
    expect(task(p, "visa.suspended")?.state).toBe("waiting");
    expect(task(p, "visa.form")?.state).toBe("waiting");
  });

  it("asks for help from employers only when there's work history, and a deposit waiver only with a gap", () => {
    expect(task(movePlan(base({ funding: { ...base().funding, hasWork: false } })), "funding.sponsors")).toBeUndefined();
    expect(task(movePlan(base()), "funding.sponsors")?.owner).toBe("you");
    expect(task(movePlan(base({ funding: { ...base().funding, gapUsd: 0 } })), "funding.waiver")).toBeUndefined();
    const gap = movePlan(base({ funding: { ...base().funding, gapUsd: 12000 } }));
    expect(task(gap, "funding.gap")?.title).toBe("About $12,000 a year still to find");
    expect(task(gap, "funding.waiver")).toBeTruthy();
  });

  it("shows what the agents are working on, and keys fit the journey's tick format", () => {
    const p = movePlan(base({ travel: { ...base().travel, homeAirport: "LOS" } }));
    expect(p.agentsOn.map((t) => t.key)).toContain("travel.options");
    for (const t of p.tasks) expect(t.step).toMatch(/^[a-z]{2,20}$/);
    expect(new Set(p.tasks.map((t) => t.key)).size).toBe(p.tasks.length);
  });

  it("reminds about tasks due in the next few days", () => {
    const p = movePlan(base({ today: "2027-06-10" }));
    const soon = dueSoon(p, "2027-06-10", 3);
    expect(soon.every((t) => t.owner === "you" && !!t.due && t.due <= "2027-06-13")).toBe(true);
  });
});

describe("the decision watch", () => {
  const app = (o: Partial<WatchApp> = {}): WatchApp => ({ id: "x", school: "UCL", status: "submitted", level: "masters", submittedAt: "2027-01-10T10:00:00Z", deadline: "2027-01-31", lastAskedAt: null, notYetAt: null, ...o });

  it("starts the clock at the later of submission and deadline", () => {
    expect(decisionWindow(app())).toEqual({ from: shift("2027-01-31", 42), to: shift("2027-01-31", 84) });
    expect(decisionWindow(app({ deadline: null }))?.from).toBe(shift("2027-01-10", 42));
    expect(decisionWindow(app({ status: "admitted" }))).toBeNull();
  });

  it("asks once the window opens, every three weeks at most, and backs off after a 'not yet'", () => {
    expect(askDue(app(), "2027-03-01")).toBe(false);
    expect(askDue(app(), "2027-03-20")).toBe(true);
    expect(askDue(app({ lastAskedAt: "2027-03-10" }), "2027-03-20")).toBe(false);
    expect(askDue(app({ lastAskedAt: "2027-02-20" }), "2027-03-20")).toBe(true);
    expect(askDue(app({ notYetAt: "2027-03-15" }), "2027-03-20")).toBe(false);
  });

  it("reads typed answers", () => {
    expect(heardFrom("Not yet")).toBe("not_yet");
    expect(heardFrom("I got in!")).toBe("admitted");
    expect(heardFrom("waitlisted unfortunately")).toBe("waitlisted");
    expect(heardFrom("they rejected me")).toBe("rejected");
    expect(heardFrom("hello")).toBeNull();
    expect(windowLine(app(), "2027-06-01")).toMatch(/may be out/);
  });
});

describe("comparing offers", () => {
  const offer = (o: Partial<Offer> = {}): Offer => ({ id: "o1", school: "University of Toronto", programme: "MSc", country: "Canada", city: "Toronto", status: "admitted", verified: true, aidUsd: 0, tuitionUsd: 30000, livingUsd: null, months: 16, acceptBy: "2027-05-05", startDate: "2027-09-08", usBlocked: false, ...o });

  it("adds tuition and living costs, less aid, over the programme", () => {
    const r = offerRow(offer({ aidUsd: 10000 }), "2027-05-01");
    expect(r.livingSource).toBe("government");
    expect(r.living).toBe(roughUsd(23448, "CAD"));
    expect(r.netYearUsd).toBe(30000 + r.living! - 10000);
    expect(r.years).toBe(1.5);
    expect(r.flags).toContain("Reply due in 4 days");
  });

  it("puts the cheapest first, skips a US offer the applicant can't get a visa for, and says when replies are due", () => {
    const c = compareOffers(
      [offer({ id: "a", aidUsd: 5000 }), offer({ id: "b", school: "Boston University", country: "United States", city: "Boston", tuitionUsd: 20000, livingUsd: 20000, aidUsd: 30000, usBlocked: true, acceptBy: "2027-04-15" }), offer({ id: "c", school: "UCL", country: "United Kingdom", tuitionUsd: 40000, acceptBy: null })],
      "2027-05-01",
    );
    expect(c.rows[0].id).toBe("b"); // cheapest on paper
    expect(c.cheapest).toBe("a"); // but the visa is suspended for them
    expect(c.rows.find((r) => r.id === "b")?.flags[0]).toMatch(/suspended/);
    expect(c.line).toMatch(/University of Toronto costs you the least/);
    expect(c.line).toMatch(/needs your reply in 4 days/);
  });
});

describe("an offer whose tuition isn't known yet", () => {
  const offer = (id: string, tuitionUsd: number | null, o: Partial<Offer> = {}): Offer => ({ id, school: id, programme: "MSc", country: "United Kingdom", city: "Leeds", status: "admitted", verified: true, aidUsd: 12000, tuitionUsd, livingUsd: null, months: 12, acceptBy: null, startDate: null, usBlocked: false, ...o });
  it("has no yearly cost, and nobody is told their year is covered", () => {
    const r = offerRow(offer("Leeds", null), "2027-03-01");
    expect(r).toMatchObject({ netYearUsd: null, totalUsd: null, flags: ["Tuition still being checked"] });
    expect(fundingGap({ netYearUsd: r.netYearUsd, budgetUsd: 20000, pledgesUsd: 0, years: 1 })).toBeNull();
    // nor is one with no living costs, which a US school gives on its own page
    expect(offerRow(offer("Boston University", 30000, { country: "United States", city: "Boston" }), "2027-03-01")).toMatchObject({ netYearUsd: null, flags: ["Living costs still being checked"] });
  });
  it("isn't the cheapest, and keeps another from being called that before it's priced", () => {
    const two = [offer("Leeds", 30000), offer("York", 26000)];
    expect(compareOffers(two, "2027-03-01")).toMatchObject({ cheapest: "York", line: expect.stringMatching(/^York costs you the least/) });
    expect(compareOffers([...two, offer("Kent", null)], "2027-03-01")).toMatchObject({ cheapest: null, line: expect.stringMatching(/^Of those priced so far, York costs you the least/) });
    expect(compareOffers([two[0], offer("Kent", null)], "2027-03-01")).toMatchObject({ cheapest: null, line: expect.stringMatching(/^Leeds: about \$/) });
  });
});

describe("destinations", () => {
  it("knows the school's visa document and the official pages", () => {
    expect(destinationFor("United Kingdom").visaDoc).toBe("CAS");
    expect(destinationFor("USA").visaDoc).toBe("I-20");
    expect(destinationFor("Ghana").key).toBe("other");
    for (const k of ["United States", "United Kingdom", "Canada", "Australia", "Germany", "France", "Ireland", "Netherlands"]) {
      const d = destinationFor(k);
      expect(d.visaUrl).toMatch(/^https:\/\//);
      expect(d.workUrl).toMatch(/^https:\/\//);
    }
    expect(ALL_OFFICIAL_SENDERS).toContain("fmjfee.com");
    expect(roughUsd(100, "XYZ")).toBeNull();
  });
});
