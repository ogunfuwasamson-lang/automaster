import { pageKey } from "@/lib/portal-platforms";
import { siteOf } from "@/lib/site-trust";
// no db and no network of its own: everything outside the page comes in through deps, so the same
// engine runs on vercel against browserbase and in tests against a local chromium.
import type { EnginePage as Page } from "@/lib/engine-page";
import { NEVER_FILL } from "@/lib/never-fill";
import { foreignPage, isEnglishWay, isLanguageMenu } from "@/lib/other-languages";
import { type EngineDeps, type EngineState, type Outcome, type Snapshot } from "@/lib/engine-types";
import { clean, couldBeSubmitted, CREATE_SUBMIT, DANGEROUS, fileWant, FINAL, FORGOT, forThisLevel, handoffReason, insideApplication, isBlockPage, isCodeBox, NO_ACCOUNT, RESET_BTN } from "@/lib/engine-words";
import { click, fillText, frameOf, sleep, snap } from "@/lib/engine-acts";
import { uploaded } from "@/lib/engine-fill";
import { find, orOutage, reviewBeforeSubmit, termCheck, visionLoop } from "@/lib/engine-look";

// getting to the application: finding the way in, an emailed code, a forgotten password, and what to do when stuck

// a click that may move to another page: remembered, and once the next look shows a different page, kept as a step
export function clicked(state: EngineState, s: Snapshot, label: string) {
  const page = pageKey(s.url, s.title);
  if (page && label) state.lastClick = { page, button: label.slice(0, 80) };
}

// true (and noted) the first time an application is started in this portal; false after that
export function markNewApp(state: EngineState, label: string): boolean {
  if ((state.createClicks ?? []).some((c) => NEW_APP.test(c.split("|").pop() ?? ""))) return false;
  state.createClicks = [...(state.createClicks ?? []), `${(state.lastFingerprint ?? "").slice(0, 60)}|${label}`].slice(-30);
  return true;
}
export const NAV_BUDGET = 30; // model-driven steps per run
// a school's site in another language that has an English version: asked for once on each site, before anything is typed
// there. The student has to read the same form on their phone, and what goes into it is written in English.
// true: something was pressed, so look at the page again
export async function askForEnglish(page: Page, s: Snapshot, state: EngineState, deps: Pick<EngineDeps, "progress">): Promise<boolean> {
  if (state.englishFrom) {
    // it led away from the form (to the school's English front page): back to where the form was
    const from = state.englishFrom;
    state.englishFrom = undefined;
    if (!s.allFields.length && !isBlockPage(s)) {
      await page.goto(from, { timeout: 45_000 }).catch(() => {});
      return true;
    }
  }
  if (!s.allFields.length || (state.formPages?.length ?? 0) > 0 || !foreignPage(`${s.title} ${s.body}`, s.lang)) return false;
  let site = "";
  try {
    site = new URL(s.url).hostname;
  } catch {
    return false;
  }
  if (!site || (state.englishTried ?? []).includes(site)) return false;
  state.englishTried = [...(state.englishTried ?? []), site].slice(-12);
  let way = s.buttons.find((b) => isEnglishWay(b.label, b.link));
  const menu = way ? undefined : s.buttons.find((b) => isLanguageMenu(b.label));
  if (menu) {
    await click(page, menu.id);
    await sleep(700);
    way = (await snap(page)).buttons.find((b) => isEnglishWay(b.label, b.link));
  }
  if (!way) {
    const picked = await frameOf(page).evaluate(() => (window as unknown as { __am?: { tongue?(): boolean } }).__am?.tongue?.() ?? false, undefined).catch(() => false);
    if (!picked && !menu) return false;
  }
  state.englishFrom = s.url;
  state.navHistory = [...(state.navHistory ?? []), "asked for the site in English"].slice(-12);
  await deps.progress("opening the form in English");
  if (way) await click(page, way.id);
  await sleep(1200);
  return true;
}

export const NEW_APP = /\b(start|create|begin) (a )?new application\b|\bnew application\b/i;

// ask the navigator for one step and do it. returns null to keep looping, or an outcome to stop with.
async function navStep(page: Page, deps: EngineDeps, s: Snapshot, state: EngineState, why: string, fallback: Outcome): Promise<Outcome | null> {
  if (!deps.navigate || (state.navCalls ?? 0) >= NAV_BUDGET) return fallback;
  state.navCalls = (state.navCalls ?? 0) + 1;
  const history = state.navHistory ?? [];
  const a = await deps.navigate({ why, snapshot: { ...s, buttons: forThisLevel(s.buttons, deps.level) }, history: history.slice(-8), signedIn: !!state.signedIn, haveLogin: !!(await deps.existingLogin()) }).catch(orOutage(null));
  if (!a) return fallback;
  const log = (t: string) => (state.navHistory = [...history, t].slice(-12));
  // the site an address belongs to: apply.ox.ac.uk -> ox.ac.uk, not ac.uk (review A2: every *.ac.uk, *.edu.au or
  // *.co.uk address used to count as one site)
  const root = (u: string) => {
    try {
      return siteOf(new URL(u).hostname);
    } catch {
      return "";
    }
  };

  if (a.action === "handoff") {
    log(`handoff: ${a.note}`);
    return { kind: "needs_you", reason: handoffReason(a.note), note: a.note.slice(0, 280) || fallback.note };
  }
  if (a.action === "wait_email") {
    log("wait for email");
    return { kind: "wait", note: a.note || "waiting for an email from the portal", seconds: 90 };
  }
  if (a.action === "done") {
    log("done?");
    if (s.confirmation && couldBeSubmitted(state)) return { kind: "submitted", note: "portal showed a confirmation" };
    return { kind: "needs_you", reason: "stuck", note: `the agents think this application may be finished; please check the portal. ${a.note}`.slice(0, 280) };
  }
  if (a.action === "goto") {
    // only links on this page or pages on the same site
    const onPage = s.buttons.some((b) => b.href === a.url);
    // a same-site address the model typed itself must start like one it has actually seen ("/ApplicantPortal/...",
    // not a misspelt "/ApplicantPotal/...")
    const seg = (u: string) => {
      try {
        return new URL(u).pathname.split("/").filter(Boolean)[0]?.toLowerCase() ?? "";
      } catch {
        return "";
      }
    };
    const seen = [s.url, ...s.buttons.map((b) => b.href ?? ""), ...(state.visited ?? []), deps.portalUrl ?? ""].filter(Boolean);
    const plausible = onPage || seen.some((u) => root(u) === root(a.url) && seg(u) === seg(a.url));
    if (!/^https:\/\//.test(a.url) || (!onPage && root(a.url) !== root(s.url)) || !plausible) {
      log(`refused goto ${a.url}`);
      return null;
    }
    log(`goto ${a.url}`);
    await page.goto(a.url, { timeout: 45_000 });
    await sleep(1200);
    return null;
  }
  if (a.action === "fill") {
    const f = s.fields.find((x) => x.id === a.target_id);
    const fill = f && deps.fillFromKey ? await deps.fillFromKey(f, a.sheet_key) : null;
    if (!f || !fill || NEVER_FILL.test(`${f.label} ${f.name ?? ""}`)) {
      log(`couldn't fill ${f?.label ?? a.target_id} from ${a.sheet_key}`);
      return null;
    }
    log(`fill "${f.label.slice(0, 40)}" from ${a.sheet_key}`);
    if (fill.action === "upload") {
      const file = await deps.file(fill.file, fileWant(state, { text: `${f.label} ${s.body.slice(0, 3000)}` }));
      await frameOf(page).setInputFiles(`[data-am-id="${f.id}"]`, file);
      uploaded(state, fill.file);
    } else await frameOf(page).evaluate((x) => (window as unknown as { __am: { apply(f: unknown): boolean } }).__am.apply(x), fill);
    return null;
  }
  // click
  const b = s.buttons.find((x) => x.id === a.target_id);
  if (!b) {
    log(`no such button ${a.target_id}`);
    return null;
  }
  const label = clean(b.label);
  if (!DANGEROUS.test(label)) clicked(state, s, label);
  if (DANGEROUS.test(label)) {
    log(`refused "${label}"`);
    return { kind: "needs_you", reason: /pay|checkout/i.test(label) ? "payment" : "stuck", note: /pay|checkout/i.test(label) ? "payment step: pay the application fee yourself; the agents confirm the submission after" : `the next step is "${label}", which the agents never press for you` };
  }
  if ((FINAL.test(label) || /^submit\b/i.test(label)) && !deps.goal && !insideApplication(state)) {
    log(`passed over "${label}": not inside the application yet`);
    return null;
  }
  if (FINAL.test(label) || /^submit\b/i.test(label)) {
    state.reachedSubmit = true;
    const term = await termCheck(page, deps, state, `${s.title} ${s.body}`);
    if (term.restarted) return null;
    const d = await deps.canSubmit();
    if (!d.allowed) return { kind: "needs_you", reason: "stuck", note: `ready to submit: ${d.reason}` };
    const held = await reviewBeforeSubmit(page, deps, state, term.problem ? [term.problem] : []);
    if (held) return held;
    state.submitClicked = true;
  }
  // "Start a new application" pressed again makes a second application (seen on ut dallas): once per portal
  if (NEW_APP.test(label) && !markNewApp(state, label)) {
    if (!state.newAppAllowedUsed && (await deps.allowNewApp?.())) state.newAppAllowedUsed = true;
    else {
      state.newAppBlocked = label;
      log(`didn't press "${label}": an application was started already`);
      return null;
    }
  }
  log(`click "${label}"`);
  // a choice made on the page (ut dallas: the existing application's tile) can unlock the button it asks for again
  state.navClicks = (state.navClicks ?? 0) + 1;
  await deps.progress(a.note ? a.note.slice(0, 80) : `pressing "${label}"`);
  await click(page, b.id);
  return null;
}

// the navigator first (cheap, reads the page); if it gives up, look at the screen before handing over
export async function stuckStep(page: Page, deps: EngineDeps, s: Snapshot, state: EngineState, why: string, fallback: Outcome): Promise<Outcome | null> {
  const look = (x: Snapshot) => `${x.fingerprint}|${x.url}|${x.fields.length}|${x.buttons.map((b) => b.label).join("/")}`;
  const before = look(s);
  // a bot wall reached by a step (le.ac.uk's course search): that's the portal blocking the cloud browser, not a
  // page to work out, so it goes to the applicant's chrome instead of round in circles
  const walled = async (): Promise<Outcome | null> => (isBlockPage(await snap(page)) ? { kind: "needs_you", reason: "blocked", note: "this portal blocks the browser the agents are using" } : null);
  const o = await navStep(page, deps, s, state, why, fallback);
  if (!o) return await walled();
  if (o.kind === "needs_you" && o.reason === "stuck") {
    const w = await walled();
    if (w) return w;
  }
  // a real stop (payment, a button the agents never press, submit not allowed, waiting for mail) stands
  if (o.kind !== "needs_you" || (o.reason !== "stuck" && o.reason !== "login")) return o;
  const v = await visionLoop(page, deps, state, why, []);
  if (v.outcome) return (await walled()) ?? v.outcome;
  if (!v.acted) return o;
  // the screen changed (a new button appeared, a list closed, a page loaded): carry on from there
  return look(await snap(page)) !== before ? null : o;
}

// look for an emailed code or link, with the page still open, for as long as the run can spare
export async function mailedCode(deps: EngineDeps, since: number, end: number) {
  const until = Math.min(Date.now() + (deps.mailWaitMs ?? 0), end - 30_000);
  for (;;) {
    const v = await deps.verification(since);
    if ((v && (v.code || v.link)) || Date.now() + 10_000 > until || deps.shouldStop?.()) return v;
    await sleep(10_000);
  }
}

const SEND_CODE = /^(send|get|request|email me)( me)?( a| an| the| my)?( new)?( e-?mail)?( verification| security| one[- ]time| access| confirmation)? code$/i;
export const CHECK_CODE = /^(verify|confirm|check|submit)( (my|the|this))?( e-?mail)?( verification)?( code)?$/i;
// a sign-up that checks the email address before anything else: type the address, press "Send verification code", read the
// code from the inbox, type it and press "Verify code". "continue" = acted, an outcome = stop, null = not that kind of page
export async function emailCodeStep(page: Page, deps: EngineDeps, s: Snapshot, state: EngineState, end: number): Promise<Outcome | "continue" | null> {
  const box = s.fields.find((f) => isCodeBox(f));
  const send = s.buttons.find((b) => SEND_CODE.test(clean(b.label)));
  const email = s.allFields.find((f) => f.type === "email" || (f.type === "text" && /e-?mail/i.test(f.label) && !/confirm|re-?enter/i.test(f.label)));
  const verify = s.buttons.find((b) => CHECK_CODE.test(clean(b.label)));
  const asked = state.codeAskedAt ?? 0;
  if (box && verify && asked) {
    await deps.progress("looking for the code the school emailed you");
    const v = await mailedCode(deps, asked - 30_000, end);
    if (!v?.code) {
      if (Date.now() - asked > 20 * 60_000 || (state.codeTries ?? 0) >= 4) return { kind: "needs_you", reason: "verification", note: "the code the school emailed hasn't reached the agents. Connect Gmail, or paste the email under Messages → Paste an email, and they carry on" };
      return { kind: "wait", seconds: 60, note: "waiting for the code the school emailed" };
    }
    await fillText(page, box.id, v.code);
    state.navHistory = [...(state.navHistory ?? []), "typed the code the school emailed"].slice(-12);
    await click(page, verify.id);
    return "continue";
  }
  // asked for already, and no box for it: the address is checked, or the page is on to something else
  if (!send || !email || (asked && Date.now() - asked < 3 * 60_000)) return null;
  if ((state.codeTries ?? 0) >= 4) return null;
  const login = await deps.existingLogin();
  await fillText(page, email.id, login?.login_email.includes("@") ? login.login_email : deps.accountEmail);
  state.codeTries = (state.codeTries ?? 0) + 1;
  state.codeAskedAt = Date.now();
  await deps.progress("asking the school's site to email you a code");
  state.navHistory = [...(state.navHistory ?? []), `pressed "${clean(send.label)}"`].slice(-12);
  await click(page, send.id);
  return "continue";
}

// one step of a password reset. "continue" = acted, loop again; an outcome = stop; null = not a reset page
export async function resetStep(page: Page, deps: EngineDeps, s: Snapshot, state: EngineState): Promise<Outcome | "continue" | null> {
  const r = state.reset!;
  const login = await deps.existingLogin();
  const pw = s.allFields.filter((f) => f.type === "password");
  if (r.stage === "requested") {
    const box = s.allFields.find((f) => f.type !== "password" && f.type !== "checkbox" && f.type !== "hidden" && /(e-?mail|user|login|account|id)/i.test(`${f.label} ${f.name ?? ""} ${f.autocomplete ?? ""}`)) ?? s.allFields.find((f) => f.type === "email" || f.type === "text");
    if (!box || pw.length || !login) {
      // the forgot link didn't lead to a reset form: give up on resetting
      state.reset = undefined;
      return null;
    }
    const isId = /user\s*(id|name)|login\s*(id|name)|identifiant/i.test(`${box.label} ${box.name ?? ""}`) && !/e-?mail/i.test(box.label);
    await fillText(page, box.id, isId && login.login_email.includes("@") ? login.login_email.split("@")[0] : login.login_email);
    const go = s.buttons.find((b) => RESET_BTN.test(clean(b.label)) && !FORGOT.test(clean(b.label)));
    if (go) await click(page, go.id);
    else await frameOf(page).press(`[data-am-id="${box.id}"]`, "Enter").catch(() => {});
    state.reset = { ...r, stage: "sent", at: Date.now() - 30_000 };
    await deps.progress("asked the portal for a password reset email");
    return "continue";
  }
  if (r.stage === "sent") {
    if (NO_ACCOUNT.test(s.body.slice(0, 3000))) {
      state.reset = undefined;
      return { kind: "needs_you", reason: "account", note: "the portal says there's no account for your email yet. Create it on the portal (or let the agents try again from Ivyward), then save the login under Portal logins" };
    }
    const link = await deps.resetLink!(r.at).catch(() => null);
    if (!link) {
      if (Date.now() - r.at > 20 * 60_000) {
        state.reset = undefined;
        return { kind: "needs_you", reason: "login", note: "the portal's password reset email hasn't arrived after 20 minutes. Reset it on the portal and save the new password under Portal logins" };
      }
      return { kind: "wait", note: "waiting for the portal's password reset email", seconds: 60 };
    }
    state.reset = { ...r, stage: "link" };
    await deps.progress("opening the password reset link from your email");
    await page.goto(link, { timeout: 45_000 });
    return "continue";
  }
  // on the page the reset link opened: set a new password, save it to the vault first, then submit
  if (!pw.length) return null;
  const fresh = await deps.rotatePassword!();
  for (const p of pw) await fillText(page, p.id, fresh.password);
  const email = s.allFields.find((f) => f.type === "email" || (f.type === "text" && /e-?mail/i.test(f.label)));
  if (email) await fillText(page, email.id, fresh.login_email).catch(() => {});
  const go = find(s, CREATE_SUBMIT) ?? s.buttons.find((b) => RESET_BTN.test(clean(b.label)));
  if (go) await click(page, go.id);
  else await page.pressEnter();
  state.reset = undefined;
  state.signedIn = false;
  await deps.progress("set a new portal password and saved it under Portal logins");
  return "continue";
}
