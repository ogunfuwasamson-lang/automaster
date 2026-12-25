import { addInstruction, instructions } from "@/lib/instructions";
import { after, NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { admin } from "@/lib/supabase/admin";
import { loadApp, loadSheet, runnerUser } from "@/lib/runner";
import { canReadMail } from "@/lib/gmail";
import { keepAway, keptAway } from "@/lib/kept-away";
import { getLogin, markLogin } from "@/lib/vault";
import { logEvent } from "@/lib/events";
import { normalizeUrl } from "@/lib/portal-url";
import { carryOver, markSubmitted } from "@/lib/runner-after";
import { phoneStarted, waitForPhone } from "@/lib/phone";
import { extensionPaired } from "@/lib/extension-paired";
import { enqueue } from "@/lib/queue";
import { kick } from "@/lib/kick";
import { serverDeps } from "@/lib/runner-deps";
import { effortToday, movingAgain, RUNS_PER_DAY, setRunner, stallAlert, type RunnerState } from "@/lib/runner-state";
import { alert } from "@/lib/alerts";
import { ourSide } from "@/lib/portal-progress";
import { LEAN_VISION, leanRun, REPEAT_NOTE, stuckBudget, stuckMark } from "@/lib/runner-guard";
import { recordQuestions } from "@/lib/portal-questions";
import { askToPay, paymentNeeded } from "@/lib/billing";
import { applicationBrief, learn, knownRoute, learnRoute } from "@/lib/school-memory";
import { levelOf } from "@/lib/portal-check";
import { aiDown, ensureAiWorks, isOutage } from "@/lib/ai-health";
import type { PasswordPolicy } from "@/lib/password-policy";
import { plainNote } from "@/lib/plain-note";
import { caught, counted } from "@/lib/caught";

export const runtime = "nodejs";
export const maxDuration = 60;

// the server half of the engine when it runs in the applicant's own browser: their Chrome, or the app on their phone
// (lib/phone). the extension or the app drives the page;
// everything that needs our data (logins vault, inbox, fill sheet, the navigator model) is answered here.
const Field = z.object({ id: z.string().max(80), label: z.string().max(400), type: z.string().max(20), name: z.string().max(200).optional(), options: z.array(z.string().max(200)).max(300).optional(), required: z.boolean().optional() });
const Outcome = z.object({ kind: z.enum(["submitted", "needs_you", "wait", "continue", "failed"]), note: z.string().max(400), reason: z.string().max(30).optional(), seconds: z.number().optional() });

// a site's password rules, as its page states them (lib/password-policy)
const Policy = z.object({ min: z.number().int().min(4).max(128), max: z.number().int().min(4).max(256), symbols: z.enum(["none", "required", "allowed"]) }).passthrough();

const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("start"), application: z.string().uuid(), claim: z.boolean().optional(), on: z.enum(["chrome", "phone"]).optional() }),
  z.object({ op: z.literal("login_get"), application: z.string().uuid(), host: z.string().max(253) }),
  z.object({ op: z.literal("login_create"), application: z.string().uuid(), host: z.string().max(253), email: z.string().max(320), policy: Policy.nullish() }),
  z.object({ op: z.literal("login_mail"), application: z.string().uuid(), host: z.string().max(253), since: z.number() }),
  z.object({ op: z.literal("verification"), application: z.string().uuid(), host: z.string().max(253), since: z.number() }),
  z.object({ op: z.literal("navigate"), application: z.string().uuid(), host: z.string().max(253), input: z.any() }),
  z.object({ op: z.literal("fill_key"), application: z.string().uuid(), field: Field, key: z.string().max(120) }),
  z.object({ op: z.literal("progress"), application: z.string().uuid(), note: z.string().max(300) }),
  z.object({ op: z.literal("decide"), application: z.string().uuid(), fields: z.array(Field).max(60), page: z.object({ url: z.string().max(2000), title: z.string().max(300), body: z.string().max(4000), errors: z.array(z.string().max(300)).max(20).optional() }) }),
  z.object({ op: z.literal("reset_link"), application: z.string().uuid(), host: z.string().max(253), since: z.number() }),
  z.object({
    op: z.literal("see"),
    application: z.string().uuid(),
    host: z.string().max(253),
    image: z.string().max(3_000_000), // base64 jpeg
    goal: z.string().max(400),
    url: z.string().max(2000),
    history: z.array(z.string().max(200)).max(12),
    empty: z.array(z.string().max(200)).max(30),
    marks: z.array(z.object({ n: z.number(), type: z.string().max(30), label: z.string().max(200), value: z.string().max(200), x: z.number(), y: z.number(), w: z.number(), h: z.number() })).max(120),
    goalJob: z.string().max(400).optional(),
  }),
  z.object({ op: z.literal("rotate"), application: z.string().uuid(), host: z.string().max(253), policy: Policy.nullish() }),
  z.object({ op: z.literal("allow_new_app"), application: z.string().uuid() }),
  z.object({ op: z.literal("school_site"), application: z.string().uuid(), url: z.string().max(2000) }),
  z.object({ op: z.literal("keep_this_app"), application: z.string().uuid() }),
  z.object({ op: z.literal("resume_link"), application: z.string().uuid(), host: z.string().max(253) }),
  z.object({ op: z.literal("instruct"), application: z.string().uuid(), text: z.string().min(3).max(300) }),
  z.object({ op: z.literal("review_submit"), application: z.string().uuid(), page: z.object({ url: z.string().max(2000), title: z.string().max(300), body: z.string().max(12000) }) }),
  z.object({ op: z.literal("save"), application: z.string().uuid(), state: z.record(z.string(), z.any()), url: z.string().max(2000).optional() }),
  // the step the cloud couldn't take is done on the phone: the cloud carries on, and the phone can be put away
  z.object({ op: z.literal("to_cloud"), application: z.string().uuid(), state: z.record(z.string(), z.any()), url: z.string().max(2000).optional() }),
  z.object({ op: z.literal("finish"), application: z.string().uuid(), state: z.record(z.string(), z.any()), url: z.string().max(2000).optional(), filled: z.number().int().min(0).max(5000).optional(), host: z.string().max(253).optional(), outcome: Outcome }),
]);

// what to tell the applicant when their own chrome stops
function chromeNote(reason: string | undefined, note: string) {
  if (reason === "captcha") return "a bot check is showing in the Ivyward tab in Chrome. Complete it there; the agents carry on by themselves";
  if (reason === "payment") return "payment page: pay the application fee in the Ivyward tab in Chrome. The agents confirm the submission after";
  if (reason === "blocked") return "this portal blocked the agents even in your Chrome. Open the tab they left and finish that step; they pick up again after";
  // the sign-up page wouldn't take the agents' account: the applicant makes it once with the login Ivyward generated
  if (reason === "account") return "the portal didn't let the agents create your account. Create it yourself in the Chrome tab with the email and password under \"Your portal login\" on this application; the agents sign in with it and carry on";
  if (reason === "verification") return note.replace(/open the live view and /g, "");
  return note.replace(/open the live view and /g, "open the portal tab in Chrome and ").replace(/open the live view/g, "open the portal tab in Chrome");
}

// the same for the app on their phone, where the school's page is right there on the screen
function phoneNote(reason: string | undefined, note: string) {
  if (reason === "captcha") return "the school's site wants to see you're a person. Tick its check in the app, and the agents carry on";
  if (reason === "payment") return "everything is filled in. Pay the application fee on the school's page in the app, and the agents confirm it went in";
  if (reason === "blocked") return "this school's site turns phones away too. Add Ivyward to Chrome on a computer (free, about two minutes) and the agents finish it there";
  if (reason === "account") return "the site didn't let the agents create your account. Create it in the app with the email and password shown there, and the agents carry on";
  return note.replace(/open the live view(?: and )?/g, "").replace(/\bportal\b/g, "school's site").trim();
}

// the AI can't be used: the run in Chrome stops here and starts again by itself. It used to reach the extension as "no
// answer", so a run went on blind and ended "stuck", using up the page's tries
const PAUSED_NOTE = "paused: the agents' AI service is unavailable. They carry on from here by themselves when it's back";
async function paused(uid: string, application: string, st: RunnerState, onPhone: boolean, url?: string) {
  if (onPhone) {
    await waitForPhone(uid, application, { ...st, ...(url ? { last_url: url } : {}) }, "your place is kept: carry on in the app in a little while", { quiet: true });
    return NextResponse.json({ ok: true, stop: "The agents are resting for a moment, on our side. Your place is kept: try again in a little while.", paused: true });
  }
  await admin()
    .from("applications")
    .update({ runner_status: "ready", runner_note: PAUSED_NOTE, runner_state: { ...st, reason: null, resume_at: Date.now() + 10 * 60_000, ...(url ? { last_url: url } : {}) }, runner_updated_at: new Date().toISOString() })
    .eq("id", application);
  return NextResponse.json({ ok: true, stop: "The agents are paused on our side. They carry on from here by themselves, so leave Chrome open.", paused: true });
}
// for the calls in the middle of a run: a reply the engine reads as an outage, never as "nothing to do"
const outageReply = (e: unknown) => NextResponse.json({ error: /AI is paused until/.test(String((e as Error)?.message ?? e)) ? String((e as Error).message) : "AI is paused until it is back" }, { status: 503 });

// a failed call falls back as before; an outage doesn't
const or = async <T,>(p: Promise<T>, fallback: T): Promise<T> => {
  try {
    return await p;
  } catch (e) {
    if (isOutage(e)) throw e;
    return fallback;
  }
};

// a sign-up or a bot check the cloud couldn't get past, done on the phone: the cloud can sign in from here. a site that
// refuses the cloud altogether stays on the phone to the end
const canGoBack = (st: RunnerState) => st.phoneFor === "account" || st.phoneFor === "captcha";

export async function POST(req: NextRequest) {
  try {
    return await handle(req);
  } catch (e) {
    if (isOutage(e)) return outageReply(e);
    throw e;
  }
}

async function handle(req: NextRequest) {
  const uid = await runnerUser(req);
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const b = parsed.data;
  const db = admin();
  const app = await loadApp(uid, b.application);
  if (!app) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { data: row } = await db.from("applications").select("runner_mode, runner_state, runner_status, runner_updated_at").eq("id", b.application).single();
  if (app.status !== "packet_approved" && b.op !== "finish") return NextResponse.json({ stop: "this application isn't approved for submitting" });

  // paused or cancelled from Ivyward: the extension stops; nothing it sends changes the status
  if (row?.runner_status === "idle" && b.op !== "start") {
    if (b.op === "finish" || b.op === "save") {
      const st = (row.runner_state ?? {}) as RunnerState;
      if (st.paused) await db.from("applications").update({ runner_state: { ...st, ...(b.state as RunnerState), paused: true, last_url: b.url ?? st.last_url } }).eq("id", b.application);
    }
    return NextResponse.json({ stop: "paused or cancelled in Ivyward" });
  }
  if (b.op === "progress") {
    await setRunner(b.application, { runner_note: b.note.slice(0, 300) });
    return NextResponse.json({ ok: true });
  }
  if (b.op === "save") {
    const prev = (row?.runner_state ?? {}) as RunnerState;
    await db.from("applications").update({ runner_state: { ...prev, ...b.state, picks: { ...(prev.picks ?? {}), ...((b.state as RunnerState).picks ?? {}) }, last_url: b.url ?? prev.last_url } }).eq("id", b.application);
    return NextResponse.json({ ok: true });
  }

  const sheet = await loadSheet(uid, b.application);
  if (!sheet) return NextResponse.json({ stop: "no approved packet for this application" });

  // where the engine is: their Chrome, or the app on their phone. an older extension doesn't say, and is Chrome
  const onPhone = b.op === "start" ? b.on === "phone" : row?.runner_mode === "phone";

  if (b.op === "to_cloud") {
    const prev = (row?.runner_state ?? {}) as RunnerState;
    // once per application: a site that stops the cloud again is finished on the phone
    if (!onPhone || prev.phoneBack || !canGoBack(prev)) return NextResponse.json({ ok: false });
    const next = { ...carryOver({ ...prev, ...(b.state as RunnerState), picks: { ...(prev.picks ?? {}), ...((b.state as RunnerState).picks ?? {}) } }), phoneBack: true, last_url: b.url ?? prev.last_url };
    await db.from("applications").update({ runner_mode: "cloud", runner_status: "ready", runner_note: "you're signed in: carrying on without your phone", runner_state: next, runner_updated_at: new Date().toISOString() }).eq("id", b.application);
    await enqueue({ userId: uid, agent: "runner", task: "run", payload: { applicationId: b.application } });
    await logEvent({ userId: uid, actor: "agent:runner", action: "runner.moved_to_cloud", applicationId: b.application, channel: "portal" });
    after(() => kick("/api/runner/work"));
    return NextResponse.json({ ok: true });
  }

  if (b.op === "start") {
    // the cloud is in the middle of this very form: two browsers on one application would trip each other up
    if (onPhone && row?.runner_mode === "cloud" && row.runner_status === "running" && Date.now() - Date.parse((row.runner_updated_at as string | null) ?? "") < 3 * 60_000)
      return NextResponse.json({ stop: "Your agents are filling this form in right now, without your phone. You'll hear when they need you." });
    if (row?.runner_mode !== (onPhone ? "phone" : "extension") && !b.claim) return NextResponse.json({ stop: "the cloud runner has this application" });
    if (!["ready", "running", "needs_you", "failed"].includes(row?.runner_status ?? "")) return NextResponse.json({ stop: "this application is no longer queued" });
    const away = await keptAway(uid, b.application);
    if (away) {
      await keepAway(uid, b.application, away);
      return NextResponse.json({ stop: `${away.note}.` });
    }
    const st = (row?.runner_state ?? {}) as RunnerState;
    try {
      await ensureAiWorks();
    } catch (e) {
      if (isOutage(e)) return paused(uid, b.application, st, onPhone);
      throw e;
    }
    // the same day's effort as the cloud runner: past three runs today, a smaller look (review A7)
    const effort = effortToday(st);
    const lean = leanRun({ runs: effort.runs + 1, since: effort.since });
    // stopped on the same page twice already: don't spend another run's model calls on it
    const budget = { navCalls: 0, visionCalls: 0 } as RunnerState;
    budget.stuckRepeats = st.stuckRepeats;
    if (stuckBudget(budget, lean ? LEAN_VISION : undefined) === "stop") {
      await db.from("applications").update({ runner_status: "needs_you", runner_note: REPEAT_NOTE, runner_updated_at: new Date().toISOString() }).eq("id", b.application);
      return NextResponse.json({ stop: REPEAT_NOTE });
    }
    const portal = normalizeUrl(app.portal_url) ?? normalizeUrl((app.programs as unknown as { url: string | null }).url);
    if (!portal && !st.last_url) return NextResponse.json({ stop: "no portal link yet: add it on the application page" });
    // the same day's effort cap as the cloud runner: past it, the extension stops until tomorrow
    if (effort.over) {
      await db.from("applications").update({ runner_status: "ready", runner_note: `resting: carries on tomorrow at ${effort.resumeAt.toISOString().slice(11, 16)} UTC`, runner_state: { ...st, resting: effort.resumeAt.toISOString(), resume_at: effort.resumeAt.getTime() }, runner_updated_at: new Date().toISOString() }).eq("id", b.application);
      await alert(`runner-effort:${b.application}:${effort.day}`, `${sheet.school}: ${RUNS_PER_DAY} Chrome runs today without finishing`, { application: b.application, school: sheet.school, last_url: st.last_url ?? portal ?? "" }).catch(() => false);
      return NextResponse.json({ stop: "resting until tomorrow" });
    }
    st.effort = { day: effort.day, runs: effort.runs + 1, since: effort.since };
    await db.from("applications").update({ runner_state: { ...st, resting: null } }).eq("id", b.application);
    await movingAgain(uid, b.application, sheet.school, st);
    await db
      .from("applications")
      .update({ runner_mode: onPhone ? "phone" : "extension", runner_status: "running", runner_note: onPhone ? "working on your phone" : "working in your Chrome", runner_live_url: null, runner_session_id: null, runner_updated_at: new Date().toISOString() })
      .eq("id", b.application);
    if (onPhone) {
      await db.from("jobs").update({ status: "cancelled", last_error: "moved to the applicant's phone" }).eq("user_id", uid).eq("agent", "runner").eq("status", "queued").contains("payload", { applicationId: b.application });
      await phoneStarted(uid, b.application);
    }
    if (row?.runner_mode !== (onPhone ? "phone" : "extension")) await logEvent({ userId: uid, actor: "user", action: onPhone ? "runner.moved_to_phone" : "runner.moved_to_chrome", applicationId: b.application, channel: "portal" });
    // the cloud browser's cookies don't belong in this browser; everything else (account made, steps) carries over
    const { storage_enc: _drop, ...state } = st;
    void _drop;
    return NextResponse.json({
      state: { ...state, steps: 0, samePageCount: 0, navCalls: budget.navCalls ?? 0, visionCalls: budget.visionCalls ?? 0, decided: [] },
      visionBudget: lean ? LEAN_VISION : undefined,
      url: normalizeUrl(st.last_url) ?? portal,
      // gmail, or the emails they paste into Ivyward: the same as our own browser (it waits, then asks)
      canReadMail: true,
      // what our own browser knows and this one didn't: the page to come back to after a wrong turn, the level applied for
      // (so another level's buttons are kept away), and which answers the profile has (so nobody is asked for one it has)
      portalUrl: portal,
      level: levelOf((app.programs as unknown as { degree: string | null }).degree, (app.programs as unknown as { name: string }).name),
      known: Object.entries(sheet.fields).filter(([, v]) => !!v).map(([k]) => k),
      accountEmail: sheet.fields.email ?? "",
      school: sheet.school,
      // once they're past the step the site wouldn't let the cloud take, the cloud can do the rest
      backToCloud: onPhone && !st.phoneBack && canGoBack(st),
      // the way through this school's portal from earlier runs (page key -> the button that moved on)
      routes: await knownRoute((app.programs as unknown as { school_id: string }).school_id).catch(counted("schoolMemory", ({}))),
    });
  }

  const readMail = await canReadMail(uid).catch(() => false);
  const host = "host" in b && b.host ? b.host : "";
  if (b.op === "instruct") {
    try {
      await addInstruction(uid, b.application, b.text, onPhone ? "app" : "chrome");
      return NextResponse.json({ ok: true });
    } catch (e) {
      return NextResponse.json({ error: String((e as Error).message ?? e) }, { status: 400 });
    }
  }
  const told = ["navigate", "decide", "see"].includes(b.op) ? await instructions(b.application).catch(counted("formFilling", [])) : [];
  const prog = app.programs as unknown as { name: string; degree: string | null; school_id: string };
  const schoolNotes = b.op === "navigate" ? await applicationBrief(prog.school_id, levelOf(prog.degree, prog.name)).catch(counted("schoolMemory", "")) : "";
  const deps = serverDeps({ userId: uid, applicationId: b.application, jobId: null, sheet, readMail, host: () => host, instructions: told, schoolNotes, lean: leanRun(effortToday((row?.runner_state ?? {}) as RunnerState)) });

  if (b.op === "login_get") return NextResponse.json({ login: await deps.existingLogin() });
  if (b.op === "login_create") return NextResponse.json({ login: await deps.createLogin(b.email || deps.accountEmail, (b.policy as PasswordPolicy | null | undefined) ?? undefined) });
  if (b.op === "login_mail") return NextResponse.json({ login: deps.loginFromMail ? await deps.loginFromMail(b.since) : null });
  if (b.op === "verification") return NextResponse.json({ found: await deps.verification(b.since) });
  if (b.op === "navigate") return NextResponse.json({ action: await or(deps.navigate!(b.input), null) });
  if (b.op === "fill_key") return NextResponse.json({ fill: deps.fillFromKey!(b.field, b.key) });
  if (b.op === "decide") return NextResponse.json({ fills: await or(deps.decide!(b.fields, b.page), []) });
  if (b.op === "reset_link") return NextResponse.json({ link: deps.resetLink ? await deps.resetLink(b.since).catch(() => null) : null });
  if (b.op === "see") {
    const image = Buffer.from(b.image, "base64");
    const action = deps.see ? await or(deps.see({ image: new Uint8Array(image), goal: b.goal, url: b.url, history: b.history, empty: b.empty, marks: b.marks, files: deps.files?.() ?? [] }), null) : null;
    return NextResponse.json({ action, value: action?.action === "type" && action.sheet_key ? (deps.sheetValue?.(action.sheet_key) ?? null) : null });
  }
  if (b.op === "rotate") return NextResponse.json({ login: await deps.rotatePassword!((b.policy as PasswordPolicy | null | undefined) ?? undefined) });
  // the page moved to another site: is it one the application may use (lib/school-sites)?
  if (b.op === "school_site") return NextResponse.json({ ours: !!(await deps.schoolSite?.(b.url).catch(counted("formFilling", false))) });
  if (b.op === "allow_new_app") return NextResponse.json({ allow: deps.allowNewApp ? await deps.allowNewApp() : false });
  if (b.op === "keep_this_app") return NextResponse.json({ keep: deps.keepThisApp ? await deps.keepThisApp() : false });
  if (b.op === "resume_link") return NextResponse.json({ link: deps.resumeLink ? await deps.resumeLink().catch(() => null) : null });
  if (b.op === "review_submit") return NextResponse.json({ review: deps.reviewSubmit ? await or(deps.reviewSubmit(b.page), null) : null });

  // finish: one run of the engine in chrome ended
  const o = b.outcome;
  const prev = (row?.runner_state ?? {}) as RunnerState;
  const state: RunnerState = { ...prev, ...(b.state as RunnerState), picks: { ...(prev.picks ?? {}), ...((b.state as RunnerState).picks ?? {}) }, last_url: b.url ?? prev.last_url };
  if (b.op === "finish") await learnRoute(uid, (app.programs as unknown as { school_id: string }).school_id, (state.route ?? []).filter((x) => !(prev.route ?? []).some((y) => y.page === x.page && y.button === x.button))).catch(counted("schoolMemory", undefined));
  if (b.host && state.accountAt && state.signedIn && !prev.signedIn && !onPhone) await learn(uid, (app.programs as unknown as { school_id: string }).school_id, "portal", `${b.host.replace(/^www\./, "")}:signup_ok`, {}).catch(counted("schoolMemory", undefined));
  if (b.host) {
    const login = await getLogin(uid, b.host, b.application).catch(counted("formFilling", null));
    if (login && login.status !== "verified" && (o.kind === "submitted" || state.signedIn)) await markLogin(login.id, "verified");
  }
  if (o.kind === "submitted") {
    if (app.status === "submitted") return NextResponse.json({ ok: true });
    await db.from("applications").update({ runner_state: state }).eq("id", b.application);
    await markSubmitted(uid, b.application, app.program_id, o.note, b.url ?? null, b.filled ?? 0, onPhone ? "phone" : "chrome");
    return NextResponse.json({ ok: true });
  }
  if (o.kind === "wait" || o.kind === "continue") {
    const resume_at = o.kind === "wait" ? Date.now() + (o.seconds ?? 60) * 1000 : undefined;
    await db.from("applications").update({ runner_state: { ...state, resume_at }, runner_status: "running", runner_note: o.note, runner_updated_at: new Date().toISOString() }).eq("id", b.application);
    return NextResponse.json({ ok: true });
  }
  if (o.kind === "needs_you" && state.reachedSubmit) {
    const need = await paymentNeeded(uid, b.application).catch(caught("payments", null));
    if (need) {
      await db.from("applications").update({ runner_state: { ...state, reason: "unpaid" }, runner_status: "needs_you", runner_note: need.note.replace(/^ready to submit: /, "Ready to submit: "), runner_updated_at: new Date().toISOString() }).eq("id", b.application);
      await askToPay(uid, b.application, need, sheet.school);
      return NextResponse.json({ ok: true, note: need.note });
    }
  }
  // a stop while the AI is down is the outage's, not the page's: it waits and carries on (older extensions, which took the
  // outage for "no answer", land here too)
  if ((o.kind === "failed" || (o.kind === "needs_you" && ourSide({ status: app.status, runnerStatus: "needs_you", reason: o.reason ?? null, note: o.note }))) && (/AI is paused/i.test(o.note) || (await aiDown().catch(() => false)))) return paused(uid, b.application, state, onPhone, b.url);
  // the site turns their phone away as well: a computer's Chrome is what's left
  if (onPhone && o.kind === "needs_you" && o.reason === "blocked") {
    const chrome = await extensionPaired(uid);
    await db
      .from("applications")
      .update({ runner_mode: "extension", runner_status: chrome ? "ready" : "needs_you", runner_note: chrome ? "queued for your Chrome: this site turns phones away" : phoneNote("blocked", ""), runner_state: { ...state, phoneRefused: true, reason: chrome ? null : "blocked", resume_at: undefined }, runner_updated_at: new Date().toISOString() })
      .eq("id", b.application);
    return NextResponse.json({ ok: true, note: chrome ? "This site turns phones away. The agents finish it in your Chrome when it's next open." : plainNote(phoneNote("blocked", "")) });
  }
  if (o.kind === "needs_you") {
    const note = (onPhone ? phoneNote : chromeNote)(o.reason, o.note).slice(0, 300);
    if (o.reason === "question") await recordQuestions(uid, b.application, state.questions).catch(counted("formFilling", 0));
    await db.from("applications").update({ runner_state: { ...state, ...stuckMark(prev, state, o.reason), reason: o.reason ?? null }, runner_status: "needs_you", runner_note: note, runner_updated_at: new Date().toISOString() }).eq("id", b.application);
    if (row?.runner_status !== "needs_you") await logEvent({ userId: uid, actor: "agent:runner", action: "runner.needs_you", applicationId: b.application, channel: "portal", context: { reason: o.reason ?? null, note, via: onPhone ? "phone" : "chrome" } });
    if (ourSide({ status: app.status, runnerStatus: "needs_you", reason: o.reason ?? null, note })) await stallAlert(b.application, sheet.school, o.reason, note, b.url ?? null);
    return NextResponse.json({ ok: true, note: plainNote(note) });
  }
  await db.from("applications").update({ runner_state: state, runner_status: "failed", runner_note: o.note.slice(0, 300), runner_updated_at: new Date().toISOString() }).eq("id", b.application);
  await stallAlert(b.application, sheet.school, "failed", o.note, b.url ?? null);
  return NextResponse.json({ ok: true });
}
