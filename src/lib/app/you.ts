import "server-only";
import type { Auth } from "@/lib/app/http";
import { daysLeft, firstNameOf, initialsOf, schoolBook, todayIso, isId } from "@/lib/app/shared";
import { logEvent } from "@/lib/events";
import { basicField } from "@/lib/form-basics";
import { updateProfile } from "@/lib/profile-store";
import { regionName } from "@/lib/app/home";
import { factOf, sourcesOf } from "@/lib/app/decide";
import { admin } from "@/lib/supabase/admin";
import { aiDown, aiStatus } from "@/lib/ai-health";
import { billingState } from "@/lib/billing";
import { applicationsFor, CREDITS } from "@/lib/credit-prices";
import { CAPABILITY_LABEL, PHONE_LABEL, PHONE_MODE, USER_SETTABLE } from "@/lib/dial";
import type { DocFact } from "@/lib/doc-facts";
import { appNeeds, docState, heldDocs } from "@/lib/doc-data";
import { docChecklist, docCount } from "@/lib/doc-checklist";
import { DOC_KINDS, DOC_KIND_WHY } from "@/lib/doc-kinds";
import { gcalReady } from "@/lib/gcal";
import { composioMail } from "@/lib/gmail";
import type { GrantMode } from "@/lib/policy";
import { completeness, LEVEL_LABEL, loadProfile, profileGaps, REGIONS, sortWork, type Profile } from "@/lib/profile";
import { answerOf, questionFor } from "@/lib/profile-questions";
import { CHAPTERS, chapterQuestions, chapterStates, formReadiness, skippedKeys, type Level } from "@/lib/profile-chapters";
import type { DetailField, DetailKind, PortalDetails } from "@/lib/portal-fields";
import { pushPrefs } from "@/lib/push-rules";
import { GROUP_SIZE, inviteUrl, referralCode, referralStats } from "@/lib/referrals";
import { creditHistory } from "@/lib/wallet";
import { whatsappState } from "@/lib/whatsapp-server";
import { loadTailoredCv } from "@/lib/tailored-cv";

// the applicant's own things: documents, profile, credits, settings, saved logins, weekly reports

export async function documentsView({ sb, user }: Auth) {
  const [book, down, docsQ, appsQ, recsQ, askedQ] = await Promise.all([
    schoolBook(sb),
    aiDown().catch(() => false),
    sb.from("documents").select("id, kind, filename, status, mime_type, extracted, created_at").order("created_at", { ascending: false }).limit(200),
    sb.from("applications").select("id, target_deadline, programs(name, degree, schools(id, name, city, country))").in("status", ["preparing", "ready_for_review", "packet_approved"]).order("target_deadline", { ascending: true, nullsFirst: false }).limit(12),
    sb.from("recommenders").select("id, name, email").not("email", "is", null).order("created_at"),
    sb.from("messages").select("id, to_email, status, sent_at, thread_id, threads!inner(application_id)").eq("purpose", "reference_request").eq("direction", "out").order("created_at", { ascending: false }).limit(200),
  ]);
  const docs = (docsQ.data ?? []) as { id: string; kind: string; filename: string; status: string; mime_type: string | null; extracted: Record<string, unknown> | null; created_at: string }[];
  const apps = (appsQ.data ?? []) as unknown as { id: string; target_deadline: string | null; programs: { name: string; schools: { id: string; name: string; city: string | null; country: string | null } } }[];
  const needs = apps.length ? await Promise.all([heldDocs(user.id), appNeeds(user.id, apps.map((a) => a.id))]).then(([held, by]) => apps.map((a) => ({ a, rows: by.get(a.id) ? docChecklist(by.get(a.id)!, held) : [] }))).catch(() => []) : [];
  // what's missing, once each, with every school that asked for it: the soonest first
  const missing = new Map<string, { kind: string | null; label: string; why: string; schools: ReturnType<(typeof book)["of"]>[]; deadline: string | null; alt: { label: string; href?: string; letter?: string } | null }>();
  for (const { a, rows } of needs)
    for (const r of rows.filter((x) => x.state === "missing")) {
      const m = missing.get(r.id) ?? { kind: r.kind ?? null, label: r.label, why: r.unlocks, schools: [], deadline: a.target_deadline, alt: r.alt ?? null };
      m.schools.push(book.of(a.programs.schools));
      missing.set(r.id, m);
    }
  // and a referee who was asked and has gone quiet
  const letters = docs.filter((d) => d.kind === "reference_letter" && d.status === "extracted").map((d) => JSON.stringify(d.extracted ?? ""));
  const asked = (askedQ.data ?? []) as unknown as Asked[];
  const talks = [...new Set(asked.filter((m) => m.status === "sent").map((m) => m.thread_id))];
  const { data: replies } = talks.length ? await sb.from("messages").select("thread_id").eq("direction", "in").in("thread_id", talks).limit(500) : { data: [] };
  const quiet = toRemind((recsQ.data ?? []) as Referee[], asked, new Map(apps.map((a) => [a.id, a.target_deadline])), letters, new Set((replies ?? []).map((m) => m.thread_id as string)));
  for (const { id, apps: theirs, ...r } of quiet) missing.set(id, { ...r, schools: apps.filter((a) => theirs.includes(a.id)).map((a) => book.of(a.programs.schools)) });
  return {
    documents: docs.map((d) => ({ id: d.id, kind: d.kind, label: kindName(d.kind), name: d.filename, state: docState(d, down), at: d.created_at, type: d.mime_type })),
    missing: [...missing.entries()].map(([id, m]) => ({ id, ...m, days: daysLeft(m.deadline) })),
    schools: needs.map(({ a, rows }) => {
      const c = docCount(rows);
      return { applicationId: a.id, school: book.of(a.programs.schools), done: c.done, total: c.total };
    }),
    kinds: DOC_KINDS.map(([id, label]) => ({ id, label, why: DOC_KIND_WHY[id] ?? null })),
  };
}

// one document: what the agents read in it
export async function documentView({ sb }: Auth, id: string) {
  if (!isId(id)) return null;
  const { data } = await sb.from("documents").select("id, kind, filename, storage_path, status, mime_type, extracted, created_at").eq("id", id).maybeSingle();
  if (!data) return null;
  const [{ data: link }, down] = await Promise.all([admin().storage.from("documents").createSignedUrl(data.storage_path as string, 600), data.status === "uploaded" ? aiDown().catch(() => false) : false]);
  return { id: data.id as string, kind: data.kind as string, label: kindName(data.kind as string), name: data.filename as string, state: docState(data as { status: string; extracted: unknown }, down), at: data.created_at as string, type: (data.mime_type as string | null) ?? null, url: link?.signedUrl ?? null, ...readOf(data.extracted) };
}

// what was read in a document, for its page: the facts (lib/doc-facts), what stood out, and what's worth a check
export function readOf(x: unknown): { facts: DocFact[]; found: string[]; issues: string[] } {
  const d = (x ?? {}) as { summary?: unknown; issues?: unknown; found?: unknown; read?: unknown; error?: unknown };
  const lines = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string" && !!s.trim()) : []);
  if (d.error) return { facts: [], found: [], issues: [] }; // why it failed is told with its state
  if (Array.isArray(d.read)) return { facts: (d.read as DocFact[]).filter((f) => f?.label && f.value), found: lines(d.found), issues: lines(d.issues) };
  // read before the facts were kept with it: the agent's own line about it, or for a letter or a receipt what its reader stored
  const { summary, issues, ...rest } = d as Record<string, unknown>;
  const facts = factsOf(Object.fromEntries(Object.entries(rest).filter(([k]) => k !== "kind" && k !== "found")));
  return { facts: typeof summary === "string" && summary.trim() ? [{ label: "In short", value: summary.trim() }, ...facts] : facts, found: [], issues: lines(issues) };
}

// a document's reading, as plain lines. what the reader stored varies by kind; lists become a line each
export function factsOf(x: unknown): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  const word = (k: string) => (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, " ").replace(/\busd\b/i, "(USD)").replace(/\bgpa\b/i, "GPA");
  const walk = (k: string, v: unknown, depth: number) => {
    if (v === null || v === undefined || v === "" || k.startsWith("_") || out.length >= 40) return;
    if (typeof v === "string" || typeof v === "number") out.push({ label: word(k), value: String(v).slice(0, 400) });
    else if (typeof v === "boolean") out.push({ label: word(k), value: v ? "Yes" : "No" });
    else if (Array.isArray(v)) {
      if (v.every((i) => typeof i === "string" || typeof i === "number")) {
        if (v.length) out.push({ label: word(k), value: v.join(", ").slice(0, 400) });
      } else for (const i of v.slice(0, 8)) if (i && typeof i === "object") out.push({ label: word(k).replace(/s$/, ""), value: Object.values(i as object).filter((y) => typeof y === "string" || typeof y === "number").slice(0, 5).join(", ").slice(0, 400) });
    } else if (typeof v === "object" && depth < 2) for (const [kk, vv] of Object.entries(v as object)) walk(kk, vv, depth + 1);
  };
  if (x && typeof x === "object") for (const [k, v] of Object.entries(x as object)) walk(k, v, 0);
  return out.filter((f) => f.value.trim());
}

const KIND = new Map<string, string>(DOC_KINDS.map(([id, label]) => [id, label]));

const kindName = (id: string) => KIND.get(id === "degree_cert" ? "degree_certificate" : id) ?? "Document";

// one question every form asks, with what they said
export type Detail = { key: string; label: string; ask: string; kind: DetailKind; options: string[]; hint: string | null; value: string | null };
const field = (f: DetailField, d: PortalDetails): Detail => ({ key: f.key, label: f.label, ask: f.ask ?? f.label, kind: f.kind ?? "text", options: f.options ?? [], hint: f.hint ?? null, value: (d[f.key] as string | null | undefined) ?? null });

// the questions behind the two cards on the details screen, in the order a form asks them
const YOU = ["legal_first_name", "legal_middle_name", "legal_last_name", "preferred_name", "date_of_birth", "gender", "city_of_birth", "country_of_birth", "passport_country", "passport_expiry", "first_language", "other_languages"];
const REACH = ["email", "phone", "address_line1", "address_line2", "city", "state", "postal_code", "country"];

type Used = { application_id: string | null; context: { title?: string; stories?: string[] } | null; artifact_versions: { artifact_id: string; artifacts: { current_version: number } | null } | null };
type Going = { id: string; status: string; programs: { schools: { id: string; name: string; city: string | null; country: string | null } } | null };

// which essays each story was used in: the writer names them on every draft, and only an essay's newest draft counts.
// it may shorten a title, so either one inside the other is the same story
export function toldIn(titles: string[], drafts: { essay: string; stories: string[] }[]): Map<string, string[]> {
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const out = new Map<string, string[]>(titles.map((t) => [t, []]));
  const seen = new Set<string>();
  for (const d of drafts) {
    if (seen.has(d.essay)) continue;
    seen.add(d.essay);
    for (const t of titles) {
      const a = plain(t);
      if (a && d.stories.some((s) => plain(s).length > 3 && (plain(s).includes(a) || a.includes(plain(s))))) out.get(t)!.push(d.essay);
    }
  }
  return out;
}

type Asked = { id: string; to_email: string | null; status: string; sent_at: string | null; thread_id: string; threads: { application_id: string | null } | null };
// where each referee's letter stands: asked when, by how many schools, whether it's here, and a reminder waiting for a yes
export function letterOf(r: { name: string; email: string | null }, asked: Asked[], going: Set<string>, letters: string[]) {
  const last = r.name.toLowerCase().split(/\s+/).at(-1) ?? "";
  const held = last.length > 2 && letters.some((l) => l.toLowerCase().includes(last));
  const mine = r.email ? asked.filter((m) => m.to_email?.toLowerCase() === r.email!.toLowerCase()) : [];
  const sent = mine.filter((m) => m.status === "sent" && m.sent_at);
  if (!held && !mine.length) return null;
  return {
    in: held,
    asked: sent.map((m) => m.sent_at!).sort().at(-1) ?? null,
    schools: new Set(sent.map((m) => m.threads?.application_id).filter((x) => x && going.has(x))).size,
    talk: (sent[0] ?? mine[0])?.thread_id ?? null,
    draft: mine.find((m) => m.status === "draft")?.id ?? null,
  };
}

type Referee = { id: string; name: string; email: string | null };
const QUIET_DAYS = 5; // as on the website: a conversation is worth a nudge after five days without a word
// referees asked for a letter who've gone quiet, for the applications still open: who, since when, by when, and the conversation
// to remind them in. "answered" is the conversations they've written back in
export function toRemind(referees: Referee[], asked: Asked[], going: Map<string, string | null>, letters: string[], answered: Set<string>, now = Date.now()) {
  return referees.flatMap((r) => {
    if (!r.email || letterOf(r, asked, new Set(going.keys()), letters)?.in) return [];
    const mine = asked
      .filter((m) => m.status === "sent" && m.sent_at && m.to_email?.toLowerCase() === r.email!.toLowerCase() && going.has(m.threads?.application_id ?? "") && !answered.has(m.thread_id))
      .sort((a, b) => b.sent_at!.localeCompare(a.sent_at!));
    if (!mine.length || now - Date.parse(mine[0].sent_at!) < QUIET_DAYS * 86_400_000) return [];
    const theirs = [...new Set(mine.map((m) => m.threads!.application_id!))];
    return [{
      id: `reference-${r.id}`,
      kind: "reference_letter",
      label: `Reference from ${r.name}`,
      why: `Asked on ${new Date(mine[0].sent_at!).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}`,
      apps: theirs,
      deadline: theirs.map((id) => going.get(id)).filter((d): d is string => !!d).sort()[0] ?? null,
      alt: { label: "Remind", href: `/messages?t=${mine[0].thread_id}` },
    }];
  });
}

// the lines the apps show that have no sheet of their own to change them in
const LINES = ["preferences.locations", "funding.application_fee_budget_usd", "preferences.max_applications"];
// where the website's hint names a page of its own
const HINTS: Record<string, string | undefined> = { "recommenders.count_lined_up": "Teachers, supervisors or managers. Their names go under Details and references." };
const listed = (xs: string[]) => new Intl.ListFormat("en-GB").format(xs);
// the profile's questions, answered by hand with api/profile/answers as on the website: what's missing first, in the order the
// agents need it. no AI call, so a profile can be finished while they rest
export function questionsOf(p: Profile, missing: string[]) {
  return [...new Set([...missing, ...LINES])].flatMap((key) => {
    const q = questionFor(key, p.goals.study_level);
    if (!q || q.kind === "link") return [];
    const now = answerOf(p, key);
    const said = Array.isArray(now) ? now : now === null ? [] : [now];
    const names = said.map((v) => q.options?.find((o) => o.value === v)?.label ?? v);
    return {
      key,
      label: q.label,
      ask: q.ask,
      hint: HINTS[key] ?? q.hint ?? null,
      kind: q.kind,
      options: q.options ?? [],
      other: q.other ?? false, // they can add one that isn't in the list
      none: q.none ?? null, // "nothing" is an answer too, in these words
      most: q.max ?? null, // the largest number, or the most of a list
      must: q.must ?? false, // the search needs it: it can't be emptied or skipped
      said,
      shown: now === null ? null : q.kind === "money" ? `$${Number(now).toLocaleString("en-US")}` : names.length ? listed(names) : (q.none ?? null),
      open: missing.includes(key),
    };
  });
}

export async function profileView({ sb, user }: Auth) {
  const [prof, asks, recs, book, used, going, asked, letters, lessons] = await Promise.all([
    sb.from("profiles").select("profile, portal_details, full_name, target_term, created_at").single(),
    sb.from("approvals").select("id, title, summary, payload").eq("kind", "fact_confirm").eq("status", "pending").order("created_at"),
    sb.from("recommenders").select("id, name, email, title, organization, relationship, phone").order("created_at"),
    schoolBook(sb),
    sb.from("events").select("application_id, context, artifact_versions(artifact_id, artifacts(current_version))").in("action", ["artifact.drafted", "artifact.revised"]).order("created_at", { ascending: false }).limit(300),
    sb.from("applications").select("id, status, programs(schools(id, name, city, country))").neq("status", "dropped").limit(500),
    sb.from("messages").select("id, to_email, status, sent_at, thread_id, threads!inner(application_id)").eq("purpose", "reference_request").eq("direction", "out").order("created_at", { ascending: false }).limit(200),
    sb.from("documents").select("extracted").eq("kind", "reference_letter").eq("status", "extracted").limit(20),
    // what the agents have learned about how they like things (never what's learned across people)
    admin().from("lessons").select("id, agent, text").eq("scope", "user").eq("user_id", user.id).eq("status", "active").order("created_at", { ascending: false }).limit(60),
  ]);
  const p = loadProfile(prof.data?.profile);
  const d = (prof.data?.portal_details ?? {}) as PortalDetails;
  const level = (p.goals.study_level as Level | null) ?? null;
  const name = p.identity.full_name ?? (prof.data?.full_name as string | null) ?? null;
  const apps = new Map(((going.data ?? []) as unknown as Going[]).filter((a) => a.programs).map((a) => [a.id, a]));
  const drafts = ((used.data ?? []) as unknown as Used[]).filter((e) => e.application_id && apps.has(e.application_id) && e.artifact_versions);
  const essays = new Map(drafts.map((e) => [e.artifact_versions!.artifact_id, e]));
  const told = toldIn(p.stories.map((s) => s.title), drafts.map((e) => ({ essay: e.artifact_versions!.artifact_id, stories: e.context?.stories ?? [] })));
  const open = new Set([...apps.values()].filter((a) => ["researching", "preparing", "ready_for_review", "packet_approved", "submitted"].includes(a.status)).map((a) => a.id));
  const held = (letters.data ?? []).map((x) => JSON.stringify(x.extracted ?? ""));
  const gaps = profileGaps(p, d, recs.data?.length ?? 0);
  return {
    name,
    firstName: firstNameOf(d, name, p.identity.citizenship),
    initials: initialsOf(name, user.email),
    email: user.email ?? null,
    joined: (prof.data?.created_at as string | null) ?? null,
    place: [p.identity.city, p.identity.country_of_residence].filter(Boolean).join(", ") || null,
    citizenship: p.identity.citizenship,
    ready: formReadiness(d, level), // how much of a form fills itself, 0 to 100
    complete: completeness(p, d, recs.data?.length ?? 0),
    goals: {
      level,
      levelName: level ? LEVEL_LABEL[level] : null,
      fields: p.goals.fields ?? [],
      degrees: p.goals.degree_types ?? [],
      term: p.goals.target_term ?? (prof.data?.target_term as string | null) ?? null,
      regions: (p.preferences.regions ?? []).map((id) => ({ id, name: regionName(id) })),
      places: p.preferences.locations ?? [],
      avoid: p.preferences.avoid ?? [],
      need: p.funding.need,
      budget: p.funding.annual_budget_usd,
      tests: p.goals.gmat_gre_plan,
      next: p.goals.short_term_goal,
      later: p.goals.long_term_goal,
      why: p.goals.why_masters,
      most: p.preferences.max_applications,
    },
    work: sortWork(p.work).map((w) => ({ company: w.company, role: w.role, start: w.start, end: w.end, location: w.location, highlights: w.highlights })),
    education: [...p.education].sort((a, b) => (b.end ?? "9999").localeCompare(a.end ?? "9999")),
    tests: p.tests,
    english: p.english.route,
    skills: p.skills,
    stories: p.stories.map((s) => ({
      title: s.title,
      summary: s.summary,
      metrics: s.metrics,
      told: (told.get(s.title) ?? []).map((essay) => {
        const e = essays.get(essay)!;
        return { id: essay, applicationId: e.application_id!, school: book.of(apps.get(e.application_id!)!.programs!.schools), essay: e.context?.title ?? "An essay" };
      }),
    })),
    details: { you: YOU.map((k) => field(basicField(k)!, d)), reach: REACH.map((k) => field(basicField(k)!, d)) },
    referees: (recs.data ?? []).map((r) => ({ id: r.id as string, name: r.name as string, email: (r.email as string | null) ?? null, title: (r.title as string | null) ?? null, organization: (r.organization as string | null) ?? null, relationship: (r.relationship as string | null) ?? null, phone: (r.phone as string | null) ?? null, letter: letterOf({ name: r.name as string, email: (r.email as string | null) ?? null }, (asked.data ?? []) as unknown as Asked[], open, held) })),
    chapters: chapterStates(d, level).map((s) => ({ id: s.chapter.id, title: s.chapter.title, blurb: s.chapter.blurb, style: s.chapter.style, done: s.done, total: s.total })),
    gaps: gaps.slice(0, 6).map((g) => ({ key: g.key, ask: questionFor(g.key, level)?.ask ?? g.ask })),
    questions: questionsOf(p, gaps.map((g) => g.key)),
    // two sources that disagree: they say which is right
    conflicts: (asks.data ?? []).map((a) => {
      const options = ((a.payload as { options?: string[] } | null)?.options ?? []).filter(Boolean);
      return { id: a.id as string, ...factOf(a.title as string), body: (a.summary as string | null) ?? null, options, from: sourcesOf(a.summary as string | null, options) };
    }),
    regions: Object.keys(REGIONS).map((id) => ({ id, name: regionName(id) })),
    learned: (lessons.data ?? []).map((l) => ({ id: l.id as string, about: (l.agent === "writer" ? "essays" : l.agent === "recon" ? "shortlist" : "other") as "essays" | "shortlist" | "other", text: l.text as string })),
  };
}

// their aims in their own words. an empty line clears it, one that isn't sent stays as it was
export async function setGoals({ user }: Auth, b: { next?: string; later?: string; why?: string; budget?: number }) {
  await updateProfile(user.id, (p) => ({
    ...p,
    goals: {
      ...p.goals,
      ...(b.next !== undefined ? { short_term_goal: b.next || null } : {}),
      ...(b.later !== undefined ? { long_term_goal: b.later || null } : {}),
      ...(b.why !== undefined ? { why_masters: b.why || null } : {}),
    },
    funding: b.budget !== undefined ? { ...p.funding, annual_budget_usd: b.budget } : p.funding,
  }));
  await logEvent({ userId: user.id, actor: "user", action: "goals.updated", context: { lines: Object.keys(b) } }).catch(() => {});
  return { ok: true };
}

export async function chapterView({ sb }: Auth, id: string) {
  const c = CHAPTERS.find((x) => x.id === id);
  if (!c) return null;
  const { data } = await sb.from("profiles").select("profile, portal_details").single();
  const d = (data?.portal_details ?? {}) as PortalDetails;
  const level = (loadProfile(data?.profile).goals.study_level as Level | null) ?? null;
  const skipped = skippedKeys(d);
  const states = chapterStates(d, level);
  const at = states.findIndex((s) => s.chapter.id === id);
  const next = [...states.slice(at + 1), ...states.slice(0, at)].find((s) => s.next.length);
  return { id: c.id, title: c.title, blurb: c.blurb, style: c.style, done: states[at].done, total: states[at].total, questions: chapterQuestions(c, level, d).map((f) => ({ ...field(f, d), skipped: skipped.has(f.key) })), next: next ? { id: next.chapter.id, title: next.chapter.title } : null };
}

// no prices: on an iPhone they're Apple's to show. what credits do, how many there are, and where they went
export async function creditsView({ sb, user }: Auth) {
  const [bill, history, code, stats, ai, setAside] = await Promise.all([
    billingState(user.id),
    creditHistory(user.id).catch(() => []),
    referralCode(user.id).catch(() => null),
    referralStats(user.id).catch(() => ({ bonus: 0, joined: 0, finished: 0, requests: 0 })),
    aiStatus().catch(() => ({ down: false, since: null })),
    sb.from("credit_uses").select("amount").eq("status", "held").limit(200),
  ]);
  const added = history.filter((h) => h.dir === "in").reduce((n, h) => n + h.amount, 0);
  return {
    balance: bill.creditsKnown ? bill.credits : null,
    held: bill.held,
    schoolsHeld: setAside.data?.length ?? 0,
    spent: bill.creditsKnown ? Math.max(0, added - bill.credits - bill.held) : null,
    enoughFor: bill.creditsKnown ? applicationsFor(bill.credits) : null,
    expiring: bill.expiring ?? null,
    pro: bill.pro ? { until: bill.planUntil, cancelled: bill.cancelled } : null,
    exempt: bill.exempt,
    costs: { application: CREDITS.application, check: CREDITS.check, request: CREDITS.request, invite: CREDITS.invite, group: CREDITS.group },
    packs: { pack: CREDITS.pack, pro: CREDITS.pro },
    history: history.slice(0, 100),
    invite: code ? { url: inviteUrl(code), joined: stats.joined, finished: stats.finished, groupSize: GROUP_SIZE } : null,
    paused: ai.down,
  };
}

export async function settingsView({ sb, user }: Auth) {
  const db = admin();
  const [bill, grants, prof, acct, wa, installs] = await Promise.all([
    billingState(user.id),
    sb.from("grants").select("capability, mode, undo_seconds"),
    db.from("profiles").select("fee_envelope_cents, digest_enabled, plan, scam_shield, timezone, push_prefs, calendar_account").eq("id", user.id).single(),
    db.from("mail_accounts").select("email, status, last_error").eq("user_id", user.id).maybeSingle(),
    whatsappState(user.id).catch(() => null),
    db.from("app_installs").select("install_id, platform, last_seen_at").eq("user_id", user.id).is("signed_out_at", null).limit(20),
  ]);
  const mode = new Map((grants.data ?? []).map((g) => [g.capability as string, g as { mode: GrantMode; undo_seconds: number | null }]));
  return {
    email: user.email ?? null,
    timezone: (prof.data?.timezone as string | null) ?? null,
    // how much the agents do on their own
    agents: Object.entries(USER_SETTABLE).map(([id, modes]) => ({ id, name: (PHONE_LABEL[id] ?? CAPABILITY_LABEL[id])?.name ?? id, help: (PHONE_LABEL[id] ?? CAPABILITY_LABEL[id])?.help ?? null, mode: mode.get(id)?.mode ?? modes[modes.length - 1], undo: mode.get(id)?.undo_seconds ?? null, choices: modes.map((m) => ({ id: m, label: PHONE_MODE[m] })) })),
    always: Object.entries(CAPABILITY_LABEL).filter(([id]) => !(id in USER_SETTABLE)).map(([id, l]) => ({ id, name: l.name, help: l.help })),
    feeLimit: Math.round(((prof.data?.fee_envelope_cents as number | null) ?? 0) / 100),
    mail: acct.data ? { email: acct.data.email as string, on: acct.data.status === "active" } : null,
    mailVia: composioMail() ? ("composio" as const) : ("google" as const), // whose name Google shows when they link it
    calendar: gcalReady() ? { on: !!prof.data?.calendar_account } : null,
    whatsapp: wa ? { state: wa.status, phone: wa.phone ?? null, link: wa.link ?? null } : null,
    digest: !!prof.data?.digest_enabled,
    scamShield: !!prof.data?.scam_shield,
    push: pushPrefs(prof.data?.push_prefs),
    devices: installs.data?.length ?? 0,
    plan: { pro: bill.pro, until: bill.planUntil, cancelled: bill.cancelled },
  };
}

export async function loginsView({ sb, user }: Auth) {
  const [book, rows, apps] = await Promise.all([
    schoolBook(sb),
    admin().from("portal_accounts").select("id, application_id, portal_host, login_email, status, created_at, applications(programs(name, schools(id, name, city, country)))").eq("user_id", user.id).order("created_at", { ascending: false }).limit(200),
    sb.from("applications").select("id, portal_url, programs(schools(id, name, city, country))").not("status", "in", "(researching,dropped,withdrawn)").order("target_deadline").limit(200),
  ]);
  type S = { id: string; name: string; city: string | null; country: string | null };
  const list = (rows.data ?? []) as unknown as { id: string; application_id: string | null; portal_host: string; login_email: string; status: string; created_at: string; applications: { programs: { schools: S } } | null }[];
  return {
    items: list.map((l) => ({ id: l.id, applicationId: l.application_id, school: l.applications ? book.of(l.applications.programs.schools) : null, host: l.portal_host, email: l.login_email, works: l.status === "verified", failed: l.status === "failed", at: l.created_at })),
    schools: ((apps.data ?? []) as unknown as { id: string; portal_url: string | null; programs: { schools: S } }[]).map((a) => ({ applicationId: a.id, school: book.of(a.programs.schools), url: a.portal_url })),
  };
}

type Weekly = { kind?: string; week_of?: string; next_on?: string; headline?: string; working?: string; pivot?: string; items?: { title: string; body: string; label?: string; action?: string }[]; stats?: { value: string | number; label: string }[]; closing?: string; dismissed?: number[] };
const report = (d: { id: unknown; content: unknown; created_at: unknown }) => {
  const c = (d.content ?? {}) as Weekly;
  const dismissed = new Set(c.dismissed ?? []);
  return { id: d.id as string, at: d.created_at as string, weekOf: c.week_of ?? null, nextOn: c.next_on ?? null, headline: c.headline ?? "Your week", working: c.working ?? null, change: c.pivot ?? null, items: (c.items ?? []).map((i, n) => ({ n, title: i.title, body: i.body, label: i.label ?? null, action: i.action ?? null, done: dismissed.has(n) })), stats: (c.stats ?? []).map((s) => ({ value: String(s.value), label: s.label })), closing: c.closing ?? null };
};

export async function reportsView({ sb }: Auth) {
  const { data } = await sb.from("digests").select("id, content, created_at").eq("content->>kind", "weekly").order("created_at", { ascending: false }).limit(52);
  return { items: (data ?? []).map(report).map((r) => ({ id: r.id, at: r.at, weekOf: r.weekOf, headline: r.headline, stats: r.stats.slice(0, 3), open: r.items.filter((i) => !i.done).length })) };
}
export async function reportView({ sb }: Auth, id: string) {
  if (!isId(id)) return null;
  const { data } = await sb.from("digests").select("id, content, created_at").eq("id", id).maybeSingle();
  return data ? report(data) : null;
}

// the practice interviews they've done, and the one they're in
// the coach's notes are filed with the question that came after an answer: here they sit with the answer itself
type PracticeRow = { role: string; content: string; feedback: { good?: string; improve?: string; risk?: string } | null };
export function turnsOf(rows: PracticeRow[]) {
  const out: { role: "them" | "you"; text: string; good: string | null; improve: string | null; risk: string | null }[] = [];
  for (const x of rows) {
    const last = out[out.length - 1];
    if (x.feedback && last?.role === "you") Object.assign(last, { good: x.feedback.good || null, improve: x.feedback.improve || null, risk: x.feedback.risk || null });
    if (!x.content.startsWith("(end of")) out.push({ role: x.role === "interviewer" ? "them" : "you", text: x.content, good: null, improve: null, risk: null });
  }
  return out;
}

// who they'll meet: the person who wrote about it, with the role they sign with ("Maria Alvarez", "MBA admissions")
export function signedAs(body: string, name: string): string | null {
  const lines = body.split("\n").map((l) => l.trim().replace(/[,.]$/, "")).filter(Boolean);
  const next = lines[lines.map((l) => l.toLowerCase()).lastIndexOf(name.trim().toLowerCase()) + 1] ?? "";
  return next && next !== lines[0] && next.length <= 48 && !/[@\d]|https?:|www\./i.test(next) ? next : null;
}
// what interviewers tend to ask: what their coach asked last time, or what's usual for this kind of degree
export function likelyAsks(school: string, degree: string | null, practised: string[]): string[] {
  const real = [...new Set(practised.map((q) => q.trim()).filter((q) => q.length > 8 && q.length <= 90))];
  if (real.length >= 3) return real.slice(0, 5);
  const d = degree ?? "";
  if (/ph\.?d|doctor/i.test(d)) return [`Why ${school}, and who would you want to work with?`, "What question do you want to answer?", "What went wrong in your last project, and what did you change?"];
  if (/^b\.?[a-z]|bachelor/i.test(d)) return [`Why ${school}?`, "What do you read or make when nobody asks you to?", "Tell me about something you found hard."];
  return [`Why ${school}, and why now?`, "Tell me about something that went wrong, and what you did.", /mba/i.test(d) ? "What would you change about your company?" : "What do you want to be doing in five years?"];
}

export async function practiceView({ sb, user }: Auth, applicationId: string | null) {
  const { data } = await admin().from("practice_turns").select("session_id, kind, application_id, role, content, feedback, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(300);
  const rows = (data ?? []) as { session_id: string; kind: string; application_id: string | null; role: string; content: string; feedback: { good?: string; improve?: string; risk?: string } | null; created_at: string }[];
  const by = new Map<string, typeof rows>();
  for (const r of rows) if (!applicationId || r.application_id === applicationId) by.set(r.session_id, [r, ...(by.get(r.session_id) ?? [])]);
  const { data: app } = applicationId ? await sb.from("applications").select("id, programs(name, degree, schools(id, name, city, country))").eq("id", applicationId).maybeSingle() : { data: null };
  const p = app?.programs as unknown as { name: string; degree: string | null; schools: { id: string; name: string; city: string | null; country: string | null } } | null;
  // the interview itself, when a time is set (their agents put it on the plan)
  const { data: next } = applicationId ? await sb.from("followups").select("title, event_start").eq("application_id", applicationId).ilike("title", "%interview%").gte("event_start", new Date().toISOString()).order("event_start").limit(1).maybeSingle() : { data: null };
  const { data: mail } = next ? await sb.from("messages").select("from_name, body, created_at, threads!inner(application_id)").eq("threads.application_id", applicationId!).eq("direction", "in").not("from_name", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle() : { data: null };
  const school = p ? (await schoolBook(sb)).of(p.schools) : null;
  const before = [...by.values()].find((t) => t[0].kind === "school") ?? [];
  return {
    today: todayIso(),
    interview: next?.event_start ? { title: next.title as string, at: next.event_start as string } : null,
    host: mail ? { name: mail.from_name as string, role: signedAs((mail.body as string | null) ?? "", mail.from_name as string) } : null,
    asks: school ? likelyAsks(school.short, p!.degree, before.filter((x) => x.role === "interviewer").map((x) => x.content)) : [],
    school,
    programme: p?.name.split(" (")[0] ?? null,
    questions: 7,
    sessions: [...by.entries()].slice(0, 20).map(([id, t]) => ({ id, kind: t[0].kind, at: t[0].created_at, asked: t.filter((x) => x.role === "interviewer" && !x.content.startsWith("(end of")).length, turns: turnsOf(t) })),
  };
}

// a CV for each school they're still applying to: made or not, and the line it opens with
export async function cvsView({ sb, user }: Auth) {
  const [book, apps] = await Promise.all([schoolBook(sb), sb.from("applications").select("id, status, programs(schools(id, name, city, country))").not("status", "in", "(submitted,under_review,interview,admitted,waitlisted,rejected,accepted,declined,withdrawn,dropped)").order("target_deadline", { ascending: true, nullsFirst: false }).limit(20)]);
  const rows = ((apps.data ?? []) as unknown as { id: string; programs: { schools: { id: string; name: string; city: string | null; country: string | null } } | null }[]).filter((a) => a.programs);
  const { data: files } = await admin().storage.from("documents").list(`${user.id}/generated`, { limit: 100 });
  const made = new Set((files ?? []).map((f) => f.name));
  const items = await Promise.all(
    rows.map(async (a) => {
      const ready = made.has(`${a.id}-cv.json`);
      const cv = ready ? await loadTailoredCv(user.id, a.id).catch(() => null) : null;
      return { id: a.id, school: book.of(a.programs!.schools), ready, opens: cv?.headline?.trim() || null };
    }),
  );
  return { items };
}
