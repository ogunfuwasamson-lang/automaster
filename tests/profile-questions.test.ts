// every gap on the profile can be answered by hand, with no AI. dec 2026: the agents were paused, the only way to fill
// a gap was the chat, and people who had filled in the whole application form were still told things were missing
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, started: 0, regions: 9 }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => ({ user: { id: "ada" } }) }));
vi.mock("@/lib/budget", () => ({ userPlan: async () => ({ plan: { name: "Free", maxRegions: S.regions } }) }));
vi.mock("@/lib/kickoff", () => ({ startShortlist: async () => (S.started++, false) }));
vi.mock("@/lib/jobs", () => ({ drain: async () => {} }));
vi.mock("@/lib/requeue", () => ({ resumeAfterProfileChange: async () => 0 }));
vi.mock("@/lib/llm", () => {
  throw new Error("no answer here may need the AI");
});

import { POST } from "@/app/api/profile/answers/route";
import { completeness, emptyProfile, loadProfile, profileGaps, type Profile, type StudyLevel } from "@/lib/profile";
import { answer, answerOf, questionFor, skip } from "@/lib/profile-questions";

const at = (level: StudyLevel | null): Profile => ({ ...emptyProfile(), goals: { ...emptyProfile().goals, study_level: level } });
const VALUE: Record<string, unknown> = {
  "goals.study_level": "masters",
  "goals.fields": "Economics, Public policy",
  "goals.research_interests": "Food prices, Land rights",
  "preferences.regions": ["uk", "canada"],
  "goals.degree_types": ["MSc in something new"],
  "funding.need": "partial",
  "funding.annual_budget_usd": "$15k",
  "identity.citizenship": "Ghana",
  "goals.gmat_gre_plan": "avoid",
  education: { institution: "University of Ghana", degree: "BA", field: "Economics", end: "2022" },
  "education.grade": "Second Class Upper",
  "english.route": "waiver",
  "goals.short_term_goal": "Work on food policy",
  "goals.long_term_goal": "Run a research centre",
  "goals.why_masters": "I need the methods.",
  "recommenders.count_lined_up": "2",
  "preferences.locations": [],
  "preferences.max_applications": "6",
  "funding.application_fee_budget_usd": "0",
};
const stories = { proudest_achievement: "a", challenge_overcome: "b", leadership_moment: "c" };

describe("the gaps", () => {
  it.each([null, "undergraduate", "masters", "phd"] as const)("can all be answered by hand, whatever the level (%s)", (level) => {
    let p = at(level);
    const asked: string[] = [];
    for (let i = 0; i < 40; i++) {
      const g = profileGaps(p, stories)[0];
      if (!g) break;
      const q = questionFor(g.key, p.goals.study_level);
      expect(q, g.key).toBeTruthy();
      expect(q!.ask).not.toMatch(/\btheir\b|\bthey're\b|portal/i); // put to them, not about them
      const out = answer(p, g.key, VALUE[g.key]);
      expect(out.error, g.key).toBeUndefined();
      p = out.profile!;
      asked.push(g.key);
    }
    expect(profileGaps(p, stories)).toEqual([]);
    expect(new Set(asked).size).toBe(asked.length);
    expect(completeness(p, stories)).toBe(100);
  });
  it("stories have a page of their own", () => {
    expect(profileGaps(emptyProfile()).map((g) => g.key)).toContain("stories");
    expect(questionFor("stories", "masters")).toMatchObject({ kind: "link", href: "/profile/chapters/story" });
  });
  it("don't include what's already on the application form", () => {
    const keys = (d: Record<string, unknown> | null, referees = 0) => profileGaps(at("masters"), d, referees).map((g) => g.key);
    expect(keys(null)).toEqual(expect.arrayContaining(["stories", "identity.citizenship", "recommenders.count_lined_up"]));
    const told = keys({ ...stories, passport_country: "Ghana" }, 2);
    for (const k of ["stories", "identity.citizenship", "recommenders.count_lined_up"]) expect(told).not.toContain(k);
    expect(completeness(at("masters"), { ...stories, passport_country: "Ghana" }, 2)).toBeGreaterThan(completeness(at("masters")));
  });
});

describe("an answer", () => {
  const p = at("masters");
  it("that makes no sense is refused, in words that say what to do", () => {
    expect(answer(p, "funding.annual_budget_usd", "a lot").error).toMatch(/number in US dollars/);
    expect(answer(p, "funding.annual_budget_usd", "99999999").error).toMatch(/\$300,000/);
    expect(answer(p, "recommenders.count_lined_up", "200").error).toMatch(/The most is 10/);
    expect(answer(p, "preferences.max_applications", "0").error).toBeTruthy();
    expect(answer(p, "funding.need", "maybe").error).toBeTruthy();
    expect(answer(p, "preferences.regions", ["atlantis"]).error).toBeTruthy();
    expect(answer(p, "confirmed_facts", "x").error).toBeTruthy();
    expect(answer(p, "identity.full_name", "x").error).toBeTruthy();
    expect(answer(p, "education.grade", "First").error).toMatch(/where you studied/);
  });
  it("can be changed or cleared, except what the search needs", () => {
    const set = answer(p, "goals.long_term_goal", "Teach").profile!;
    expect(answerOf(set, "goals.long_term_goal")).toBe("Teach");
    expect(answer(set, "goals.long_term_goal", " ").profile!.goals.long_term_goal).toBeNull();
    expect(answer(p, "goals.fields", "").error).toBeTruthy();
    expect(answer(p, "goals.study_level", null).error).toBeTruthy();
    expect(skip(p, "preferences.regions").error).toBeTruthy();
  });
  it("tells 'no preference' from no answer", () => {
    expect(answer(p, "preferences.locations", []).profile!.preferences.locations).toEqual([]);
    expect(answer(p, "preferences.locations", "").profile!.preferences.locations).toBeNull();
    expect(answer(p, "preferences.locations", "Leeds, leeds , Toronto").profile!.preferences.locations).toEqual(["Leeds", "Toronto"]);
  });
  it("skipped isn't asked again, and still counts when it's filled later", () => {
    const passed = skip(p, "goals.long_term_goal").profile!;
    expect(profileGaps(passed).map((g) => g.key)).not.toContain("goals.long_term_goal");
    const later = answer(passed, "goals.long_term_goal", "Teach").profile!;
    expect(later).toMatchObject({ skipped_gaps: [], goals: { long_term_goal: "Teach" } });
  });
  it("of a new level drops the old level's degrees", () => {
    const m = answer(p, "goals.degree_types", ["MBA"]).profile!;
    expect(answer(m, "goals.study_level", "phd").profile!.goals).toMatchObject({ study_level: "phd", degree_types: null });
    expect(answer(m, "goals.study_level", "masters").profile!.goals.degree_types).toEqual(["MBA"]);
  });
  it("of a grade goes on the latest degree", () => {
    const e = (institution: string, end: string | null) => ({ institution, degree: null, field: null, country: null, start: null, end, grade: null, gpa: null, gpa_scale: null });
    const two = { ...p, education: [e("First", "2018"), e("Second", "2022")] };
    expect(answer(two, "education.grade", "4.2/5.0").profile!.education.map((x) => x.grade)).toEqual([null, "4.2/5.0"]);
  });
});

describe("saving one", () => {
  beforeEach(() => {
    S.started = 0;
    S.regions = 9;
    S.db = memoryDb({ profiles: [{ id: "ada", updated_at: "t", profile: at("masters"), portal_details: stories }], recommenders: [{ id: "r", user_id: "ada" }], events: [] });
  });
  const post = async (body: unknown) => {
    const res = await POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) }) as never);
    return { status: res.status, ...((await res.json()) as { error?: string; left?: number }) };
  };
  const stored = () => loadProfile(S.db.tables.profiles[0].profile);

  it("needs no AI, and says how many are left", async () => {
    const before = profileGaps(at("masters"), stories, 1).length;
    expect(await post({ key: "goals.degree_types", value: ["MS / MSc"] })).toMatchObject({ status: 200, left: before - 1 });
    expect(stored().goals.degree_types).toEqual(["MS / MSc"]);
    expect(await post({ key: "goals.long_term_goal", skip: true })).toMatchObject({ status: 200, left: before - 2 });
    expect(S.started).toBe(0);
  });
  it("changes nothing when it's refused", async () => {
    expect(await post({ key: "funding.need", value: "maybe" })).toMatchObject({ status: 400, error: expect.any(String) });
    expect(await post({ key: "is_admin", value: "yes" })).toMatchObject({ status: 400 });
    S.regions = 1;
    expect(await post({ key: "preferences.regions", value: ["uk", "us"] })).toMatchObject({ status: 402 });
    expect(stored()).toEqual(at("masters"));
  });
  it("starts the shortlist once the search has what it needs", async () => {
    await post({ key: "preferences.regions", value: ["uk"] });
    expect(S.started).toBe(1);
  });
});
