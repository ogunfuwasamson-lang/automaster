import "server-only";
import * as z from "zod/v4";
import type { Handler } from "./index";
import { admin } from "@/lib/supabase/admin";
import { enqueue, otherRunActive, otherRunOnPortal } from "@/lib/queue";
import { logEvent } from "@/lib/events";
import { research } from "@/lib/research";
import { runStructured } from "@/lib/llm";
import { accountUrls, platformOf, SHARED } from "@/lib/portal-platforms";
import { levelOf, otherProgramme, pageText, wrongAudience } from "@/lib/portal-check";
import { alert } from "@/lib/alerts";
import { ourSide } from "@/lib/portal-progress";
import { netError } from "@/lib/net-errors";
import { instructions } from "@/lib/instructions";
import { loadApp, loadSheet, looseSheet, type MapMemory } from "@/lib/runner";
import { applicationBrief, bareLink, fieldHints, host as hostOf, knownApplyUrls, knownRoute, learn, learnRoute, learnWaiver, portalNeedsChrome } from "@/lib/school-memory";
import { createLogin, getLogin, markLogin, rotatePassword } from "@/lib/vault";
import { canReadMail } from "@/lib/gmail";
import { encrypt, openJson } from "@/lib/crypto";
import type { StorageState } from "@/lib/browser";
import { OFF_ASKED, runEngine } from "@/lib/cloud-engine";
import { type EngineDeps } from "@/lib/engine-types";
import { fromPlaywright } from "@/lib/engine-page";
import { recordQuestions } from "@/lib/portal-questions";
import { LEAN_VISION, leanRun, REPEAT_NOTE, recheckDelay, recheckLimit, stuckBudget, stuckMark } from "@/lib/runner-guard";
import { looksLikePortal, normalizeUrl } from "@/lib/portal-url";
import { checkPortal, crawlForApply, fetchPage } from "@/lib/apply-crawl";
import { accountThere, askForAccount } from "@/lib/school-account";
import { passwordPolicy } from "@/lib/password-policy";
import { hostRoot as rootOf } from "@/lib/site-trust";
import { notify } from "@/lib/notify";
import { ownDeviceAsk } from "@/lib/app-store";
import { handOff, waitForPhone } from "@/lib/phone";
import { onTheirDevice } from "@/lib/portal-progress";
import { askToPay, paymentNeeded } from "@/lib/billing";
import { ensureAiWorks, isOutage, tripAi } from "@/lib/ai-health";
import { decideAt } from "@/lib/decision-words";
import { askToFill, ELSEWHERE, type FollowupRow, type FormOk, say, WAITING } from "@/lib/followups";
import { schoolSites } from "@/lib/school-sites";
import { anyLeftOut, leftOut } from "@/lib/left-out";
import { hostOfUrl, mayFillAt, siteOf } from "@/lib/site-trust";
import { caught, counted } from "@/lib/caught";
import { agentsHeld, effortToday, liveActive, movingAgain, type RunnerState, RUNS_PER_DAY, setRunner, stallAlert, userHalted } from "@/lib/runner-state";
import { serverDeps } from "@/lib/runner-deps";
import { BLOCKED_REASONS, carryOver, markSubmitted } from "@/lib/runner-after";
const sentenceCase = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

// the cloud runner: finds the portal, creates the applicant's account, fills, uploads and submits
// the signed packet from our servers. nothing to install for the applicant.

// as long as the hosting plan lets one run go (300s), leaving time to save its place; when time runs out the next
// run starts at once from the same page with the same browser session, so the work carries on until it's done
// a run's time, and the grace a stuck browser step gets past it before the run stops and keeps its state. Vercel ends
// the portal function at 300 s (api/runner/work), so there both fit under that, or the watchdog would never fire and
// the run's progress would be lost (review A5); the self-hosted server has no such limit
const ON_VERCEL = !!process.env.VERCEL;
const RUN_BUDGET_MS = ON_VERCEL ? 140_000 : 255_000; // 140 + 90 s, plus up to a minute opening the browser and the page
const HANG_GRACE_MS = ON_VERCEL ? 90_000 : 120_000;

const PortalOut = z.object({ portal_url: z.string(), account_needed: z.enum(["yes", "no", "unknown"]), notes: z.string() });

// the program's official page on the school's own site, for a program whose link was never saved
const PageOut = z.object({ url: z.string() });
async function findProgramPage(userId: string, jobId: string | undefined, p: { name: string; degree: string | null; schools: { name: string } }): Promise<string | null> {
  const found = await research({
    userId,
    agent: "runner",
    jobId,
    system: "you find the official web page of one university program (the course page on the university's own website, or for an online program the official partner page). quote the exact url.",
    prompt: `program: ${p.name}${p.degree ? ` (${p.degree})` : ""} at ${p.schools.name}. find its official course page, the one with entry requirements and an "apply" button.`,
    maxSearches: 2,
    maxFetches: 2,
  });
  const { output } = await runStructured({
    userId,
    agent: "runner",
    jobId,
    tier: "cheap",
    promptVersion: "program-page-v1",
    system: "extract the official program page url from the research. it must be on the university's own site (or the official partner site for an online program), not a rankings, listings or forum site. \"\" if none.",
    prompt: `${found.text}\n\nurls seen: ${found.sources.slice(0, 30).join(" ")}`,
    schema: PageOut,
    maxTokens: 400,
  });
  const u = normalizeUrl(output.url);
  if (!u || /mastersportal|findamasters|topuniversities|timeshighereducation|shiksha|yocket|collegedunia|careers360|studyportals|wikipedia|reddit|gmatclub|linkedin|facebook/i.test(u)) return null;
  return found.text.includes(u.replace(/^https:\/\//, "").slice(0, 30)) || found.sources.some((x) => x.startsWith(new URL(u).origin)) ? u : null;
}

// what the sign-up page says about passwords, so the one we give is one it takes. null when it doesn't say
const signUpRules = async (url: string, platform: string | null = null) => {
  const html = await fetchPage(accountUrls(url, "", platform)?.create ?? url).catch(() => null);
  return html ? passwordPolicy(pageText(html)) : null;
};

const FOLLOWUP_GOAL: Record<string, string> = {
  register_event: "register the applicant for this event (webinar, info session, open day) with their details, then confirm the registration. this is not the university application itself",
  claim_fee_waiver: "complete and send this application fee waiver request or claim form with the applicant's details. this is not the university application itself",
  fill_form: "complete and send this short form for the applicant with their details. this is not the university application itself",
  book_interview: "book the earliest available interview slot that is at least two days from today, then confirm it",
  other: "complete what this page asks with the applicant's details and confirm it",
};
const FOLLOWUP_DONE = /(you('re| are) (now )?(registered|signed up|booked|all set)|registration (is )?(complete|confirmed|successful)|thank(s| you) for (registering|signing up|your (registration|request|submission|interest))|(request|form|submission) (has been |was )?(received|submitted|sent)|we('ve| have) received|successfully (registered|submitted|booked)|booking (is )?confirmed|see you (there|soon)|confirmation (email|number))/i;

export const runner: Record<string, Handler> = {
  // the operator hands account creation to the applicant (a site that keeps refusing the agents' sign-up): the saved
  // password is replaced with one that meets the site's rules, so the one on the applicant's card works, and the
  // application asks them to create the account with it. payload: { applicationId, policy? }
  "runner.handover_account": async (job) => {
    const { applicationId, policy } = job.payload as { applicationId: string; policy?: { min: number; max: number; symbols: "none" | "required" | "allowed" } };
    const db = admin();
    const { data: a } = await db.from("applications").select("id, runner_state, programs(schools(name))").eq("id", applicationId).eq("user_id", job.user_id).maybeSingle();
    if (!a) return { skipped: "no such application" };
    const { data: acct } = await db.from("portal_accounts").select("portal_host, login_email").eq("application_id", applicationId).eq("user_id", job.user_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!acct?.portal_host || !acct.login_email) return { skipped: "no saved login to hand over" };
    await rotatePassword(job.user_id, acct.portal_host as string, applicationId, acct.login_email as string, policy);
    const st = { ...((a.runner_state ?? {}) as Record<string, unknown>), reason: "account", wait: null, resting: null };
    await db.from("applications").update({ runner_status: "needs_you", runner_state: st, runner_updated_at: new Date().toISOString() }).eq("id", applicationId);
    const school = ((a as unknown as { programs?: { schools?: { name?: string } } }).programs?.schools?.name ?? "the school").split(",")[0].replace(/\s*\([^)]*\)\s*/g, " ").trim();
    await notify({
      userId: job.user_id,
      key: `account-handover:${applicationId}`,
      kind: "setup",
      urgent: true,
      title: `Create your ${school} account`,
      body: `${school}'s sign-up page keeps refusing the agents. Open your application: the link, your email and a password that meets ${school}'s rules are there to copy. Once the account exists, the agents sign in and finish the application.`,
      href: `/applications/${applicationId}#portal`,
      actionLabel: "Show me",
      email: true,
    }).catch(() => {});
    await logEvent({ userId: job.user_id, actor: "system", action: "runner.account_handover", applicationId, context: { host: acct.portal_host } }).catch(() => {});
    return { handed_over: true };
  },

  // a follow-up from a school's email: open its link and complete the form (register, claim the waiver, book a slot)
  "runner.followup": async (job) => {
    const { followupId } = job.payload as { followupId: string };
    const db = admin();
    const { data: f } = await db.from("followups").select("*").eq("id", followupId).eq("user_id", job.user_id).maybeSingle();
    if (!f || !f.url || !["queued", "working"].includes(f.status)) return { skipped: "nothing to do" };
    const st = (f.state ?? {}) as RunnerState & { runs?: number; ok?: FormOk };
    const siteAt = (u: string | null | undefined) => siteOf(hostOfUrl(u));
    // a school that asked us to stay off its site since this was made
    if (anyLeftOut() && leftOut([f.url, ...(await schoolSites(job.user_id, f.application_id))])) {
      await db.from("followups").update({ status: "needs_you", result_note: "this school asks applicants to fill in its forms without an agent: yours to fill in", updated_at: new Date().toISOString() }).eq("id", followupId);
      return { skipped: "this school asked for no agents on its site" };
    }
    // never on the email's say-so: the applicant was shown the site and said yes to it (lib/followups). One queued
    // before that was asked, or that has since moved, is asked now
    if (!st.ok || st.ok.site !== siteAt(f.url)) {
      const may = mayFillAt(f.url, await schoolSites(job.user_id, f.application_id));
      await db.from("followups").update({ status: "needs_you", result_note: may ? WAITING : `${ELSEWHERE}${hostOfUrl(f.url)}, not the school's own site: yours to fill in`, updated_at: new Date().toISOString() }).eq("id", followupId);
      if (may) await askToFill(job.user_id, f as FollowupRow);
      return { waiting: may ? "the applicant's yes" : "the applicant: not the school's own site" };
    }
    const site = st.ok.site;
    if ((st.runs ?? 0) >= 4) {
      await db.from("followups").update({ status: "needs_you", result_note: "the agents couldn't finish this form after several tries", updated_at: new Date().toISOString() }).eq("id", followupId);
      return { gave_up: true };
    }
    await db.from("followups").update({ status: "working", updated_at: new Date().toISOString() }).eq("id", followupId);
    const sheet = await looseSheet(job.user_id, { id: followupId, school: f.school ?? "the school", applicationId: f.application_id, url: f.url });
    const storage = openJson<StorageState>(st.storage_enc);
    const { openBrowser } = await import("@/lib/browser");
    const ob = await openBrowser({ storage });
    const school = f.school ?? "The school";
    try {
      const page = ob.page;
      await page.goto(st.last_url && siteAt(st.last_url) === site ? st.last_url : f.url, { waitUntil: "domcontentloaded", timeout: 45_000 });
      const host = () => new URL(page.url()).hostname;
      // the pause button, or their "no" while it's being filled, stops it within a few seconds
      let stopped = false;
      let looked = Date.now();
      const look = async () => {
        looked = Date.now();
        const { data: now } = await db.from("followups").select("status").eq("id", followupId).maybeSingle();
        stopped = now?.status === "skipped" || (await agentsHeld(job.user_id));
      };
      const readMail = await canReadMail(job.user_id).catch(() => false);
      const base = serverDeps({ userId: job.user_id, applicationId: f.application_id ?? followupId, jobId: job.id, sheet, readMail, host, goal: FOLLOWUP_GOAL[f.kind] ?? FOLLOWUP_GOAL.other });
      const deps: EngineDeps = {
        ...base,
        shouldStop: () => {
          if (Date.now() - looked > 5000) void look().catch(() => {});
          return stopped;
        },
        allowedSite: (u) => siteAt(u) === site,
        canSubmit: async () => {
          await look().catch(() => {});
          return stopped ? { allowed: false, reason: "you paused the agents" } : { allowed: true, reason: "a form you asked the agents to complete" };
        },
        isDone: (s) => FOLLOWUP_DONE.test(s.body.slice(0, 4000)),
        finalButton: /^(register|rsvp|sign me up|reserve|book( (it|now|this slot))?|confirm|submit|request|claim|send|complete|save)\b/i,
        // accounts, and saved passwords, only on the site they said yes to (a sign-in to claim a waiver)
        createLogin: async (email, policy) => {
          if (siteAt(page.url()) !== site) throw new Error(`won't create an account on ${host()}`);
          return base.createLogin(email, policy);
        },
        progress: async () => {},
      };
      const { outcome, state: next } = await runEngine(fromPlaywright(page), deps, { ...st, steps: 0, navCalls: 0, visionCalls: 0 }, 200_000);
      if (stopped) {
        const { data: now } = await db.from("followups").select("status").eq("id", followupId).maybeSingle();
        if (now?.status !== "skipped") await db.from("followups").update({ status: "needs_you", result_note: "stopped: you paused the agents before it was sent", updated_at: new Date().toISOString() }).eq("id", followupId);
        return { stopped: true };
      }
      // the link led somewhere else than the site they were shown: nothing was filled there. Another of the school's
      // own sites is asked about; anywhere else is theirs to look at
      const moved = page.url();
      if (outcome.kind === "needs_you" && outcome.note.startsWith(OFF_ASKED) && hostOfUrl(moved)) {
        const may = mayFillAt(moved, await schoolSites(job.user_id, f.application_id));
        const clean = moved.split("#")[0].slice(0, 1500);
        const rest = { ...next, ok: undefined, last_url: undefined, storage_enc: undefined, runs: (st.runs ?? 0) + 1 };
        await db.from("followups").update({ status: "needs_you", ...(may ? { url: clean } : {}), result_note: may ? WAITING : `${ELSEWHERE}${hostOfUrl(moved)}, not the school's own site: yours to fill in`, state: rest, updated_at: new Date().toISOString() }).eq("id", followupId);
        await logEvent({ userId: job.user_id, actor: "agent:runner", action: "followup.moved", applicationId: f.application_id, context: { from: site, to: hostOfUrl(moved), asked: may } });
        const question = may ? await askToFill(job.user_id, { ...(f as FollowupRow), url: clean }) : null;
        if (may) await notify({ userId: job.user_id, key: `followup:${followupId}`, kind: "followup", urgent: true, title: `${school}: ${f.title}`.slice(0, 160), body: `Say yes and I'll fill it in on ${hostOfUrl(moved)}, where the link led.${f.why ? ` ${f.why}` : ""}`, href: question ? decideAt(question) : "/dashboard", actionLabel: "Answer" });
        else await notify({ userId: job.user_id, key: `followup-moved:${followupId}`, kind: "followup", urgent: true, title: `${school}: ${f.title} opens on another site`, body: `The link led to ${hostOfUrl(moved)}, which isn't ${school}'s own site, so your agents filled nothing in there. If you were expecting it, open it from the email.`, href: "/messages", actionLabel: "See the email" });
        return { moved: hostOfUrl(moved) };
      }
      const saved = { ...next, ok: st.ok, runs: (st.runs ?? 0) + 1, last_url: page.url(), storage_enc: encrypt(JSON.stringify(await ob.storage())) };
      if (outcome.kind === "submitted") {
        await db.from("followups").update({ status: "done", result_note: f.kind === "register_event" ? "registered" : f.kind === "book_interview" ? "booked" : "sent", state: saved, updated_at: new Date().toISOString() }).eq("id", followupId);
        const what = f.kind === "register_event" ? `You're registered for ${f.title}` : f.kind === "claim_fee_waiver" ? `Your fee waiver request for ${school} is sent` : f.kind === "book_interview" ? `Your ${school} interview slot is booked` : `Done: ${f.title}`;
        await notify({ userId: job.user_id, key: `followup-done:${followupId}`, kind: "followup", title: what, body: f.unlocks === "fee_waiver" ? "This is what unlocks the application fee waiver. Watch for the confirmation email from the school." : f.why ?? undefined, href: f.application_id ? `/applications/${f.application_id}` : "/messages", actionLabel: "See it" });
        await say(job.user_id, `${what}.${f.event_start ? " It's in your calendar and I'll remind you before it starts." : ""}`);
        await logEvent({ userId: job.user_id, actor: "agent:runner", action: "followup.done", applicationId: f.application_id, context: { kind: f.kind, title: f.title } });
        // a route to the fee waiver that worked: shared with the next applicant to this school
        if ((f.kind === "claim_fee_waiver" || f.unlocks === "fee_waiver") && f.application_id && f.url) {
          const { data: a } = await db.from("applications").select("programs(school_id)").eq("id", f.application_id).maybeSingle();
          const link = bareLink(f.url);
          if (link) await learnWaiver(job.user_id, (a?.programs as unknown as { school_id: string } | null)?.school_id, `link:${link}`, f.kind === "claim_fee_waiver" ? `the fee-waiver form linked in the school's emails (${link})` : `${f.title.slice(0, 120)} (${link})`, false, f.why ?? undefined).catch(counted("schoolMemory", undefined));
        }
        return { done: true };
      }
      if (outcome.kind === "wait" || outcome.kind === "continue") {
        await db.from("followups").update({ status: "queued", state: saved, updated_at: new Date().toISOString() }).eq("id", followupId);
        await enqueue({ userId: job.user_id, agent: "runner", task: "followup", payload: { followupId }, runAt: new Date(Date.now() + (outcome.kind === "wait" ? outcome.seconds * 1000 : 0)) });
        return { outcome: outcome.kind };
      }
      const note = outcome.kind === "needs_you" ? outcome.note : outcome.note || "the form didn't go through";
      await db.from("followups").update({ status: "needs_you", result_note: note.slice(0, 300), state: saved, updated_at: new Date().toISOString() }).eq("id", followupId);
      await notify({ userId: job.user_id, key: `followup-help:${followupId}`, kind: "followup", urgent: true, title: `${school}: ${f.title} needs you`, body: `${sentenceCase(note)}. Open the link to finish it: it takes a minute.`, href: f.url, actionLabel: "Open the form" });
      await say(job.user_id, `I couldn't finish "${f.title}" for ${school}: ${note}. The link is in your notifications; it should only take a minute.`);
      return { outcome: "needs_you" };
    } catch (e) {
      await db.from("followups").update({ status: "needs_you", result_note: "the form needs a step only you can do (a sign-in on another site, or something the agents can't read)", updated_at: new Date().toISOString() }).eq("id", followupId);
      await notify({ userId: job.user_id, key: `followup-help:${followupId}`, kind: "followup", urgent: true, title: `${school}: ${f.title} needs you`, body: "The agents couldn't complete this one. Open the link to finish it.", href: f.url, actionLabel: "Open the form" });
      return { error: String(e).slice(0, 200) };
    } finally {
      await ob.close(false);
    }
  },

  // the same look with no model in it, while the essays are being written: once their form is found, the applicant makes
  // their account there (lib/school-account). free work, so it goes on while the AI is paused (lib/free-work)
  "runner.find_form": async (job) => runner["runner.find_portal"]({ ...job, payload: { applicationId: job.payload.applicationId, free: true } }),

  // find where the online application for this program starts, and check it really is one before any browser opens:
  // a sign-in or create-account page, or one of the application systems schools use. remembered per school and level
  "runner.find_portal": async (job) => {
    const { applicationId, avoid = [] } = job.payload as { applicationId: string; avoid?: string[] };
    const thenRun = !!(job.payload as { thenRun?: boolean }).thenRun;
    const free = !!(job.payload as { free?: boolean }).free;
    const app = await loadApp(job.user_id, applicationId);
    if (!app) return { skipped: "gone" };
    if (free && !["preparing", "ready_for_review", "packet_approved"].includes(app.status)) return { skipped: "not being prepared" };
    const p = app.programs as unknown as { name: string; degree: string | null; url: string | null; school_id: string; schools: { name: string } };
    const level = levelOf(p.degree, p.name);
    const db = admin();
    const avoided = (u: string | null | undefined) => !!u && avoid.some((a) => normalizeUrl(a) === normalizeUrl(u));
    const tried: string[] = [];
    const silent = new Set<string>(); // pages our server got no answer from (a bot wall, a timeout), as against one that isn't a form

    const settle = async (url: string, how: string, check: { ok: boolean; verdict?: string; platform?: string | null; join?: boolean }) => {
      const rules = check.ok && check.join ? await signUpRules(url, check.platform ?? null) : null;
      const there = check.ok && (await accountThere(job.user_id, hostOfUrl(url), applicationId).catch(() => false));
      const { data: row } = await db.from("applications").select("runner_state").eq("id", applicationId).maybeSingle();
      const st = (row?.runner_state ?? {}) as RunnerState;
      await db
        .from("applications")
        .update({ portal_url: url, runner_state: { ...st, portal: { url, ok: check.ok, at: Date.now(), verdict: check.verdict, platform: check.platform ?? null, how, join: !!check.join, ...(rules ? { rules } : {}) }, ...(there && !st.accountAt ? { accountAt: Date.now() } : {}) } })
        .eq("id", applicationId);
      if (check.ok) {
        await learn(job.user_id, p.school_id, "apply_url", app.program_id, { url, platform: check.platform ?? null, verdict: check.verdict ?? null }).catch(counted("schoolMemory", undefined));
        // the systems schools run for every programme: the next applicant to this school at this level starts there
        if (check.platform && check.platform !== "kira") await learn(job.user_id, p.school_id, "apply_url", `school:${level}`, { url, platform: check.platform }).catch(counted("schoolMemory", undefined));
      }
      await logEvent({ userId: job.user_id, actor: "agent:runner", action: "runner.portal_found", applicationId, context: { url, notes: how, verdict: check.verdict ?? null, platform: check.platform ?? null, checked: check.ok, tried: tried.slice(0, 8) } });
      if (thenRun) await enqueue({ userId: job.user_id, agent: "runner", task: "run", payload: { applicationId, portalChecked: true } });
      // signed already, and waiting for the agents: making the account is the step that can be done now
      if (free) await askForAccount(job.user_id, applicationId);
      return { url, via: how, verified: check.ok };
    };
    const tryUrl = async (u: string | null | undefined) => {
      const url = normalizeUrl(u);
      if (!url || avoided(url) || tried.includes(url)) return null;
      tried.push(url);
      const c = await checkPortal(url).catch(() => null);
      if (c?.verdict === "unknown") silent.add(url);
      return c?.ok ? { url, ...c } : null;
    };

    // 1. another applicant got into this program's application (or this school's system, at this level) from a link
    for (const known of await knownApplyUrls(p.school_id, app.program_id, level).catch(counted("schoolMemory", []))) {
      if (otherProgramme(known, `${p.degree ?? ""} ${p.name}`) || wrongAudience(new URL(normalizeUrl(known) ?? "https://x.invalid").pathname, level)) continue;
      const hit = await tryUrl(known);
      if (hit) return settle(hit.url, "the link other Ivyward applicants used", hit);
      // a site that won't answer our server still opens for a person, and somebody has checked this link
      if (free && silent.has(normalizeUrl(known) ?? "")) return settle(known, "the link other Ivyward applicants used", { ok: true, verdict: "unknown", platform: platformOf(known), join: true });
      if (!free && !avoided(known)) await learn(job.user_id, p.school_id, "apply_url", app.program_id, {}, false).catch(counted("schoolMemory", undefined));
    }
    // a saved "portal" on a university system that isn't admissions (accommodation, library...) is a wrong turn
    if (app.portal_url && !looksLikePortal(app.portal_url) && /accommodation|housing|rooms\.|residence|library|alumni|request-?info|enquir|inquir/i.test(app.portal_url)) {
      await db.from("applications").update({ portal_url: null }).eq("id", applicationId);
      app.portal_url = null;
    }
    // 2. the link on file (research, or the applicant's own), when it checks out
    const onFile = await tryUrl(app.portal_url);
    if (onFile) return settle(onFile.url, "the link on file, checked", onFile);
    // no course page on file: find it first (the "Apply now" button usually lives there), and keep it for everyone
    if (!p.url && !free) {
      const page = await findProgramPage(job.user_id, job.id ?? undefined, p).catch(counted("formFilling", null));
      if (page) {
        await db.from("programs").update({ url: page }).eq("id", app.program_id);
        p.url = page;
      }
    }
    // 3. the way a person does it: open the program page and follow its apply links, reading each "portal" it finds
    const walk = await crawlForApply([app.portal_url, p.url].filter((u): u is string => !!u && !avoided(u)), 12, level).catch(counted("formFilling", null));
    if (walk?.portal && !avoided(walk.portal)) return settle(walk.portal, `followed "${walk.best?.text ?? "apply"}" from the program page`, { ok: true, verdict: walk.verdict, platform: walk.platform, join: walk.join });
    // everything from here on asks a model. the free look leaves a mark, so it isn't done again; once it's signed, the
    // agents look properly
    if (free) {
      const { data: row } = await db.from("applications").select("runner_state").eq("id", applicationId).maybeSingle();
      const st = (row?.runner_state ?? {}) as RunnerState;
      if (!st.portal) await db.from("applications").update({ runner_state: { ...st, portal: { ok: false, at: Date.now(), how: "not on the school's pages" } } }).eq("id", applicationId);
      return { found: false };
    }
    // 4. a web search for the application system, each link it turns up read before it's believed
    const found = await research({
      userId: job.user_id,
      agent: "runner",
      jobId: job.id,
      system:
        "you find the official online application portal for a university program: the page where an applicant creates an account or signs in to start the application. name the system it runs on when you can tell (Slate, PeopleSoft, Salesforce, SITS e:Vision, Liaison GradCAS, CollegeNET, DreamApply, Studielink, uni-assist, UCAS, or the school's own). official university pages only, for the right degree level and for international applicants. quote the exact url.",
      prompt:
        p.degree === "Scholarship"
          ? `scholarship: ${p.name}, awarded by ${p.schools.name}\nscholarship page: ${p.url ?? "unknown"}\nfind the exact url where the online application for this scholarship starts (its own application portal or form, not a university's program application).`
          : `program: ${p.name}${p.degree ? ` (${p.degree})` : ""} at ${p.schools.name}\nprogram page: ${p.url ?? "unknown"}\nfind the exact url where an international applicant starts the online application for the next intake (the "apply now" / "start your application" destination, or the account sign-in of the school's application system).${avoid.length ? `\nthese were tried and are not the application: ${avoid.join(" ")}` : ""}`,
      maxSearches: 4,
      maxFetches: 4,
    });
    const { output } = await runStructured({
      userId: job.user_id,
      agent: "runner",
      jobId: job.id,
      promptVersion: "portal-v3",
      tier: "cheap",
      system: "extract the online application portal url from the research: where an applicant creates an account or signs in to apply. if only the program page is known, return \"\".",
      prompt: `${found.text}\n\nurls seen: ${found.sources.slice(0, 40).join(" ")}`,
      schema: PortalOut,
      maxTokens: 1500,
    });
    const schoolRoot = p.url ? rootOf(new URL(normalizeUrl(p.url) ?? "https://x.invalid").hostname) : null;
    const GENERIC = /^(university|universite|universidad|school|business|college|management|institute|graduate|faculty|of|the|and|de|des|du)$/i;
    const tokens = p.schools.name.toLowerCase().normalize("NFKD").replace(/[^a-z\s]/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !GENERIC.test(w));
    const ours = (u: string) => (schoolRoot ? rootOf(new URL(u).hostname) === schoolRoot : false) || tokens.some((t) => new URL(u).hostname.toLowerCase().includes(t.slice(0, 6)));
    const shared = (u: string) => SHARED.some((x) => x === platformOf(u));
    const links = [output.portal_url, ...found.sources, ...(found.text.match(/https?:\/\/[^\s)"'<>\]]+/g) ?? [])]
      .map((u) => normalizeUrl(u))
      .filter((u): u is string => !!u && !avoided(u))
      .filter((u) => looksLikePortal(u) && (ours(u) || shared(u)) && !wrongAudience(new URL(u).pathname, level));
    for (const u of [...new Set(links)].slice(0, 6)) {
      const hit = await tryUrl(u);
      if (hit) return settle(hit.url, output.notes ? `found by search: ${output.notes.slice(0, 120)}` : "found by search", hit);
    }
    // 5. the school pages the search turned up: walk those for the apply link
    const more = await crawlForApply(found.sources.filter((u) => /apply|admission|how-to|study|course|program/i.test(u) && !avoided(u)).slice(0, 4), 10, level).catch(counted("formFilling", null));
    if (more?.portal && !avoided(more.portal)) return settle(more.portal, `followed "${more.best?.text ?? "apply"}" from the school's pages`, { ok: true, verdict: more.verdict, platform: more.platform, join: more.join });
    // nothing checked out. the best "apply online" page still beats the brochure as a place to start, but it isn't
    // called found: the progress line keeps "Portal found" open and the operator is told
    const lead = [walk?.best, more?.best].filter((b): b is NonNullable<typeof b> => !!b && b.score >= 10 && !avoided(b.url) && !wrongAudience(`${b.text} ${b.url}`, level)).sort((a, b) => b.score - a.score)[0];
    const fallback = lead?.url ?? (p.url && !avoided(p.url) ? normalizeUrl(p.url) : null);
    if (fallback) {
      await alert(`portal-unverified:${applicationId}`, `${p.schools.name}: no verified application portal`, { application: applicationId, program: p.name, starting_from: fallback, tried: tried.slice(0, 8) }).catch(() => false);
      return settle(fallback, lead ? `starting from "${lead.text}" (not a verified portal)` : "starting from the program page (no portal found)", { ok: false });
    }
    const { data: row } = await db.from("applications").select("runner_state").eq("id", applicationId).maybeSingle();
    await setRunner(applicationId, { runner_status: "needs_you", runner_note: "couldn't find the application portal for this program", runner_state: { ...((row?.runner_state ?? {}) as RunnerState), reason: "no_portal" } });
    await alert(`portal-missing:${applicationId}`, `${p.schools.name}: couldn't find the application portal`, { application: applicationId, program: p.name, tried: tried.slice(0, 8) }).catch(() => false);
    return { found: false };
  },

  "runner.run": async (job) => {
    // AI paused (credit or key), or not yet shown to work again: the job waits (jobs.ts parks it) instead of
    // opening a browser it can't drive
    await ensureAiWorks();
    const { applicationId } = job.payload as { applicationId: string };
    // a job that names no application is a bug upstream: fail it where it shows, never "done"
    if (!applicationId) throw new Error("runner.run: the job's payload has no applicationId");
    const db = admin();
    const app = await loadApp(job.user_id, applicationId);
    const { data: row0 } = await db.from("applications").select("runner_state, runner_mode").eq("id", applicationId).maybeSingle();
    if (!app || app.status !== "packet_approved" || !["ready", "running", "needs_you"].includes(app.runner_status as string)) return { skipped: "not queued" };
    if (await otherRunActive(applicationId, job.id)) return { skipped: "another run is working on this application" };
    // the same portal account busy with another of their applications: try again in a few minutes
    if (await otherRunOnPortal(job.user_id, normalizeUrl((row0?.runner_state as RunnerState | null)?.last_url) ?? normalizeUrl(app.portal_url), applicationId, job.id)) {
      await enqueue({ userId: job.user_id, agent: "runner", task: "run", payload: { applicationId }, runAt: new Date(Date.now() + 5 * 60_000) });
      return { skipped: "another of this applicant's applications is using the same portal; trying again in 5 minutes" };
    }
    // the applicant's chrome or phone has this one, or they're driving it in the live browser
    if (onTheirDevice(row0?.runner_mode as string)) return { skipped: `running in the applicant's ${row0?.runner_mode === "phone" ? "phone" : "chrome"}` };
    if (await liveActive(applicationId)) return { skipped: "live browser open" };
    const portal = normalizeUrl(app.portal_url);
    const checked = (job.payload as { portalChecked?: boolean }).portalChecked;
    const st0 = (row0?.runner_state ?? {}) as RunnerState;
    // a first run on this application: the portal is found and read before a browser opens, even when the link on
    // file looks like one (ku leuven's "/english/apply" is an information page)
    const untouched = !st0.portal?.url && !st0.signedIn && !st0.accountAt && !st0.totalSteps && !st0.last_url;
    const read = !!st0.portal?.ok && normalizeUrl(st0.portal.url) === portal; // found and read while the essays were written
    if (!portal || (!looksLikePortal(portal) && !checked && !read && !st0.last_url) || (untouched && !checked)) {
      await enqueue({ userId: job.user_id, agent: "runner", task: "find_portal", payload: { applicationId, thenRun: true } });
      await setRunner(applicationId, { runner_status: "running", runner_note: "finding the application portal" });
      return { next: "finding the portal" };
    }
    if (portal !== app.portal_url) await db.from("applications").update({ portal_url: portal }).eq("id", applicationId);
    const sheet = await loadSheet(job.user_id, applicationId);
    if (!sheet) return { skipped: "no approved packet" };
    const { data: row } = await db.from("applications").select("runner_state, runner_session_id").eq("id", applicationId).single();
    const state = ((row?.runner_state ?? {}) as RunnerState) || {};
    // a day's effort per application: past it, rest until tomorrow morning and tell the operator, instead of going
    // round the same portal pages all day
    const effort = effortToday(state);
    if (effort.over) {
      const at = effort.resumeAt;
      await setRunner(applicationId, { runner_status: "ready", runner_note: `resting: carries on tomorrow at ${at.toISOString().slice(11, 16)} UTC`, runner_state: { ...state, resting: at.toISOString() } });
      await enqueue({ userId: job.user_id, agent: "runner", task: "run", payload: { applicationId }, runAt: at, idempotencyKey: `rest:${applicationId}:${effort.day}` });
      await alert(`runner-effort:${applicationId}:${effort.day}`, `${sheet.school}: ${RUNS_PER_DAY} runs today without finishing`, { application: applicationId, school: sheet.school, program: sheet.program, last_url: state.last_url ?? portal, note: (state.navHistory ?? []).slice(-4).join(" → ") }).catch(() => false);
      return { outcome: "resting", until: at.toISOString() };
    }
    await movingAgain(job.user_id, applicationId, sheet.school, state);
    state.effort = { day: effort.day, runs: effort.runs + 1, since: effort.since };
    const lean = leanRun(state.effort);
    state.resting = null;
    state.wait = null;
    state.sectionsOpened = [];
    state.offSite = 0;
    // per-run counters start fresh each run; the engine keeps a lifetime total as a runaway guard
    state.steps = 0;
    state.navCalls = 0;
    state.visionCalls = 0;
    // the last run already stopped stuck on this very page: a small look this time, and after two such stops the
    // page goes to the applicant instead of burning another hundred model calls on it
    const repeat = stuckBudget(state, lean ? LEAN_VISION : undefined);
    if (repeat === "stop") {
      await setRunner(applicationId, { runner_status: "needs_you", runner_note: REPEAT_NOTE });
      await stallAlert(applicationId, sheet.school, "stuck_repeat", REPEAT_NOTE, normalizeUrl(state.last_url));
      return { outcome: "needs_you", reason: "stuck_repeat" };
    }
    const storage = openJson<StorageState>(state.storage_enc);
    const schoolId = (app.programs as unknown as { school_id: string }).school_id;
    const portalHost = hostOf(normalizeUrl(state.last_url) ?? portal);

    // no account there yet: theirs to make, before a browser opens and runs into the sign-up page (lib/school-account)
    if (!state.signedIn && !state.accountAt && !state.totalSteps && (await askForAccount(job.user_id, applicationId).catch(counted("formFilling", false)))) return { outcome: "needs_you", reason: "account", first: true };
    // other applicants found this portal blocks automated sign-ups or cloud browsers: go straight to their own browser
    // (Chrome, or the app on their phone). a block on sign-ups is no matter when they've made the account themselves
    if (!state.signedIn && !state.totalSteps) {
      const blocks = await portalNeedsChrome(schoolId, portalHost).catch(counted("schoolMemory", null));
      const why = blocks && state.accountBy === "them" && /sign-ups/.test(blocks) ? null : blocks;
      const moved = why ? await handOff(job.user_id, applicationId, state, why, /sign-ups/.test(why) ? "account" : "blocked") : null;
      if (moved) return { outcome: moved, why: "school memory" };
      // known to refuse cloud browsers and no Chrome connected: a cloud attempt only burns a run and ends at the
      // same wall. say so now, with the one thing that gets it through
      if (why) {
        const ask = ownDeviceAsk(sheet.school, { id: applicationId, phoneRefused: state.phoneRefused });
        const note = ask.note;
        await setRunner(applicationId, { runner_status: "needs_you", runner_note: note, runner_state: { ...state, reason: "blocked" } });
        await logEvent({ userId: job.user_id, actor: "agent:runner", action: "runner.needs_you", applicationId, channel: "portal", context: { reason: "blocked", note, via: "school memory" } });
        await notify({ userId: job.user_id, key: "chrome:connect", kind: "setup", urgent: true, email: true, title: ask.title, body: ask.body, href: ask.href, actionLabel: ask.action }).catch(counted("sending", undefined));
        return { outcome: "needs_you", reason: "blocked" };
      }
    }
    const memory: MapMemory = { hints: await fieldHints(schoolId, portalHost).catch(counted("schoolMemory", new Map())), picks: { ...(state.picks ?? {}) } };
    const routes = await knownRoute(schoolId).catch(counted("schoolMemory", ({})));
    const told = await instructions(applicationId).catch(counted("formFilling", []));
    const prog = app.programs as unknown as { name: string; degree: string | null };
    const schoolNotes = await applicationBrief(schoolId, levelOf(prog.degree, prog.name)).catch(counted("schoolMemory", ""));

    await setRunner(applicationId, { runner_status: "running", runner_note: "working on the portal" });
    state.leadBacks = 0;
    state.restarts = 0;
    state.signupTries = 0;
    state.policyRotations = 0;
    // look for an emailed login again each run: the inbox may have been connected since the last look
    state.triedMailLogin = false;
    // buttons pressed "once" (manchester's Add Address, 'Remember to "Save Education"'): once per run. a sign-up
    // that didn't finish lost its address, and the next run skipped the Add Address page because it had been
    // pressed before, so every later sign-up went in without one ("All the fields marked with * are mandatory")
    state.pressedAsked = [];
    state.passwordChanges = 0;
    state.idpBacks = 0;
    state.navClicks = 0;
    if (!state.steps) await logEvent({ userId: job.user_id, actor: "agent:runner", action: "runner.started", applicationId, channel: "portal" });

    // loaded only here, so the many routes that share this file don't carry the browser library
    const { openBrowser } = await import("@/lib/browser");
    const ob = await openBrowser({ sessionId: row?.runner_session_id, storage });
    let keep = false;
    try {
      const page = ob.page;
      if (!page.url() || page.url() === "about:blank") await page.goto(normalizeUrl(state.last_url) ?? portal, { waitUntil: "domcontentloaded", timeout: 45_000 });
      const host = () => new URL(page.url()).hostname;
      const readMail = await canReadMail(job.user_id).catch(() => false);
      // a browser step that never returns (mcgill hung 15 minutes on one page) would hold the job until its lock
      // expired: past the budget plus two minutes, stop, keep the state, and try again shortly (three times at most)
      let lastProgress = "";
      let timedOut = false;
      // the portal's replies that refused something, newest last (what the page didn't show)
      const refused: string[] = [];
      page.on("response", (r) => {
        const kind = r.request().resourceType();
        if (r.status() < 400 || !["xhr", "fetch", "document"].includes(kind)) return;
        void r
          .text()
          .then((t) => netError(r.status(), t.slice(0, 20_000), r.headers()["content-type"] ?? ""))
          .then((m) => {
            if (m) refused.push(m);
            if (refused.length > 6) refused.shift();
          })
          .catch(() => {});
      });
      const engineDeps = serverDeps({ userId: job.user_id, applicationId, jobId: job.id, sheet, readMail, host, memory, routes, instructions: told, schoolNotes, lean });
      engineDeps.netErrors = async () => refused.splice(0);
      const progress = engineDeps.progress;
      engineDeps.progress = async (n: string) => {
        lastProgress = n;
        return progress(n);
      };
      // the watchdog stops with the run: left running, it logged "a step didn't finish" six minutes after every run that
      // had already ended (165 of the 166 logged by 22 dec 2026 were false)
      let watchdog: ReturnType<typeof setTimeout> | undefined;
      const { outcome, state: next, filled } = await Promise.race([
        runEngine(fromPlaywright(page), engineDeps, state, RUN_BUDGET_MS),
        new Promise<Awaited<ReturnType<typeof runEngine>>>((done) => {
          watchdog = setTimeout(() => {
            timedOut = true;
            state.hangs = (state.hangs ?? 0) + 1;
            void logEvent({ userId: job.user_id, actor: "agent:runner", action: "runner.error", applicationId, channel: "portal", context: { error: `a step didn't finish within ${Math.round((RUN_BUDGET_MS + HANG_GRACE_MS) / 60_000)} minutes`, last: lastProgress, url: page.url() } }).catch(() => {});
            done(
              (state.hangs ?? 0) >= 3
                ? { outcome: { kind: "needs_you", reason: "stuck", note: `the portal stopped responding on the same step three times (${lastProgress || "while filling a page"}). Open the portal and do that step yourself; the agents carry on after` }, state, filled: 0 }
                : { outcome: { kind: "wait", note: "a step stopped responding; trying again shortly", seconds: 60 }, state, filled: 0 },
            );
          }, RUN_BUDGET_MS + HANG_GRACE_MS);
        }),
      ]).finally(() => clearTimeout(watchdog));
      if (!timedOut) next.hangs = 0;
      (next as RunnerState).picks = memory.picks;
      // answers the portal shortened or changed on the way (read back before each Next): told once, so the applicant
      // can check them on the portal's review page
      const newChecks = (next.checks ?? []).filter((c) => !(state.checks ?? []).includes(c));
      if (newChecks.length) await logEvent({ userId: job.user_id, actor: "agent:runner", action: "runner.answers_changed", applicationId, channel: "portal", context: { checks: newChecks } });
      // what this run showed about the portal itself (not about the applicant)
      if (outcome.kind === "needs_you" && outcome.reason === "account") await learn(job.user_id, schoolId, "portal", `${hostOf(page.url())}:signup_blocked`, {}).catch(counted("schoolMemory", undefined));
      if (outcome.kind === "needs_you" && (outcome.reason === "captcha" || outcome.reason === "blocked")) await learn(job.user_id, schoolId, "portal", `${hostOf(page.url())}:cloud_blocked`, {}).catch(counted("schoolMemory", undefined));
      if (next.signedIn && next.accountAt && !state.signedIn) await learn(job.user_id, schoolId, "portal", `${hostOf(page.url())}:signup_ok`, {}).catch(counted("schoolMemory", undefined));
      // the way through the portal this run found, for the next applicant (and this one's next run)
      await learnRoute(job.user_id, schoolId, (next.route ?? []).filter((x) => !(state.route ?? []).some((y) => y.page === x.page && y.button === x.button))).catch(counted("schoolMemory", undefined));

      const halted = await userHalted(applicationId, job.user_id);
      // all the agents paused from the dashboard: it keeps its place and carries on after Resume (lib/requeue)
      if (halted === "held") {
        await setRunner(applicationId, { runner_status: "ready", runner_note: "waiting: you paused the agents. Resume them on your dashboard and this one carries on", runner_state: { ...next, last_url: page.url(), storage_enc: encrypt(JSON.stringify(await ob.storage())) }, runner_session_id: null });
        return { halted };
      }
      if (halted) {
        // paused: keep where it got to (page, cookies) for Resume. cancelled: nothing to keep
        if (halted === "paused") await db.from("applications").update({ runner_state: { ...next, paused: true, last_url: page.url(), storage_enc: encrypt(JSON.stringify(await ob.storage())) }, runner_session_id: null }).eq("id", applicationId);
        return { halted };
      }

      // a picture of where the run stopped, for fixing the runner: one per application, replaced each run, kept
      // in the applicant's own private folder (it's their portal page)
      await page
        .screenshot({ type: "jpeg", quality: 50, timeout: 8_000 })
        .then((jpg) => db.storage.from("documents").upload(`${job.user_id}/runner-debug/${applicationId}.jpg`, jpg, { contentType: "image/jpeg", upsert: true }))
        .catch(() => {});
      // and the page itself, for the eval set: the structure of the form with every typed value removed, so a stop
      // can be rebuilt offline as a test case (evals/). same private folder, replaced each run
      if (outcome.kind === "needs_you" || outcome.kind === "failed")
        await page
          .evaluate(() => {
            const doc = document.documentElement.cloneNode(true) as HTMLElement;
            doc.querySelectorAll("script, style, noscript, svg, img, iframe, link, meta").forEach((e) => e.remove());
            doc.querySelectorAll("input, textarea").forEach((e) => {
              e.removeAttribute("value");
              if (e.tagName === "TEXTAREA") e.textContent = "";
            });
            doc.querySelectorAll("option[selected]").forEach((e) => e.removeAttribute("selected"));
            doc.querySelectorAll("input[checked]").forEach((e) => e.removeAttribute("checked"));
            return `<!-- ${location.href.split("?")[0]} -->\n${doc.outerHTML.slice(0, 400_000)}`;
          })
          .then((html) => db.storage.from("documents").upload(`${job.user_id}/runner-debug/${applicationId}.html`, new TextEncoder().encode(html), { contentType: "text/html", upsert: true }))
          .catch(() => {});

      const saved: RunnerState & { debug?: unknown } = {
        ...next,
        last_url: page.url(),
        storage_enc: encrypt(JSON.stringify(await ob.storage())),
        // what the last page looked like, for fixing the runner (no values, labels only)
        debug: await (async () => {
          const one = (f: import("playwright-core").Frame) => f
          .evaluate(() => {
            const t = (e: Element | null) => (e?.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
            return {
              title: document.title.slice(0, 80),
              fields: [...document.querySelectorAll("input:not([type=hidden]), select, textarea")].slice(0, 30).map((e) => `${(e as HTMLInputElement).type || e.tagName}:${(e as HTMLInputElement).name}:${e.getAttribute("aria-label") ?? ""}`),
              buttons: [...document.querySelectorAll("button, input[type=submit], a")].slice(0, 40).map(t).filter(Boolean),
              // buttons with no text: what they're made of, so an unnamed one can be named
              unnamed: [...document.querySelectorAll("button, a[href^='javascript'], [role=button], input[type=button], input[type=image]")]
                .filter((e) => !t(e))
                .slice(0, 12)
                .map((e) => `${e.tagName}#${e.id || ""} name=${e.getAttribute("name") ?? ""} cls=${(e.getAttribute("class") ?? "").slice(0, 40)} img=${e.querySelector("img")?.getAttribute("alt") ?? e.getAttribute("alt") ?? ""} vis=${(e as HTMLElement).offsetParent ? 1 : 0}`),
              values: [...document.querySelectorAll("input:not([type=hidden]):not([type=password]), select")].slice(0, 30).map((e) => `${(e as HTMLInputElement).name}=${(e as HTMLInputElement).value ? "set" : "empty"}`),
              errors: [...document.querySelectorAll(".error, .errors, [role=alert], .invalid, .validation, .form_error, .message, .notification, .alert")].map(t).filter(Boolean).slice(0, 8),
              captcha: !!document.querySelector("iframe[src*=recaptcha], iframe[src*=hcaptcha], iframe[src*=turnstile], [data-sitekey], .grecaptcha-badge"),
              body: (document.body?.innerText ?? "").replace(/\s+/g, " ").slice(0, 700),
              // sentences anywhere on the page that say what's wrong (inline errors sit far below the top)
              complaints: ((document.body?.innerText ?? "").replace(/\s+/g, " ").match(/[^.!?]{0,120}\b(required|invalid|already|error|must|not valid|does not|cannot|can't|incorrect|mismatch|too short|too long)\b[^.!?]{0,120}[.!?]?/gi) ?? []).slice(0, 12),
              // what the agents' own page reader saw (it reaches inside salesforce components; the lists above don't):
              // labels and whether each was still empty, never values
              seen: (() => {
                const am = (window as unknown as { __am?: { snapshot(): { allFields: { type: string; label: string; required?: boolean }[]; fields: { label: string }[]; buttons: { label: string }[]; errors: string[] } } }).__am;
                try {
                  const sn = am?.snapshot();
                  if (!sn) return null;
                  return {
                    fields: sn.allFields.slice(0, 40).map((f) => `${f.type}:${f.label.replace(/\s+/g, " ").slice(0, 60)}${f.required ? " *" : ""}`),
                    empty: sn.fields.slice(0, 40).map((f) => f.label.replace(/\s+/g, " ").slice(0, 60)),
                    buttons: sn.buttons.slice(0, 40).map((b) => b.label.slice(0, 50)),
                    errors: sn.errors,
                  };
                } catch {
                  return null;
                }
              })(),
            };
          })
          .catch(() => null);
          const all = (await Promise.all(page.frames().map(one))).filter(Boolean) as { fields: string[]; seen?: { fields: string[] } | null }[];
          const size = (x: (typeof all)[number]) => Math.max(x.fields.length, x.seen?.fields.length ?? 0);
          return all.sort((a, b) => size(b) - size(a))[0] ?? null;
        })(),
      };
      const login = await getLogin(job.user_id, host(), applicationId).catch(counted("formFilling", null));
      if (login && login.status !== "verified" && (outcome.kind === "submitted" || next.signedIn)) await markLogin(login.id, "verified");

      if (outcome.kind === "submitted") {
        await db.from("applications").update({ runner_state: saved, runner_session_id: null }).eq("id", applicationId);
        await markSubmitted(job.user_id, applicationId, app.program_id, outcome.note, page.url(), filled, "cloud");
        return { submitted: true, filled };
      }

      if (outcome.kind === "wait" || outcome.kind === "continue") {
        keep = true;
        await db.from("applications").update({ runner_state: saved, runner_session_id: ob.sessionId }).eq("id", applicationId);
        await enqueue({ userId: job.user_id, agent: "runner", task: "run", payload: { applicationId }, runAt: new Date(Date.now() + (outcome.kind === "wait" ? outcome.seconds * 1000 : 0)) });
        return { outcome: outcome.kind, note: outcome.note, filled };
      }

      if (outcome.kind === "needs_you" && BLOCKED_REASONS.has(outcome.reason)) {
        // the portal won't take a cloud browser: the applicant's own chrome or phone takes over from here
        const moved = await handOff(job.user_id, applicationId, saved, outcome.note, outcome.reason);
        if (moved) return { outcome: moved, reason: outcome.reason, filled };
      }

      // every page filled and the submit button in reach, waiting on payment: say so once, and wait for it
      // (the payment restarts the agents straight away)
      if (outcome.kind === "needs_you" && next.reachedSubmit) {
        const need = await paymentNeeded(job.user_id, applicationId).catch(caught("payments", null));
        if (need) {
          await db.from("applications").update({ runner_state: { ...saved, reason: "unpaid", samePageCount: 0, rechecks: 0 }, runner_session_id: null, runner_status: "needs_you", runner_note: need.note.replace(/^ready to submit: /, "Ready to submit: "), runner_live_url: null, runner_updated_at: new Date().toISOString() }).eq("id", applicationId);
          await askToPay(job.user_id, applicationId, need, sheet.school);
          // over pro's monthly allowance: carry on by itself when the month turns
          if (need.kind === "limit" && need.resumeAt) await enqueue({ userId: job.user_id, agent: "runner", task: "run", payload: { applicationId }, runAt: new Date(need.resumeAt), idempotencyKey: `limit:${applicationId}:${need.resumeAt.slice(0, 7)}` });
          return { outcome: "waiting_for_payment" };
        }
      }
      if (outcome.kind === "needs_you" && outcome.reason === "question") await recordQuestions(job.user_id, applicationId, next.questions).catch(counted("formFilling", 0));
      // a portal that blocks cloud browsers and no Chrome connected yet: say how to fix it once
      if (outcome.kind === "needs_you" && BLOCKED_REASONS.has(outcome.reason)) {
        // emailed too: most applicants are on their phone when this happens, and the extension needs a computer. (with
        // Chrome connected or the phone app installed, handOff above has already taken it)
        const ask = ownDeviceAsk(sheet.school, { id: applicationId, phoneRefused: saved.phoneRefused });
        await notify({ userId: job.user_id, key: "connect-chrome", kind: "setup", urgent: true, email: true, title: ask.title, body: ask.body, href: ask.href, actionLabel: ask.action }).catch(counted("sending", undefined));
      }

      if (outcome.kind === "needs_you") {
        // bot checks and payments: the applicant finishes that step (a bot check in the live view, or either in their own
        // browser with the login we show them). we look again, sooner at first and then less often (lib/runner-guard), and carry on once
        // it's done.
        // never the live view for a payment: card details go into the applicant's own browser only
        const liveView = !!ob.sessionId && outcome.reason !== "payment";
        // a bot check only clears in the browser that saw it: without a live view, hand the portal over instead of looping
        if (outcome.reason === "account") {
          // generate the password now so the applicant creates the account with it; we sign in with it after
          const login = await createLogin(job.user_id, applicationId, new URL(page.url()).hostname, sheet.fields.email ?? "");
          outcome.note = `this portal blocks automated sign-ups. Create the account yourself at ${portal} with ${login.login_email} and the password shown under "Your portal login" on this application. Already made it? Check the password matches. The agents sign in and finish the rest once it's made.`;
          saved.last_url = portal; // start again from the landing page, which has the "log in" link
          saved.samePageCount = 0;
        }
        const recheck = (outcome.reason === "payment" || outcome.reason === "verification" || outcome.reason === "account" || (outcome.reason === "captcha" && liveView)) && (state.rechecks ?? 0) < recheckLimit(outcome.reason); // about six hours to create an account
        keep = recheck;
        const live = liveView ? await ob.liveUrl() : null;
        if (!liveView) {
          const login = await getLogin(job.user_id, new URL(page.url()).hostname, applicationId).catch(counted("formFilling", null));
          const signIn = login ? " sign in with the login shown below," : "";
          if (outcome.reason === "captcha" || outcome.reason === "blocked") outcome.note = "this portal blocks cloud browsers. Finish it on your own device, or open the live browser to get past the check yourself";
          if (outcome.reason === "payment") outcome.note = `payment page: open the portal,${signIn} and pay the fee. the agents check back and confirm the submission`;
          if (outcome.reason === "verification") outcome.note = outcome.note.replace("open the live view and enter it", "enter it on the portal");
          outcome.note = outcome.note.replace(/open the live view and /g, "open the portal and ");
        }
        await db
          .from("applications")
          .update({
            runner_state: { ...saved, ...stuckMark(state, saved, outcome.reason), reason: outcome.reason, rechecks: recheck ? (state.rechecks ?? 0) + 1 : 0, samePageCount: 0 },
            runner_session_id: recheck ? ob.sessionId : null,
            runner_status: "needs_you",
            runner_note: outcome.note,
            runner_live_url: live,
            runner_updated_at: new Date().toISOString(),
          })
          .eq("id", applicationId);
        if (app.runner_status !== "needs_you") await logEvent({ userId: job.user_id, actor: "agent:runner", action: "runner.needs_you", applicationId, channel: "portal", context: { reason: outcome.reason, note: outcome.note } });
        if (recheck) await enqueue({ userId: job.user_id, agent: "runner", task: "run", payload: { applicationId }, runAt: new Date(Date.now() + recheckDelay(state.rechecks ?? 0) * 60_000) });
        // stopped on our side. never in the portal at all (no sign-in, no account, no form page) and somewhere else:
        // the link was the wrong one. the school's memory learns that, and the finder looks again once, avoiding it
        if (ourSide({ status: "packet_approved", runnerStatus: "needs_you", reason: outcome.reason, note: outcome.note })) {
          // a link already checked as a known application system (liaison, slate...) isn't the wrong link when a run
          // stops on it: the page didn't draw, or the step was ours. looking for another one only finds worse
          const known = !!(state.portal?.ok && state.portal?.platform);
          const lost = !next.signedIn && !next.accountAt && !(next.formPages?.length ?? 0) && !known;
          if (lost && (state.refinds ?? 0) < 1) {
            const schoolId0 = (app.programs as unknown as { school_id: string }).school_id;
            await learn(job.user_id, schoolId0, "apply_url", app.program_id, {}, false).catch(counted("schoolMemory", undefined));
            await db.from("applications").update({ runner_status: "running", runner_note: "finding the application portal again", runner_state: { ...saved, reason: null, portal: undefined, refinds: (state.refinds ?? 0) + 1, last_url: undefined, route: [], visited: [] } }).eq("id", applicationId);
            await enqueue({ userId: job.user_id, agent: "runner", task: "find_portal", payload: { applicationId, thenRun: true, avoid: [portal, normalizeUrl(state.portal?.url)].filter(Boolean) } });
            return { outcome: "finding_portal_again", filled };
          }
          await stallAlert(applicationId, sheet.school, outcome.reason, outcome.note, page.url());
        }
        return { outcome: "needs_you", reason: outcome.reason, filled };
      }

      await db.from("applications").update({ runner_state: saved, runner_session_id: null, runner_status: "failed", runner_note: outcome.note }).eq("id", applicationId);
      await stallAlert(applicationId, sheet.school, "failed", outcome.note, page.url());
      return { outcome: "failed" };
    } catch (e) {
      if (await userHalted(applicationId).catch(() => null)) return { halted: true };
      // the AI went away mid-run (credit, key): not the portal's fault and not the applicant's. the job waits for it
      // and this application carries on from where it was, by itself
      if (isOutage(e)) {
        await tripAi(e).catch(() => {});
        await setRunner(applicationId, { runner_status: "ready", runner_note: "paused: the agents' AI service is unavailable. They carry on from here by themselves when it's back" });
        throw e;
      }
      // the site closed the connection before any page loaded (ubc's apply.grad.ubc.ca refuses cloud browsers this
      // way, 6 dec 2026): the same as a site that blocks cloud browsers, not a failure. the applicant's Chrome takes
      // it when it's connected; otherwise they're asked to connect it, and WhatsApp says so (lib/whatsapp-server)
      if (/net::ERR_(CONNECTION_REFUSED|CONNECTION_RESET|CONNECTION_CLOSED|EMPTY_RESPONSE)/.test(String((e as Error)?.message ?? e))) {
        const why = "this portal refuses cloud browsers: it closed the connection before the page loaded. It carries on on your own device";
        const { data: rowE } = await db.from("applications").select("runner_state").eq("id", applicationId).maybeSingle();
        const stE = (rowE?.runner_state ?? {}) as RunnerState;
        const schoolE = app ? (app.programs as unknown as { schools: { name: string } }).schools.name : "this school";
        await logEvent({ userId: job.user_id, actor: "agent:runner", action: "runner.error", applicationId, channel: "portal", context: { error: String((e as Error)?.message ?? e).slice(0, 600), handled: "blocked" } }).catch(() => {});
        const moved = await handOff(job.user_id, applicationId, { ...stE, reason: "blocked" }, why, "blocked").catch(counted("formFilling", null));
        if (moved) return { outcome: moved, reason: "blocked" };
        await db.from("applications").update({ runner_state: { ...stE, reason: "blocked" }, runner_session_id: null, runner_status: "needs_you", runner_note: why, runner_updated_at: new Date().toISOString() }).eq("id", applicationId);
        await logEvent({ userId: job.user_id, actor: "agent:runner", action: "runner.needs_you", applicationId, channel: "portal", context: { reason: "blocked", note: why } }).catch(() => {});
        const ask = ownDeviceAsk(schoolE, { id: applicationId, phoneRefused: stE.phoneRefused });
        await notify({ userId: job.user_id, key: "connect-chrome", kind: "setup", urgent: true, email: true, title: ask.title, body: ask.body, href: ask.href, actionLabel: ask.action }).catch(counted("sending", undefined));
        return { outcome: "needs_you", reason: "blocked" };
      }
      // there's no site at this address, or it isn't one the browser may open: the link is wrong, not the run. look for the
      // right one once, never this one again; after that, the applicant can give it
      if (/net::ERR_(NAME_NOT_RESOLVED|BLOCKED_BY_CLIENT|ADDRESS_UNREACHABLE)|Cannot navigate to invalid URL/.test(String((e as Error)?.message ?? e))) {
        const { data: rowW } = await db.from("applications").select("runner_state").eq("id", applicationId).maybeSingle();
        const stW = (rowW?.runner_state ?? {}) as RunnerState;
        if (app) await learn(job.user_id, (app.programs as unknown as { school_id: string }).school_id, "apply_url", app.program_id, {}, false).catch(counted("schoolMemory", undefined));
        const clean = { ...stW, portal: undefined, last_url: undefined, route: [], visited: [] };
        if ((stW.wrongLinks ?? 0) < 2) {
          await setRunner(applicationId, { runner_status: "running", runner_note: "that link doesn't open: finding the application form again", runner_state: { ...clean, reason: null, wrongLinks: (stW.wrongLinks ?? 0) + 1 } });
          await enqueue({ userId: job.user_id, agent: "runner", task: "find_portal", payload: { applicationId, thenRun: true, avoid: [portal, normalizeUrl(stW.last_url)].filter(Boolean) } });
          return { outcome: "finding_portal_again" };
        }
        await setRunner(applicationId, { runner_status: "needs_you", runner_note: "couldn't find the application portal for this program", runner_state: { ...clean, reason: "no_portal" } });
        await stallAlert(applicationId, app ? (app.programs as unknown as { schools: { name: string } }).schools.name : "an application", "no_portal", "every link found for it leads nowhere", portal);
        return { outcome: "needs_you", reason: "no_portal" };
      }
      await setRunner(applicationId, { runner_status: "failed", runner_note: "something went wrong while working on the portal. Choose Try again; if it keeps happening, open the portal and finish that step yourself." });
      await stallAlert(applicationId, app ? (app.programs as unknown as { schools: { name: string } }).schools.name : "an application", "error", String((e as Error)?.message ?? e).slice(0, 300), null);
      // the raw error, for the operator: a retry of the job overwrites its last_error
      await logEvent({ userId: job.user_id, actor: "agent:runner", action: "runner.error", applicationId, channel: "portal", context: { error: String((e as Error)?.stack ?? e).slice(0, 1500) } }).catch(() => {});
      throw e;
    } finally {
      await ob.close(keep);
    }
  },
};

export async function queueRunner(userId: string, applicationId: string, opts: { fresh?: boolean; note?: string } = {}) {
  const db = admin();
  const { data } = await db.from("applications").select("runner_state, runner_mode").eq("id", applicationId).maybeSingle();
  const st = carryOver((data?.runner_state ?? {}) as RunnerState, opts.fresh);
  const extension = data?.runner_mode === "extension";
  // the form is on their phone: nothing here can run it, so it goes back to being their turn (lib/phone)
  if (data?.runner_mode === "phone") return waitForPhone(userId, applicationId, st, opts.note ?? "ready to carry on in the app on your phone");
  // everything paused from the dashboard: it waits, and says so (mcgill sat five days at "submitting now")
  const { data: cords } = await db.from("ripcords").select("scope_kind").eq("user_id", userId).eq("active", true);
  const held = (cords ?? []).some((c) => c.scope_kind === "all" || c.scope_kind === "agent");
  await db
    .from("applications")
    .update({ runner_status: "ready", runner_note: held ? "waiting: you paused the agents. Resume them on your dashboard and this one starts" : opts.note ?? (extension ? "queued for your Chrome" : st.last_url ? "carrying on where it stopped" : "queued"), runner_state: st, runner_live_url: null, runner_updated_at: new Date().toISOString() })
    .eq("id", applicationId);
  if (!extension) await enqueue({ userId, agent: "runner", task: "run", payload: { applicationId } });
}
