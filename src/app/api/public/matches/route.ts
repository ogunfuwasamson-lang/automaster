import { NextResponse, type NextRequest } from "next/server";
import { matchesFor } from "@/lib/matches";
import { emptyProfile, REGIONS, type Profile } from "@/lib/profile";
import { cleanSchool, type StudyLevel } from "@/lib/match-rules";
import { applySharpen, BUDGET, type SharpenKey } from "@/lib/sharpen";
import { RateLimiter } from "@/lib/rate-limit";
import { clientIp } from "@/lib/link-limits";

export const runtime = "nodejs";

// every search reads the programme tables: 200 in ten minutes from one network (mobile carriers put many people behind
// one address)
const searches = new RateLimiter(200, 10 * 60_000);

const LEVELS = new Set(["undergraduate", "masters", "phd"]);

// the public matcher (/match): programmes our agents have checked that fit a level, fields and regions. no
// account, no model call, nothing stored. only what the cards show goes back.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const level = LEVELS.has(q.get("level") ?? "") ? (q.get("level") as StudyLevel) : null;
  const fields = (q.get("fields") ?? "").split("|").map((f) => f.trim().slice(0, 60)).filter(Boolean).slice(0, 4);
  const regions = (q.get("regions") ?? "").split(",").filter((r) => Object.hasOwn(REGIONS, r)).slice(0, 9);
  if (!regions.length) return NextResponse.json({ matches: [] });
  if (!searches.take(clientIp(req))) return NextResponse.json({ error: "Too many searches from this network. Try again in a few minutes.", matches: [] }, { status: 429, headers: { "retry-after": "300" } });
  // the answers from "sharpen your matches", when given
  const n = q.get("funding") ?? q.get("need") ?? "";
  const need = ["full", "partial", "self"].includes(n) ? (n as "full" | "partial" | "self") : null;
  const budget = Object.hasOwn(BUDGET, q.get("budget") ?? "") ? BUDGET[q.get("budget")!] : null;
  const prefs = { need, budget, avoidTests: q.get("tests") === "avoid", waiver: q.get("english") === "waiver" };
  // once they've said how their grades are, each one says how likely it is, and the list is a mix
  const grades = q.get("grades");
  const who = grades && ["first", "upper_second", "lower_second", "third"].includes(grades) ? answersOf(level, q) : undefined;
  const matches = (await matchesFor({ level, fields, regions, ...prefs }, 6, who).catch(() => [])).map((m) => ({
    programId: m.programId,
    school: cleanSchool(m.school),
    program: m.program,
    country: m.country,
    deadline: m.deadline,
    funding: m.funding,
    awards: m.awards,
    tuition: m.tuition,
    englishWaiver: m.englishWaiver,
    chance: m.chance,
  }));
  return NextResponse.json({ matches }, { headers: { "cache-control": "public, max-age=300" } });
}

// what they tapped, in the shape an account keeps it. nothing is stored
function answersOf(level: StudyLevel | null, q: URLSearchParams): Profile {
  const blank = emptyProfile();
  const keys: SharpenKey[] = ["funding", "budget", "english", "tests", "grades"];
  return keys.reduce((p, k) => (q.get(k) && q.get(k) !== "skip" ? applySharpen(p, k, q.get(k)!) : p), { ...blank, goals: { ...blank.goals, study_level: level } });
}
