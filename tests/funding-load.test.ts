// scripts/funding on its way to the database: who an award is for is read from its own words, and a source that fails to
// load doesn't take the others with it. python runs the real scripts; a stand-in answers for supabase's api
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it, expect } from "vitest";

function python(args: string[], { input = "", env = {} as Record<string, string> } = {}) {
  return new Promise<{ code: number | null; out: string }>((done, fail) => {
    const p = spawn("python3", args, { env: { PATH: process.env.PATH ?? "", ...env } as unknown as NodeJS.ProcessEnv });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("error", fail);
    p.on("close", (code) => done({ code, out }));
    p.stdin.end(input);
  });
}
const toSql = async (call: string, input: unknown) => {
  const r = await python(["-c", `import sys,json; sys.path.insert(0,"scripts/funding"); import to_sql; x=json.load(sys.stdin); print(json.dumps(${call}))`], { input: JSON.stringify(input) });
  if (r.code !== 0) throw new Error(r.out);
  return JSON.parse(r.out);
};

describe("who an award is for", () => {
  it("reads the countries out of the award's own words, and only when it's limited to them", async () => {
    const words = [
      "To be eligible you must: be a citizen of Japan, South Korea, Taiwan or Thailand; be applying from Australia or overseas",
      "Be a citizen or permanent resident of Vietnam at the time of your application",
      "you must: be a citizen of countries in Africa; hold an offer",
      "Are you a new student from Kenya? The university has a partnership with the county government",
      "Be a citizen of a country other than Australia",
      "Students from all countries are eligible",
      "International students who are citizens of India need an average of 65%",
      "Open to all commencing international students",
    ];
    const [asia, vietnam, africa, kenya, ...open] = await toSql("[to_sql.people_in(w) for w in x]", words);
    expect(asia).toEqual(["JP", "KR", "TH", "TW"]);
    expect(vietnam).toEqual(["VN"]);
    expect(africa).toHaveLength(54);
    expect(africa).toEqual(expect.arrayContaining(["ET", "NG", "ZA"]));
    expect(kenya).toEqual(["KE"]);
    expect(open).toEqual([[], [], [], []]);
  });

  it("widens a list that names one country of the many its words do, keeps a longer one, and marks awards for students who are already there", async () => {
    const award = { provider_type: "university", intl_eligible: true, host_countries: ["AU"], nationalities: [] as string[] };
    const rows = [
      { ...award, nationalities: ["ZA"], eligibility: "be a citizen of countries in Africa" },
      { ...award, nationalities: ["IN", "LK", "BD"], eligibility: "be a citizen of India" },
      { ...award, eligibility: "Be a currently enrolled student who has completed the first year of the degree" },
      { ...award, provider_type: "government", eligibility: "be a citizen of India" },
    ];
    const [africa, south, there, gov] = await toSql("(to_sql.mark_people(x), x)[1]", rows);
    expect(africa.nationalities).toHaveLength(54);
    expect(south.nationalities).toEqual(["IN", "LK", "BD"]);
    expect(there.details.enrolment_status).toBe("Current student");
    expect(gov.nationalities).toEqual([]); // a government's list has its own field for this, and it's filled in
  });
});

it("a source that fails doesn't stop the ones after it, and the run still ends in an error that names it", async () => {
  const calls: { fn: string; body: Record<string, unknown> }[] = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d));
    req.on("end", () => {
      const fn = req.url!.split("/").pop()!;
      const body = JSON.parse(raw);
      calls.push({ fn, body });
      const refused = body.p_key === "cgs";
      const answer = fn === "funding_load_source" ? { id: body.p_key, at: "2026-12-29T00:00:00Z" } : fn === "funding_load_rows" ? body.p_rows.length : 0;
      res.writeHead(refused ? 400 : 200, { "content-type": "application/json" }).end(JSON.stringify(refused ? { code: "22P02" } : answer));
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const { code, out } = await python(["-I", "scripts/funding/load_api.py", "cgs", "csc", "great"], { env: { AGENT37_ENV: `NEXT_PUBLIC_SUPABASE_URL=${url}\nSUPABASE_SERVICE_ROLE_KEY=stand-in` } });
    expect(code).toBe(1);
    expect(out).toContain("::error::cgs: not loaded");
    expect(out).toContain("1 of the sources failed: cgs");
    expect(out).toMatch(/csc: (\d+) of \1 records loaded/);
    expect(out).toMatch(/great: (\d+) of \1 records loaded/);
    expect(calls.filter((c) => c.fn === "funding_load_rows").map((c) => c.body.p_source)).toEqual(["csc", "great"]);
    // none of these name a university in our list, so nothing looks through the whole source for some
    expect(calls.some((c) => c.fn === "funding_link_institutions")).toBe(false);
  } finally {
    server.close();
  }
});
