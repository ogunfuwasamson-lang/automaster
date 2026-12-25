// the small readings behind the phone apps' screens: which paper says what, who somebody is to them, what an answer is
// about, and what they asked for before a new version. each one says nothing rather than guess
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({
  db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>,
  profile: { preferences: { regions: ["ca"], avoid: ["Teaching degrees"] }, goals: { fields: ["Payments"] } } as Record<string, Record<string, unknown>>,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => ({ user: { id: "u1" }, sb: S.db }) }));
vi.mock("@/lib/events", () => ({ logEvent: async () => "e", recordOutcome: async () => {} }));
vi.mock("@/lib/budget", () => ({ userPlan: async () => ({ plan: { name: "Free", maxRegions: 2 } }) }));
vi.mock("@/lib/kickoff", () => ({ startShortlist: async () => false }));
vi.mock("@/lib/profile-store", () => ({ updateProfile: async (_: string, f: (p: typeof S.profile) => typeof S.profile) => void (S.profile = f(S.profile)) }));

import { NextRequest } from "next/server";
import { askedFor } from "@/lib/app/applications";
import { sourcesOf } from "@/lib/app/decide";
import { aboutNotice, officialAt, whoTheyAre } from "@/lib/app/inbox";
import { likelyAsks, signedAs } from "@/lib/app/you";
import { askedAbout, cardsFor } from "@/lib/ask-cards";
import { decisionWindow } from "@/lib/decision-watch";
import { docState } from "@/lib/doc-data";
import { roundNote, roundOf } from "@/lib/practice";
import { levelOf } from "@/lib/profile";
import { GET as talks } from "@/app/api/interview/history/route";
import { POST as choose } from "@/app/api/profile/preferences/route";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
beforeEach(() => {
  S.db = memoryDb({});
});

describe("two papers that disagree", () => {
  it("says which paper has which, whichever way round it's told", () => {
    expect(sourcesOf("Your CV says 2016 and your transcript says 2017.", ["2016", "2017"])).toEqual(["Your CV", "Your transcript"]);
    expect(sourcesOf("Your CV says 2016 and your transcript says 2017.", ["2017", "2016"])).toEqual(["Your transcript", "Your CV"]);
    expect(sourcesOf("It's 2016 on your CV, and 2017 on your degree certificate.", ["2016", "2017"])).toEqual(["Your CV", "Your degree certificate"]);
    expect(sourcesOf("Your résumé has Ada Okafor, your passport has Ada C. Okafor.", ["Ada Okafor", "Ada C. Okafor"])).toEqual(["Your CV", "Your passport"]);
  });
  it("says nothing when it isn't clear", () => {
    expect(sourcesOf("We found 2016 and 2017.", ["2016", "2017"])).toEqual([null, null]);
    expect(sourcesOf("Your CV says 2016, then 2017 further down.", ["2016", "2017"])).toEqual([null, null]); // the same paper twice
    expect(sourcesOf("Your CV says 2016.", ["2016", "2017"])).toEqual([null, null]);
    expect(sourcesOf(null, ["2016", "2017"])).toEqual([null, null]);
    // a year inside a longer number isn't that year
    expect(sourcesOf("Your CV says 20161 and your transcript says 2017.", ["2016", "2017"])).toEqual([null, null]);
  });
});

describe("has it been read yet", () => {
  it("is being read for a minute, and waiting when the agents can't", () => {
    expect(docState({ status: "extracted", extracted: { summary: "A CV." } }, true)).toBe("read");
    expect(docState({ status: "failed", extracted: { error: "Password-protected.", unreadable: true } }, false)).toBe("failed");
    expect(docState({ status: "uploaded", extracted: null }, false)).toBe("reading"); // just added
    expect(docState({ status: "extracting", extracted: { error: "AI is paused until 9:00" } }, false)).toBe("reading"); // its turn has come
    expect(docState({ status: "uploaded", extracted: { error: "AI is paused until 9:00" } }, false)).toBe("waiting"); // its turn was missed
    expect(docState({ status: "uploaded", extracted: null }, true)).toBe("waiting"); // nobody can read right now
  });
});

describe("a level nobody expected", () => {
  it("reads as the usual one", () => {
    const of = (l: unknown) => levelOf({ goals: { study_level: l as never } });
    expect([of("phd"), of(null), of("certificate"), of("constructor")]).toEqual(["phd", "masters", "masters", "masters"]);
    expect(decisionWindow({ status: "submitted", level: "certificate" as never, submittedAt: "2026-12-01", deadline: null })).toEqual({ from: "2027-01-12", to: "2027-02-23" });
  });
});

describe("who and where", () => {
  it("calls an address official only on the school's own site", () => {
    expect(officialAt("admissions@eastmere.edu", "https://www.eastmere.edu/mba")).toBe(true);
    expect(officialAt("mba@grad.eastmere.edu", "https://eastmere.edu")).toBe(true);
    expect(officialAt("eastmere.admissions@gmail.com", "https://eastmere.edu")).toBe(false);
    expect(officialAt("admissions@eastmere-edu.com", "https://eastmere.edu")).toBe(false);
    for (const [email, site] of [[null, "https://eastmere.edu"], ["a@eastmere.edu", null], ["", ""]] as const) expect(officialAt(email, site)).toBe(false);
  });
  it("says who somebody is to them", () => {
    expect(whoTheyAre({ name: "Femi", relationship: "manager", organization: "Marketlane" })).toBe("Your manager at Marketlane");
    expect(whoTheyAre({ name: "Femi", relationship: "former_boss", organization: null })).toBe("A former boss");
    expect(whoTheyAre({ name: "Bello", relationship: "other", title: "Senior lecturer", organization: "Eastgate" })).toBe("Senior lecturer, Eastgate");
    expect(whoTheyAre({ name: "Bello", relationship: null, organization: null })).toBeNull();
    expect(whoTheyAre(null)).toBeNull();
  });
  it("reads the role an interviewer signs with, and nothing that isn't one", () => {
    expect(signedAs("Dear Ada,\n\nWe'd like to meet you.\n\nMaria Alvarez\nMBA admissions", "Maria Alvarez")).toBe("MBA admissions");
    expect(signedAs("Dear Ada,\n\nWe'd like to meet you.\n\nMaria Alvarez", "Maria Alvarez")).toBeNull();
    expect(signedAs("Maria Alvarez\nmaria@eastmere.edu", "Maria Alvarez")).toBeNull();
    expect(signedAs("Maria Alvarez\n+1 555 010 1234", "Maria Alvarez")).toBeNull();
  });
  it("knows a notice by its key, or by its kind when the key says nothing", () => {
    expect([aboutNotice("waiver:a1", "info"), aboutNotice("payreq:m1", "setup"), aboutNotice("weekly:51", "info"), aboutNotice("visa-doc:1", "setup"), aboutNotice("reply:t1", "reply")]).toEqual(["waiver", "payment", "report", "document", "reply"]);
    expect([aboutNotice("something-new:1", "info"), aboutNotice(null, "reminder")]).toEqual(["info", "reminder"]);
  });
});

describe("practice", () => {
  it("asks what's usual for the degree until there's a round to go by", () => {
    expect(likelyAsks("Eastmere", "MBA", [])[2]).toBe("What would you change about your company?");
    expect(likelyAsks("Eastmere", "PhD", [])[0]).toContain("who would you want to work with");
    expect(likelyAsks("Eastmere", null, [])).toHaveLength(3);
    const asked = ["Why Eastmere, and why now?", "Tell me about a disagreement.", "What would you give up?", "Why Eastmere, and why now?"];
    expect(likelyAsks("Eastmere", "MBA", asked)).toEqual(asked.slice(0, 3));
  });
  it("can go over only the weak ones, and then stops", () => {
    expect([roundOf(), roundOf([]), roundOf(["one", "two"])]).toEqual([roundOf(), roundOf(), 2]);
    expect(roundNote(["Why us?", "Why now?"], 0)).toContain("1. Why us?\n2. Why now?");
    expect(roundNote(["Why us?", "Why now?"], 0)).not.toContain("last question");
    expect(roundNote(["Why us?", "Why now?"], 2)).toContain("set done true");
    expect(roundNote(undefined, 0)).toBe("");
  });
});

describe("a new version of an essay", () => {
  const at = (h: number) => `2026-12-20T${String(h).padStart(2, "0")}:00:00Z`;
  const versions = [{ version: 1, created_at: at(8) }, { version: 2, created_at: at(12) }, { version: 3, created_at: at(18) }];
  const wish = (notes: string, h: number) => ({ context: { notes }, created_at: at(h) });
  it("remembers what was asked for before it, in their words", () => {
    const wishes = [wish("Make it shorter", 9), wish("Only this part: \u201CI signed 340 merchants\u201D. Say how long it took", 11), wish("Less formal", 13)];
    expect(versions.map((v) => askedFor(wishes, versions, v))).toEqual([null, "Say how long it took", "Less formal"]);
  });
  it("says nothing for a version nobody asked for, and keeps a long request short", () => {
    expect(askedFor([wish("Make it shorter", 9)], versions, versions[2])).toBeNull();
    expect(askedFor([{ context: null, created_at: at(9) }], versions, versions[1])).toBeNull();
    expect(askedFor([wish("a word ".repeat(30), 9)], versions, versions[1])!.length).toBeLessThanOrEqual(90);
  });
});

describe("cards under an answer", () => {
  it("only takes ids, once each, however the model writes them", () => {
    expect(askedAbout([`[${ID(1)}]`, ID(1).toUpperCase(), "Kingsbridge", "", ID(2)])).toEqual([ID(1), ID(2)]);
    expect(askedAbout(Array.from({ length: 12 }, (_, i) => ID(i)))).toHaveLength(6);
  });
  it("shows their own applications and nobody else's, and the letter when it's about one", async () => {
    S.db = memoryDb({
      applications: [{ id: ID(1), user_id: "u1", status: "preparing" }, { id: ID(2), user_id: "someone", status: "preparing" }, { id: ID(3), user_id: "u1", status: "submitted" }],
      messages: [{ id: "m1", user_id: "u1", direction: "out", status: "draft", created_at: "2026-12-20", threads: { application_id: ID(1) } }, { id: "m2", user_id: "u1", direction: "out", status: "sent", created_at: "2026-12-21", threads: { application_id: ID(1) } }],
    });
    expect(await cardsFor("u1", [ID(1), ID(2)])).toEqual({ about: [ID(1)], letter: "m1" });
    expect(await cardsFor("u1", [ID(3), ID(1)])).toEqual({ about: [ID(3), ID(1)], letter: null });
    expect(await cardsFor("u1", [ID(2)])).toEqual({ about: [], letter: null });
    expect(await cardsFor("u1", ["Kingsbridge"])).toEqual({ about: [], letter: null });
  });
});

describe("earlier conversations", () => {
  const say = (n: number, content: string, h: number, role = "user") => ({ session_id: ID(n), role, content, created_at: `2026-12-2${n}T${String(h).padStart(2, "0")}:00:00Z` });
  it("names each by the last thing asked in it, newest first, and opens one", async () => {
    S.db = memoryDb({ interview_turns: [say(1, "Can I skip the fee?", 9), say(1, "Yes", 10, "assistant"), say(1, "thanks", 11), say(2, "I finished in 2017", 8)], profiles: [] });
    const all = await (await talks(new Request("https://ivyward.test/api/interview/history"))).json();
    expect(all.sessionId).toBe(ID(2));
    expect(all.recent.map((r: { sessionId: string; text: string }) => [r.sessionId, r.text])).toEqual([[ID(2), "I finished in 2017"], [ID(1), "Can I skip the fee?"]]);
    const one = await (await talks(new Request(`https://ivyward.test/api/interview/history?session=${ID(1)}`))).json();
    expect(one.sessionId).toBe(ID(1));
    expect(one.turns).toHaveLength(3);
  });
  it("won't be asked for something that isn't one", async () => {
    expect((await talks(new Request("https://ivyward.test/api/interview/history?session=1%20or%201"))).status).toBe(404);
  });
});

describe("what they'd rather not have", () => {
  const post = (body: object) => choose(new NextRequest("https://ivyward.test/api/profile/preferences", { method: "POST", body: JSON.stringify(body) }));
  it("is kept beside the rest, and left alone when it isn't mentioned", async () => {
    expect((await post({ avoid: ["Very big cities", "  Teaching degrees "] })).status).toBe(200);
    expect(S.profile.preferences).toEqual({ regions: ["ca"], avoid: ["Very big cities", "Teaching degrees"] });
    await post({ target_term: "fall-2027" });
    expect(S.profile.preferences.avoid).toEqual(["Very big cities", "Teaching degrees"]);
    await post({ avoid: [] });
    expect(S.profile.preferences).toEqual({ regions: ["ca"], avoid: [] });
    expect(S.profile.goals).toEqual({ fields: ["Payments"], target_term: "fall-2027" });
  });
  it("is refused when it's too long or empty", async () => {
    expect((await post({ avoid: ["x".repeat(81)] })).status).toBe(400);
    expect((await post({ avoid: [" "] })).status).toBe(400);
  });
});
