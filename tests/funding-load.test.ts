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

describe("the dates in an official page's own words", () => {
  const datesIn = async (rows: [string, number | null][]) => {
    const r = await python(["-c", 'import sys,json; sys.path.insert(0,"scripts/funding"); import src_open_calls as o; print(json.dumps([o.dates_in(w, y) for w, y in json.load(sys.stdin)]))'], { input: JSON.stringify(rows) });
    if (r.code !== 0) throw new Error(r.out);
    return (JSON.parse(r.out) as string[][]).map((d) => d.at(-1) ?? null);
  };
  it("knows that before 1 April means 31 March, unless a time of day follows", async () => {
    const rows = [["Submit application Before 1 APRIL", "2027-04-01"], ["before January 25 th , 2027", "2027-01-25"], ["apply before 1 April 2027 (last day: 31 March)", "2027-04-01"], ["application before 15 January, 23:59 CET", "2027-01-15"], ["before 4pm (UK time) on Tuesday 6 July 2027", "2027-07-06"], ["by 1 April 2027", "2027-04-01"], ["before you apply by 1 March 2027", "2027-03-01"]];
    const r = await python(["-c", 'import sys,json; sys.path.insert(0,"scripts/funding"); import src_open_calls as o; print(json.dumps([o.eve(w, d) for w, d in json.load(sys.stdin)]))'], { input: JSON.stringify(rows) });
    if (r.code !== 0) throw new Error(r.out);
    expect(JSON.parse(r.out)).toEqual(["2027-03-31", "2027-01-24", "2027-03-31", "2027-01-15", "2027-07-06", "2027-04-01", "2027-03-01"]);
  });
  it("reads them however the page writes them, and takes the last one in the sentence", async () => {
    expect(await datesIn([
      ["ONLY APPLICATIONS SUBMITTED BY FEBRUARY 28TH 2027 WILL BE CONSIDERED FOR THE SCHOLARSHIP", null],
      ["will be open till 15 th of January 2027", null],
      ["will open on January 25th, 2027 and will close on April, 4th, 2027", null],
      ["Applications 2 Dec 2026–2 Feb 2027", null],
      ["Call closes on: February 3 rd , 2027", null],
      ["due Jan. 15, 2027", null],
      ["Online Application January 7 – February 5, 2027", null],
      ["International Applicants March 15 , 2027", null],
    ])).toEqual(["2027-02-28", "2027-01-15", "2027-04-04", "2027-02-02", "2027-02-03", "2027-01-15", "2027-02-05", "2027-03-15"]);
  });
  it("adds the year only where the sentence leaves it out, and to the day it closes, not the day it opened", async () => {
    expect(await datesIn([
      ["are open until January 31st", 2027],
      ["Erasmus Mundus Scholarships: February 1st", 2027],
      ["Nov 1st to Feb 4th", 2027],
      ["open until January 31st", null],
    ])).toEqual(["2027-01-31", "2027-02-01", "2027-02-04", null]);
  });
  it("takes the date it's told to where a table puts another beside it, and nothing when that date has gone", async () => {
    const r = await python(["-c", `
import sys, json; sys.path.insert(0, "scripts/funding"); import src_open_calls as o
def closes(words, year):
    o.CALLS = []; o.call("x", "An Award", "A Sponsor", "https://x.example", host=["CA"], levels=["master"], closes=words, says={}, year=year)
    r, bad = o.convert(o.CALLS[0], words + " An Award"); return r["deadline"] if r else bad
row = "FALL September 15 January 15 June 21"
print("@@" + json.dumps([closes(row, ("January 15", 2099)), closes("June 1, 2099 March 15 , 2099", ("March 15 , 2099", None)), closes("FALL September 15 February 1", ("January 15", 2099))]))
`]);
    expect(JSON.parse(r.out.split("@@")[1]!)).toEqual(["2099-01-15", "2099-03-15", ["no closing date in the quoted sentence"]]);
  });
  it("reads a date in numbers day first, and won't guess at one on a north american page", async () => {
    expect(await datesIn([["Application deadline 01/03/2027", null], ["14/10/2026 13:50 - 29/01/2027 23:55", null], ["by 03/15/2027", null]])).toEqual(["2027-03-01", "2027-01-29", null]);
    const r = await python(["-c", `
import sys, json; sys.path.insert(0, "scripts/funding"); import src_open_calls as o
def call(host, closes, **k):
    o.CALLS = []; o.call("x", "An Award", "A Sponsor", "https://x.example", host=host, levels=["master"], closes=closes, says={}, **k); return o.convert(o.CALLS[0], "")[1]
print("@@" + json.dumps([call(["US"], "by 01/03/2099"), call(["SE"], "by 1 March 2099", place="apply by 15 April 2099")]))
`]);
    if (r.code !== 0) throw new Error(r.out);
    const [us, late] = JSON.parse(r.out.split("@@")[1]) as string[][];
    expect(us[0]).toContain("it could be the month first");
    expect(late[0]).toContain("the place closes on 2099-04-15, after the scholarship does");
  });
});

describe("how much of the tuition an award takes off, in its own words", () => {
  it("takes the most it can, and counts the whole fee as all of it", async () => {
    const words = ["Tuition fee waiver covering 50 % of the tuition fee", "ranging from 10 % to 30% of the tuition fee", "The scholarship covers the full tuition fee", "Grants may cover part or all of the tuition fees", "a full or partial waiver of the tuition fee", "a guaranteed tuition discount of 60 percent", "does not cover the full tuition fee", "The scholarship covers only the tuition fee in part", "Provides full subsidies covering tuition and credit fees", "full waiving of tuition and credit fees", "Waiver of tuition and miscellaneous fees", "A tuition waiver of up to NTD 100,000", "A tuition and fees waiver", "50% tuition and fees waiver", "recipients are exempt from tuition and fees"];
    const r = await python(["-c", 'import sys,json; sys.path.insert(0,"scripts/funding"); import common; print(json.dumps([common.share_of_tuition(w) for w in json.load(sys.stdin)]))'], { input: JSON.stringify(words) });
    if (r.code !== 0) throw new Error(r.out);
    expect(JSON.parse(r.out)).toEqual([50, 30, 100, 100, 100, 60, null, null, 100, 100, 100, null, 100, 50, 100]);
  });
});

describe("an award's own page fills in what the list it came from leaves empty", () => {
  it("adds what it pays and what comes first, keeps what the list says, and only while the date is ahead", async () => {
    const r = await python(["-c", `
import sys, os, json, tempfile; sys.path.insert(0, "scripts/funding"); import to_sql as t
t.DATA = tempfile.mkdtemp()
own = {"category": "fee_waiver", "amount_note": "covers 90% of the fee", "covers": ["tuition"], "eligibility": "from outside the EU", "description": "Apply for the degree first", "requirements": {"place_by": "2999-01-15"}, "details": {"percent_off": 90}, "evidence": {"amount": "covers 90%"}}
soon = {**own, "requirements": {"place_by": "2999-01-15"}}
json.dump({"list/nodate": {"deadline": None, "opens_on": None, "words": None, "page": "https://v.example", "fill": soon}, "list/late": {"deadline": None, "opens_on": None, "words": None, "page": "p", "fill": {**own, "requirements": {"place_by": "2001-01-15"}}}, "list/thin": {"deadline": "2999-02-01", "opens_on": None, "words": "until 1 February 2999", "page": "https://u.example", "fill": own}, "list/over": {"deadline": "2001-02-01", "opens_on": None, "words": "w", "page": "p", "fill": own}}, open(os.path.join(t.DATA, "dates.json"), "w"))
thin = {"source_ref": "thin", "category": "scholarship", "covers": [], "eligibility": "The list's own rule", "description": "Listed by the country's site.", "requirements": {"gpa_min": 3}, "details": None}
over = {"source_ref": "over", "category": "scholarship"}
nodate, late = {"source_ref": "nodate"}, {"source_ref": "late"}
n = t.apply_dates("list", [thin, over, nodate, late])
print("@@" + json.dumps([n, thin, over, nodate, late]))
`]);
    if (r.code !== 0) throw new Error(r.out);
    const [n, thin, over, nodate, late] = JSON.parse(r.out.split("@@")[1]);
    expect(n).toBe(2);
    // the page gives no closing date: what it pays and the day to apply for the place still count, until that day
    expect(nodate).toMatchObject({ amount_note: "covers 90% of the fee", requirements: { place_by: "2999-01-15" } });
    expect(nodate.deadline).toBeUndefined();
    expect(late).toEqual({ source_ref: "late" });
    expect(thin).toMatchObject({ category: "fee_waiver", covers: ["tuition"], amount_note: "covers 90% of the fee", eligibility: "The list's own rule", description: "Apply for the degree first. Listed by the country's site.", requirements: { place_by: "2999-01-15", gpa_min: 3 }, details: { percent_off: 90 }, deadline: "2999-02-01" });
    expect(thin.evidence).toMatchObject({ amount: "covers 90%", deadline: "until 1 February 2999" });
    expect(over).toEqual({ source_ref: "over", category: "scholarship" });
  });
});

describe("an award held back only because its dates weren't on the page its list reads", () => {
  it("is shown once its own page gives the date, and stays held when something else is in doubt", async () => {
    const r = await python(["-c", `
import sys, os, json, tempfile; sys.path.insert(0, "scripts/funding"); import to_sql as t
t.DATA = tempfile.mkdtemp()
day = {"deadline": "2999-01-06", "opens_on": None, "words": "6 January 2999", "page": "https://a.example"}
json.dump({"list/dates": {**day, "fill": {"covers": ["tuition", "stipend"]}}, "list/money": day}, open(os.path.join(t.DATA, "dates.json"), "w"))
held = lambda ref, doubts: {"source_ref": ref, "review_state": "needs_review", "covers": ["travel", "stipend"], "details": {"profile": "/x", "unconfirmed": doubts, "review_note": "not found"}}
rs = [held("dates", ["14 October 2998", "6 January 2999"]), held("money", ["6 January 2999", "€1,400"]), held("nobody", ["6 January 2999"])]
t.apply_dates("list", rs)
print("@@" + json.dumps(rs))
`]);
    if (r.code !== 0) throw new Error(r.out);
    const [dates, money, nobody] = JSON.parse(r.out.split("@@")[1]);
    expect(dates).toMatchObject({ review_state: "auto_verified", deadline: "2999-01-06", details: { profile: "/x" } });
    expect(dates.details.unconfirmed).toBeUndefined();
    expect(dates.covers).toEqual(["stipend", "travel", "tuition"]); // the list left the fee out, and its page names it
    expect(money.review_state).toBe("needs_review");
    expect(nobody.review_state).toBe("needs_review");
  });
});

describe("a page that doesn't answer on the day", () => {
  it("keeps what it said last time while that's ahead; a page that answers with other words still loses its award", async () => {
    const r = await python(["-c", `
import sys, os, json, tempfile
sys.path.insert(0, "scripts/funding")
import common, src_open_calls as o
from datetime import timedelta
common.DATA = o.DATA = tempfile.mkdtemp()
day = lambda n: (o.TODAY + timedelta(days=n))
long = lambda d: f"{d.day} {d:%B} {d.year}"
says = {"name": "An Award", "amount": "full tuition", "eligibility": "students from every country"}
o.CALLS, o.CLOSED = [], [(["erasmusmundus/over"], "https://over.example", "this round is over", day(200).isoformat())]
for ref in ("steady", "silent", "changed"):
    o.call(ref, "An Award", "A Sponsor", f"https://{ref}.example", host=["GB"], levels=["master"], closes="Closes " + long(day(60)), says=says)
o.call("dated", "Dated", "A Sponsor", "https://dated.example", host=[], levels=["master"], closes="Closes " + long(day(60)), says={}, same=["erasmusmundus/dated"])
down, other = set(), set()
def words_of(f, url):
    if url in down: raise o.HTTPError(url, 503)
    if url in other: return "This page has moved"
    return "An Award pays full tuition for students from every country. Closes " + long(day(60)) + ". Note: this round is over"
o.words_of = words_of
o.main()
down |= {"https://silent.example", "https://dated.example", "https://over.example"}; other |= {"https://changed.example"}
o.main()
print("@@" + json.dumps([sorted(x["source_ref"] for x in common.read("opencalls")), sorted(json.load(open(os.path.join(o.DATA, "dates.json"))))]))
`]);
    if (r.code !== 0) throw new Error(r.out);
    expect(JSON.parse(r.out.split("@@")[1])).toEqual([["silent", "steady"], ["erasmusmundus/dated", "erasmusmundus/over"]]);
  });
});

describe("the countries a university names on its GREAT Scholarships page", () => {
  it("takes the words quoted for it, not every country the page lists", async () => {
    const page = "GREAT Scholarships. The scheme runs in Bangladesh, China, Egypt, Ghana, India, Kenya, Malaysia, Nigeria and Pakistan. To apply you must have permanent residency and a passport for India, Malaysia, or the USA. It is worth £13,000. Deadline 19 March 2027.";
    const run = async (words: string | null) => {
      const r = await python(["-c", `import sys,json; sys.path.insert(0,"scripts/funding"); import src_official_pages as o; t,w=json.load(sys.stdin); r=o.great(None,"University of Example (USA)","https://example.ac.uk/great",t,"GREAT",w); print(json.dumps([r["nationalities"],r["review_state"],r["institution"],r["deadline"]]))`], { input: JSON.stringify([page, words]) });
      if (r.code !== 0) throw new Error(r.out);
      return JSON.parse(r.out);
    };
    expect(await run("a passport for India, Malaysia, or the USA")).toEqual([["IN", "MY", "US"], "auto_verified", "University of Example", "2027-03-19"]);
    expect((await run("a passport for Nigeria"))[1]).toBe("needs_review"); // the page doesn't say it (any more)
  });
});
