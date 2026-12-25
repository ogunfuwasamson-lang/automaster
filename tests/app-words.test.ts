/* eslint-disable @typescript-eslint/no-explicit-any */
// how real rows read on a phone: who a conversation is with, what its line says, and why a task is worth doing. emails
// come without subjects, from addresses nobody named, and schools have long names; each still has to read well
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));

import { taskLine } from "@/lib/app/home";
import { messagesView, says, withWhom } from "@/lib/app/inbox";
import { bookOf, brief } from "@/lib/app/shared";

const toronto = { id: "s1", name: "University of Toronto, Rotman School of Management", website: "https://www.rotman.utoronto.ca/mba", at: "2026-12-01" };
const book = bookOf([toronto]);
const letter = (o: object = {}): any => ({ direction: "out", summary: null, subject: null, purpose: null, body: null, status: "draft", to_email: null, from_email: null, from_name: null, ...o });

describe("one line of something longer", () => {
  it("is its first sentence, when that fits", () => {
    expect(brief("We didn't find the school's admission email in your inbox. Upload the letter and your agents start.")).toBe("We didn't find the school's admission email in your inbox");
    expect(brief("Ask Dr. Bello for it. He has a week.")).toBe("Ask Dr. Bello for it");
    expect(brief("The fee is $1.50 a page. Pay it online.")).toBe("The fee is $1.50 a page");
    expect(brief("Heard from them?")).toBe("Heard from them?");
  });
  it("is up to a pause when it doesn't, and nothing at all rather than half of it", () => {
    expect(brief("A mock interview for this programme with Ivyward AI: seven questions, with honest notes on each answer and the stories worth preparing.")).toBe("A mock interview for this programme with Ivyward AI");
    expect(brief("Many employers have an education budget, and people you've worked with may help pay for your studies. Add who to ask.")).toBe("Many employers have an education budget");
    expect(brief("Somebodywroteaverylongsentencewithoutanypauseinitatallandnobodycanreaditonaphoneorelsewhere")).toBeNull();
    for (const x of [null, undefined, "", "   "]) expect(brief(x)).toBeNull();
  });
});

describe("why a task is worth doing", () => {
  it("fits under its title", () => {
    for (const k of ["sign:a", "cv", "sharpen", "doc:a", "basics", "transcript", "story", "gmail", "chapter:work"]) {
      const l = taskLine(k, "A long reason the website has room for, with a second half that a phone doesn't.")!;
      expect(l.length, k).toBeLessThanOrEqual(42);
      expect(l, k).not.toMatch(/[.—]$|website/);
    }
    expect(taskLine("setup:1", "Your agents can't submit without them. Applications close 15 January.")).toBe("Your agents can't submit without them");
    expect(taskLine("approve:a")).toBeNull();
  });
});

describe("who a conversation is with", () => {
  const who = (contact: { email: string | null; name: string | null } | null, messages: any[] = [letter()], people: [string, string][] = []) => withWhom({ school: null, contact, messages }, book, new Map(people));
  it("is the application's school, without its faculty", () => {
    expect(withWhom({ school: book.of(toronto), contact: null, messages: [] }, book, new Map())).toMatchObject({ name: "University of Toronto", school: { id: "s1" } });
  });
  it("finds the school an address belongs to, whichever of its sites it's at", () => {
    expect(who({ email: "Aid@Studentlife.UToronto.ca", name: null })).toMatchObject({ name: "University of Toronto", school: { id: "s1" } });
    expect(who({ email: "someone@gmail.com", name: null })).toEqual({ school: null, name: "someone@gmail.com" }); // nobody's school
  });
  it("names the people they told us about, even at a school they're applying to", () => {
    expect(who({ email: "f.bello@utoronto.ca", name: null }, [letter({ purpose: "reference_request" })], [["f.bello@utoronto.ca", "Dr Funmi Bello"]])).toEqual({ school: null, name: "Dr Funmi Bello" });
    expect(who({ email: "f.bello@utoronto.ca", name: "F. Bello" }, [letter({ purpose: "reference_request" })])).toEqual({ school: null, name: "F. Bello" });
  });
  it("uses the name on the email, else the site, and gives a campus a landmark", () => {
    const from = (name: string | null, email: string) => who({ email, name: null }, [letter({ direction: "in", from_name: name, from_email: email })]);
    expect(from('"Graduate Admissions" via Slate', "apply@grad.example.edu")).toMatchObject({ name: "Graduate Admissions", school: { id: "example.edu", name: "Graduate Admissions" } });
    expect(from("noreply@mail.example.ac.uk", "noreply@mail.example.ac.uk")).toMatchObject({ name: "example.ac.uk" });
    expect(from(null, "aid@fund.example.org")).toEqual({ school: null, name: "example.org" });
    expect(who(null, [])).toEqual({ school: null, name: "A school" });
  });
});

describe("what a conversation's line says", () => {
  it("is what an email means, and what a letter is for", () => {
    expect(says(letter({ direction: "in", summary: "your fee is waived", subject: "RE: Case 00291" }))).toBe("Your fee is waived");
    expect(says(letter({ direction: "in", subject: "Re: FW: Your application" }))).toBe("Your application");
    expect(says(letter({ subject: "Re: Application fee waiver" }))).toBe("Application fee waiver");
    expect(says(letter({ purpose: "reference_request", body: "Dear Dr Bello,\n\nI hope you're well." }))).toBe("Asking for a reference");
    expect(says(letter({ purpose: "other", body: "Dear admissions team,\n\nIs the deadline 15 January? I couldn't find it." }))).toBe("Is the deadline 15 January?");
    expect([says(letter()), says(letter({ direction: "in" }))]).toEqual(["Your email", "An email"]);
  });
  it("then what became of it", async () => {
    const at = (n: number) => `2026-12-${String(n).padStart(2, "0")}T10:00:00Z`;
    const th = (id: string, email: string, messages: any[]) => ({ id, user_id: "u1", subject: null, application_id: null, created_at: at(1), contacts: { email, name: null }, applications: null, messages: messages.map((m, i) => ({ id: `${id}-${i}`, action_needed: null, due_date: null, read_at: null, send_after: null, sent_at: null, last_error: null, ...letter(m) })) });
    S.db = memoryDb({
      applications: [{ id: "a1", created_at: at(1), programs: { schools: toronto } }],
      threads: [
        th("t1", "aid@utoronto.ca", [{ direction: "in", status: "received", summary: "They need your transcript", subject: "Documents", action_needed: "upload your official transcript in the portal", created_at: at(9) }]),
        th("t2", "info@one.example.edu", [{ direction: "in", status: "received", summary: "They got your application", subject: "Received", created_at: at(8) }]),
        th("t3", "ref@gmail.com", [{ status: "draft", purpose: "reference_request", to_email: "ref@gmail.com", created_at: at(7) }]),
        th("t4", "aid@two.example.edu", [{ status: "sent", subject: "Fee waiver", to_email: "aid@two.example.edu", sent_at: at(6), created_at: at(6) }]),
        th("t5", "info@three.example.edu", [{ direction: "in", status: "received", subject: "Hello from us", created_at: at(5) }]),
        th("t6", "t.balogun@marketlane.example", [{ status: "sent", purpose: "sponsor_first", subject: "Help with my studies", to_email: "t.balogun@marketlane.example", sent_at: at(4), created_at: at(4) }]),
      ],
      recommenders: [{ name: "Dr Funmi Bello", email: "Ref@Gmail.com", user_id: "u1" }],
      sponsor_contacts: [{ name: "Tunde Balogun", email: "t.balogun@marketlane.example", user_id: "u1" }], mail_accounts: [], ripcords: [],
    });
    const { items } = await messagesView({ user: { id: "u1" }, sb: S.db } as any);
    expect(items.map((i) => [i.name, i.title, i.detail, i.action?.text ?? null])).toEqual([
      ["University of Toronto", "They need your transcript", null, "Upload your official transcript in the portal"],
      ["example.edu", "They got your application", "You don't need to do anything", null],
      ["Dr Funmi Bello", "Asking for a reference", null, null],
      ["example.edu", "Fee waiver", "Sent to aid@two.example.edu", null],
      ["example.edu", "Hello from us", null, null], // nobody has read it yet, so nobody says it needs nothing
      ["Tunde Balogun", "Help with my studies", "Sent to t.balogun@marketlane.example", null], // someone they asked to sponsor them
    ]);
    expect(items[2]).toMatchObject({ school: null, draft: { failed: false } });
  });
});

beforeEach(() => {
  S.db = memoryDb({});
});
