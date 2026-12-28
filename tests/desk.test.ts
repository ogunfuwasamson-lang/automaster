// the reading desk (lib/desk): only its key opens it, passports stay shut, and a reading by hand never overrules what
// the applicant said themselves
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
const events: Row[] = [];
const did: string[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@/lib/events", () => ({ logEvent: async (e: Row) => (events.push(e), "") }));
vi.mock("@/lib/notify", () => ({ notify: async (n: Row) => void did.push(`told:${n.title}`), resolve: async () => {} }));
vi.mock("@/lib/llm", () => ({ runStructured: async () => { throw new Error("no AI here"); } }));
vi.mock("@/lib/queue", () => ({ enqueue: async (j: Row) => (did.push(`${j.agent}.${j.task}`), "job") }));
vi.mock("@/lib/doc-data", () => ({ refreshDocAsks: async () => {} }));
vi.mock("@/lib/kickoff", () => ({ startShortlist: async () => (did.push("shortlist"), true) }));
vi.mock("@/agents/curator", () => ({ curator: {}, scheduleConsolidate: async () => void did.push("tidy") }));
vi.mock("@/lib/requeue", () => ({ resumeAfterProfileChange: async () => 0 }));
vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    storage: { from: () => ({ download: async (path: string) => ({ data: { arrayBuffer: async () => new TextEncoder().encode(`paper at ${path}`).buffer }, error: null }) }) },
    from: (t: string) => {
      let rows = [...(tables[t] ?? [])];
      let patch: Row | null = null;
      const q: Record<string, unknown> = {};
      const at = (r: Row, k: string) => (k.includes("->>") ? (r[k.split("->>")[0]] as Row | undefined)?.[k.split("->>")[1]] : r[k]);
      const keep = (f: (r: Row) => boolean) => ((rows = rows.filter(f)), q);
      const run = () => (patch && rows.forEach((r) => Object.assign(r, patch)), rows);
      Object.assign(q, {
        select: () => q,
        update: (p: Row) => ((patch = p), q),
        eq: (k: string, v: unknown) => keep((r) => at(r, k) === v),
        in: (k: string, v: unknown[]) => keep((r) => v.includes(at(r, k))),
        order: () => q,
        range: () => q,
        maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
        single: async () => ({ data: run()[0] ?? null, error: null }),
        then: (ok: (v: { data: Row[]; error: null }) => unknown) => Promise.resolve({ data: run(), error: null }).then(ok),
      });
      return q;
    },
  }),
}));

const KEY = "k".repeat(64);
const hash = createHash("sha256").update(KEY).digest("hex");
const NOW = Date.parse("2026-12-29T12:00:00Z");
const [CV, PASS, PAUSED] = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"];
const paper = (id: string, over: Row = {}): Row => ({ id, user_id: "u", kind: "cv", filename: "My CV.PDF", storage_path: `u/${id}`, mime_type: "application/pdf", status: "uploaded", ...over });
const waits = (id: string, user = "u"): Row => ({ id: `job-${id}`, user_id: user, agent: "intake", task: "extract", status: "queued", payload: { documentId: id }, run_at: "2000-01-02T00:00:01Z" });
const reading = (over: Row = {}) => ({
  detected_kind: "cv", summary: "CV, 1 role", found: ["Four years in finance"], issues: [],
  patch: {
    facts: [{ field: "identity.full_name", value: "Ada Obi" }, { field: "identity.citizenship", value: "Ghana" }],
    lists: [{ field: "skills", values: ["Excel"] }, { field: "goals.fields", values: ["Accounting"] }],
    education: [{ institution: "University of Lagos", degree: "BSc", field: "Accounting", country: "Nigeria", start: "2016", end: "2020", grade: "Second Class Upper", gpa: "4.21", gpa_scale: "5" }],
    work: [{ company: "Acme", role: "Analyst", start: "2021", end: "", location: "Lagos", highlights: ["Closed the books in 3 days"] }],
    tests: [], stories: [],
  },
  ...over,
});

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  events.length = did.length = 0;
  tables = {
    billing_settings: [{ key: "reading_desk", value: JSON.stringify({ hash, until: "2026-12-31T18:00:00Z" }) }],
    documents: [paper(CV), paper(PASS, { kind: "passport" }), paper(PAUSED, { user_id: "resting" })],
    jobs: [waits(CV), waits(PASS), waits(PAUSED, "resting")],
    ripcords: [{ user_id: "resting", scope_kind: "all", scope_value: null, active: true }],
    profiles: [{ id: "u", updated_at: "1", profile: { identity: { citizenship: "Nigeria" }, goals: { fields: ["Finance"] }, education: [{ institution: "University of Lagos", degree: "BSc", field: null, grade: "First Class" }] } }],
  };
});

describe("the reading desk's lock", () => {
  it("opens to its key alone, while its row says so", async () => {
    const { deskOpen } = await import("@/lib/desk");
    expect(await deskOpen(KEY)).toBe(true);
    for (const wrong of [null, "", hash, "x".repeat(64), KEY + "k"]) expect(await deskOpen(wrong)).toBe(false);
    tables.billing_settings[0].value = JSON.stringify({ hash, until: "2026-12-29T11:59:00Z" });
    expect(await deskOpen(KEY)).toBe(false);
    for (const broken of ["", "{}", "null", JSON.stringify({ until: "2026-12-31T18:00:00Z" })]) {
      tables.billing_settings[0].value = broken;
      expect(await deskOpen(KEY)).toBe(false);
    }
    tables.billing_settings = [];
    expect(await deskOpen(KEY)).toBe(false);
  });

  it("shuts for good after three days, whatever the row says", async () => {
    const { deskOpen } = await import("@/lib/desk");
    tables.billing_settings[0].value = JSON.stringify({ hash, until: "2027-06-01T00:00:00Z" });
    vi.setSystemTime(Date.parse("2026-12-31T19:00:01Z"));
    expect(await deskOpen(KEY)).toBe(false);
  });
});

describe("what it hands over", () => {
  it("never a passport, and nobody's who has paused their agents", async () => {
    const { waiting, openPaper } = await import("@/lib/desk");
    expect((await waiting()).map((w) => w.id)).toEqual([CV]);
    expect(await openPaper(PASS)).toBeNull();
    expect(await openPaper(PAUSED)).toBeNull();
    expect(events).toEqual([]);
  });

  it("one paper, written down, and out of the agents' hands while it's out", async () => {
    const { openPaper } = await import("@/lib/desk");
    const p = (await openPaper(CV)) as { data: string; ext: string; have: { fields: string[] } };
    expect(Buffer.from(p.data, "base64").toString()).toBe(`paper at u/${CV}`);
    expect(p.ext).toBe("pdf");
    expect(p.have.fields).toEqual(["Finance"]);
    expect(events.map((e) => e.action)).toEqual(["document.opened"]);
    expect(tables.jobs[0].run_at).toBe("2026-12-29T18:00:00.000Z");
  });
});

describe("what it keeps", () => {
  it("fills the blanks, leaves the applicant's own answers, and finishes the job", async () => {
    const { keepReading } = await import("@/lib/desk");
    expect(await keepReading(CV, reading())).toEqual({ ok: true });
    const p = tables.profiles[0].profile as { identity: Row; goals: Row; education: Row[]; work: Row[]; skills: string[] };
    expect(p.identity).toMatchObject({ full_name: "Ada Obi", citizenship: "Nigeria" });
    expect(p.goals.fields).toEqual(["Finance"]);
    expect(p.education).toHaveLength(1);
    expect(p.education[0]).toMatchObject({ field: "Accounting", grade: "First Class", gpa: 4.21 });
    expect(p.work[0]).toMatchObject({ company: "Acme", role: "Analyst" });
    expect(p.skills).toEqual(["Excel"]);
    expect(tables.documents[0]).toMatchObject({ status: "extracted" });
    expect(tables.jobs[0]).toMatchObject({ status: "done" });
    expect(did).toEqual(["shortlist"]); // the shortlist starts; no AI tidying run is asked for
    expect(await keepReading(CV, reading())).toEqual({ ok: false, why: "not waiting" });
  });

  it("refuses a reading that isn't in the agent's own shape", async () => {
    const { keepReading } = await import("@/lib/desk");
    expect((await keepReading(CV, reading({ detected_kind: "spaceship" }))).ok).toBe(false);
    expect((await keepReading(CV, null)).ok).toBe(false);
    expect(tables.documents[0].status).toBe("uploaded");
  });

  it("tells the applicant when a paper can't be opened", async () => {
    const { cannotRead } = await import("@/lib/desk");
    expect(await cannotRead(CV, "This PDF can't be opened. It may be password-protected or damaged.")).toBe(true);
    expect(tables.documents[0].status).toBe("failed");
    expect(tables.jobs[0].status).toBe("done");
    expect(did).toEqual(["told:We couldn't read My CV.PDF"]);
  });
});
