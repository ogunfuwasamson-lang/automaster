import "server-only";
import { after } from "next/server";
import type { Auth } from "@/lib/app/http";
import { daysLeft, schoolBook, sentence, todayIso, type Book, type School, isId } from "@/lib/app/shared";
import { regionName, shortlistRun } from "@/lib/app/home";
import { refuse } from "@/lib/app/write";
import { billingState } from "@/lib/billing";
import { bandOrder, chanceOf, factsOf, type Chance } from "@/lib/chance";
import { CREDITS, applicationsFor } from "@/lib/credit-prices";
import { applicantOf, pickDeadline, type Applicant, type Round } from "@/lib/deadline";
import { checklistFor } from "@/lib/doc-data";
import { slugify } from "@/lib/directory";
import { SCREEN_REASON } from "@/lib/fit";
import { logEvent } from "@/lib/events";
import { isLocked } from "@/lib/free-tier";
import { asStored, schoolOnly } from "@/lib/school-notes";
import { matchRank, statusLabel, studentStatusOf, tally } from "@/lib/funding-status";
import { drain } from "@/lib/jobs";
import { checkLimit } from "@/lib/limits";
import { loadProfile, type Profile } from "@/lib/profile";
import { enqueue } from "@/lib/queue";
import { chromeOnly, host as hostOf } from "@/lib/school-memory";
import { inviteCode, shareProps } from "@/lib/share-data";
import { admin } from "@/lib/supabase/admin";
import { balance } from "@/lib/wallet";
import type { ShareProgram } from "@/lib/share-school";
import type { GradeRule } from "@/lib/grades";
import { AWARD_OFFLINE, COURSE_OFFLINE, offline } from "@/lib/offline";
import { tuitionOf, tuitionText } from "@/lib/tuition";

// the shortlist, one programme, scholarships. what a school "wants" is only ever what its own pages said, with the day
// they were read; anything not found is left out or says so

type Raw = {
  id: string;
  status: string;
  tier: string | null;
  fit_score: number | null;
  fit_reasoning: string | null;
  angle: string | null;
  target_deadline: string | null;
  portal_url: string | null;
  created_at: string;
  programs: {
    id: string;
    name: string;
    degree: string | null;
    url: string | null;
    test_policy: string | null;
    app_fee_usd: number | null;
    fee_waiver: string | null;
    tuition_usd: number | null;
    duration_months: number | null;
    ielts_min: number | string | null;
    toefl_min: number | null;
    verified_at: string | null;
    deadlines: Round[] | null;
    funding_signals: { full_funding_realistic?: string; summary?: string; english_moi_waiver?: string; test_notes?: string; english_notes?: string; post_study_work?: string; grade?: GradeRule | null } | null;
    source_urls: string[] | null;
    schools: { id: string; name: string; city: string | null; state: string | null; country: string | null; region: string | null; ranking_note: string | null };
    funding_opportunities?: { name: string; kind: string; amount_note: string | null; intl_eligible: boolean | null; url: string | null }[];
  };
};
const PROGRAM = "id, name, degree, url, test_policy, app_fee_usd, fee_waiver, tuition_usd, duration_months, ielts_min, toefl_min, verified_at, deadlines, funding_signals, source_urls, schools(id, name, city, state, country, region, ranking_note)";

const FUND: Record<string, string> = { likely: "Full funding likely", possible: "Full funding possible", rare: "Full funding rare" };
const TEST: Record<string, string> = { required: "GRE or GMAT needed", optional: "GRE and GMAT optional", waivable: "GRE or GMAT can be waived", not_required: "No GRE or GMAT" };
const ENGLISH: Record<string, string> = { accepted: "A letter works in place of an English test", not_accepted: "English test needed", case_by_case: "They decide on English tests case by case" };

// what the agents wrote when they checked it: what's in its favour, and what to look at. the rules we judge by ourselves
// (lib/chance) are left out of the second: they were true on that day, and the page says today's
const split = (text: string | null) => {
  const lines = (text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  return { check: lines.filter((l) => l.startsWith("⚑")).map((l) => l.replace(/^⚑\s*/, "")).filter((l) => !SCREEN_REASON.test(l)), why: lines.filter((l) => !l.startsWith("⚑")) };
};

export type Match = {
  id: string; // the application this programme is on their list as
  programId: string;
  school: School;
  region: string | null;
  programme: string;
  degree: string | null;
  status: string;
  tier: string | null;
  fit: number | null;
  chance: Chance; // how realistic it is for them, and why (lib/chance)
  deadline: { date: string | null; days: number | null; note: string | null };
  tuition: { usd: number; per: "year" | "programme" | "unknown" } | null;
  funding: string | null; // likely | possible | rare
  noEnglishTest: boolean;
  freeToApply: boolean;
  own: boolean; // its site only opens in the applicant's own browser or phone
  check: string | null; // the first thing to look at before preparing it
  checks: number;
  line: string | null;
};

function matchOf(r: Raw, book: Book, today: string, profile: Profile, own: Set<string>): Match {
  const p = r.programs, who: Applicant = applicantOf(profile);
  const due = r.target_deadline ? null : pickDeadline(p.deadlines, today, who, p.schools);
  const t = tuitionOf(p);
  const { check, why } = split(r.fit_reasoning);
  const fs = p.funding_signals ?? {};
  return {
    id: r.id,
    programId: p.id,
    school: book.of(p.schools),
    region: p.schools.region,
    programme: p.name.split(" (")[0],
    degree: p.degree,
    status: r.status,
    tier: r.tier,
    fit: r.fit_score == null ? null : Number(r.fit_score),
    chance: chanceOf(profile, factsOf(p), today),
    deadline: { date: r.target_deadline, days: daysLeft(r.target_deadline, today), note: r.target_deadline ? null : due?.state === "not_out" ? "Not out yet" : due?.state === "rolling" ? "No fixed date" : "No date yet" },
    tuition: t ? { usd: t.yearUsd ?? t.usd, per: t.yearUsd ? "year" : t.per } : null,
    funding: fs.full_funding_realistic && fs.full_funding_realistic in FUND ? fs.full_funding_realistic : null,
    noEnglishTest: fs.english_moi_waiver === "accepted",
    freeToApply: p.app_fee_usd === 0,
    own: own.has(p.schools.id),
    check: check[0] ?? null,
    checks: check.length,
    line: why[0] ?? null,
  };
}

const AWARD = "id, fit, why, status, application_id, amount_awarded_usd, applications(status, runner_status), funding_opportunities(id, name, sponsor, url, amount_note, deadline, eligibility, intl_eligible, levels, host_countries, awards_count, requirements, documents, covers, checked_at, slug)";
type RawAward = {
  id: string;
  fit: string | null;
  why: string | null;
  status: string | null;
  application_id: string | null;
  amount_awarded_usd: number | null;
  applications: { status: string; runner_status: string | null } | null;
  funding_opportunities: { id: string; name: string; sponsor: string | null; url: string | null; amount_note: string | null; deadline: string | null; eligibility: string | null; intl_eligible: boolean | null; levels: string[] | null; host_countries: string[] | null; awards_count: number | null; requirements: unknown; documents: unknown; covers: unknown; checked_at: string | null; slug: string | null } | null;
};

const awardOf = (x: RawAward, today: string) => {
  const o = x.funding_opportunities!;
  return {
    id: x.id,
    name: o.name,
    sponsor: o.sponsor,
    amount: o.amount_note,
    countries: o.host_countries ?? [],
    levels: o.levels ?? [],
    deadline: o.deadline,
    days: daysLeft(o.deadline, today),
    fit: x.fit,
    status: studentStatusOf(x.status),
    label: statusLabel(x.status),
    applicationId: x.application_id,
    won: x.amount_awarded_usd,
  };
};

export async function shortlistView({ sb }: Auth) {
  const today = todayIso();
  const [book, appsQ, awardsQ, prof, run, failed] = await Promise.all([
    schoolBook(sb),
    sb.from("applications").select(`id, status, tier, fit_score, fit_reasoning, angle, target_deadline, portal_url, created_at, programs(${PROGRAM})`).in("status", ["researching", "shortlisted", "dropped"]).order("fit_score", { ascending: false, nullsFirst: false }).limit(400),
    sb.from("user_funding").select(AWARD).limit(500),
    sb.from("profiles").select("profile, auto_scholarships").single(),
    shortlistRun(sb),
    sb.from("jobs").select("id", { count: "exact", head: true }).eq("agent", "recon").eq("status", "failed"),
  ]);
  const profile = loadProfile(prof.data?.profile);
  const rows = ((appsQ.data ?? []) as unknown as Raw[]).filter((r) => r.programs && r.programs.degree !== "Scholarship");
  const own = await chromeOnly(rows.filter((r) => r.status !== "dropped").map((r) => ({ id: r.programs.schools.id, host: hostOf(r.portal_url ?? r.programs.url ?? "") }))).catch(() => new Set<string>());
  // what's likely first, and in each kind what closes soonest
  const all = rows.map((r) => matchOf(r, book, today, profile, own)).sort((a, b) => bandOrder({ band: a.chance.band, days: a.deadline.days }, { band: b.chance.band, days: b.deadline.days }));
  const awards = ((awardsQ.data ?? []) as unknown as RawAward[]).filter((x) => x.funding_opportunities).sort((a, b) => matchRank({ status: a.status, deadline: a.funding_opportunities!.deadline, fit: a.fit }, today).localeCompare(matchRank({ status: b.status, deadline: b.funding_opportunities!.deadline, fit: b.fit }, today)));
  return {
    today,
    finding: run,
    failed: failed.count ?? 0,
    // what needs a check after what doesn't
    programmes: [...all.filter((m) => m.status === "shortlisted"), ...all.filter((m) => m.status === "researching")],
    dropped: all.filter((m) => m.status === "dropped"),
    awards: awards.map((x) => awardOf(x, today)),
    won: tally(awards.map((x) => ({ status: x.status, amount_awarded_usd: x.amount_awarded_usd, applications: x.applications }))),
    auto: !!(prof.data as { auto_scholarships?: boolean } | null)?.auto_scholarships,
    regions: [...new Set(all.map((m) => m.region).filter((r): r is string => !!r))].map((r) => ({ id: r, name: regionName(r) })),
  };
}

async function fromLibrary(programId: string): Promise<Raw | null> {
  const { data } = await admin().from("programs").select(`${PROGRAM}, funding_opportunities(name, kind, amount_note, intl_eligible, url)`).eq("id", programId).not("verified_at", "is", null).maybeSingle();
  if (!data) return null;
  return { id: programId, status: "library", tier: null, fit_score: null, fit_reasoning: null, angle: null, target_deadline: null, portal_url: null, created_at: "", programs: data } as unknown as Raw;
}

// one programme, before they start it
export async function programmeView(auth: Auth, applicationId: string) {
  const { sb, user } = auth;
  if (!isId(applicationId)) return null;
  const { data } = await sb.from("applications").select(`id, status, tier, fit_score, fit_reasoning, angle, target_deadline, portal_url, created_at, programs(${PROGRAM}, funding_opportunities(name, kind, amount_note, intl_eligible, url))`).eq("id", applicationId).maybeSingle();
  // one the library holds that isn't on their list yet (a first match, during setup): the same page, with nothing to start
  const r = (data as unknown as Raw | null) ?? (await fromLibrary(applicationId));
  if (!r) return null;
  const p = (r.programs = asStored(r.programs));
  const today = todayIso();
  const [book, prof, docs, bill, locked, code] = await Promise.all([
    schoolBook(sb),
    sb.from("profiles").select("profile").single(),
    checklistFor(user.id, applicationId).catch(() => null),
    billingState(user.id).catch(() => null),
    isLocked(user.id).catch(() => false),
    inviteCode(user.id).catch(() => null),
  ]);
  const profile = loadProfile(prof.data?.profile);
  const own = await chromeOnly([{ id: p.schools.id, host: hostOf(r.portal_url ?? p.url ?? "") }]).catch(() => new Set<string>());
  const { check, why } = split(r.fit_reasoning);
  const fs = p.funding_signals ?? {};
  const share = shareProps({ ...(p as unknown as ShareProgram), school: p.schools }, code);
  const english = p.ielts_min ? `IELTS ${p.ielts_min}${p.toefl_min ? `, or TOEFL ${p.toefl_min}` : ""}` : p.toefl_min ? `TOEFL ${p.toefl_min}` : null;
  return {
    ...matchOf(r, book, today, profile, own),
    place: [p.schools.city, p.schools.country].filter(Boolean).join(", ") || null,
    ranking: p.schools.ranking_note,
    months: p.duration_months,
    costs: tuitionText(p),
    fundingLine: fs.full_funding_realistic ? (FUND[fs.full_funding_realistic] ?? null) : null,
    fundingWhy: [fs.summary, offline(p.url, today) ? COURSE_OFFLINE : null].filter(Boolean).join(" ") || null,
    why: why.map(sentence),
    toCheck: check.map(sentence),
    angle: r.angle,
    // what they ask for, in the order a form does. each line says who does it
    asks: {
      documents: docs?.rows ?? [],
      test: p.test_policy ? (TEST[p.test_policy] ?? null) : null,
      testNote: fs.test_notes ?? null,
      english: fs.english_moi_waiver && ENGLISH[fs.english_moi_waiver] ? ENGLISH[fs.english_moi_waiver] : english,
      englishNote: fs.english_notes ?? english,
      fee: p.app_fee_usd,
      waiver: p.fee_waiver,
    },
    after: fs.post_study_work ?? null,
    // every date its page prints, for those who may be in another round than the one above
    rounds: (p.deadlines ?? []).filter((d) => d.round).map((d) => ({ name: d.round as string, date: d.date ?? null, days: daysLeft(d.date, today), funding: (d as { funding_priority?: string }).funding_priority === "yes" })),
    awards: (p.funding_opportunities ?? []).filter((x) => x.intl_eligible !== false).slice(0, 6).map((x) => ({ name: x.name, amount: x.amount_note, url: x.url })),
    url: offline(p.url, today) ? null : p.url,
    checkedAt: p.verified_at,
    sources: [...new Set(p.source_urls ?? [])].filter((u) => !offline(u, today)).slice(0, 6),
    // starting it sets credits aside: they're spent when it's submitted, and come back if it's dropped first
    cost: { credits: CREDITS.application, balance: bill?.creditsKnown ? bill.credits : null, enoughFor: bill?.creditsKnown ? applicationsFor(bill.credits) : null, free: !!bill && (bill.exempt || bill.bonus > 0), locked },
    share: { url: share.url, title: `${p.schools.name}: ${p.name.split(" (")[0]}` },
  };
}

const list = (x: unknown): string[] => (Array.isArray(x) ? x.map((v) => (typeof v === "string" ? v : ((v as { name?: string; label?: string; text?: string })?.name ?? (v as { label?: string })?.label ?? (v as { text?: string })?.text ?? ""))) : typeof x === "string" ? [x] : x && typeof x === "object" ? Object.entries(x).filter(([, v]) => v === true || typeof v === "string").map(([k, v]) => (v === true ? k.replace(/_/g, " ") : String(v))) : []).map((s) => s.trim()).filter(Boolean);

export async function scholarshipView({ sb, user }: Auth, id: string) {
  if (!isId(id)) return null;
  const { data } = await sb.from("user_funding").select(AWARD).eq("id", id).maybeSingle();
  const x = data as unknown as RawAward | null;
  if (!x?.funding_opportunities) return null;
  const o = x.funding_opportunities;
  const [prof, bill] = await Promise.all([sb.from("profiles").select("auto_scholarships").single(), billingState(user.id).catch(() => null)]);
  return {
    ...awardOf(x, todayIso()),
    why: (x.why ?? "").split("\n").map((l) => l.replace(/^[-•⚑]\s*/, "").trim()).filter(Boolean).map(sentence),
    eligibility: [offline(o.url, todayIso()) ? AWARD_OFFLINE : null, schoolOnly(o.eligibility)].filter(Boolean).join(" ") || null,
    openTo: o.intl_eligible,
    covers: list(o.covers),
    needs: list(o.requirements),
    documents: list(o.documents),
    places: o.awards_count,
    url: offline(o.url, todayIso()) ? null : o.url,
    checkedAt: o.checked_at,
    page: o.slug ? `/scholarships/${o.slug}` : null,
    auto: !!(prof.data as { auto_scholarships?: boolean } | null)?.auto_scholarships,
    cost: { credits: CREDITS.application, balance: bill?.creditsKnown ? bill.credits : null },
  };
}

// a programme they found themselves: a school's name, or its page, typed or shared from Safari. an agent checks it on
// the school's own site like any other, and only names the programme if that page does (lib/programme-name)
const SCHOOL = /universit|college|instit|school|academ|polytech|hochschule|akademi|[ée]cole|facult|\buni\b/i;
const UNSAID = "not stated";
export function askedFor(text: string): { school: string; program: string; url: string; why: string } | null {
  const said = text.replace(/\s+/g, " ").trim().slice(0, 500);
  const link = said.match(/https?:\/\/[^\s<>"']+/i)?.[0].replace(/[.,;:!?)\]]+$/, "");
  const words = said.replace(/https?:\/\/\S+/gi, "").trim();
  if (link) {
    let u: URL;
    try {
      u = new URL(link);
    } catch {
      return null;
    }
    // a public website, by name
    if (u.username || u.password || u.port || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname) || /\.(local|internal|localhost|lan|home|corp)$/i.test(u.hostname)) return null;
    return { school: `${UNSAID}: the school whose page this is`, program: `${UNSAID}: the programme on the starting url`, url: u.href, why: `they found this page themselves${words ? `: "${words.slice(0, 200)}"` : ""}` };
  }
  if (words.length < 3 || !/\p{L}{2}/u.test(words)) return null;
  const parts = words.split(/\s+(?:at|[-–—|@])\s+|\s*[,|:]\s+/i).map((x) => x.trim()).filter(Boolean);
  const school = parts.length > 1 ? parts.find((x) => SCHOOL.test(x)) : null;
  const program = school ? parts.filter((x) => x !== school).join(", ") : "";
  return { school: school ?? words, program: program || `${UNSAID}: the one that suits them best there`, url: "", why: `they asked for it themselves: "${words.slice(0, 200)}"` };
}

const AT_ONCE = 5;
export async function addProgramme({ user }: Auth, { text }: { text: string }) {
  const asked = askedFor(text);
  if (!asked) return refuse("Type a school's name, or paste the programme's page.", 400);
  const [have, blocked, going, prof] = await Promise.all([
    balance(user.id),
    checkLimit(user.id, "recon_run"),
    admin().from("jobs").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("agent", "recon").eq("task", "research_program").like("idempotency_key", `research:${user.id}:own:%`).in("status", ["queued", "running"]),
    admin().from("profiles").select("profile").eq("id", user.id).maybeSingle(),
  ]);
  if (have < CREDITS.check) return refuse("Checking a programme takes 1 credit, and you have none left.", 402, "credits");
  if (blocked) return refuse(sentence(blocked), 402);
  if ((going.count ?? 0) >= AT_ONCE) return refuse("Your agents are still checking the last five. Add this one when they're done.", 409);
  const degree = loadProfile(prof.data?.profile).goals.degree_types?.[0] ?? "";
  // the front of the queue: they're waiting for it
  await enqueue({ userId: user.id, agent: "recon", task: "research_program", payload: { ...asked, degree, funding_angle: "", asked: true }, idempotencyKey: `research:${user.id}:own:${slugify(asked.url || text).slice(0, 120)}:${todayIso()}`, runAt: new Date("2000-01-01T00:00:00Z") });
  await logEvent({ userId: user.id, actor: "user", action: "program.asked", context: { by: asked.url ? "link" : "name" } });
  after(() => drain("inline-own-programme", 1).catch(() => {}));
  return { ok: true, credits: CREDITS.check };
}
