// essays, from the plan to the applicant's signature: the agents ask first, write from the answers, and never hand over a
// draft with something in it that isn't in the applicant's profile
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

type Row = Record<string, unknown>;
type Call = { agent: string; system: string; prompt: string; cachePrefix?: string };
const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, told: [] as Record<string, unknown>[], done: [] as (string | RegExp)[], calls: [] as Call[], says: {} as Record<string, unknown[]>, later: [] as Promise<unknown>[], ai: { down: false, since: null as string | null } }));

// the joins the code asks for, as the database would hand them over
const nest = (rows: Row[] | undefined, k: string, find: (r: Row) => unknown) =>
  (rows ?? []).forEach((r) => Object.getOwnPropertyDescriptor(r, k) ?? Object.defineProperty(r, k, { get: () => find(r), configurable: true }));
function joined() {
  const t = S.db.tables;
  const one = (table: string, id: unknown) => t[table]?.find((r) => r.id === id) ?? null;
  nest(t.artifacts, "artifact_versions", (r) => (t.artifact_versions ?? []).filter((v) => v.artifact_id === r.id));
  nest(t.artifacts, "applications", (r) => one("applications", r.application_id));
  nest(t.artifact_versions, "artifacts", (r) => one("artifacts", r.artifact_id));
  nest(t.applications, "artifacts", (r) => (t.artifacts ?? []).filter((a) => a.application_id === r.id));
  nest(t.portal_questions, "applications", (r) => one("applications", r.application_id));
  for (const q of t.portal_questions ?? []) q.status ??= "open"; // the column's own default
  return S.db;
}
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (f: () => Promise<unknown>) => void S.later.push(f()) }));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => joined() }));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => ({ user: { id: "ada" } }) }));
vi.mock("@/lib/notify", () => ({ notify: async (n: Record<string, unknown>) => void S.told.push(n), resolve: async (_: string, key: string | RegExp) => void S.done.push(key) }));
vi.mock("@/lib/events", () => ({ logEvent: async () => "e" }));
vi.mock("@/lib/requeue", () => ({ resumeAfterProfileChange: async () => 0 }));
vi.mock("@/lib/ai-health", () => ({ aiStatus: async () => S.ai }));
vi.mock("@/lib/jobs", () => ({ drain: async () => {} }));
vi.mock("@/lib/queue", () => ({
  enqueue: async (j: { userId: string; agent: string; task: string; payload?: Row; runAt?: Date; idempotencyKey?: string }) => {
    const jobs = (S.db.tables.jobs ??= []);
    if (j.idempotencyKey && jobs.some((r) => r.idempotency_key === j.idempotencyKey)) return undefined;
    jobs.push({ id: `j${jobs.length}`, user_id: j.userId, agent: j.agent, task: j.task, payload: j.payload ?? {}, status: "queued", run_at: (j.runAt ?? new Date()).toISOString(), idempotency_key: j.idempotencyKey ?? null });
    return `j${jobs.length - 1}`;
  },
}));
vi.mock("@/lib/llm", () => ({
  runStructured: async (a: Call) => {
    S.calls.push(a);
    const output = S.says[a.agent]?.shift();
    if (!output) throw new Error(`nothing for ${a.agent} to say`);
    return { output, runId: "r" };
  },
}));
vi.mock("@/lib/research", () => ({ research: async () => ({ text: "their page lists two essays", sources: ["https://harbourview.example/apply"] }) }));
vi.mock("@/lib/deadline-check", () => ({ closedNow: async () => null, sayClosed: async () => {} }));
vi.mock("@/lib/doc-data", () => ({ askForMissingDocs: async () => 0 }));
vi.mock("@/lib/school-memory", () => ({ knownPrompts: async () => [], learnPrompts: async () => {} }));
vi.mock("@/agents/runner", () => ({ queueRunner: async () => {} }));

import { NextRequest } from "next/server";
import { writer } from "@/agents/writer";
import { POST } from "@/app/api/artifacts/[id]/route";
import { approvePacket } from "@/lib/approve-packet";
import { askStarters, essayWaiting } from "@/lib/essay-ask";
import { essayKey, START, startersFor, waitsForThem } from "@/lib/essay-questions";
import { answerQuestion } from "@/lib/portal-questions";

const NOW = new Date("2027-01-04T09:00:00Z");
const hours = (n: number) => new Date(NOW.getTime() + n * 3_600_000).toISOString();
const basics = { legal_first_name: "Ada", legal_last_name: "Obi", date_of_birth: "2000-01-02", phone: "+234 803 555 0100", address_line1: "1 Marina", city: "Lagos", country: "Nigeria" };
const RIVER = "In 2021 the river reached our street, and I spent the night moving pumps with my neighbours until the water went down.";
const BOARD = "I mapped every blocked drain in our ward with two friends, and the water board used the map to clear forty of them.";
const brief = { narrative: "the river", angle: "floods", why_this_program: ["the flood lab"], stories_to_use: [], weaknesses_to_address: [], people_to_contact: [], avoid: [], tone: "plain" };
const PLAN = {
  essays: [
    { kind: "statement_of_purpose", title: "Statement of purpose", prompt: "Why hydrology, and why here?", word_limit: "500", required: "yes", from: "this_year" },
    { kind: "short_answer", title: "Leadership", prompt: "Tell us about a time you led.", word_limit: "200", required: "yes", from: "last_year" },
  ],
  asks_for_writing: "yes",
  questions: [
    { essay: "Statement of purpose", ask: "What happened on the day you decided to study rivers?" },
    { essay: "Statement of purpose", ask: "Which piece of work with water are you proudest of, and what did you do in it?" },
  ],
  other_requirements: [],
  references_needed: "",
  brief,
};
const filler = "The course in hydrology is the reason I am applying here. I want to learn how rivers behave before they flood, and how a city can be ready for the next one. After the degree I will go back to the water board and plan for it with the people who live beside the river.";
const DRAFT = `${RIVER} I led a team of 40 engineers that week. ${filler}\n\n${BOARD} ${filler}`;
const review = (o: Row = {}) => ({ verdict: "pass", score: "8", unsupported_claims: [], ask: "", issues: [], summary: "clear", ...o });
const bad = { unsupported_claims: [{ sentence: "I led a team of 40 engineers that week.", why: "The profile has no team." }], verdict: "revise" };

const t = () => S.db.tables;
const job = (payload: Row) => ({ id: `run-${Math.random()}`, user_id: "ada", payload }) as never;
const queued = (agent: string) => t().jobs.filter((j) => j.agent === agent && j.status === "queued");
const art = (title: string) => t().artifacts.find((a) => a.title === title)!;
const cur = (title: string) => t().artifact_versions.find((v) => v.artifact_id === art(title).id && v.version === art(title).current_version)!;
// take the next job from the queue and do it, as the worker would
async function work(agent: string) {
  const j = queued(agent).sort((a, b) => String(a.run_at).localeCompare(String(b.run_at)))[0];
  j.status = "done";
  return writer[`${agent}.${j.task}`](job(j.payload as Row));
}
const closed = (key: string) => S.done.some((d) => (typeof d === "string" ? d === key : d.test(key)));
const act = async (id: string, body: Row) => {
  const r = await POST(new NextRequest("https://ivyward.test/api", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });
  await Promise.all(S.later.splice(0));
  return { status: r.status, body: (await r.json()) as Row };
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  Object.assign(S, { told: [], done: [], calls: [], says: {}, later: [], ai: { down: false, since: null } });
  S.db = memoryDb({
    applications: [{ id: "app", user_id: "ada", status: "preparing", target_deadline: "2027-02-15", program_id: "p", angle: null, fit_reasoning: null, programs: { id: "p", name: "MSc Hydrology", degree: "MSc", url: "https://harbourview.example/hydrology", schools: { id: "s", name: "Harbourview University", country: "Canada" } } }],
    profiles: [{ id: "ada", target_term: "fall-2027", portal_details: basics, updated_at: "x", profile: { identity: { full_name: "Ada Obi" }, goals: { study_level: "masters" } } }],
    artifacts: [], artifact_versions: [], portal_questions: [], jobs: [], approvals: [], events: [], grants: [], documents: [],
  });
});

// a plan, both answers, and the first draft
async function planned(o: Partial<typeof PLAN> = {}) {
  S.says.strategist = [{ ...PLAN, ...o }];
  return writer["strategist.plan"](job({ applicationId: "app" }));
}
async function drafted() {
  await planned({ essays: [PLAN.essays[0]] });
  for (const [q, said] of [[0, RIVER], [1, BOARD]] as const) await answerQuestion("ada", t().portal_questions[q].id as string, said);
  S.says.writer = [{ essay: DRAFT, claims: [], stories_used: [] }];
  await work("writer");
  cur("Statement of purpose").created_at = hours(0.5); // after the answers it was written from
}

describe("asking before writing", () => {
  it("asks for the essay that needs it, and writes the other one now", async () => {
    expect(await planned()).toMatchObject({ essays: 2, drafting: 2, asked: 2 });
    const sop = art("Statement of purpose"), lead = art("Leadership");
    expect(t().portal_questions.map((q) => [q.sheet_key, q.field_type, q.question])).toEqual(PLAN.questions.map((q) => [essayKey(sop.id as string), "essay", q.ask]));
    const drafts = Object.fromEntries(queued("writer").map((j) => [(j.payload as Row).artifactId as string, j]));
    expect(drafts[sop.id as string]).toMatchObject({ run_at: hours(72), payload: { hold: true } });
    expect(drafts[lead.id as string]).toMatchObject({ run_at: hours(0) });
    expect(waitsForThem(drafts[sop.id as string].payload)).toBe(true);
    expect(waitsForThem(drafts[lead.id as string].payload)).toBe(false);
    expect(S.told).toEqual([expect.objectContaining({ key: "essay-questions:app", title: "2 short questions before your Harbourview essay", email: true, href: "/applications/app#questions" })]);
  });
  it("says whose question it is when the school hasn't published this year's", async () => {
    await planned();
    expect(art("Statement of purpose").prompt).toBe("Why hydrology, and why here?");
    expect(art("Leadership").prompt).toBe("Last year's question. This year's isn't out yet. Tell us about a time you led.");
  });
  it("asks nothing when the school closes tomorrow: it writes", async () => {
    t().applications[0].target_deadline = "2027-01-05";
    expect(await planned()).toMatchObject({ asked: 0 });
    expect(t().portal_questions).toEqual([]);
    expect(queued("writer").every((j) => j.run_at === hours(0) && !(j.payload as Row).hold)).toBe(true);
  });
  it("doesn't ask the same thing for the next school", async () => {
    await planned();
    t().portal_questions.forEach((q) => (q.status = "answered"));
    S.told = [];
    expect(await planned()).toMatchObject({ asked: 0 });
    expect(S.told).toEqual([]);
  });
  it("emails about it once a day, however many schools were planned in it", async () => {
    t().notifications = [{ id: "n", user_id: "ada", dedupe_key: "essay-questions:other", emailed_at: hours(-3) }];
    await planned();
    expect(S.told).toEqual([expect.objectContaining({ key: "essay-questions:app", email: false })]);
    t().notifications[0].emailed_at = hours(-21);
    t().portal_questions.length = 0;
    await planned();
    expect(S.told.at(-1)).toMatchObject({ email: true });
  });
  it("is the day's task for the school that closes first, while it can still be answered", async () => {
    await planned();
    expect(await essayWaiting("ada")).toEqual({ appId: "app", school: "Harbourview University", count: 2, deadline: "2027-02-15" });
    const q = t().portal_questions[0];
    t().applications.push({ ...t().applications[0], id: "soon", target_deadline: "2027-01-20" }, { ...t().applications[0], id: "signed", status: "packet_approved", target_deadline: "2027-01-10" }, { ...t().applications[0], id: "past", target_deadline: "2027-01-03" });
    for (const id of ["soon", "signed", "past"]) t().portal_questions.push({ id: `q-${id}`, user_id: "ada", application_id: id, field_type: "essay", status: "open", question: q.question, sheet_key: "essay:x" });
    expect(await essayWaiting("ada")).toMatchObject({ appId: "soon", count: 1 });
  });
});

describe("their answers", () => {
  it("are kept as their stories, and the essay is written from them straight after the last one", async () => {
    await planned({ essays: [PLAN.essays[0]] });
    const [one, two] = t().portal_questions;
    await answerQuestion("ada", one.id as string, RIVER);
    expect(queued("writer")[0]).toMatchObject({ run_at: hours(12), payload: { hold: true, go: false } });
    expect(closed("essay-questions:app")).toBe(false);
    await answerQuestion("ada", two.id as string, BOARD);
    expect(queued("writer")).toHaveLength(1);
    expect(queued("writer")[0]).toMatchObject({ run_at: hours(0), payload: { go: true } });
    expect([closed("essay-questions:app"), closed("essay-more:q9:app"), closed("essay-questions:another")]).toEqual([true, true, false]);
    expect((t().profiles[0].profile as { stories: { title: string; summary: string }[] }).stories.map((s) => s.summary)).toEqual([RIVER, BOARD]);

    S.says.writer = [{ essay: DRAFT, claims: [], stories_used: [] }];
    await work("writer");
    const asked = S.calls.at(-1)!;
    expect(asked.prompt).toContain(`- we asked: ${one.question}\n  they said: ${RIVER}`);
    expect(asked.cachePrefix).toContain(BOARD);
    expect(cur("Statement of purpose")).toMatchObject({ version: 1, critique: { status: "reviewing" } });
  });
  it("can be skipped: it's written from what there is", async () => {
    await planned({ essays: [PLAN.essays[0]] });
    for (const q of [...t().portal_questions]) await answerQuestion("ada", q.id as string, null);
    expect(queued("writer")[0]).toMatchObject({ run_at: hours(0), payload: { go: true } });
    expect((t().profiles[0].profile as Row).stories ?? []).toEqual([]);
  });
  it("after the draft is theirs, are kept, and nothing is written over their words", async () => {
    await drafted();
    const a = art("Statement of purpose");
    await act(a.id as string, { action: "save", content: "My own words, all of them." });
    t().portal_questions.push({ id: "late", user_id: "ada", application_id: "app", field_type: "essay", status: "open", question: "What changed for your street after that night?", sheet_key: essayKey(a.id as string), options: [] });
    t().jobs.length = 0;
    await answerQuestion("ada", "late", RIVER);
    expect(queued("writer")).toEqual([]);
  });
});

describe("while the agents rest", () => {
  const resting = (since = hours(-200)) => void (S.ai = { down: true, since });
  const other = (id: string, o: Row) => t().applications.push({ ...t().applications[0], ...o, id });
  it("asks three questions that help any essay, once, for the application that closes first", async () => {
    other("soon", { target_deadline: "2027-01-12" });
    other("tomorrow", { target_deadline: "2027-01-05" });
    resting();
    expect(await askStarters(NOW)).toBe(1);
    expect(t().portal_questions.map((q) => [q.application_id, q.sheet_key, q.question])).toEqual(startersFor("masters").map((q) => ["soon", essayKey(START), q]));
    expect(S.told).toEqual([expect.objectContaining({ key: "essay-questions:soon", title: "3 questions for your Harbourview essay", email: true, body: expect.stringContaining("Your agents are resting, and it's on our side") })]);
    expect(await askStarters(NOW)).toBe(0);
  });
  it("leaves alone whoever has told their stories, has a plan, or paused; and everybody at night, or when the agents work", async () => {
    resting();
    expect(await askStarters(new Date("2027-01-04T22:00:00Z"))).toBe(0);
    resting(hours(-1));
    expect(await askStarters(NOW)).toBe(0); // a pause of an hour
    S.ai = { down: false, since: null };
    expect(await askStarters(NOW)).toBe(0);
    resting();
    t().ripcords = [{ user_id: "ada", active: true, scope_kind: "all" }];
    expect(await askStarters(NOW)).toBe(0);
    t().ripcords = [];
    const profile = t().profiles[0].profile as Row;
    profile.stories = [{ title: "a", summary: RIVER }, { title: "b", summary: BOARD }];
    expect(await askStarters(NOW)).toBe(0);
    profile.stories = [];
    t().artifacts.push({ id: "s", application_id: "app", user_id: "ada", kind: "strategy", current_version: 1 });
    expect(await askStarters(NOW)).toBe(0);
    expect(S.told).toEqual([]);
  });
  it("keeps the answers, and the plan asks only what's still missing", async () => {
    resting();
    await askStarters(NOW);
    const [one, two] = t().portal_questions;
    await answerQuestion("ada", one.id as string, RIVER);
    expect(closed("essay-questions:app")).toBe(false);
    S.ai = { down: false, since: null };
    // the first is asked again in the plan's words, and dropped; the second nobody answered, so the plan may ask it
    await planned({ essays: [PLAN.essays[0]], questions: [{ essay: "Statement of purpose", ask: String(one.question) }, { essay: "Statement of purpose", ask: String(two.question) }] });
    expect(closed("essay-questions:app")).toBe(true);
    const open = t().portal_questions.filter((q) => q.status === "open");
    expect(open.map((q) => [q.question, q.sheet_key])).toEqual([[two.question, essayKey(art("Statement of purpose").id as string)]]);
    expect((t().profiles[0].profile as { stories: { summary: string }[] }).stories.map((s) => s.summary)).toEqual([RIVER]);
  });
});

describe("the check", () => {
  it("has a claim we can't match written out twice, and then takes it out itself", async () => {
    await drafted();
    S.says.redteam = [review(bad), review(bad), review(bad)];
    S.says.writer = [{ essay: DRAFT, claims: [], stories_used: [] }, { essay: DRAFT, claims: [], stories_used: [] }];
    const next: unknown[] = [];
    for (let i = 0; i < 3; i++) {
      next.push(((await work("redteam")) as Row).next);
      if (queued("writer").length) await work("writer");
    }
    // two rounds after the answers, one that only takes things out, and then the sentence goes
    expect(next).toEqual(["again", "strict", "cut"]);
    const v = cur("Statement of purpose");
    expect(v.content).not.toContain("40 engineers");
    expect(v.content).toContain(RIVER);
    expect(v.critique).toMatchObject({ status: "ready", strong: false, unsupported_claims: [], cut: ["I led a team of 40 engineers that week."] });
    expect(t().applications[0].status).toBe("ready_for_review");
    expect(S.told.at(-1)).toMatchObject({ key: "review:app", body: expect.stringContaining("every claim in them is in your profile. One of them could be stronger") });
  });
  it("leaves a line it can't take out cleanly to them, and doesn't call the essay ready", async () => {
    await drafted();
    Object.assign(cur("Statement of purpose"), { critique: { status: "reviewing" } });
    const r = queued("redteam")[0];
    r.payload = { ...(r.payload as Row), round: 3, strict: true };
    S.says.redteam = [review({ verdict: "revise", unsupported_claims: [{ sentence: "My uncle founded the national weather service.", why: "Not in the profile." }] })];
    await work("redteam");
    expect(cur("Statement of purpose").critique).toMatchObject({ status: "blocked" });
    expect(t().applications[0].status).toBe("preparing");
    expect(S.told.at(-1)).toMatchObject({ title: "Check one line in your Harbourview essay", href: "/applications/app#essays" });
  });
  it("asks for what's missing, once more, and lets it go when no answer comes", async () => {
    await drafted();
    S.says.redteam = [review({ verdict: "revise", ask: "What did the water board say when you showed them the map?" })];
    S.told = [];
    await work("redteam");
    expect(cur("Statement of purpose").critique).toMatchObject({ status: "asking" });
    expect(S.told).toEqual([expect.objectContaining({ key: expect.stringMatching(/^essay-more:.+:app$/), title: "One more question for your Harbourview essay", email: true })]);
    expect(queued("writer")[0]).toMatchObject({ run_at: hours(72), payload: { hold: true, round: 2 } });
    expect(t().applications[0].status).toBe("preparing");
    // nobody answers: the draft they have is true, so it's theirs, and nothing more is spent on it
    const calls = S.calls.length;
    expect(await work("writer")).toEqual({ skipped: "no new answers" });
    expect(S.calls).toHaveLength(calls);
    expect(cur("Statement of purpose").critique).toMatchObject({ status: "ready" });
    expect(t().applications[0].status).toBe("ready_for_review");
  });
});

describe("what they can do with a draft", () => {
  // the draft, with its line we couldn't match
  async function withLine() {
    await drafted();
    const a = art("Statement of purpose");
    cur("Statement of purpose").critique = { status: "blocked", unsupported_claims: ["“I led a team of 40 engineers that week.” Not in the profile."], lines: ["I led a team of 40 engineers that week."] };
    return a.id as string;
  }
  it("can't be approved with a line in it that isn't in their profile, until it's out", async () => {
    const id = await withLine();
    expect(await act(id, { action: "approve", version: 1 })).toMatchObject({ status: 409, body: { error: expect.stringContaining("One line in it isn't in your profile") } });
    expect(await act(id, { action: "cut", version: 1 })).toMatchObject({ status: 200, body: { version: 2 } });
    expect(cur("Statement of purpose").content).not.toContain("40 engineers");
    expect(closed(`essay-lines:${id}:app`)).toBe(true);
    expect(await act(id, { action: "approve", version: 2 })).toMatchObject({ status: 200 });
    expect(cur("Statement of purpose").user_approved_at).toBeTruthy();
  });
  it("is theirs to approve once the words are their own", async () => {
    const id = await withLine();
    await act(id, { action: "save", content: `${DRAFT} I did lead them.` });
    expect(await act(id, { action: "approve", version: 2 })).toMatchObject({ status: 200 });
  });
  it("is written again for the school's own question, when they paste it", async () => {
    const id = await withLine();
    const question = "Describe a problem in your community, and what you did about it.";
    expect(await act(id, { action: "question", question, limit: 300 })).toMatchObject({ status: 200 });
    expect(art("Statement of purpose")).toMatchObject({ prompt: question, word_limit: 300 });
    expect(queued("writer").map((j) => j.payload)).toEqual([expect.objectContaining({ artifactId: id, round: 1, userNotes: expect.stringContaining("the school's own question") })]);
  });
  it("can't be signed with such a line in it, and once it's signed nothing more is asked", async () => {
    const id = await withLine();
    cur("Statement of purpose").user_approved_at = hours(0);
    t().applications[0].status = "ready_for_review";
    expect(await approvePacket("ada", "app", { via: "web" })).toMatchObject({ ok: false });
    await act(id, { action: "cut", version: 1 });
    await act(id, { action: "approve", version: 2 });
    t().portal_questions.push({ id: "open", user_id: "ada", application_id: "app", field_type: "essay", status: "open", question: "One more?", sheet_key: essayKey(id), options: [] });
    t().jobs.push({ id: "held", user_id: "ada", agent: "writer", task: "draft", status: "queued", payload: { artifactId: id, hold: true }, run_at: hours(20) });
    expect(await approvePacket("ada", "app", { via: "web" })).toEqual({ ok: true, runner: false });
    expect(t().portal_questions.find((q) => q.id === "open")!.status).toBe("dismissed");
    expect(t().jobs.find((j) => j.id === "held")!.status).toBe("cancelled");
  });
});
