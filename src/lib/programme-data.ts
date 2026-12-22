import "server-only";
import { admin } from "@/lib/supabase/admin";
import { pickDeadline, usableDates, type Round } from "@/lib/deadline";
import { cleanName, cleanSchool, levelOfDegree } from "@/lib/match-rules";
import { publishable, type PublicProgramme } from "@/lib/programme-pages";
import { tuitionOf } from "@/lib/tuition";

const rounds = (d: unknown): Round[] => (Array.isArray(d) ? (d as Round[]) : []);

// the library, public-safe: only structured fields (no research notes, which can mention an applicant).
// cached per server for an hour; the pages themselves revalidate every few hours.
let cache: { at: number; rows: PublicProgramme[] } | null = null;

export async function publicProgrammes(): Promise<PublicProgramme[]> {
  if (cache && Date.now() - cache.at < 3600_000) return cache.rows;
  // local design preview only: a saved copy of the library instead of the database
  const fixture = process.env.NODE_ENV !== "production" && process.env.AM_PREVIEW === "1" ? process.env.AM_PREVIEW_LIBRARY : undefined;
  // the API returns at most 1,000 rows a request, and the library is far bigger: page through it
  let data: unknown[] = [];
  if (fixture) data = JSON.parse((await import("node:fs")).readFileSync(fixture, "utf8")) as unknown[];
  else
    for (let from = 0; ; from += 1000) {
      const { data: page, error } = await admin()
        .from("programs")
        .select("id, name, degree, url, kind, deadlines, funding_signals, test_policy, tuition_usd, duration_months, source_urls, verified_at, schools!inner(name, country, region)")
        .not("schools.region", "is", null)
        // checked programmes only: one added from an applicant's admission letter isn't researched yet (agents/admission)
        .not("verified_at", "is", null)
        .order("id")
        .range(from, from + 999);
      if (error) throw new Error(error.message);
      data = data.concat(page ?? []);
      if (!page || page.length < 1000) break;
    }
  const rows: PublicProgramme[] = [];
  for (const r of (data ?? []) as unknown as {
    id: string;
    name: string;
    degree: string | null;
    url: string | null;
    kind: string | null;
    deadlines: Round[] | null;
    funding_signals: { full_funding_realistic?: string | null; english_moi_waiver?: string | null; summary?: string | null; tuition_basis?: string | null } | null;
    test_policy: string | null;
    tuition_usd: number | null;
    duration_months: number | null;
    verified_at: string | null;
    source_urls?: string[] | null;
    schools: { name: string; country: string | null; region: string };
  }[]) {
    if (r.kind === "scholarship" || /\bonline\b|distance learning/i.test(r.name) || !publishable(r)) continue;
    const next = pickDeadline(rounds(r.deadlines), todayISO(), {}, r.schools);
    const year = tuitionOf(r)?.yearUsd ?? null; // the page's column and its range are a year's fee (lib/tuition)
    rows.push({
      id: r.id,
      name: cleanName(r.name),
      school: cleanSchool(r.schools.name),
      country: r.schools.country,
      region: r.schools.region,
      level: levelOfDegree(r.degree, r.name),
      degree: r.degree ?? "",
      url: r.url && /^https?:\/\//.test(r.url) ? r.url : null,
      tuition: year && year > 500 && year < 200000 ? year : null,
      testPolicy: r.test_policy,
      moi: r.funding_signals?.english_moi_waiver ?? null,
      funding: r.funding_signals?.full_funding_realistic ?? null,
      // the dates someone from abroad could apply by, from the same picker the app uses (lib/deadline): never a
      // home-students-only round, a deposit date or the day applications open
      deadlines: usableDates(rounds(r.deadlines), todayISO(), {}, r.schools),
      next: next.state === "open" ? next.date : null,
      checked: r.verified_at?.slice(0, 10) ?? null,
      register: (r.source_urls ?? []).some((u) => /data\.gov\.au|cricos|daad\.de/i.test(u)),
    });
  }
  // the same programme researched twice (for two applicants, or under a slightly different name): keep the
  // most recently checked copy
  const key = (r: PublicProgramme) => `${r.school.toLowerCase()}|${r.name.toLowerCase().replace(/in-person|on campus|full-time|[^a-z]/g, "")}`;
  const best = new Map<string, PublicProgramme>();
  for (const r of rows) {
    const k = key(r);
    const have = best.get(k);
    if (!have || (r.checked ?? "") > (have.checked ?? "") || (!have.tuition && r.tuition)) best.set(k, r);
  }
  const unique = [...best.values()];
  cache = { at: Date.now(), rows: unique };
  return unique;
}

export const todayISO = () => new Date().toISOString().slice(0, 10);
