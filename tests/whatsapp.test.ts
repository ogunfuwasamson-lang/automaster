import { describe, it, expect } from "vitest";
import { clean, codeIn, codeUse, isStart, isStop, linkUrl, masked, newCode, pickNudge, rankNudges, sameNumber, shouldSend, TEMPLATES, weeklySummary } from "@/lib/whatsapp-rules";

const app = (o: Partial<{ id: string; school: string; status: string; deadline: string | null }>) => ({ id: "a1", school: "University of Toronto, St. George", status: "shortlisted", deadline: null, ...o });
const now = new Date("2026-11-26T12:00:00Z");
const contact = { status: "active", phone: "2348012345678", last_sent_at: null, last_sent_key: null };

describe("which WhatsApp update, if any", () => {
  it("a close deadline on something waiting for them comes first, with the date", () => {
    const n = pickNudge({ apps: [app({ id: "s", status: "ready_for_review", deadline: "2026-11-28" }), app({ id: "x", status: "ready_for_review" })], appDoc: null }, null, "Amaka", "2026-11-26");
    expect(n).toMatchObject({ template: TEMPLATES.deadline, params: ["Amaka", "University of Toronto", "28 November 2026"], path: "applications/s", urgent: true, key: "deadline:s:3" });
  });

  it("then an application to sign, a document, an admission to confirm", () => {
    expect(pickNudge({ apps: [app({ status: "ready_for_review" })], appDoc: null }, null, "Amaka", "2026-11-26")).toMatchObject({ template: TEMPLATES.sign, params: ["Amaka", "University of Toronto"], path: null });
    expect(pickNudge({ apps: [app({ status: "preparing" })], appDoc: { appId: "a1", school: "McGill University", deadline: null, label: "IELTS certificate", missing: 2 } }, null, "", "2026-11-26")).toMatchObject({ template: TEMPLATES.doc, params: ["there", "McGill University", expect.stringMatching(/IELTS/)], path: "applications/a1" });
    expect(pickNudge({ apps: [], appDoc: null }, { id: "ad", school: "University of Edinburgh" }, "Amaka", "2026-11-26")).toMatchObject({ template: TEMPLATES.admission, path: "applications/ad" });
    expect(pickNudge({ apps: [app({})], appDoc: null }, null, "Amaka", "2026-11-26")).toBeNull();
  });

  it("keeps parameters to one line", () => {
    expect(clean("a\nb\t c      d")).toBe("a b c d");
  });
});

describe("when to send it", () => {
  const n = { key: "sign:a1", template: TEMPLATES.sign, params: [], path: null, urgent: false };
  const at = { lastActiveAt: "2026-11-20T10:00:00Z", now, localHour: 11 };
  it("sends to someone linked and quiet, in the daytime", () => {
    expect(shouldSend(contact, n, at).ok).toBe(true);
  });
  it("not twice for the same thing, one a day, not while they're using Ivyward, not at night", () => {
    expect(shouldSend({ ...contact, last_sent_key: "sign:a1" }, n, at).why).toBe("already sent this");
    expect(shouldSend({ ...contact, last_sent_at: "2026-11-26T02:00:00Z" }, { ...n, key: "deadline:a1:3" }, at).why).toBe("sent recently");
    expect(shouldSend({ ...contact, last_sent_at: "2026-11-25T10:00:00Z" }, { ...n, key: "deadline:a1:3" }, at).ok).toBe(true);
    expect(shouldSend(contact, n, { ...at, lastActiveAt: "2026-11-26T10:30:00Z" }).why).toBe("active on Ivyward");
    expect(shouldSend(contact, n, { ...at, lastActiveAt: "2026-11-26T07:00:00Z" }).ok).toBe(true);
    expect(shouldSend(contact, n, { ...at, localHour: 22 }).why).toBe("night where they are");
    expect(shouldSend({ ...contact, status: "pending", phone: null }, n, at).why).toBe("not on");
  });
  it("a message that repeats goes as often as it may, days apart", () => {
    const sign = { ...n, repeat: { times: 3, everyDays: 3 } };
    expect(shouldSend(contact, sign, { ...at, history: { count: 1, lastAt: "2026-11-25T10:00:00Z" } }).why).toBe("sent this recently");
    expect(shouldSend(contact, sign, { ...at, history: { count: 1, lastAt: "2026-11-22T10:00:00Z" } }).ok).toBe(true);
    expect(shouldSend(contact, sign, { ...at, history: { count: 3, lastAt: "2026-11-10T10:00:00Z" } }).why).toBe("already sent this");
  });
});

describe("before submission: every kind of stop", () => {
  const live = new Set(Object.values(TEMPLATES));
  const day = "2026-12-06";
  it("a signed application's form comes before signing the next, with the right message for what it needs", () => {
    const apps = [app({ id: "r", status: "ready_for_review" })];
    const q = rankNudges({ apps, appDoc: null }, null, "Amaka", day, live, {}, { form: { appId: "s", school: "McGill University", kind: "questions", count: 2, deadline: null } });
    expect(q[0]).toMatchObject({ key: "questions:s", template: TEMPLATES.questions, params: ["Amaka", "McGill University", "2"], quickReplies: ["questions"] });
    expect(q[1]).toMatchObject({ key: "sign:r", appId: "r", repeat: { times: 3, everyDays: 3 } });
    const c = rankNudges({ apps: [], appDoc: null }, null, "Amaka", day, live, {}, { form: { appId: "s", school: "McGill University", kind: "check", deadline: "2026-12-10" } });
    expect(c[0]).toMatchObject({ key: "check:s", template: TEMPLATES.check, path: "applications/s", urgent: true });
  });
  it("questions before an essay, twice at most: it's written without them in the end", () => {
    const essay = { appId: "e", school: "University of Toronto", count: 4, deadline: "2027-01-15" };
    const r = rankNudges({ apps: [], appDoc: null }, null, "Amaka", day, live, {}, { essay });
    expect(r[0]).toMatchObject({ key: "essay:e", template: TEMPLATES.essay, params: ["Amaka", "University of Toronto", "4 short answers"], quickReplies: ["questions"], urgent: false, repeat: { times: 2 } });
    expect(rankNudges({ apps: [], appDoc: null }, null, "Amaka", day, live, {}, { essay: { ...essay, count: 1, deadline: "2026-12-10" } })[0]).toMatchObject({ params: ["Amaka", "University of Toronto", "one short answer"], urgent: true });
  });
  it("deadlines on every open application, at 14, 7, 3 and 1 days", () => {
    const at = (d: string) => rankNudges({ apps: [app({ id: "p", status: "preparing", deadline: d })], appDoc: null }, null, "Amaka", day, live)[0]?.key;
    expect(at("2026-12-20")).toBe("deadline:p:14");
    expect(at("2026-12-13")).toBe("deadline:p:7");
    expect(at("2026-12-09")).toBe("deadline:p:3");
    expect(at("2026-12-07")).toBe("deadline:p:1");
    expect(at("2026-12-30")).toBeUndefined();
  });
  it("credits, a submission and the Sunday summary, each when there is one", () => {
    const r = rankNudges({ apps: [], appDoc: null }, null, "Amaka", day, live, {}, { credits: true, submitted: { appId: "x", school: "University of Ghana" }, weekly: { week: day, summary: "2 being written", next: "add your transcript" } });
    expect(r.map((x) => x.template)).toEqual([TEMPLATES.credits, TEMPLATES.submitted, TEMPLATES.weekly]);
    expect(r[0]).toMatchObject({ path: "credits", repeat: { times: 2, everyDays: 4 } });
    expect(rankNudges({ apps: [], appDoc: null }, null, "Amaka", day, new Set(), {}, { credits: true })).toEqual([]);
  });
  it("the shortlist message only while nothing has been started from it", () => {
    expect(rankNudges({ apps: [app({}), app({ id: "b" })], appDoc: null }, null, "Amaka", day, live)[0]).toMatchObject({ key: "shortlist:2", repeat: { times: 2, everyDays: 7 } });
    expect(rankNudges({ apps: [app({}), app({ id: "b", status: "preparing" })], appDoc: null }, null, "Amaka", day, live).some((x) => x.template === TEMPLATES.shortlist)).toBe(false);
  });
  it("the Sunday summary says where things stand, and the next step", () => {
    expect(weeklySummary([{ status: "shortlisted" }, { status: "shortlisted" }, { status: "preparing" }, { status: "ready_for_review" }], "Sign your McGill application")).toEqual({ summary: "2 on your shortlist, 1 being written, 1 ready to sign", next: "sign your McGill application" });
    expect(weeklySummary([], "Add your CV")).toBeNull();
    expect(weeklySummary([{ status: "preparing" }], null)).toBeNull();
  });
});

describe("linking and stopping", () => {
  it("codes read back from what they send", () => {
    const c = newCode(() => 0.5);
    expect(c).toMatch(/^IVY-[A-HJ-NP-Z2-9]{8}$/);
    expect(newCode()).not.toBe(newCode());
    expect(codeIn(`Hi Ivyward, my code is ${c}`)).toBe(c);
    expect(codeIn("hi ivy 7k2q9")).toBe("IVY-7K2Q9");
    expect(codeIn("hello")).toBeNull();
    expect(decodeURIComponent(linkUrl(c))).toBe(`https://wa.me/2349110312103?text=Hi Ivyward, my code is ${c}`);
  });
  it("a code links once, and an old short one can't move an account that's already on a number", () => {
    const at = (code: string, status: string, phone: string | null) => ({ code, status, phone });
    expect(codeUse(at("IVY-7K2Q9", "pending", null), "234803")).toBe("link");
    expect(codeUse(at("IVY-7K2Q9", "active", "234803"), "251911")).toBe("refuse"); // someone else's phone
    expect(codeUse(at("IVY-7K2Q9", "active", "234803"), "234803")).toBe("same"); // Connect tapped twice
    expect(codeUse(at("IVY-7K2Q9", "stopped", "234803"), "234803")).toBe("link"); // back on after STOP
    expect(codeUse(at("IVY-7K2Q9ABC", "active", "234803"), "251911")).toBe("link"); // a new code from Settings
    expect(codeUse(null, "234803")).toBe("refuse");
  });
  it("knows the same phone written two ways", () => {
    expect(sameNumber("0803 123 4567", "2348031234567")).toBe(true);
    expect(sameNumber("+251 91 123 4567", "251911234568")).toBe(false);
    expect(sameNumber("", "2348031234567")).toBe(false);
  });
  it("STOP and START, and a masked number", () => {
    expect(isStop("STOP")).toBe(true);
    expect(isStop(" stop. ")).toBe(true);
    expect(isStop("please don't stop helping")).toBe(false);
    expect(isStart("Start")).toBe(true);
    expect(masked("2349110312103")).toBe("+234 ••• 2103");
  });
});
