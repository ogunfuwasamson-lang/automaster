import { NextResponse, type NextRequest } from "next/server";
import { matchesFor } from "@/lib/matches";
import { REGIONS } from "@/lib/profile";
import { cleanSchool, type StudyLevel } from "@/lib/match-rules";
import { BUDGET } from "@/lib/sharpen";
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
  const matches = (await matchesFor({ level, fields, regions, ...prefs }).catch(() => [])).map((m) => ({
    programId: m.programId,
    school: cleanSchool(m.school),
    program: m.program,
    country: m.country,
    deadline: m.deadline,
    funding: m.funding,
    awards: m.awards,
    tuition: m.tuition,
    englishWaiver: m.englishWaiver,
  }));
  return NextResponse.json({ matches }, { headers: { "cache-control": "public, max-age=300" } });
}
