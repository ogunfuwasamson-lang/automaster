/* eslint-disable @typescript-eslint/no-explicit-any */
// what the agents ask the applicant, on a phone (lib/app/decide), and what the bell and their phone say when a school
// writes (lib/reply-notice). the same rows are answered on the website (components/decisions)
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";
import { questions, samples } from "./app-samples";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, gone: [] as string[], jobs: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/queue", async (real) => ({ ...(await real<object>()), enqueue: async (j: { task: string }) => void S.jobs.push(j.task) }));
vi.mock("@/lib/events", () => ({ logEvent: async () => "e", recordOutcome: async () => {} }));
vi.mock("@/lib/notify", () => ({ notify: async () => {}, resolve: async (_: string, key: string) => void S.gone.push(key) }));

import { askAbout, decisionOf, factOf, inOrder, type DecisionRow } from "@/lib/app/decide";
import { threadView } from "@/lib/app/inbox";
import { settingsView } from "@/lib/app/you";
import { appsBehind } from "@/lib/app/shared";
import { HEARD_OPTIONS } from "@/lib/decision-watch";
import { decideAt, decidesIn, wordsFor } from "@/lib/decision-words";
import { recordDecision } from "@/lib/decisions";
import { CAPABILITY_LABEL, PHONE_LABEL, PHONE_MODE, USER_SETTABLE } from "@/lib/dial";
import { ELSEWHERE, WAITING } from "@/lib/followups";
import { categoryOf, kindOf } from "@/lib/push-rules";
import { replyNotice } from "@/lib/reply-notice";
import type { Home, Talk } from "@/lib/app/contract";

const school = { id: "s1", name: "University of Eastmere, Alder School", short: "Eastmere", city: null, country: null, look: "eastmere" } as unknown as NonNullable<Parameters<typeof decisionOf>[1]>;
const row = (kind: string, o: Partial<DecisionRow> = {}): DecisionRow => ({ id: "q1", kind, title: "A question", summary: null, payload: {}, urgency: 5, application_id: "a1", ...o });
const heard = (decision: string, o: Partial<DecisionRow> = {}, p: object = {}) => decisionOf(row("record_decision", { ...o, payload: { decision, thread: "t1", proved: true, ...p } }), school);

describe("a question on a phone", () => {
  it("says what the school decided, and asks whether that's right", () => {
    expect([heard("admitted"), heard("interview"), heard("waitlisted"), heard("rejected")].map((d) => d.title)).toEqual(["Eastmere said yes", "Eastmere wants to meet you", "You're on Eastmere's waiting list", "Eastmere said no"]);
    const d = heard("admitted", { summary: "They offer you a place. · to do: Reply in your account · by 2027-05-01" }, { due: "2027-05-01" });
    expect(d).toMatchObject({ yes: "That's right", no: "Not right", link: "/messages?t=t1", linkLabel: "Open the email", due: "2027-05-01", outcome: "admitted", doubt: false, free: false, options: [] });
    expect([d.body, d.todo]).toEqual(["They offer you a place.", "Reply in your account"]); // the date is said by itself
  });
  it("never states a decision we couldn't trace to the school", () => {
    const d = heard("admitted", { summary: "They offer you a place. We couldn't confirm this email really came from University of Eastmere: check before you act on it." }, { proved: false });
    expect(d).toMatchObject({ title: "Is this really from Eastmere?", doubt: true, yes: "Yes, it's from them", no: "No, it isn't", body: "They offer you a place." });
    // a question written before we kept `proved`: its words are enough
    expect(heard("rejected", { summary: "No. We couldn't confirm this email really came from evil.example: check before you act on it." }, { proved: undefined }).doubt).toBe(true);
    expect(askAbout(d).body).toBe("We couldn't trace the email. Check it first");
  });
  it("shows a form's own address before a yes", () => {
    const d = decisionOf(row("fill_form", { title: "Register you for: Open evening?", summary: "From an email by Eastmere.", payload: { link: "https://www.events.eastmere.example/a?b=1", linkLabel: "Look at the form first", what: "register_event", name: "open evening", why: "You can ask about aid" } }), school);
    expect(d).toMatchObject({ title: "Register you for this event?", name: "Open evening", site: "events.eastmere.example", yes: "Yes, fill it in", no: "No", linkLabel: "Look at the form first" });
    expect(d.body).toBe("You can ask about aid. Your agents fill it in with your name and contact details and, if it asks, your studies and documents.");
    expect(askAbout(d)).toMatchObject({ title: "Register you for this event?", body: "Open evening", action: "Answer", href: "/dashboard?decide=q1", key: "decide:q1", kind: "decide" });
  });
  it("sends back what the website would: an id for a decision, the words for a fact", () => {
    const check = decisionOf(row("decision_check", { title: "Heard from University of Eastmere?", payload: { options: HEARD_OPTIONS.map((o) => o.label), ids: HEARD_OPTIONS.map((o) => o.id) } }), school);
    expect(check.title).toBe("Heard from Eastmere?");
    expect(check.options).toEqual(HEARD_OPTIONS.map((o) => ({ value: o.id, label: o.label })));
    const fact = decisionOf(row("fact_confirm", { title: "Which year did you finish?", application_id: null, payload: { options: ["2016", "2017"] } }));
    expect(fact).toMatchObject({ options: [{ value: "2016", label: "2016" }, { value: "2017", label: "2017" }], free: true, school: null, title: "Which year did you finish?", name: null });
  });
  it("turns what two papers disagree about into a question, and knows which paper settles it", () => {
    expect(factOf("Trove enterprise campaign volume")).toEqual({ title: "Which one is right?", name: "Trove enterprise campaign volume", paper: null });
    expect(factOf("which year did you finish?")).toEqual({ title: "Which year did you finish?", name: null, paper: { kind: "degree_certificate", label: "Scan your certificate" } });
    expect(factOf("IELTS overall score").paper?.kind).toBe("test_score");
    expect(factOf("Final CGPA").paper?.kind).toBe("transcript");
    expect(factOf("Date of birth").paper?.kind).toBe("passport");
    expect(factOf("Company name at Trove").paper).toBeNull(); // no passport settles that
  });
  it("names the school once, and short", () => {
    const title = (t: string) => decisionOf(row("school_action", { title: t }), school).title;
    expect(title("University of Eastmere, Alder School: send your transcript")).toBe("Send your transcript");
    expect(title("University of Eastmere: pay the deposit")).toBe("Pay the deposit");
    expect(title("Tell University of Eastmere you're coming")).toBe("Tell Eastmere you're coming");
  });
  it("uses the website's buttons for everything else", () => {
    for (const k of ["school_action", "destination_advice", "us_visa_suspension", "confirm_acceptance", "decline_others", "find_more"]) {
      const d = decisionOf(row(k), school);
      expect([d.yes, d.no, d.said], k).toEqual(wordsFor(k));
      expect(d.yes, k).not.toBe("Approve");
    }
  });
  it("puts a school's yes first, what holds something up next, and advice last", () => {
    const mk = (id: string, kind: string, urgency: number, payload: object = {}) => decisionOf(row(kind, { id, urgency, payload }), school);
    const all = [mk("form", "fill_form", 7, { name: "x" }), mk("yes", "record_decision", 9, { decision: "admitted" }), mk("odd", "record_decision", 9, { decision: "admitted", proved: false }), mk("tip", "destination_advice", 4), mk("no", "record_decision", 5, { decision: "rejected" })];
    const own = (key: string) => ({ ...askAbout(all[0]), key });
    expect(inOrder(own("sign:a"), [own("draft:b")], all).map((a) => a.key)).toEqual(["decide:yes", "sign:a", "decide:form", "decide:odd", "draft:b", "decide:tip", "decide:no"]);
    expect(inOrder(null, [], [])).toEqual([]);
  });
  it("has an address of its own, which the app and its alerts read", () => {
    expect(decidesIn(decideAt("3f2a-b"))).toBe("3f2a-b");
    expect(decidesIn("/dashboard")).toBeNull();
    expect(decidesIn(null)).toBeNull();
  });
});

describe("Ada's questions, which the app is drawn and tested with", () => {
  // the rows lib/inbox, lib/followups and lib/decision-watch-server would write
  const rows: DecisionRow[] = [
    row("record_decision", { id: "q-eastmere", title: "Eastmere University: you were admitted", urgency: 9, application_id: "eastmere", summary: "They'd love to have you this September, with $15,000 a year towards your fees. · to do: Say yes or no in your account · by 2027-05-01", payload: { decision: "admitted", due: "2027-05-01", thread: "eastmere", proved: true } }),
    row("fill_form", { id: "q-form", title: "Register you for: Offer-holder evening?", urgency: 7, application_id: "northfield", summary: "From an email by Northfield.", payload: { link: "https://events.northfield.example/offer-holders", linkLabel: "Look at the form first", what: "register_event", name: "Offer-holder evening", why: "It's online, on 14 April at 18:00, and you can ask about aid." } }),
    row("decision_check", { id: "q-heard", title: "Heard from Halden University of Technology?", urgency: 3, application_id: "halden", summary: "They usually write by the end of March. Tell your agents what they said and they'll plan the next step.", payload: { options: HEARD_OPTIONS.map((o) => o.label), ids: HEARD_OPTIONS.map((o) => o.id) } }),
  ];
  it("are what the server makes of the rows the agents write", () => {
    questions.forEach((q, i) => expect(decisionOf({ ...rows[i], title: i === 2 ? `Heard from ${q.school!.name.split(",")[0]}?` : rows[i].title }, q.school)).toEqual(q));
  });
  it("wait on Home in the server's own order", () => {
    const home = samples["home@asked"] as Home, spring = samples["home@spring"] as Home;
    const order = inOrder(spring.lead, spring.next, home.decisions, home.today);
    expect([home.lead, ...home.next]).toEqual(order);
    expect((samples["messages/eastmere@asked"] as Talk).asks).toEqual([askAbout(home.decisions[0], home.today)]);
  });
});

describe("a school has written", () => {
  const says = (kind: string, o: object = {}, proved = true) => replyNotice({ kind, ...o }, "Eastmere University, Alder School", proved);
  it("uses the same words for a yes and a no: the phone may be locked, or in someone else's hand", () => {
    expect(says("decision_admit")).toEqual(says("decision_reject"));
    expect(says("decision_admit")).toEqual(says("decision_waitlist"));
    expect(says("decision_admit")).toMatchObject({ title: "Eastmere has decided", urgent: true });
  });
  it("doesn't repeat what another notice says, or ring for a receipt", () => {
    expect(says("fee_waiver_reply", { waiver: "granted" })).toBeNull();
    expect(says("fee_waiver_reply", { waiver: "denied" })?.title).toBe("Eastmere answered about its fee");
    expect(says("submission_receipt")).toBeNull();
    expect(says("marketing")).toBeNull();
  });
  it("is urgent only when there's a date", () => {
    expect(says("document_request")?.urgent).toBe(false);
    expect(says("document_request", { due_date: "2027-01-08" })?.urgent).toBe(true);
  });
  it("never speaks for the school when the email couldn't be traced to it", () => {
    for (const k of ["decision_admit", "interview_invite", "aid_offer", "action_required"]) expect(says(k, {}, false), k).toMatchObject({ title: "An email says it's from Eastmere", urgent: false });
  });
  it("reaches the phone with buttons that fit", () => {
    const n = (dedupe_key: string, href: string | null = null) => ({ dedupe_key, href, kind: "followup" });
    expect([kindOf(n("decide:q1")), kindOf(n("reply:t1:interview_invite")), kindOf(n("send:a1:fee_waiver")), kindOf(n("followup-help:f1"))]).toEqual(["replies", "replies", "yours", "yours"]);
    expect(categoryOf(n("followup:f1", decideAt("q1")))).toBe("FORM"); // may we fill in this form: answered there and then
    expect(categoryOf(n("followup:f1", "/applications/a1"))).toBe("OPEN");
    expect(categoryOf(n("send:a1:fee_waiver", "/messages?m=m1"))).toBe("DRAFT");
    expect(categoryOf(n("decide:q1", decideAt("q1")))).toBe("OPEN"); // a decision is read before it's answered
  });
});

describe("where the questions show", () => {
  const user = { id: "u1", email: "ada@example.com" };
  const auth = () => ({ sb: S.db, user }) as any;
  const schools = { id: "s1", name: "University of Eastmere, Alder School", city: "Eastmere", country: "United Kingdom" };
  beforeEach(() => {
    S.gone = [];
    S.jobs = [];
    S.db = memoryDb({
      applications: [{ id: "a1", user_id: "u1", status: "under_review", program_id: "p1", created_at: "2026-12-01", target_deadline: null, programs: { name: "MBA", schools } }],
      threads: [{ id: "t1", user_id: "u1", application_id: "a1", subject: "Your application", created_at: "2027-04-01", contacts: null, applications: { status: "under_review", programs: { name: "MBA", schools } }, messages: [{ id: "m1", direction: "in", subject: "Your place", body: "Dear Ada", summary: "They offer you a place", status: "sent", from_email: "a@eastmere.example", sent_at: "2027-04-01T08:00:00Z", created_at: "2027-04-01T08:00:00Z" }] }],
      approvals: [
        { id: "q1", user_id: "u1", application_id: "a1", kind: "record_decision", title: "Eastmere: you were admitted", summary: "They offer you a place", status: "pending", urgency: 9, payload: { decision: "admitted", thread: "t1", proved: true } },
        { id: "q2", user_id: "u1", application_id: "a1", kind: "record_decision", title: "From another conversation", summary: "x", status: "pending", urgency: 5, payload: { decision: "rejected", thread: "t9", proved: true } },
        { id: "q3", user_id: "u1", application_id: "a1", kind: "decision_check", title: "Heard from Eastmere?", summary: "x", status: "pending", urgency: 3, payload: { options: ["Admitted"], ids: ["admitted"] } },
        { id: "q4", user_id: "u1", application_id: "a1", kind: "fill_form", title: "Fill in this form for you: Scholarship form?", summary: "x", status: "pending", urgency: 7, payload: { link: "https://eastmere.example/f", what: "fill_form", name: "Scholarship form", why: null } },
      ],
      followups: [
        { id: "f1", application_id: "a1", title: "Scholarship form", status: "needs_you", event_start: null, result_note: WAITING, created_at: "4" },
        { id: "f2", application_id: "a1", title: "Survey", status: "needs_you", event_start: null, result_note: `${ELSEWHERE}forms.other.example, which isn't the school's own site`, created_at: "3" },
        { id: "f3", application_id: "a1", title: "Webinar", status: "queued", event_start: "2027-04-09T16:00:00Z", result_note: null, created_at: "2" },
        { id: "f4", application_id: "a1", title: "Open day", status: "skipped", event_start: null, result_note: "you said no", created_at: "1" },
      ],
      mail_accounts: [],
      events: [],
    });
  });
  it("in the conversation the email is in, with where each form stands", async () => {
    const t = (await threadView(auth(), "t1"))!;
    expect(t.asks.map((a) => a.key)).toEqual(["decide:q1", "decide:q4"]);
    expect(Object.fromEntries(t.dates.map((d) => [d.title, d.note]))).toEqual({ "Scholarship form": "Waits for your yes", Survey: "Opens on forms.other.example, not the school's own site. Look before you use it", Webinar: "Your agents are on it", "Open day": "You said no" });
    expect(JSON.stringify(t)).not.toContain("https://forms.other.example"); // named, never linked
  });
  it("and beside the updates about them, in their school's colours", async () => {
    const m = await appsBehind(S.db as any, "u1", ["/applications/a1#sign", decideAt("q1"), "/messages?t=t1", decideAt("someone-elses"), null]);
    expect([...m]).toEqual([["/applications/a1#sign", "a1"], [decideAt("q1"), "a1"], ["/messages?t=t1", "a1"]]);
  });
  it("and stop asking once the applicant has told us themselves", async () => {
    expect(await recordDecision("u1", "a1", "admitted", {}, "user")).toEqual({ ok: true });
    const by = Object.fromEntries(S.db.tables.approvals.map((a) => [a.id, a.status]));
    expect(by).toEqual({ q1: "cancelled", q2: "pending", q3: "cancelled", q4: "pending" }); // an email saying the opposite still deserves a look
    expect(S.gone).toEqual(["decide:q1", "decide:q3"]);
  });
});

describe("how much the agents do by themselves, on a phone", () => {
  it("has a few words for everything they can set, and for each way to set it", () => {
    for (const [id, modes] of Object.entries(USER_SETTABLE)) {
      expect(PHONE_LABEL[id], id).toBeDefined();
      expect(PHONE_LABEL[id].name.length, id).toBeLessThanOrEqual(26); // a menu shares the row
      expect(PHONE_LABEL[id].help.length, id).toBeLessThanOrEqual(38);
      for (const m of modes) expect(PHONE_MODE[m], `${id} ${m}`).toBeTruthy();
      expect(CAPABILITY_LABEL[id], id).toBeDefined();
    }
    expect(Object.keys(PHONE_LABEL)).toEqual(Object.keys(USER_SETTABLE));
  });
  it("starts from what the website starts from", async () => {
    S.db = memoryDb({ grants: [{ user_id: "u1", capability: "email.new_contact", mode: "approve", undo_seconds: null }], profiles: [{ id: "u1", fee_envelope_cents: 5000 }], mail_accounts: [], app_installs: [] });
    const s = await settingsView({ sb: S.db, user: { id: "u1", email: "ada@example.com" } } as any).catch((e: Error) => e);
    if (s instanceof Error) throw s;
    expect(s.agents.find((a) => a.id === "email.new_contact")).toMatchObject({ name: "Write to schools first", mode: "approve", choices: [{ id: "auto_undo", label: "With undo" }, { id: "approve", label: "Ask me first" }, { id: "deny", label: "Never" }] });
    expect(s.feeLimit).toBe(50);
  });
});
