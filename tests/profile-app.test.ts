import { describe, expect, it } from "vitest";
import { letterOf, questionsOf, toRemind, toldIn } from "@/lib/app/you";
import { emptyProfile, profileGaps, type Profile } from "@/lib/profile";
import { answer } from "@/lib/profile-questions";

describe("the app's profile: where a story is told", () => {
  it("finds the essays whose current draft used it, once each, newest draft first", () => {
    const told = toldIn(["The night the servers died", "Leading the team"], [
      { essay: "e1", stories: ["The night the servers died"] },
      { essay: "e2", stories: ["the night the servers died ", "Leading the team"] },
      { essay: "e1", stories: ["The night the servers died"] },
      { essay: "e3", stories: ["Something never told here"] },
    ]);
    expect(told.get("The night the servers died")).toEqual(["e1", "e2"]);
    expect(told.get("Leading the team")).toEqual(["e2"]);
    expect([...told.values()].flat()).not.toContain("e3");
  });
});

describe("the app's profile: a referee's letter", () => {
  const bello = { name: "Dr Grace Bello", email: "bello@example.com" };
  it("says when they were asked, who's waiting, and where the thread is", () => {
    const l = letterOf(bello, [
      { id: "m2", thread_id: "t2", to_email: "bello@example.com", status: "sent", sent_at: "2026-12-19T09:00:00Z", threads: { application_id: "a2" } },
      { id: "m1", thread_id: "t1", to_email: "Bello@example.com", status: "sent", sent_at: "2026-12-18T09:00:00Z", threads: { application_id: "a1" } },
      { id: "m0", thread_id: "t0", to_email: "bello@example.com", status: "sent", sent_at: "2026-11-02T09:00:00Z", threads: { application_id: "dropped" } },
      { id: "m3", thread_id: "t2", to_email: "bello@example.com", status: "draft", sent_at: null, threads: { application_id: "a2" } },
      { id: "x", thread_id: "t9", to_email: "someone@example.com", status: "sent", sent_at: "2026-12-20T09:00:00Z", threads: { application_id: "a3" } },
    ], new Set(["a1", "a2", "a3"]), []);
    // the last time they were asked, the two open applications it was for, and the reminder waiting to go
    expect(l).toEqual({ in: false, asked: "2026-12-19T09:00:00Z", schools: 2, talk: "t2", draft: "m3" });
  });
  it("is in once a reference letter names them", () => {
    expect(letterOf(bello, [], new Set(), ["Letter from Dr Grace Bello, Eastgate University"])).toMatchObject({ in: true });
  });
  it("says nothing about someone who hasn't been asked", () => {
    expect(letterOf({ name: "Femi Adeyemi", email: null }, [], new Set(["a1"]), [])).toBeNull();
  });
});

// a gap could only be filled in the chat, which can't answer while the agents are paused (dec 2026)
describe("the app's profile: questions answered by hand", () => {
  const fresh: Profile = { ...emptyProfile(), goals: { ...emptyProfile().goals, study_level: "masters" } };
  const asked = (p: Profile) => questionsOf(p, profileGaps(p).map((g) => g.key));
  it("puts what's missing first, in the agents' own order, and leaves out what has a page of its own", () => {
    const qs = asked(fresh);
    expect(qs.map((q) => q.key)).toEqual(profileGaps(fresh).map((g) => g.key).filter((k) => k !== "stories"));
    expect(qs.every((q) => q.open && q.shown === null && q.said.length === 0)).toBe(true);
    expect(qs[0]).toMatchObject({ key: "goals.fields", kind: "list", must: true });
    expect(new Set(qs.map((q) => q.key)).size).toBe(qs.length);
  });
  it("keeps the lines the apps have no sheet for once they're answered, and says what's there in words", () => {
    let p = fresh;
    for (const [key, value] of [["preferences.locations", "Toronto, Leeds"], ["funding.application_fee_budget_usd", "1500"], ["preferences.max_applications", "8"]] as const) p = answer(p, key, value).profile!;
    const now = Object.fromEntries(asked(p).map((q) => [q.key, q]));
    expect(now["preferences.locations"]).toMatchObject({ open: false, said: ["Toronto", "Leeds"], shown: "Toronto and Leeds" });
    expect(now["funding.application_fee_budget_usd"]).toMatchObject({ open: false, said: ["1500"], shown: "$1,500" });
    expect(now["preferences.max_applications"]).toMatchObject({ open: false, said: ["8"], shown: "8" });
    expect(asked(answer(p, "preferences.locations", []).profile!).find((q) => q.key === "preferences.locations")).toMatchObject({ open: false, said: [], shown: "No preference" });
  });
});

describe("the app's documents: a referee who's gone quiet", () => {
  const bello = { id: "r1", name: "Dr Grace Bello", email: "bello@example.com" };
  const m = (id: string, app: string, status: string, sent_at: string | null) => ({ id, thread_id: `t-${app}`, to_email: "Bello@example.com", status, sent_at, threads: { application_id: app } });
  const going = new Map<string, string | null>([["a1", "2027-01-20"], ["a2", "2026-12-29"], ["a3", null]]);
  const now = Date.parse("2026-12-24T12:00:00Z");
  const asked = [m("m1", "a1", "sent", "2026-12-18T09:00:00Z"), m("m2", "a2", "sent", "2026-12-17T09:00:00Z"), m("m0", "gone", "sent", "2026-11-02T09:00:00Z")];
  it("says since when, for the schools still open, by the soonest date, and opens the conversation", () => {
    expect(toRemind([bello], asked, going, [], new Set(), now)).toEqual([
      { id: "reference-r1", kind: "reference_letter", label: "Reference from Dr Grace Bello", why: "Asked on 18 December", apps: ["a1", "a2"], deadline: "2026-12-29", alt: { label: "Remind", href: "/messages?t=t-a1" } },
    ]);
  });
  it("leaves out a school they've already written back about", () => {
    expect(toRemind([bello], asked, going, [], new Set(["t-a1"]), now)).toMatchObject([{ apps: ["a2"], alt: { href: "/messages?t=t-a2" } }]);
    expect(toRemind([bello], asked, going, [], new Set(["t-a1", "t-a2"]), now)).toEqual([]);
  });
  it("never nags: not in the first five days, not before they're asked, not once the letter is here", () => {
    expect(toRemind([bello], [m("m1", "a1", "sent", "2026-12-20T09:00:00Z")], going, [], new Set(), now)).toEqual([]);
    expect(toRemind([bello], [m("m9", "a1", "draft", null)], going, [], new Set(), now)).toEqual([]); // a first request, not yet sent
    expect(toRemind([bello], asked, going, ["Letter from Dr Grace Bello, Eastgate University"], new Set(), now)).toEqual([]);
    expect(toRemind([{ ...bello, email: null }], asked, going, [], new Set(), now)).toEqual([]);
  });
});
