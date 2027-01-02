import { describe, it, expect } from "vitest";
import { movePlan, type MoveInput } from "@/lib/move-plan";
import { moneyView, parseMoney } from "@/lib/move-money";
import { feedLine, feedLines, whenLabel, type FeedEvent } from "@/lib/move-feed";

const input = (o: Partial<MoveInput> = {}): MoveInput => ({
  today: "2027-04-20",
  dest: { id: "a1", school: "University of Toronto", programme: "MSc", country: "Canada", city: "Toronto", status: "accepted", acceptBy: "2027-05-10" },
  startDate: "2027-09-08",
  orientationDate: "2027-09-01",
  arriveBy: null,
  months: 16,
  usBlocked: false,
  passportExpiry: "2031-01-01",
  docs: new Set(),
  marks: new Set(),
  funding: { planned: true, awardsChecked: true, gapUsd: 27000, hasWork: true, sponsorsAdded: 1, sponsorsSent: 0, sponsorsPledged: 0, waiverAsked: true },
  travel: { homeAirport: "LOS", flightOptions: 2, cheapest: "USD 768", flightBooked: false, awaitingPayment: false, stayOptions: 0, pickup: null, pickupNote: null, housingDeadline: "2027-06-01", searching: false },
  settle: { packReady: false, guideReady: false, events: 0, careerReady: false },
  practiced: false,
  visaAnswersReady: false,
  ...o,
});

describe("the money view", () => {
  const view = (o: Partial<Parameters<typeof moneyView>[0]> = {}) =>
    moneyView({ plan: movePlan(input()), country: "Canada", city: "Toronto", tuitionUsd: 38000, livingUsd: 21000, aidUsd: 12000, budgetUsd: 20000, pledgesUsd: 0, years: 1.5, gapUsd: 27000, depositUsd: null, waiverAsked: true, visaFees: [{ what: "Study permit", amount: "CAD 150" }, { what: "Biometrics", amount: "CAD 85" }], cheapestFlight: { price: 768, currency: "USD" }, ...o });

  it("puts what's due in date order, and says where to find an amount it doesn't know", () => {
    const v = view();
    expect(v.rows.map((r) => r.key)).toEqual(["deposit", "visa", "housing", "flight", "tuition", "living"]);
    expect(v.rows.find((r) => r.key === "deposit")).toMatchObject({ date: "2027-05-10", amount: "On your offer" });
    expect(v.rows.find((r) => r.key === "deposit")?.note).toMatch(/asked to waive/);
    expect(v.rows.find((r) => r.key === "tuition")).toMatchObject({ amount: "$26,000 a year", note: "$38,000 less $12,000 aid, paid on the school's own page, by the day it gives." });
    expect(v.rows.find((r) => r.key === "living")?.amount).toBe("about $1,750 a month");
    expect(v.rows.find((r) => r.key === "flight")?.amount).toBe("about $768");
  });

  it("adds up the visa's fees in their own currency, with a rough dollar figure", () => {
    const visa = view().rows.find((r) => r.key === "visa")!;
    expect(visa.amount).toBe("CAD 235");
    expect(visa.what).toBe("The permit's fees");
    expect(visa.note).toMatch(/^Study permit CAD 150, Biometrics CAD 85, about \$\d+0\. Paid on the government's own site\.$/);
    expect(view({ visaFees: [] }).rows.find((r) => r.key === "visa")?.amount).toBe("Being checked");
  });

  it("sums the year, spreads pledges over the programme, and explains proof of funds", () => {
    const v = view({ pledgesUsd: 3000 });
    expect(v.year).toEqual({ tuition: 38000, living: 21000, total: 59000, aid: 12000, budget: 20000, pledges: 2000, gap: 27000 });
    expect(v.proof).toMatch(/CAD 23,448 to live on/);
    expect(view({ country: "United States" }).proof).toMatch(/I-20/);
    expect(view({ country: "Ghana" }).proof).toBeNull();
  });

  it("reads amounts written the ways official pages write them", () => {
    expect(parseMoney("CAD 150")).toEqual({ amount: 150, currency: "CAD" });
    expect(parseMoney("150 CAD")).toEqual({ amount: 150, currency: "CAD" });
    expect(parseMoney("£524")).toEqual({ amount: 524, currency: "GBP" });
    expect(parseMoney("US$185")).toEqual({ amount: 185, currency: "USD" });
    expect(parseMoney("AUD 2,000")).toEqual({ amount: 2000, currency: "AUD" });
    expect(parseMoney("free")).toBeNull();
    expect(parseMoney(undefined)).toBeNull(); // a fee noted without its amount
  });
});

describe("what the agents did", () => {
  const now = new Date("2026-12-04T09:00:00Z");
  const ev = (action: string, context: Record<string, unknown>, at = "2026-12-04T06:10:00Z"): FeedEvent => ({ action, actor: "agent:travel", context, created_at: at });

  it("says each piece of work in plain words, with when", () => {
    expect(feedLine(ev("travel.found", { low: { price: 768, currency: "USD" } }), now, "Toronto")).toEqual({ what: "Found flights to Toronto, from $768", note: "Your agents check fares every morning", when: "06:10", href: "/move#travel" });
    expect(feedLine(ev("email.drafted", { purpose: "sponsor_request", messageId: "m1" }, "2026-12-03T15:00:00Z"), now, "Toronto")).toMatchObject({ what: "Wrote your email to someone you've worked with", when: "Yesterday", href: "/messages?m=m1" });
    expect(feedLine(ev("funding.admit_scholarships", { added: 1 }, "2026-12-02T10:00:00Z"), now, "Toronto")).toMatchObject({ what: "Found 1 scholarship for admitted students", when: "2 Dec" });
    expect(feedLine(ev("travel.price_drop", { was: 801, now: 768 }), now, "Toronto")).toMatchObject({ what: "A fare dropped to $768", note: "It was $801" });
  });

  it("leaves out what isn't worth a line, and repeats", () => {
    expect(feedLine(ev("email.drafted", { purpose: "fee_waiver" }), now, "Toronto")).toBeNull();
    expect(feedLine(ev("city.week", { shown: 0 }), now, "Toronto")).toBeNull();
    expect(feedLine(ev("move.settings", {}), now, "Toronto")).toBeNull();
    const lines = feedLines([ev("travel.found", { low: { price: 768, currency: "USD" } }, "2026-12-04T06:10:00Z"), ev("travel.found", { low: { price: 768, currency: "USD" } }, "2026-12-03T06:10:00Z"), ev("visa.prepared", { fees: 2, documents: 4 }, "2026-12-04T05:40:00Z")], now, "Toronto");
    expect(lines.map((l) => l.what)).toEqual(["Found flights to Toronto, from $768", "Checked the visa steps, fees and documents"]);
    expect(lines[1].note).toBe("From the official pages: 2 fees, 4 documents");
  });

  it("labels times like a person would", () => {
    expect(whenLabel("2026-12-04T06:10:00Z", now)).toBe("06:10");
    expect(whenLabel("2026-12-03T23:59:00Z", now)).toBe("Yesterday");
    expect(whenLabel("2026-11-28T10:00:00Z", now)).toBe("28 Nov");
  });
});
