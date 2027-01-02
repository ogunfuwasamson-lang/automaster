import "server-only";
import * as z from "zod/v4";
import type { Handler } from "./index";
import { admin } from "@/lib/supabase/admin";
import { research } from "@/lib/research";
import { runStructured } from "@/lib/llm";
import { enqueue } from "@/lib/queue";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { getProfile } from "@/lib/profile-store";
import { LEVEL_LABEL, levelOf, searchFields } from "@/lib/profile";
import { officialEmail } from "@/lib/writing";
import { safeFactSheet } from "./writer";
import { loadMove } from "@/lib/move-data";
import { dayLabel, dueSoon, shift } from "@/lib/move-plan";
import { destinationFor } from "@/lib/destinations";
import { draftEmail, draftReady } from "@/lib/drafts";
import { moveOn } from "@/lib/move-switches";
import { askDecisions } from "@/lib/decision-watch-server";
import { schoolOnly } from "@/lib/school-notes";
import { toBlocks } from "./intake";
import { syncMoveDates } from "@/lib/move-calendar";
import type { MoveFacts, OfferFacts } from "@/lib/move-types";

// the planner: the work after an admission, and the daily pass that keeps it moving without waiting for clicks
// (founder, 4 dec 2026). it reads the school's own pages for what the offer means (dates, costs, deposit, housing,
// airport pickup), starts the move when an offer is accepted, reminds the applicant of what's due, starts each
// piece of agent work when its time comes, and drafts the emails only the applicant sends (declines, deferrals,
// deposit waivers, waitlist letters).

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const day = () => new Date().toISOString().slice(0, 10);
const http = (u: string) => (/^https?:\/\/\S+$/i.test(u.trim()) ? u.trim() : "");
const short = (s: string) => s.split(",")[0].replace(/\s*\([^)]*\)/g, "").trim();

type AppRow = { id: string; status: string; offer_facts: OfferFacts | null; aid_offered: { amount_usd?: number; note?: string; accept_by?: string | null } | null; programs: { id: string; name: string; degree: string; url: string | null; schools: { id: string; name: string; city: string | null; country: string | null; website: string | null } } };
async function appOf(userId: string, id: string): Promise<AppRow | null> {
  const { data } = await admin().from("applications").select("id, status, offer_facts, aid_offered, programs!inner(id, name, degree, url, schools!inner(id, name, city, country, website))").eq("id", id).eq("user_id", userId).maybeSingle();
  return data as unknown as AppRow | null;
}
// the intake the school's admission letter names ("September 2027"), when it was read
async function intakeOf(userId: string, school: string): Promise<string> {
  const { data } = await admin().from("documents").select("extracted").eq("user_id", userId).eq("kind", "admission_letter").order("created_at", { ascending: false }).limit(10);
  const word = school.toLowerCase().replace(/^the /, "").split(/[\s,]+/)[0] ?? "";
  for (const d of data ?? []) {
    const o = (d.extracted as { offer?: { intake?: string; school?: string } } | null)?.offer;
    if (o?.intake && (!o.school || !word || o.school.toLowerCase().includes(word))) return o.intake;
  }
  return "";
}

async function saveFacts(applicationId: string, patch: Partial<MoveFacts>) {
  const db = admin();
  const { data } = await db.from("move_plans").select("facts").eq("application_id", applicationId).maybeSingle();
  if (!data) return;
  await db.from("move_plans").update({ facts: { ...((data.facts as MoveFacts) ?? {}), ...patch }, updated_at: new Date().toISOString() }).eq("application_id", applicationId);
}

// ---- what the offer means, from the school's own pages ----
const Facts = z.object({
  start_date: z.string(),
  orientation_date: z.string(),
  tuition_usd_year: z.number(),
  living_usd_year: z.number(),
  deposit_usd: z.number(),
  deposit_due: z.string(),
  accept_by: z.string(),
  housing_deadline: z.string(),
  housing_url: z.string(),
  pickup: z.enum(["offered", "none", "unknown"]),
  pickup_note: z.string(),
  pickup_url: z.string(),
  visa_doc: z.string(),
  jobs_url: z.string(),
  intl_office_url: z.string(),
});
const FACTS_RESEARCH = `you research one university programme for a student who has been admitted, using the university's own pages only (its website, admissions, international student office, housing, fees and finance pages). report each fact with the page it's on. if a page doesn't say, say it isn't published; never estimate.`;
const FACTS_READ = `you turn research notes about an admitted student's programme into fields. use only what the notes state with a source.
dates as YYYY-MM-DD, "" when not stated (a month alone: the 1st of that month only when the notes say "early <month>", else ""). money in US dollars a year, converted roughly from the local currency, 0 when not stated. tuition is for international students. living_usd_year: the school's own estimate of living costs for a year (cost of attendance minus tuition), 0 if none. pickup: "offered" only when the school says it meets new international students at the airport; "none" when it says it doesn't; else "unknown". pickup_note: one line on how to sign up and by when. urls: the exact page urls from the notes, "" if none.`;

async function offerFacts(userId: string, jobId: string, app: AppRow) {
  const p = app.programs;
  const s = p.schools;
  const intake = await intakeOf(userId, s.name);
  const found = await research({
    userId,
    agent: "planner",
    jobId,
    system: FACTS_RESEARCH,
    topic: s.website ?? null,
    prompt: `admitted to: ${p.name} (${p.degree}) at ${s.name}${s.city ? `, ${s.city}` : ""}${s.country ? `, ${s.country}` : ""}.${intake ? ` intake: ${intake}.` : ""}
programme page: ${p.url ?? "(find it)"}; website: ${s.website ?? "(find it)"}
find on the school's own pages:
1. the first day of classes for that intake, and orientation dates for new international students
2. tuition a year for international students, and the school's estimated living costs a year (cost of attendance)
3. the enrolment or tuition deposit, and when it's due; the deadline to accept the offer, if published
4. the deadline to apply for university housing, and the housing page
5. whether the school meets new international students at the airport (and how to sign up)
6. the document it issues for the student visa (I-20, CAS, CoE, letter of acceptance)
7. the student jobs page and the international student office page`,
    maxSearches: 3,
    maxFetches: 4,
  });
  const { output } = await runStructured({ userId, agent: "planner", jobId, tier: "cheap", promptVersion: "offer-facts-v1", system: FACTS_READ, prompt: `${found.text}\n\nsources:\n${found.sources.slice(0, 30).join("\n")}`, schema: Facts, maxTokens: 2500, lessons: false });
  const evidence = `${found.text}\n${found.sources.join("\n")}`;
  const url = (u: string) => (http(u) && evidence.includes(u) ? u : "");
  const clean: OfferFacts = {};
  for (const k of ["start_date", "orientation_date", "deposit_due", "accept_by", "housing_deadline"] as const) if (DATE.test(output[k])) clean[k] = output[k];
  for (const k of ["tuition_usd_year", "living_usd_year", "deposit_usd"] as const) if (output[k] > 0 && output[k] < 500_000) clean[k] = Math.round(output[k]);
  for (const k of ["housing_url", "pickup_url", "jobs_url", "intl_office_url"] as const) if (url(output[k])) clean[k] = url(output[k]);
  clean.pickup = output.pickup;
  if (output.pickup_note) clean.pickup_note = output.pickup_note.slice(0, 300);
  if (output.visa_doc) clean.visa_doc = output.visa_doc.slice(0, 80);
  clean.sources = found.sources.slice(0, 12);
  clean.checked_at = new Date().toISOString();
  const db = admin();
  await db.from("applications").update({ offer_facts: { ...(app.offer_facts ?? {}), ...clean } }).eq("id", app.id).eq("user_id", userId);
  // the reply date the school publishes, when the letter didn't give one
  if (clean.accept_by && !app.aid_offered?.accept_by) await db.from("applications").update({ aid_offered: { ...(app.aid_offered ?? {}), accept_by: clean.accept_by } }).eq("id", app.id);
  const { data: plan } = await db.from("move_plans").select("start_date, orientation_date").eq("application_id", app.id).maybeSingle();
  if (plan) await db.from("move_plans").update({ ...(!plan.start_date && clean.start_date ? { start_date: clean.start_date } : {}), ...(!plan.orientation_date && clean.orientation_date ? { orientation_date: clean.orientation_date } : {}), updated_at: new Date().toISOString() }).eq("application_id", app.id);
  await logEvent({ userId, actor: "agent:planner", action: "offer.facts_found", applicationId: app.id, programId: p.id, context: { found: Object.keys(clean).filter((k) => k !== "sources" && k !== "checked_at") } });
  return clean;
}

// ---- the closest big airports, as a first guess the applicant can change ----
const Airports = z.object({ home: z.string(), dest: z.string() });
async function guessAirports(userId: string, jobId: string, home: string, dest: string) {
  const { output } = await runStructured({
    userId,
    agent: "planner",
    jobId,
    tier: "cheap",
    promptVersion: "airports-v1",
    system: `give the IATA code of the main international airport travellers use for each place (a city's main international airport, or the nearest one with international flights). 3 capital letters, or "" when the place is unclear. never invent a code.`,
    prompt: `home: ${home || "(unknown)"}\ndestination: ${dest || "(unknown)"}`,
    schema: Airports,
    maxTokens: 200,
    lessons: false,
  });
  const ok = (x: string) => (/^[A-Z]{3}$/.test(x.trim().toUpperCase()) ? x.trim().toUpperCase() : null);
  return { home: home ? ok(output.home) : null, dest: dest ? ok(output.dest) : null };
}

// ---- drafts only the applicant sends ----
const Draft = z.object({ subject: z.string(), body: z.string() });
const DRAFT_SYSTEM = `you draft a short email the applicant will read, edit if they like, and send from their own email. facts about them come only from their fact sheet; never invent anything. tone: warm, plain, brief (under 160 words), one clear point. sign with the applicant's name.`;

// who at the school to write to: the admissions address that last wrote to them about this application
async function schoolAddress(userId: string, applicationId: string): Promise<string | null> {
  const { data } = await admin().from("messages").select("from_email, threads!inner(application_id)").eq("user_id", userId).eq("direction", "in").eq("threads.application_id", applicationId).order("created_at", { ascending: false }).limit(10);
  const real = (data ?? []).map((m) => (m as { from_email?: string | null }).from_email ?? "").find((e) => e && !/no-?reply|donotreply|do-not-reply|mailer|notification/i.test(e));
  return real || null;
}

async function draftFor(userId: string, jobId: string, app: AppRow, purpose: string, ask: string, promptVersion: string) {
  const profile = await getProfile(userId);
  const { output, runId } = await runStructured({
    userId,
    agent: "planner",
    jobId,
    promptVersion,
    system: DRAFT_SYSTEM,
    cachePrefix: `applicant fact sheet ("[disputed figure]" = unconfirmed, never use):\n${JSON.stringify(await safeFactSheet(userId, profile))}`,
    prompt: `school: ${app.programs.schools.name}; programme: ${app.programs.name}\n${ask}`,
    schema: Draft,
    maxTokens: 1500,
  });
  const id = await draftEmail(userId, { applicationId: app.id, to: await schoolAddress(userId, app.id), subject: output.subject, body: output.body, purpose, actor: "agent:planner", runId });
  return id;
}

// ---- the daily pass ----
const week = (d: string) => {
  const t = new Date(`${d}T00:00:00Z`);
  const jan1 = Date.UTC(t.getUTCFullYear(), 0, 1);
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t.getTime() - jan1) / 86_400_000 + new Date(jan1).getUTCDay() + 1) / 7)).padStart(2, "0")}`;
};

export const planner: Record<string, Handler> = {
  "planner.offer_facts": async (job) => {
    if (!(await moveOn("plan"))) return { skipped: "switched off" };
    const app = await appOf(job.user_id, String((job.payload as { applicationId?: string }).applicationId ?? ""));
    if (!app || !["admitted", "accepted"].includes(app.status)) return { skipped: "not an admission" };
    const f = await offerFacts(job.user_id, job.id, app);
    return { found: Object.keys(f).length };
  },

  // an offer was accepted: the move's first round of work
  "planner.start": async (job) => {
    if (!(await moveOn("plan"))) return { skipped: "switched off" };
    const id = String((job.payload as { applicationId?: string }).applicationId ?? "");
    const app = await appOf(job.user_id, id);
    if (!app || app.status !== "accepted") return { skipped: "not accepted" };
    const db = admin();
    if (!app.offer_facts?.checked_at) await offerFacts(job.user_id, job.id, app).catch(() => null);
    const { data: plan } = await db.from("move_plans").select("home_airport, dest_airport, facts").eq("application_id", id).maybeSingle();
    if (plan && (!plan.home_airport || !plan.dest_airport)) {
      const profile = await getProfile(job.user_id);
      const home = [profile.identity.city, profile.identity.country_of_residence ?? profile.identity.citizenship].filter(Boolean).join(", ");
      const dest = [app.programs.schools.city, app.programs.schools.country].filter(Boolean).join(", ");
      const g = await guessAirports(job.user_id, job.id, home, dest).catch(() => ({ home: null, dest: null }));
      await db
        .from("move_plans")
        .update({ ...(!plan.home_airport && g.home ? { home_airport: g.home } : {}), ...(!plan.dest_airport && g.dest ? { dest_airport: g.dest } : {}), facts: { ...((plan.facts as MoveFacts) ?? {}), airports_guess: g }, updated_at: new Date().toISOString() })
        .eq("application_id", id);
    }
    const key = (k: string) => `${k}:${id}`;
    await enqueue({ userId: job.user_id, agent: "planner", task: "scholarships", payload: { applicationId: id }, idempotencyKey: key("admit-scholarships") });
    await enqueue({ userId: job.user_id, agent: "visa", task: "prepare", payload: { applicationId: id }, idempotencyKey: key("visa-prepare") });
    await enqueue({ userId: job.user_id, agent: "sponsor", task: "suggest", payload: { applicationId: id }, idempotencyKey: key("sponsor-suggest") });
    await enqueue({ userId: job.user_id, agent: "planner", task: "daily", payload: {}, idempotencyKey: `planner-daily:${job.user_id}:${day()}:start` });
    await logEvent({ userId: job.user_id, actor: "agent:planner", action: "move.started", applicationId: id, programId: app.programs.id, context: { city: app.programs.schools.city } });
    return { started: id };
  },

  // every day, for everyone with something open after (or near) an admission: reminders, then the work that's due
  "planner.daily": async (job) => {
    const uid = job.user_id;
    const today = day();
    const asked = (await moveOn("decisions")) ? await askDecisions(uid, today).catch(() => 0) : 0;
    if (!(await moveOn("plan"))) return { asked };
    const m = await loadMove(uid);
    // replies due on offers they haven't accepted: a week, three days, a day, the day
    for (const r of m.offers.rows) {
      if (r.status !== "admitted" || !r.verified || r.replyDays == null || ![7, 3, 1, 0].includes(r.replyDays)) continue;
      await notify({ userId: uid, key: `accept-by:${r.id}:${r.replyDays}`, kind: "reminder", urgent: r.replyDays <= 3, title: r.replyDays === 0 ? `Reply to ${short(r.school)} today` : `Reply to ${short(r.school)} in ${r.replyDays} day${r.replyDays === 1 ? "" : "s"}`, body: `Their offer needs your answer by ${dayLabel(r.acceptBy!)}. Compare your offers and accept the one you choose.`, href: "/move#offers", actionLabel: "Compare offers", email: r.replyDays <= 3 }).catch(() => {});
    }
    const p = m.plan;
    const d = m.destination;
    if (!p || !d || d.status !== "accepted") return { asked, plan: false };
    const id = d.id;
    let reminded = 0;
    for (const t of dueSoon(p, today, 3)) {
      await notify({ userId: uid, key: `move:${t.key}:${t.due}`, kind: "reminder", urgent: t.state === "late", title: t.state === "late" ? `Overdue: ${t.title}` : `${t.theirs ? "Due" : "On your plan for"} ${t.due === today ? "today" : dayLabel(t.due!)}: ${t.title}`, body: t.detail, href: t.href ?? "/move", actionLabel: "Open your plan" }).catch(() => {});
      reminded++;
    }
    // the move's dates on their calendar (when it's connected, calendar-sync carries them)
    if (!p.guessed) await syncMoveDates(uid, id, d.school, p.tasks).catch(() => 0);
    const arrive = p.arriveBy;
    const S = p.startDate;
    const once = (task: string, agent = "planner") => enqueue({ userId: uid, agent, task, payload: { applicationId: id }, idempotencyKey: `${agent}-${task}:${id}` });
    // flights: a first search once they're within six months of landing, then a daily check until booked
    const flying = !p.guessed && !!m.settings?.home_airport && !!m.settings?.dest_airport && (!arrive || today >= shift(arrive, -200)!);
    if (flying && (await moveOn("travel"))) {
      if (!m.trips.flights.length) await enqueue({ userId: uid, agent: "travel", task: "search", payload: { applicationId: id }, idempotencyKey: `travel-search:${id}:${week(today)}` });
      else if (!p.tasks.find((t) => t.key === "travel.flight" && t.state === "done") && (!arrive || arrive >= today)) await enqueue({ userId: uid, agent: "travel", task: "watch", payload: { applicationId: id }, idempotencyKey: `travel-watch:${id}:${today}` });
    }
    if (m.trips.booking?.status === "awaiting_payment") await enqueue({ userId: uid, agent: "travel", task: "status", payload: { applicationId: id, bookingId: m.trips.booking.id }, idempotencyKey: `trip-status:${m.trips.booking.id}:${today}` });
    if (arrive && today >= shift(arrive, -35)!) await once("pack");
    if (S && today >= shift(S, -30)!) await once("career");
    if (arrive && today >= shift(arrive, -21)! && (await moveOn("city"))) await once("guide", "city");
    if (arrive && S && today >= shift(arrive, -14)! && today <= shift(S, 120)! && (await moveOn("city"))) await enqueue({ userId: uid, agent: "city", task: "events", payload: { applicationId: id }, idempotencyKey: `city-events:${id}:${week(today)}` });
    // sponsors who haven't answered in eight days: one polite follow-up, drafted for the applicant to send
    if (await moveOn("sponsors")) {
      for (const c of m.sponsors) {
        if (c.status !== "sent" || !c.last_contacted_at || c.last_contacted_at.slice(0, 10) > shift(today, -8)!) continue;
        await enqueue({ userId: uid, agent: "sponsor", task: "followup", payload: { contactId: c.id, applicationId: id }, idempotencyKey: `sponsor-followup:${c.id}` });
      }
    }
    return { asked, reminded };
  },

  // awards for admitted students, beyond the school's own (the closer covers those)
  "planner.scholarships": async (job) => {
    if (!(await moveOn("funding"))) return { skipped: "switched off" };
    const id = String((job.payload as { applicationId?: string }).applicationId ?? "");
    const app = await appOf(job.user_id, id);
    if (!app) return { skipped: "no application" };
    const profile = await getProfile(job.user_id);
    const level = LEVEL_LABEL[levelOf(profile)];
    const field = searchFields(profile).join(", ") || app.programs.name;
    const found = await research({
      userId: job.user_id,
      agent: "planner",
      jobId: job.id,
      system: "you find scholarships, grants and loans-free funds for one international student who already holds an admission. official pages of the funder only. report each award's name, funder, amount, deadline, who can apply and its page. skip anything closed, anything needing an application fee, and anything that isn't for students like this one.",
      prompt: `student: citizen of ${profile.identity.citizenship ?? "unknown"}, living in ${profile.identity.country_of_residence ?? "unknown"}; ${level} in ${field}; admitted to ${app.programs.name} at ${app.programs.schools.name} in ${app.programs.schools.country ?? "unknown"}.
find awards still open in the next 12 months that this student can apply for now: their own government's scholarships for study abroad, the destination government's awards for international students, foundations, companies and professional bodies in ${field}, and diaspora or regional funds. not the school's own awards.`,
      maxSearches: 3,
      maxFetches: 4,
    });
    const Awards = z.object({ awards: z.array(z.object({ name: z.string(), funder: z.string(), amount_note: z.string(), amount_usd: z.number(), deadline: z.string(), eligibility: z.string(), url: z.string() })) });
    const { output } = await runStructured({ userId: job.user_id, agent: "planner", jobId: job.id, tier: "cheap", promptVersion: "admit-awards-v1", system: "list the awards in the notes that have a source url. amounts in USD a year roughly (0 if unclear). deadline YYYY-MM-DD or \"\". never add an award the notes don't name.", prompt: `${found.text}\n\nsources:\n${found.sources.join("\n")}`, schema: Awards, maxTokens: 3000, lessons: false });
    const db = admin();
    let added = 0;
    const evidence = `${found.text}\n${found.sources.join("\n")}`;
    for (const a of output.awards.slice(0, 10)) {
      const url = http(a.url) && evidence.includes(a.url) ? a.url : "";
      if (!url || !a.name.trim()) continue;
      if (DATE.test(a.deadline) && a.deadline < day()) continue;
      let { data: opp } = await db.from("funding_opportunities").select("id").eq("url", url).limit(1).maybeSingle();
      if (!opp) ({ data: opp } = await db.from("funding_opportunities").insert({ school_id: null, name: a.name.slice(0, 200), kind: "external", amount_note: a.amount_note.slice(0, 200) || null, amount_usd: a.amount_usd > 0 ? Math.round(a.amount_usd) : null, deadline: DATE.test(a.deadline) ? a.deadline : null, eligibility: schoolOnly(a.eligibility)?.slice(0, 500) ?? null, intl_eligible: true, url, verified_at: new Date().toISOString() }).select("id").single());
      if (!opp) continue;
      const { error } = await db.from("user_funding").upsert({ user_id: job.user_id, opportunity_id: opp.id, application_id: id, status: "identified" }, { onConflict: "user_id,opportunity_id", ignoreDuplicates: true });
      if (!error) added++;
    }
    await logEvent({ userId: job.user_id, actor: "agent:planner", action: "funding.admit_scholarships", applicationId: id, context: { added } });
    if (added) await notify({ userId: job.user_id, key: `admit-awards:${id}`, kind: "info", title: `${added} award${added === 1 ? "" : "s"} you can apply for as an admitted student`, body: "Scholarships and grants beyond your school's own, with deadlines and links.", href: "/move#funding", actionLabel: "See them", email: true }).catch(() => {});
    return { added };
  },

  "planner.decline_email": async (job) => {
    const app = await appOf(job.user_id, String((job.payload as { applicationId?: string }).applicationId ?? ""));
    if (!app || app.status !== "declined") return { skipped: "not declined" };
    const id = await draftFor(job.user_id, job.id, app, "offer_decline", "write to the admissions office to decline the offer of admission: thank them, say they've decided to study elsewhere, and that the place can go to someone else. no reasons beyond that.", "decline-v1");
    await draftReady(job.user_id, id, `Your email declining ${short(app.programs.schools.name)} is ready`, "Read it and send it from Messages. It frees your place for someone else.");
    return { drafted: id };
  },

  "planner.deferral": async (job) => {
    const p = job.payload as { applicationId?: string; reason?: string };
    const app = await appOf(job.user_id, String(p.applicationId ?? ""));
    if (!app || !["admitted", "accepted"].includes(app.status)) return { skipped: "not an admission" };
    const id = await draftFor(job.user_id, job.id, app, "deferral_request", `write to the admissions office to ask whether the offer can be deferred to the next intake${p.reason ? `, because ${p.reason}` : ""}. ask what the process is and whether the deposit carries over. keep the place: this is a request, not a decline.`, "deferral-v1");
    await draftReady(job.user_id, id, `A deferral request to ${short(app.programs.schools.name)} is ready`, "Read it and send it from Messages if you want to start a term later.");
    return { drafted: id };
  },

  "planner.deposit_waiver": async (job) => {
    if (!(await moveOn("funding"))) return { skipped: "switched off" };
    const app = await appOf(job.user_id, String((job.payload as { applicationId?: string }).applicationId ?? ""));
    if (!app || !["admitted", "accepted"].includes(app.status)) return { skipped: "not an admission" };
    const found = await research({ userId: job.user_id, agent: "planner", jobId: job.id, system: "official university pages only. report the enrolment deposit policy (amount, deadline, whether it can be waived, reduced or deferred for financial need) and the office that handles it, with its published email.", prompt: `${app.programs.name} at ${app.programs.schools.name}${app.programs.schools.website ? ` (${app.programs.schools.website})` : ""}: the enrolment or tuition deposit for admitted international students.`, maxSearches: 2, maxFetches: 3 });
    const profile = await getProfile(job.user_id);
    const { output, runId } = await runStructured({ userId: job.user_id, agent: "planner", jobId: job.id, promptVersion: "deposit-waiver-v1", system: `${DRAFT_SYSTEM}\nalso give to_email: the official address from the research for deposit questions, or "".`, cachePrefix: `applicant fact sheet:\n${JSON.stringify(await safeFactSheet(job.user_id, profile))}`, prompt: `school: ${app.programs.schools.name}; programme: ${app.programs.name}\nresearch:\n${found.text}\n\nwrite to ask whether the deposit can be waived, reduced or paid later, because the applicant is still securing funding (say only what the fact sheet supports about their funding). polite, specific, one ask.`, schema: Draft.extend({ to_email: z.string() }), maxTokens: 1500 });
    const id = await draftEmail(job.user_id, { applicationId: app.id, to: officialEmail(output.to_email, found.text) || (await schoolAddress(job.user_id, app.id)), subject: output.subject, body: output.body, purpose: "deposit_waiver", actor: "agent:planner", runId });
    await logEvent({ userId: job.user_id, actor: "agent:planner", action: "journey.step", applicationId: app.id, context: { key: `${app.id}:funding.waiver`, done: true, auto: true } }).catch(() => "");
    await draftReady(job.user_id, id, `Ask ${short(app.programs.schools.name)} to waive or defer the deposit`, "Your agents drafted the request. Read it and send it from Messages (it uses a credit, like other funding requests).");
    return { drafted: id };
  },

  // more time to pay the first tuition: in parts, or later. it asks the school, and changes nothing until they agree
  "planner.payment_plan": async (job) => {
    if (!(await moveOn("funding"))) return { skipped: "switched off" };
    const app = await appOf(job.user_id, String((job.payload as { applicationId?: string }).applicationId ?? ""));
    if (!app || !["admitted", "accepted"].includes(app.status)) return { skipped: "not an admission" };
    const found = await research({ userId: job.user_id, agent: "planner", jobId: job.id, system: "official university pages only. report when the first tuition payment is due and how much it is, whether tuition can be paid in instalments (dates, any charge for it), and the office that handles student accounts, with its published email.", prompt: `${app.programs.name} at ${app.programs.schools.name}${app.programs.schools.website ? ` (${app.programs.schools.website})` : ""}: tuition payment dates and instalment plans for new international students.`, maxSearches: 2, maxFetches: 3 });
    const profile = await getProfile(job.user_id);
    const { output, runId } = await runStructured({ userId: job.user_id, agent: "planner", jobId: job.id, promptVersion: "payment-plan-v1", system: `${DRAFT_SYSTEM}\nalso give to_email: the official address from the research for tuition payment questions, or "".`, cachePrefix: `applicant fact sheet:\n${JSON.stringify(await safeFactSheet(job.user_id, profile))}`, prompt: `school: ${app.programs.schools.name}; programme: ${app.programs.name}\nresearch:\n${found.text}\n\nthey have accepted their place. write to ask whether the first tuition payment can be split in two or paid later. give an amount or a date only if the research states it for this programme, and say only what the fact sheet supports about their funding. if the school has an instalment plan of its own, ask to join it. polite, specific, one ask.`, schema: Draft.extend({ to_email: z.string() }), maxTokens: 1500 });
    const id = await draftEmail(job.user_id, { applicationId: app.id, to: officialEmail(output.to_email, found.text) || (await schoolAddress(job.user_id, app.id)), subject: output.subject, body: output.body, purpose: "payment_plan", actor: "agent:planner", runId });
    await draftReady(job.user_id, id, `Ask ${short(app.programs.schools.name)} for more time to pay`, "Your agents wrote the letter. Read it and send it from Messages. Nothing changes until the school agrees.");
    return { drafted: id };
  },

  // waitlisted: a letter of continued interest, for the applicant to send
  "planner.loci": async (job) => {
    const app = await appOf(job.user_id, String((job.payload as { applicationId?: string }).applicationId ?? ""));
    if (!app || app.status !== "waitlisted") return { skipped: "not waitlisted" };
    const id = await draftFor(job.user_id, job.id, app, "loci", "write a letter of continued interest: they remain very interested, would accept an offer, and briefly what draws them to this programme (from the fact sheet only). mention any achievement in the fact sheet that's recent, only if it's there. under 200 words.", "loci-v1");
    await draftReady(job.user_id, id, `A letter to stay on ${short(app.programs.schools.name)}'s radar`, "You're on the waitlist. A short letter of continued interest can help: read it and send it from Messages.");
    return { drafted: id };
  },

  "planner.pack": async (job) => {
    if (!(await moveOn("plan"))) return { skipped: "switched off" };
    const m = await loadMove(job.user_id);
    if (!m.destination || !m.plan) return { skipped: "no move" };
    const d = m.destination;
    const dest = destinationFor(d.country);
    const city = m.settings?.city || d.city || d.school;
    const month = m.plan.arriveBy ? new Date(`${m.plan.arriveBy}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long" }) : "";
    const found = await research({ userId: job.user_id, agent: "planner", jobId: job.id, system: "report facts with sources: typical weather, and what new international students are told to bring. official or well-established sources only.", prompt: `${city}, ${d.country ?? ""}: typical weather in ${month || "the first months of the academic year"}; what ${d.school} tells new international students to bring and prepare; how the school takes tuition payments from abroad.`, maxSearches: 2, maxFetches: 2 });
    const Pack = z.object({ markdown: z.string() });
    const { output } = await runStructured({
      userId: job.user_id,
      agent: "planner",
      jobId: job.id,
      tier: "cheap",
      promptVersion: "pack-v1",
      system: `write a pre-departure pack for a student moving abroad, in markdown with short sections: "In your hand luggage" (passport, visa, the school's visa document, admission letter, proof of funds, vaccination records, prescriptions, some local currency), "Clothes for the weather" (from the research), "Your first month's money" (rent deposit, transport, food, phone, books: a rough total from the living costs given, said as an estimate), "Paying tuition from home" (pay only on the school's own payment page or its named payment partner, compare the exchange rate your bank gives, keep every receipt for the visa), "Before you leave" (tell your bank you're travelling, a SIM or eSIM plan, copies of documents in the cloud). plain words, no padding.`,
      prompt: `destination: ${city}, ${d.country ?? ""}; school: ${d.school}; arrival: ${m.plan.arriveBy ?? "unknown"}\nliving costs a year (estimate): ${d.living ? `$${d.living}` : "unknown"}\nhealth: ${dest.health}\nresearch:\n${found.text.slice(0, 6000)}`,
      schema: Pack,
      maxTokens: 3000,
      lessons: false,
    });
    await saveFacts(d.id, { pack: { md: output.markdown.slice(0, 12_000), at: new Date().toISOString() } });
    await notify({ userId: job.user_id, key: `pack:${d.id}`, kind: "info", title: "Your pre-departure pack is ready", body: "What to carry in your hand luggage, clothes for the weather, your first month's money and paying tuition from home.", href: "/move#settle", actionLabel: "Read it", email: true }).catch(() => {});
    return { pack: true };
  },

  // a receipt or a booking the applicant uploaded (or sent on WhatsApp): what it proves, ticked off their plan
  "planner.proof": async (job) => {
    const p = job.payload as { documentId?: string; kind?: string };
    const db = admin();
    const { data: doc } = await db.from("documents").select("id, storage_path, mime_type, filename").eq("id", p.documentId ?? "").eq("user_id", job.user_id).maybeSingle();
    if (!doc) return { skipped: "no document" };
    const m = await loadMove(job.user_id);
    const d = m.destination;
    if (!d) return { skipped: "no admission to file it under" };
    const { data: file } = await db.storage.from("documents").download(doc.storage_path);
    if (!file) throw new Error("download failed");
    const blocks = await toBlocks(Buffer.from(await file.arrayBuffer()), doc.mime_type ?? "", doc.filename);
    const Proof = z.object({
      what: z.enum(["deposit", "tuition", "sevis", "visa_fee", "health_surcharge", "housing", "flight", "visa_document", "other"]),
      summary: z.string(),
      departs_at: z.string(),
      title: z.string(),
      reference: z.string(),
    });
    const { output } = await runStructured({
      userId: job.user_id,
      agent: "planner",
      jobId: job.id,
      tier: "cheap",
      promptVersion: "proof-v1",
      system: `you read a receipt, booking or letter a student uploaded while preparing to study abroad, and say what it proves. what: deposit or tuition (paid to the school), sevis (the US SEVIS I-901 fee), visa_fee, health_surcharge (the UK Immigration Health Surcharge), housing (a housing booking or contract), flight (a flight booking or e-ticket), visa_document (the school's I-20, CAS, CoE or letter of acceptance), other. summary: one plain sentence. departs_at: for a flight, the first departure as an ISO date-time, else "". title: for a flight, "Flight LOS to YYZ" style, else "". reference: a booking or receipt reference if shown, else "".`,
      prompt: [...blocks, { type: "text" as const, text: `the student's school: ${d.school}` }],
      schema: Proof,
      maxTokens: 600,
      lessons: false,
    });
    const step = { deposit: "fees.deposit", tuition: "fees.tuition", sevis: "visa.fee", visa_fee: "visa.fee", housing: "travel.housing", flight: "travel.flight", visa_document: "visa.docissued" }[output.what as string];
    await db.from("documents").update({ status: "extracted", extracted: { kind: p.kind, proof: output.what, summary: output.summary } }).eq("id", doc.id);
    if (!step) return { proof: output.what };
    await logEvent({ userId: job.user_id, actor: "agent:planner", action: "journey.step", applicationId: d.id, context: { key: `${d.id}:${step}`, done: true, auto: true, documentId: doc.id } });
    if (output.what === "flight" && output.departs_at && !Number.isNaN(Date.parse(output.departs_at)))
      await db.from("followups").insert({ user_id: job.user_id, application_id: d.id, kind: "event", title: output.title || "Your flight", why: output.reference ? `Booking reference ${output.reference}` : "Your flight", event_start: new Date(output.departs_at).toISOString(), status: "done" }).then(() => undefined, () => undefined);
    await notify({ userId: job.user_id, key: `proof:${doc.id}`, kind: "info", title: `Ticked off your plan: ${output.summary.slice(0, 100)}`, body: "Your agents read it and moved your plan on. Keep the original: visa officers can ask for receipts.", href: "/move", actionLabel: "See your plan" }).catch(() => {});
    return { proof: output.what, step };
  },

  "planner.career": async (job) => {
    if (!(await moveOn("plan"))) return { skipped: "switched off" };
    const m = await loadMove(job.user_id);
    if (!m.destination) return { skipped: "no move" };
    const d = m.destination;
    const profile = await getProfile(job.user_id);
    const field = searchFields(profile).join(", ") || d.programme;
    const found = await research({ userId: job.user_id, agent: "planner", jobId: job.id, system: "report facts with sources from the school's career office pages and well-established career sources.", prompt: `${d.programme} at ${d.school} (${d.country ?? ""}): when internship recruiting happens for students in ${field} (applications open, career fairs, co-op), the school's career fair dates this year, and how CVs are expected to look in ${d.country ?? "this country"} (length, photo, personal details).`, maxSearches: 2, maxFetches: 3 });
    const Career = z.object({ markdown: z.string() });
    const { output } = await runStructured({ userId: job.user_id, agent: "planner", jobId: job.id, tier: "cheap", promptVersion: "career-v1", system: "write a short markdown brief: \"When recruiting happens\" (dated where the research gives dates), \"Career fairs at your school\", \"Your CV here\" (the local format), \"What to do in your first month\" (register with the career office, update LinkedIn, list three target employers). facts only from the research; say when something isn't published.", prompt: found.text.slice(0, 8000), schema: Career, maxTokens: 2500, lessons: false });
    await saveFacts(d.id, { career: { md: output.markdown.slice(0, 10_000), at: new Date().toISOString() } });
    await notify({ userId: job.user_id, key: `career:${d.id}`, kind: "info", title: "A head start on internships", body: "When recruiting happens for your field, your school's career fairs, and the CV format employers there expect.", href: "/move#settle", actionLabel: "Read it" }).catch(() => {});
    return { career: true };
  },
};
