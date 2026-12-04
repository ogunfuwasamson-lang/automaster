import { describe, it, expect } from "vitest";
import { pickNudge, TEMPLATES, TEMPLATE_DEFS, type AfterNudge } from "@/lib/whatsapp-rules";
import { commandOf, moveText, offersText } from "@/lib/whatsapp-flow";
import { fundingGap } from "@/lib/offers";
import { scrubPersonal } from "@/lib/monid-agent";
import { parseSwitches, DEFAULT_SWITCHES } from "@/lib/move-switch-rules";
import { rankForThem } from "@/agents/city";
import { alwaysAsks } from "@/lib/outbox";
import { FUNDING_PURPOSES } from "@/lib/billing";
import { isMoveAgent } from "@/lib/pricing";
import { guessKind } from "@/lib/doc-kinds";

const input = { apps: [] as { id: string; school: string; status: string; deadline: string | null }[], appDoc: null };
const live = new Set(Object.values(TEMPLATES));

describe("WhatsApp after an admission", () => {
  it("puts an offer's reply date first, then a late move step, then the decision question with taps", () => {
    const after: AfterNudge = {
      reply: { appId: "a1", school: "University of Toronto", date: "2027-04-15", days: 2 },
      step: { key: "visa.book", city: "Toronto", when: "now (it was due 1 Jun)", title: "Book your visa appointment", late: true },
      decision: { appId: "a2", school: "UCL" },
    };
    const first = pickNudge(input, null, "Ada", "2027-04-13", live, after)!;
    expect(first.template).toBe(TEMPLATES.reply);
    expect(first.urgent).toBe(true);
    const second = pickNudge(input, null, "Ada", "2027-04-13", live, { ...after, reply: null })!;
    expect(second.template).toBe(TEMPLATES.step);
    expect(second.params[3]).toBe("book your visa appointment");
    const third = pickNudge(input, null, "Ada", "2027-04-13", live, { decision: after.decision })!;
    expect(third.template).toBe(TEMPLATES.decision);
    expect(third.quickReplies).toEqual(["dec:a2:admitted", "dec:a2:waitlisted", "dec:a2:rejected", "dec:a2:not_yet"]);
  });

  it("only uses templates Meta has approved", () => {
    expect(pickNudge(input, null, "Ada", "2027-04-13", new Set(), { decision: { appId: "a2", school: "UCL" } })).toBeNull();
  });

  it("submits each new template as utility, with an example per parameter", () => {
    for (const name of [TEMPLATES.decision, TEMPLATES.reply, TEMPLATES.step, TEMPLATES.fare, TEMPLATES.sponsor]) {
      const t = TEMPLATE_DEFS.find((x) => x.name === name)!;
      expect(t.category).toBe("UTILITY");
      expect((t.body.match(/\{\{\d\}\}/g) ?? []).length).toBe(t.example.length);
    }
  });

  it("knows the move and offers commands, and words them plainly", () => {
    expect(commandOf("my plan")).toBe("move");
    expect(commandOf("compare offers")).toBe("offers");
    expect(moveText({ city: "Toronto", days: 87, next: [{ title: "Book your visa appointment", due: "2027-06-12" }], agentsOn: ["Your agents look for flights"], accepted: true }, "tryivyward.com")).toContain("87 days to go");
    expect(offersText([{ school: "UCL, London", netYearUsd: 30000, replyDays: 3, status: "admitted" }], "", "tryivyward.com")).toContain("UCL: about $30,000 a year after aid, reply in 3 days");
  });
});

describe("the money after an admission", () => {
  it("spreads pledges over the programme and never goes below zero", () => {
    expect(fundingGap({ netYearUsd: 40000, budgetUsd: 10000, pledgesUsd: 6000, years: 2 })).toBe(27000);
    expect(fundingGap({ netYearUsd: 5000, budgetUsd: 10000, pledgesUsd: 0, years: 1 })).toBe(0);
    expect(fundingGap({ netYearUsd: null, budgetUsd: 10000, pledgesUsd: 0, years: 1 })).toBeNull();
  });

  it("charges a sponsor's first email and a deposit waiver like a funding request, and never lets them go on the agents' say-so", () => {
    expect(FUNDING_PURPOSES).toEqual(expect.arrayContaining(["sponsor_request", "deposit_waiver"]));
    expect(FUNDING_PURPOSES).not.toContain("sponsor_followup");
    for (const p of ["sponsor_request", "sponsor_followup", "offer_decline", "deferral_request", "loci"]) expect(alwaysAsks(p)).toBe(true);
    expect(alwaysAsks("fee_waiver")).toBe(false);
  });

  it("keeps the move's agents on their own allowance", () => {
    for (const a of ["planner", "travel", "city", "visa", "practice", "scam", "sponsor"]) expect(isMoveAgent(a)).toBe(true);
    expect(isMoveAgent("closer")).toBe(false);
  });
});

describe("bookings and privacy", () => {
  it("drops a traveller's personal details from a provider's answer before anything reads or logs it", () => {
    const out = scrubPersonal({ trip_id: "T1", status: "QUOTED", price: { amount: 742 }, travellers: [{ first_name: "Ada", last_name: "Obi", passport_number: "A123", date_of_birth: "1999-01-01", email: "a@x.com" }], payment_url: "https://pay.example/t1" }) as Record<string, unknown>;
    expect(out.trip_id).toBe("T1");
    expect(out.payment_url).toBe("https://pay.example/t1");
    expect(JSON.stringify(out)).not.toMatch(/Ada|Obi|A123|1999-01-01|a@x\.com/);
  });
});

describe("the operator's switches, documents and events", () => {
  it("reads anything odd as on", () => {
    expect(parseSwitches("not json")).toEqual(DEFAULT_SWITCHES);
    expect(parseSwitches({ travel: false, city: "no" }).travel).toBe(false);
    expect(parseSwitches({ travel: false, city: "no" }).city).toBe(true);
  });

  it("files a visa document, a decision, a receipt and a booking by name", () => {
    expect(guessKind("I-20 Ada Obi.pdf", 1)).toBe("visa_document");
    expect(guessKind("CAS statement.pdf", 1)).toBe("visa_document");
    expect(guessKind("visa refusal letter.pdf", 1)).toBe("visa_decision");
    expect(guessKind("SEVIS I-901 receipt.pdf", 1)).toBe("receipt");
    expect(guessKind("e-ticket LOS-YYZ.pdf", 1)).toBe("booking");
  });

  it("shows a student their field's events first, then career and community ones", () => {
    const e = (title: string, kind: "event" | "career" | "community" = "event", tags: string[] = []) => ({ kind, title, starts_at: "2027-09-10T18:00:00Z", venue: null, url: null, price_note: null, tags });
    const ranked = rankForThem([e("Jazz night", "event", ["concert"]), e("Data Science Toronto meetup", "event", ["tech"]), e("Fall career fair", "career"), e("Nigerian Students Association welcome", "community")], "data science");
    expect(ranked[0].title).toBe("Data Science Toronto meetup");
    expect(ranked.at(-1)?.title).toBe("Jazz night");
  });
});
