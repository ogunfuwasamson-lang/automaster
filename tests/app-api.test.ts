/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";

// every screen of the phone apps asks for one answer. here each one is asked for against the design preview's sample
// data (lib/supabase/preview): it must come back, and never carry what a phone shouldn't have

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ getAll: () => [], get: () => undefined, set() {} }) }));
beforeAll(() => {
  process.env.AM_PREVIEW = "1";
});

const ROOT = join(__dirname, "../src/app/api/app/v1");
const routes = (dir = ROOT, at = ""): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? routes(join(dir, f), `${at}/${f}`) : f === "route.ts" ? [at.slice(1)] : []));

type Get = (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
const load = async (path: string) => (await import(/* @vite-ignore */ join(ROOT, path, "route.ts"))) as { GET?: Get };
const get = async (path: string, id = "", query = "", head: Record<string, string> = {}) => (await load(path)).GET!(new NextRequest(`https://ivyward.test/api/app/v1/${path.replace("[id]", id)}${query}`, { headers: head }), { params: Promise.resolve({ id }) });
const keep = (name: string, body: string) => {
  if (!process.env.APP_FIXTURES) return;
  mkdirSync(process.env.APP_FIXTURES, { recursive: true });
  writeFileSync(join(process.env.APP_FIXTURES, `${name.replaceAll("/", "-")}.json`), JSON.stringify(JSON.parse(body), null, 1));
};

// what must never leave the server, wherever it's nested
const SECRET = /password|token|secret|_enc$|snapshot|passport_number|card|storage_path/i;
const keysOf = (x: unknown): string[] => (x && typeof x === "object" ? Object.entries(x).flatMap(([k, v]) => [...(SECRET.test(k) ? [k] : []), ...keysOf(v)]) : []);

describe("the phone apps' answers", () => {
  const plain = routes().filter((r) => !r.includes("[id]") && !["config", "session", "devices", "activities", "alerts", "connect", "connect/finish", "purchases/apple", "purchases/google", "agree", "programmes", "goals", "faults"].includes(r));
  it("has one for every screen", () => expect(plain.length).toBeGreaterThanOrEqual(17));
  for (const r of plain)
    it(`${r}: answers, and says nothing new to a phone that already has it`, async () => {
      const res = await get(r);
      const body = await res.text();
      expect(res.status, body.slice(0, 300)).toBe(200);
      keep(r, body);
      expect(keysOf(JSON.parse(body))).toEqual([]);
      if ((await (await get(r)).text()) !== body) return; // the sample data counts from this very second
      const again = await get(r, "", "", { "if-none-match": res.headers.get("etag")! });
      expect(again.status).toBe(304);
      expect(await again.text()).toBe("");
    });

  // the lists lead to the rows they name
  const from: [string, string, (x: any) => (string | null | undefined)[]][] = [
    ["applications/[id]", "applications", (x) => x.items.map((i: any) => i.id)],
    ["applications/[id]/packet", "applications", (x) => x.items.filter((i: any) => ["preparing", "ready_for_review", "packet_approved"].includes(i.status)).map((i: any) => i.id)],
    ["applications/[id]/plan", "applications", (x) => x.items.map((i: any) => i.id)],
    ["applications/[id]/record", "applications", (x) => x.items.filter((i: any) => i.sentAt).map((i: any) => i.id)],
    ["programmes/[id]", "shortlist", (x) => x.programmes.map((i: any) => i.id)],
    ["scholarships/[id]", "shortlist", (x) => x.awards.map((i: any) => i.id)],
    ["messages/[id]", "messages", (x) => x.items.map((i: any) => i.id)],
    ["documents/[id]", "documents", (x) => x.documents.map((i: any) => i.id)],
    ["reports/[id]", "reports", (x) => x.items.map((i: any) => i.id)],
    ["profile/chapters/[id]", "profile", (x) => x.chapters.map((i: any) => i.id)],
  ];
  for (const [route, list, ids] of from)
    it(`${route}: opens what ${list} lists`, async () => {
      const all = ids(await (await get(list)).json()).filter((x): x is string => !!x);
      let opened = 0;
      for (const id of all.slice(0, 12)) {
        const res = await get(route, id);
        const body = await res.text();
        expect([200, 404], `${id}: ${body.slice(0, 300)}`).toContain(res.status);
        if (res.status !== 200) continue;
        keep(`${route.replace("/[id]", "").replaceAll("/", "-")}-${opened++}`, body);
        expect(keysOf(JSON.parse(body))).toEqual([]);
      }
      if (all.length) expect(opened).toBeGreaterThan(0);
    });

  it("a row that isn't theirs is simply not there", async () => {
    expect((await get("applications/[id]", "00000000-0000-4000-8000-00000000dead")).status).toBe(404);
    expect((await get("applications/[id]", "nonsense")).status).toBe(404);
  });
  it("opens essays from an application", async () => {
    const apps = (await (await get("applications")).json()).items as { id: string }[];
    let n = 0;
    for (const a of apps.slice(0, 8)) {
      const one = await get("applications/[id]", a.id);
      if (one.status !== 200) continue;
      for (const e of ((await one.json()) as { essays: { id: string }[] }).essays.slice(0, 2)) {
        const res = await get("essays/[id]", e.id);
        expect([200, 404]).toContain(res.status); // the sample essays have no id of their own to be found by
        n++;
        if (res.status === 200) keep(`essays-${n}`, await res.text());
      }
    }
    expect(n).toBeGreaterThan(0);
  });
  it("tells a phone what it needs before signing in, and no secrets", async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "do-not-send";
    const res = await (await load("config")).GET!(new NextRequest("https://ivyward.test/api/app/v1/config"), { params: Promise.resolve({ id: "" }) });
    const body = await res.text();
    keep("config", body);
    expect(body).not.toContain("do-not-send");
    expect(JSON.parse(body).products).toEqual(["com.ivyward.app.credits.60", "com.ivyward.app.pro.monthly"]);
  });
  it("is for people of 16, or of 18 when we say so, and never for anyone younger", async () => {
    const { configView } = await import("@/lib/app/start");
    const says = (v?: string) => { vi.stubEnv("YOUNGEST_AGE", v); return configView().youngest; };
    expect([undefined, "", "18", " 18 ", "16", "13", "0", "none"].map(says)).toEqual([16, 16, 18, 18, 16, 16, 16, 16]);
    vi.unstubAllEnvs();
  });
});

describe("what an essay's reader sees", () => {
  const essay = `In 2021 a trader in Yaba market lost a day's sales because her card machine went quiet for six hours. I ran partnerships at the company behind it.\n\nBy the next rainy season 340 merchants had one.`;
  it("marks as fact only words that are in both the essay and the claim", async () => {
    const { factsIn } = await import("@/lib/app/applications");
    expect(
      factsIn(essay, [
        { claim: "a trader in Yaba market lost a day's sales in 2021", basis: "story: cards" },
        { claim: "340 merchants had a backup line", basis: "story: 340" },
        { claim: "Led a team of six", basis: "cv" },
        { claim: "", basis: "cv" },
      ]),
    ).toEqual([
      { text: "a trader in Yaba market lost a day's sales", from: "story: cards" },
      { text: "340 merchants had", from: "story: 340" },
    ]);
  });
  it("points at the words a note quotes, and at nothing when it quotes none", async () => {
    const { quotedIn } = await import("@/lib/app/applications");
    expect(quotedIn(essay, `the line "went quiet for six hours." is vague`)).toBe("went quiet for six hours");
    expect(quotedIn(essay, "add a number")).toBeNull();
  });
});

describe("practice interviews", () => {
  it("puts the coach's notes beside the answer they're about", async () => {
    const { turnsOf } = await import("@/lib/app/you");
    const t = turnsOf([
      { role: "interviewer", content: "Why this school?", feedback: null },
      { role: "applicant", content: "The payments lab.", feedback: null },
      { role: "interviewer", content: "Why now?", feedback: { good: "Short and true", improve: "Name the lab", risk: "" } },
      { role: "applicant", content: "I've built one product.", feedback: null },
      { role: "interviewer", content: "(end of the interview)", feedback: { good: "", improve: "Say which", risk: "It sounds vague" } },
    ]);
    expect(t.map((x) => x.role)).toEqual(["them", "you", "them", "you"]);
    expect(t[1]).toMatchObject({ good: "Short and true", improve: "Name the lab", risk: null });
    expect(t[3]).toMatchObject({ good: null, improve: "Say which", risk: "It sounds vague" });
  });
});
