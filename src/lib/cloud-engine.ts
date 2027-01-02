// the cloud runner's brain: looks at a portal page and decides the next move, then does it.
import { fitsPolicy, passwordPolicy } from "@/lib/password-policy";
import { accountUrls, pageKey } from "@/lib/portal-platforms";
// no db and no network of its own: everything outside the page comes in through deps, so the same
// engine runs on vercel against browserbase and in tests against a local chromium.
import type { EnginePage as Page } from "@/lib/engine-page";
import type { Fill, PageField } from "@/lib/runner-map";
import { cleanLabel } from "@/lib/labels";
import { nextLimit, TOO_LARGE } from "@/lib/upload-limits";
import { NEVER_FILL } from "@/lib/never-fill";
import { type EngineDeps, type EngineState, type Outcome, type Snapshot } from "@/lib/engine-types";
import { failedTries, movedBy, TRIES, ADD_ANOTHER, APPLY_STRONG, bestApply, CHANGE_PW, classify, clean, CLOSED, confirmationNumber, couldBeSubmitted, CREATE, CREATE_LOOSE, CREATE_SUBMIT, DEAD_END, DOWN, EMAIL_EXISTS, FINAL, FORGOT, goesSomewhere, goingRound, here, IDP_HOST, insideApplication, insideForm, isBlank, isBlockPage, isCodeBox, isSignIn, LEAD_PAGE, LOCKED, lockMinutes, LOGIN_LINK, LOGIN_REFUSED, missingNote, namedButton, NEXT, nextSection, offSite, onApplicationSite, PDF_ONLY, realFields, REGISTER_PAGE, risky, saysAlreadySubmitted, SEC_A, SEC_Q, SECURITY_QA, SIGNIN, START, stepOf, USERNAME_TAKEN, VERIFY_BTN, withNumber, WRONG_PROGRAM } from "@/lib/engine-words";
import { click, fillText, frameOf, lookUp, recentDialogs, Redrawn, sleep, snap } from "@/lib/engine-acts";
import { hasAnswer, acceptTerms, applyFills, applyList, ask, checkBeforeNext, dateRedo, securityQuestions, uploadByType, valueOf } from "@/lib/engine-fill";
import { unfold } from "@/lib/engine-controls";
import { fillHard, find, orOutage, reviewBeforeSubmit, termCheck } from "@/lib/engine-look";
import { askForEnglish, CHECK_CODE, clicked, emailCodeStep, mailedCode, markNewApp, NEW_APP, resetStep, stuckStep } from "@/lib/engine-nav";

// the milestones on each page arrived at. pure, so it's tested
export function noteProgress(state: EngineState, s: Pick<Snapshot, "url" | "title" | "body" | "allFields">, kind: string) {
  const now = Date.now();
  if ((kind === "login" || kind === "signup") && !state.portal?.ok) state.portal = { ...(state.portal ?? {}), url: s.url, ok: true, at: now };
  if (kind === "payment" && !state.paymentAt) state.paymentAt = now;
  const real = s.allFields.filter((f) => f.type !== "search" && f.type !== "hidden" && f.type !== "password" && !/\bsearch\b/i.test(f.label)).length;
  // a page of the application itself: several real boxes, and not the sign-up page before the account exists
  if (kind === "form" && real >= 3 && (state.signedIn || state.accountAt || !REGISTER_PAGE.test(`${s.url} ${s.title}`))) {
    const k = pageKey(s.url, s.title);
    if (k && !(state.formPages ?? []).includes(k)) state.formPages = [...(state.formPages ?? []), k].slice(-60);
    if (!state.portal?.ok) state.portal = { ...(state.portal ?? {}), url: s.url, ok: true, at: now };
  }
  const step = stepOf(s.body);
  if (step) state.stepOf = step;
}

function notAQuestion(state: EngineState, f: PageField): boolean {
  if (SECURITY_QA.test(f.label)) return true;
  if (f.type === "file") {
    state.missingDocs = [...new Set([...(state.missingDocs ?? []), cleanLabel(f.label, f.options).slice(0, 80) || "a required document"])];
    return true;
  }
  const l = cleanLabel(f.label, f.options).slice(0, 50);
  return !!l && (state.missingDocs ?? []).some((m) => m.includes(l));
}

function questionNote(state: EngineState): string {
  const qs = state.questions ?? [];
  if (!qs.length) return missingNote(state.missing ?? []);
  return `the portal asks ${qs.length === 1 ? "something" : `${qs.length} things`} your profile doesn't answer yet: ${qs.slice(0, 3).map((q) => q.label.slice(0, 60)).join("; ")}. Ivyward AI will ask you, and the agents carry on once you answer`;
}
function arrived(state: EngineState, s: Snapshot) {
  const lc = state.lastClick;
  if (!lc) return;
  const now = pageKey(s.url, s.title);
  if (now && now !== lc.page) state.route = [...(state.route ?? []).filter((x) => x.page !== lc.page), lc].slice(-80);
  state.lastClick = undefined;
}
const findBy = (s: Snapshot, ok: (label: string) => boolean) => s.buttons.find((b) => ok(clean(b.label)) && goesSomewhere(s, b));
const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.toLowerCase();
  } catch {
    return "";
  }
};
const entryKind = (label: string): "edu" | "work" | null => (/(education|qualification|school|institution|degree|academic)/i.test(label) ? "edu" : /(employment|work|job|experience|position|employer)/i.test(label) ? "work" : null);

// the box that holds the username on a sign-up form
function usernameBox(s: Snapshot) {
  return s.allFields.find((f) => f.type !== "password" && f.type !== "email" && !/e-?mail/i.test(f.label) && /\b(user ?name|e-?id|user ?id|login ?(id|name))\b/i.test(`${f.label} ${f.name ?? ""}`));
}

// "Create account" is often a tab or a link back to the same page (href="#", a javascript toggle): those count
// here, unlike in the general finder, which skips links that go nowhere
const findCreate = (s: Snapshot) => s.buttons.find((b) => CREATE.test(clean(b.label)));
const findForgot = (s: Snapshot) => s.buttons.find((b) => clean(b.label).length <= 60 && FORGOT.test(clean(b.label)));
const NEW_APP_QUESTION = "The application already started on this portal looks like it's for a different program or term. Should the agents start a new application for the program and term you're applying to?";
function askAboutNewApp(r: { outcome: Outcome; state: EngineState; filled: number }) {
  const st = r.state;
  if (r.outcome.kind !== "needs_you" || r.outcome.reason === "question" || !st.newAppBlocked || st.newAppAllowedUsed) return r;
  if (!WRONG_PROGRAM.test(`${r.outcome.note} ${(st.navHistory ?? []).slice(-4).join(" ")}`)) return r;
  ask(st, { id: "new-application", label: NEW_APP_QUESTION, type: "radio", options: ["Yes", "No"] } as PageField, "start_new_application");
  return { ...r, outcome: { kind: "needs_you" as const, reason: "question" as const, note: "the application already on this portal seems to be for another program: answer whether the agents should start a new one" } };
}

// the note a run ends on when the page moved to a site the student wasn't asked about
export const OFF_ASKED = "the form moved to ";

export async function runEngine(page: Page, deps: EngineDeps, state: EngineState, budgetMs: number): Promise<{ outcome: Outcome; state: EngineState; filled: number }> {
  const end = Date.now() + budgetMs;
  // a Submit pressed before this run, with no confirmation since (a confirmation ends the application's runs)
  state.submitEarlier = !!state.submitClicked;
  state.seen = [];
  state.tries = {};
  state.still = 0;
  // a page that redraws a box mid-fill starts the pass again from a fresh look, a few times at most
  for (let i = 0; i < 8; i++) {
    try {
      const r = await runPass(page, deps, state, Math.max(0, end - Date.now()));
      // waiting (for a code, a reset email, a site that's down) comes back to the same page on purpose. counted as "the page
      // won't move on", three one-minute looks for an email ended the run as "the portal didn't accept this page", the
      // commonest stop of all (33 in the six weeks to 22 dec 2026)
      if (r.outcome.kind === "wait") {
        state.waits = (state.waits ?? 0) + 1;
        state.samePageCount = 0;
        state.lastFingerprint = undefined;
      }
      return askAboutNewApp(r);
    } catch (e) {
      if (!(e instanceof Redrawn) || Date.now() >= end) throw e;
      state.navHistory = [...(state.navHistory ?? []), "the page redrew while filling; looking again"].slice(-12);
      await sleep(1500);
    }
  }
  return { outcome: { kind: "continue", note: "continuing" }, state, filled: 0 };
}

async function runPass(page: Page, deps: EngineDeps, state: EngineState, budgetMs: number): Promise<{ outcome: Outcome; state: EngineState; filled: number }> {
  const end = Date.now() + budgetMs;
  let filled = 0;
  while (Date.now() < end) {
    if (deps.shouldStop?.()) return { outcome: { kind: "continue", note: "paused" }, state, filled };
    state.steps += 1;
    state.totalSteps = (state.totalSteps ?? 0) + 1;
    // one run ends at 150 steps and the next carries on straight away; only a portal that never ends stops for good
    if (state.steps > 150) return { outcome: { kind: "continue", note: "continuing on the next pages" }, state, filled };
    if (state.totalSteps > 500) return { outcome: { kind: "needs_you", reason: "stuck", note: "the agents have been through this portal hundreds of pages without finishing; please check where it stands" }, state, filled };
    await page.waitForLoadState("domcontentloaded").catch(() => {});
    await sleep(800);
    let s = await snap(page);
    // a form from an email is filled on the site the student said yes to, and nowhere it leads
    if (deps.allowedSite && !deps.allowedSite(s.url)) return { outcome: { kind: "needs_you", reason: "stuck", note: `${OFF_ASKED}${hostOf(s.url) || "another page"}` }, state, filled };
    arrived(state, s);
    noteProgress(state, s, classify(s));
    if (isBlockPage(s)) {
      // give an interstitial a moment to clear on its own
      await sleep(8000);
      s = await snap(page);
      if (isBlockPage(s)) return { outcome: { kind: "needs_you", reason: "blocked", note: "this portal blocks the browser the agents are using" }, state, filled };
    }
    // an application site that draws itself in the browser (liaison's gradcas, nov 2026) can still be blank a few
    // seconds after it loads: the run read an empty page, found no next step and gave up. wait for something to
    // read, about 15 seconds, before deciding where it is (never reloaded: the page may be a form's answer)
    if (isBlank(s)) {
      for (let w = 0; w < 5 && isBlank(s); w++) {
        await sleep(3000);
        s = await snap(page);
      }
      if (!isBlank(s)) state.navHistory = [...(state.navHistory ?? []), "waited for the page to draw itself"].slice(-12);
    }

    // written in another language, with an English version: that one, before anything is typed
    if (await askForEnglish(page, s, state, deps)) continue;

    // peoplesoft's "Look Up Country" search over the form (manchester, hec): search for the profile's value and pick it
    const lookTitle = [s.title, (s.fingerprint ?? "").split("|")[0]].find((t) => /^\s*look ?up\s+\S/i.test(t ?? "")) ?? "";
    if (lookTitle && (state.lookups ?? 0) < 6 && deps.fillFromKey) {
      state.lookups = (state.lookups ?? 0) + 1;
      if (await lookUp(page, deps, lookTitle)) {
        state.samePageCount = 0;
        continue;
      }
    }

    const said = `${(s.errors ?? []).join(" ")} ${s.body}`;
    const kind0 = classify(s);
    // too many attempts / temporarily locked: wait it out (what the page says, or 30 minutes), three times at most
    if ((kind0 === "login" || kind0 === "signup") && LOCKED.test(said)) {
      state.lockWaits = (state.lockWaits ?? 0) + 1;
      if (state.lockWaits > 3) return { outcome: { kind: "needs_you", reason: "login", note: "the portal keeps the account locked after several waits. Reset the password on the portal, or wait a day and choose Try again" }, state, filled };
      const min = lockMinutes(said);
      return { outcome: { kind: "wait", seconds: min * 60, note: `the portal locked sign-ins for a while: trying again in ${min} minutes` }, state, filled };
    }
    // the whole portal is down (maintenance, 503): come back in half an hour, four times at most
    if (said.length < 3000 && DOWN.test(said) && !insideForm(s)) {
      state.downWaits = (state.downWaits ?? 0) + 1;
      if (state.downWaits > 4) return { outcome: { kind: "needs_you", reason: "stuck", note: "the portal has been down for maintenance for hours; the agents will try again when you choose Try again" }, state, filled };
      return { outcome: { kind: "wait", seconds: 30 * 60, note: "the portal is down for maintenance: trying again in 30 minutes" }, state, filled };
    }
    // the intake is closed or not open yet, and there's no way into a form from here
    if (CLOSED.test(said) && !insideForm(s) && !find(s, START) && !find(s, NEXT)) {
      const line = (said.match(new RegExp(`[^.!?]{0,120}${CLOSED.source}[^.!?]{0,120}`, "i"))?.[0] ?? "").trim();
      return { outcome: { kind: "needs_you", reason: "closed", note: `the portal says applications aren't open${line ? `: "${line.slice(0, 200)}"` : ""}. Check the intake, or choose another program` }, state, filled };
    }
    if (saysAlreadySubmitted(said)) {
      return { outcome: { kind: "needs_you", reason: "stuck", note: "the portal says this application was already submitted. Check the portal, then mark it submitted in Ivyward" }, state, filled };
    }
    if (PDF_ONLY.test(said)) state.pdfOnly = true;
    // a file refused for its size: the next upload is made to fit under what the page says (or 2 MB, then half)
    if (TOO_LARGE.test(said)) state.maxBytes = nextLimit(state.maxBytes, said);
    // a button that unlocks only once the terms box is scrolled to the end: scroll every scrolling box down once
    if (state.samePageCount === 1) {
      await frameOf(page)
        .evaluate(() => {
          for (const el of Array.from(document.querySelectorAll<HTMLElement>("*"))) if (el.scrollHeight > el.clientHeight + 20 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) el.scrollTop = el.scrollHeight;
          window.scrollTo(0, document.body.scrollHeight);
          return true;
        }, undefined)
        .catch(() => false);
    }

    // loop guard: the same page three times in a row means the portal won't take what we gave it
    if (s.fingerprint !== state.lastFingerprint) recentDialogs.delete(page);
    const alertText = (recentDialogs.get(page) ?? []).join(" | ");
    if (alertText && !(state.navHistory ?? []).at(-1)?.startsWith("the page said:")) state.navHistory = [...(state.navHistory ?? []), `the page said: ${alertText.slice(0, 200)}`].slice(-12);
    state.samePageCount = s.fingerprint === state.lastFingerprint ? (state.samePageCount ?? 0) + 1 : 0;
    state.lastFingerprint = s.fingerprint;
    const thisPage = `${pageKey(s.url, s.title)}|${(s.fingerprint ?? "").slice(0, 80)}`;
    if (!state.seen?.includes(thisPage)) state.seen = [...(state.seen ?? []), thisPage].slice(-200);
    const moved = movedBy(state);
    const look = `${moved}|${s.fields.length}|${(s.errors ?? []).join(";").slice(0, 200)}|${s.buttons.map((b) => clean(b.label)).join("/").slice(0, 800)}`;
    state.still = state.samePageCount && look === state.lastLook ? (state.still ?? 0) + 1 : 0;
    state.lastLook = look;
    // going round a few pages with the same boxes empty each time, or back on one for the third time with nothing moved: ask
    // about those boxes (or hand over) instead
    if (s.fingerprint && state.samePageCount === 0) {
      const at = `${s.fingerprint.slice(0, 80)}#${s.fields.length}`;
      state.tries = failedTries(state.tries ?? {}, at, moved);
      const spent = state.tries[at].n >= TRIES;
      state.ring = [...(state.ring ?? []), at].slice(-12);
      const keep = new Set(state.ring);
      state.ringFields = Object.fromEntries(Object.entries({ ...(state.ringFields ?? {}), [at]: s.fields.slice(0, 8).map((f) => ({ label: f.label, type: f.type, options: f.options?.slice(0, 40), required: f.required })) }).filter(([k]) => keep.has(k)));
      const round = goingRound(state.ring) ?? (spent ? [at] : null);
      const mark = round?.join("|");
      if (round && mark && !(state.roundsAsked ?? []).includes(mark)) {
        state.roundsAsked = [...(state.roundsAsked ?? []), mark].slice(-6);
        state.ring = [];
        const left = round.flatMap((k) => state.ringFields?.[k] ?? []).filter((f) => !/\boptional\b|facultati/i.test(f.label));
        const unknown = left.filter((f) => !hasAnswer(deps, state, f) && !notAQuestion(state, f as PageField));
        if (unknown.length) {
          for (const f of unknown) ask(state, f as PageField);
          state.navHistory = [...(state.navHistory ?? []), `went round ${round.length} pages: asking about ${unknown.length} box${unknown.length === 1 ? "" : "es"}`].slice(-12);
          return { outcome: { kind: "needs_you", reason: "question", note: questionNote(state).slice(0, 290) }, state, filled };
        }
        const names = left.map((f) => cleanLabel(f.label, f.options).slice(0, 50)).filter(Boolean);
        if (round.length === 1) return { outcome: { kind: "needs_you", reason: "stuck", note: `three tries, and ${s.title ? `"${clean(s.title).slice(0, 60)}"` : "the same page"} came back each time${names.length ? `; still empty there: ${[...new Set(names)].slice(0, 4).join("; ")}` : ""}. Open the portal and do that page yourself, then choose Try again` }, state, filled };
        return { outcome: { kind: "needs_you", reason: "stuck", note: `the portal keeps going round ${round.length} sections without finishing${names.length ? `; still empty there: ${[...new Set(names)].slice(0, 4).join("; ")}` : ""}. Open the portal, complete those, then choose Try again` }, state, filled };
      }
      // asked about those boxes before, and it's going round all the same
      if (spent) return { outcome: { kind: "needs_you", reason: "stuck", note: "three tries, and the same page came back each time. Open the portal and do that page yourself, then choose Try again" }, state, filled };
    }
    // a sign-up form that won't move even though everything is filled: the portal blocks automated sign-ups.
    // the applicant creates the account once (with our generated password); we sign in from then on.
    if (REGISTER_PAGE.test(s.url) && /^(forbidden|access denied|403|request blocked)/i.test(s.title.trim() || s.body.trim().slice(0, 40))) {
      return { outcome: { kind: "needs_you", reason: "account", note: "this portal won't let an automated browser create the account" }, state, filled };
    }
    // not when the form says what's wrong (a validation message, an empty required box): that's ours to fix
    // (pop-up messages and error boxes count: peoplesoft says "All the fields marked with * are mandatory" in an alert)
    const formComplains = /(invalid|do(es)? not exist|already (exists|registered|in use)|not (be )?found|error|please (enter|select|provide|choose|complete)|is required|are mandatory|is mandatory|required field|must (be|contain|match|include)|do(es)? not match|too (short|long))/i.test(`${s.body} ${alertText} ${(s.errors ?? []).join(" ")}`);
    const blankRequired = s.fields.some((f) => f.required && f.type !== "checkbox"); // s.fields holds the boxes still empty
    // a password change isn't a sign-up (hec montréal's "Change Password" page)
    const changingPassword = s.allFields.some((f) => f.type === "password" && /\b(current|old|existing|temporary)\b/i.test(`${f.label} ${f.name ?? ""}`)) || CHANGE_PW.test(s.body.slice(0, 1500));
    // only after the sign-up was really sent three times with nothing said (the sign-up step counts its sends): a
    // page that merely looked the same twice (manchester's address page, hec's password change) isn't a block, and
    // calling it one moved those portals to chrome for nothing
    if ((state.signupTries ?? 0) >= 3 && state.samePageCount >= 2 && REGISTER_PAGE.test(`${s.url} ${s.title}`) && !(state.missing ?? []).length && !formComplains && !blankRequired && !changingPassword) {
      return { outcome: { kind: "needs_you", reason: "account", note: "this portal won't let an automated browser create the account" }, state, filled };
    }
    // "this email is already registered / assigned to a user": the applicant has an account here already. never a
    // second one: sign in instead (the saved login, the one the portal emailed, or a reset from their inbox).
    // hec montréal kept creating accounts and looping on "already assigned to user ID 25000282"
    if (!state.accountExists && ["signup", "form", "login"].includes(classify(s)) && EMAIL_EXISTS.test(`${(s.errors ?? []).join(" ")} ${alertText} ${s.body}`)) {
      state.accountExists = true;
      state.triedCreate = true;
      state.wentBackToCreate = true;
      state.createNext = false;
      state.navHistory = [...(state.navHistory ?? []), "the portal says this email has an account already: signing in instead"].slice(-12);
      await deps.progress("you have an account here already: signing in instead");
      const way = find(s, LOGIN_LINK) ?? findBy(s, isSignIn);
      if (way) {
        await click(page, way.id);
        continue;
      }
      if (deps.portalUrl) {
        await page.goto(deps.portalUrl, { timeout: 45_000 }).catch(() => {});
        continue;
      }
    }
    // a message box over the form ("Message: The system does not understand the date… [OK]", peoplesoft's
    // modal): close it so the form underneath works again, once per page
    const okBox = find(s, /^(ok|okay)$/i);
    if (okBox && /\b(message|error|warning|alert)\b/i.test(s.body.slice(0, 300)) && !(state.pressedAsked ?? []).includes(`${(s.fingerprint ?? "").slice(0, 60)}|ok`)) {
      state.pressedAsked = [...(state.pressedAsked ?? []), `${(s.fingerprint ?? "").slice(0, 60)}|ok`].slice(-30);
      await click(page, okBox.id);
      continue;
    }
    // the page names the button it's waiting for ('Remember to "Save Education" below'): press it, once per page
    if (state.samePageCount >= 2) {
      const named = namedButton(s, state);
      if (named) {
        state.navHistory = [...(state.navHistory ?? []), `pressed "${clean(named.label)}", which the page asked for`].slice(-12);
        await deps.progress(`pressing "${clean(named.label)}", which the portal asks for`);
        await click(page, named.id);
        // a new move on this page: give the usual steps (fill, next) a fresh try after it
        state.samePageCount = 0;
        state.lastFingerprint = undefined;
        continue;
      }
    }
    if (state.samePageCount >= 3 && s.fields.some((f) => f.required)) {
      // the same page won't move: take a harder look at what's still blank before asking anyone
      const h = await fillHard(page, deps, state);
      filled += h.filled;
      if (h.outcome) return { outcome: h.outcome, state, filled };
      s = await snap(page);
    }
    if (state.samePageCount >= 3) {
      const req = s.fields.filter((f) => f.required && f.type !== "checkbox").map((f) => cleanLabel(f.label, f.options).slice(0, 80));
      // required boxes still empty after three tries: the profile doesn't answer them, so ask the applicant
      let stillEmpty = s.fields.filter((x) => x.required && x.type !== "checkbox" && !NEVER_FILL.test(`${x.label} ${x.name ?? ""}`));
      // the hard look may have opened a new section: fill what the profile answers there before asking anything
      if (stillEmpty.length) {
        const fills = await deps.map(stillEmpty).catch(orOutage([] as Fill[]));
        const n = await applyList(page, deps, stillEmpty, fills, state);
        if (n) {
          filled += n;
          state.samePageCount = 0;
          await sleep(500);
          s = await snap(page);
          stillEmpty = s.fields.filter((x) => x.required && x.type !== "checkbox" && !NEVER_FILL.test(`${x.label} ${x.name ?? ""}`));
          if (!stillEmpty.length) continue;
        }
      }
      // password boxes a reload wiped (peoplesoft): the login's password goes back in, never a question
      const pwBoxes = s.allFields.filter((f) => f.type === "password");
      const pwKey = `${(s.fingerprint ?? "").slice(0, 60)}|pw`;
      if (s.fields.some((f) => f.type === "password") && pwBoxes.length && !(state.pressedAsked ?? []).includes(pwKey)) {
        const login = await deps.existingLogin();
        if (login) {
          state.pressedAsked = [...(state.pressedAsked ?? []), pwKey].slice(-30);
          for (const p of pwBoxes) await fillText(page, p.id, login.password);
          filled += pwBoxes.length;
          state.samePageCount = 0;
          continue;
        }
      }
      // security questions on an account page are never the applicant's to answer: the login's made-up answers go in
      if (stillEmpty.some((f) => SEC_A.test(f.label) || SEC_Q.test(f.label))) {
        const login = await deps.existingLogin();
        const sec = login ? await securityQuestions(page, stillEmpty, login) : [];
        if (sec.length) {
          filled += sec.length;
          state.samePageCount = 0;
          continue;
        }
      }
      // a field the profile has a value for isn't a question for the applicant: the portal just didn't take it
      const notTaken = stillEmpty.filter((f) => hasAnswer(deps, state, f));
      stillEmpty = stillEmpty.filter((f) => !notTaken.includes(f));
      if (notTaken.length && !stillEmpty.length && state.samePageCount < 6 && (state.still ?? 0) <= TRIES) {
        const o = await stuckStep(page, deps, s, state, `these fields have the applicant's details but the page didn't keep them (they may be locked until an earlier section is finished, or need a different control): ${notTaken.map((f) => cleanLabel(f.label, f.options).slice(0, 40)).join("; ")}`, { kind: "needs_you", reason: "stuck", note: `the portal won't take ${notTaken.map((f) => cleanLabel(f.label, f.options).slice(0, 30)).slice(0, 3).join(", ")} yet; it may need an earlier section finished first` });
        if (o) return { outcome: o, state, filled };
        continue;
      }
      for (const f of stillEmpty) if (!notAQuestion(state, f)) ask(state, f);
      if (state.missingDocs?.length) return { outcome: { kind: "needs_you", reason: "documents", note: `the portal needs what your packet doesn't have yet: ${state.missingDocs.slice(0, 6).join("; ")}. Add documents under Documents in Ivyward (or shorten the essay), then choose Try again` }, state, filled };
      const fix = (state.missing ?? []).length || stillEmpty.length ? questionNote(state) : "";
      // nothing on the page says why: the server's reply often does
      const net = (s.errors ?? []).length ? [] : ((await deps.netErrors?.().catch(() => [])) ?? []);
      const err = [...(s.errors ?? []), ...net.map((x) => `(server) ${x}`)].join("; ").slice(0, 200);
      const stop: Outcome = { kind: "needs_you", reason: fix ? "question" : "stuck", note: fix || (err ? `the portal says: ${err}` : req.length ? `the portal wants: ${req.slice(0, 3).join("; ")}` : "the portal didn't accept this page") };
      // three tries the usual way and one closer look: past that, the same page looking the same isn't tried again
      if (fix || state.samePageCount >= 6 || (state.still ?? 0) > TRIES) return { outcome: stop, state, filled };
      // the usual moves aren't working on this page: let the navigator look at it
      const o = await stuckStep(page, deps, s, state, `the same page came back ${state.samePageCount} times after the usual steps${err ? `; the portal shows: ${err}` : ""}`, stop);
      if (o) return { outcome: o, state, filled };
      continue;
    }

    // a third party's own sign-in or account recovery (microsoft, google, apple…): never the applicant's way into a
    // school portal here. hec montréal's "LOG IN" for hec email holders led to microsoft's account recovery, where
    // the agents were about to type the email. turn back to the school's portal; stop if it keeps happening
    if (IDP_HOST.test(hostOf(s.url)) && !(deps.portalUrl && hostOf(deps.portalUrl) === hostOf(s.url))) {
      state.idpBacks = (state.idpBacks ?? 0) + 1;
      state.navHistory = [...(state.navHistory ?? []), `left ${hostOf(s.url)} (another company's sign-in): back to the school's portal`].slice(-20);
      if (state.idpBacks > 2 || !deps.portalUrl) return { outcome: { kind: "needs_you", reason: "stuck", note: "the portal kept sending the agents to another company's sign-in page (Microsoft, Google or similar). Open the portal and sign in with the school's own account option" }, state, filled };
      await page.goto(deps.portalUrl, { timeout: 45_000 }).catch(() => null);
      continue;
    }

    // a page that ends the session ("An error has occurred that has stopped this transaction", "your session has
    // expired"): nothing on it can be filled or pressed. start again from the portal's front door, twice a run at most
    if (deps.portalUrl && DEAD_END.test(s.body.slice(0, 2000)) && s.fields.length === 0 && (state.restarts ?? 0) < 2) {
      state.restarts = (state.restarts ?? 0) + 1;
      state.navHistory = [...(state.navHistory ?? []), `the portal ended the session ("${(s.body.match(DEAD_END)?.[0] ?? "").slice(0, 60)}"): started again from the portal`].slice(-20);
      await page.goto(deps.portalUrl, { timeout: 45_000 }).catch(() => null);
      state.samePageCount = 0;
      continue;
    }

    // a student-finance, visa or test-score site the portal linked to: never part of the application. go back
    if (!deps.goal && deps.portalUrl && offSite(s.url, deps.portalUrl) && (state.offSite ?? 0) < 3) {
      state.offSite = (state.offSite ?? 0) + 1;
      state.navHistory = [...(state.navHistory ?? []), `left ${new URL(s.url).hostname} (not part of the application) for the portal`].slice(-20);
      await page.goto(state.portal?.ok && state.portal.url ? state.portal.url : deps.portalUrl, { timeout: 45_000 }).catch(() => null);
      state.samePageCount = 0;
      continue;
    }
    // a site that isn't this application's (review A1): not the portal's own, a known application platform or a
    // sign-in provider. A page there can ask for anything, so nothing is filled: back to the portal, and stop if it keeps
    // happening. The operator is told (RUNNER_SITE_GUARD=report only tells)
    if (!deps.goal && deps.portalUrl && (deps.siteGuard ?? "enforce") !== "off" && !onApplicationSite(s.url, deps.portalUrl, state) && !(await deps.schoolSite?.(s.url).catch(() => false))) {
      const host = hostOf(s.url);
      if (!(state.strayHosts ?? []).includes(host)) {
        state.strayHosts = [...(state.strayHosts ?? []), host].slice(-10);
        await deps.strayed?.(s.url).catch(() => {});
      }
      if ((deps.siteGuard ?? "enforce") === "enforce") {
        state.strayBacks = (state.strayBacks ?? 0) + 1;
        state.navHistory = [...(state.navHistory ?? []), `left ${host} (not part of this application): nothing filled there`].slice(-20);
        if (state.strayBacks > 2) return { outcome: { kind: "needs_you", reason: "stuck", note: `the portal kept sending the agents to ${host}, which isn't part of this application, so they filled nothing there. If it is part of applying, open the portal and finish that step yourself` }, state, filled };
        await page.goto(state.portal?.ok && state.portal.url ? state.portal.url : deps.portalUrl, { timeout: 45_000 }).catch(() => null);
        state.samePageCount = 0;
        continue;
      }
    }
    // an enquiry, brochure or newsletter form collects leads, it isn't the application: go back to the portal
    if (!deps.goal && deps.portalUrl && LEAD_PAGE.test(`${s.url} ${s.title}`) && !LEAD_PAGE.test(deps.portalUrl) && (state.leadBacks ?? 0) < 3) {
      state.leadBacks = (state.leadBacks ?? 0) + 1;
      state.navHistory = [...(state.navHistory ?? []), `left an enquiry form (${s.title.slice(0, 40)}) for the application portal`].slice(-20);
      await page.goto(deps.portalUrl, { timeout: 45_000 }).catch(() => null);
      state.samePageCount = 0;
      continue;
    }

    // the portal has started the application and emailed a link to carry on with it: that link is the way back in.
    // only from outside the form: stirling prints "you should have received an email containing a link" above every
    // page of the application itself, and leaving a half-filled page for that link threw the work away each time
    if (EMAILED_LINK.test(s.body.slice(0, 6000)) && !insideForm(s) && deps.resumeLink && (state.resumeLinkTries ?? 0) < 3 && Date.now() - (state.resumeLinkAt ?? 0) > 10 * 60_000) {
      state.resumeLinkAt = Date.now();
      state.resumeLinkTries = (state.resumeLinkTries ?? 0) + 1;
      const link = await deps.resumeLink().catch(() => null);
      if (link) {
        await deps.progress("opening the link the school emailed to continue the application");
        state.navHistory = [...(state.navHistory ?? []), "followed the school's emailed link"].slice(-20);
        await page.goto(link, { timeout: 45_000 }).catch(() => null);
        state.samePageCount = 0;
        state.createClicks = [];
        continue;
      }
    }

    if (s.confirmation && couldBeSubmitted(state)) state.confirmed = confirmationNumber(s.body) ?? state.confirmed;
    if (deps.isDone?.(s) && (state.submitClicked || (deps.goal && state.reachedSubmit))) return { outcome: { kind: "submitted", note: "done: the page confirmed it" }, state, filled };

    const kind = classify(s);

    if (kind === "confirmation") {
      if (couldBeSubmitted(state)) return { outcome: { kind: "submitted", note: "portal showed a confirmation" }, state, filled };
      // an "application complete" page we didn't cause: don't claim it
    }
    if (kind === "captcha") return { outcome: { kind: "needs_you", reason: "captcha", note: "the portal is showing a bot check. open the live view and complete it; the runner continues on its own" }, state, filled };
    if (kind === "payment") {
      state.reachedSubmit = true;
      return { outcome: { kind: "needs_you", reason: "payment", note: "payment page: pay the fee yourself on the school's site; the agents confirm the submission after" }, state, filled };
    }

    // a password reset in progress takes the page first
    if (state.reset) {
      const r = await resetStep(page, deps, s, state);
      if (r === "continue") continue;
      if (r) return { outcome: r, state, filled };
    }

    if (kind === "login") {
      // sent back here to create the account: press "Create account" rather than signing in again
      if (state.createNext && !state.triedCreate) {
        const create = find(s, CREATE) ?? findCreate(s);
        state.createNext = false;
        if (create) {
          state.triedCreate = true;
          state.accountAt = Date.now();
          await deps.progress("creating your account");
          await click(page, create.id);
          continue;
        }
      }
      let login = await deps.existingLogin();
      if (login && deps.signInYourself?.()) return { outcome: { kind: "needs_you", reason: "login", note: "sign in on their site yourself (your password manager can fill it in); the agents carry on once you're in" }, state, filled };
      // never create a second account: first look for a login this portal already emailed
      if (!login && deps.loginFromMail) login = await deps.loginFromMail(Date.now() - 60 * 86_400_000);
      if (!login) {
        const create = find(s, CREATE) ?? findCreate(s);
        if (create && !state.triedCreate) {
          await deps.progress("creating your account");
          state.accountAt = Date.now();
          state.triedCreate = true;
          await click(page, create.id);
          continue;
        }
        // the way in isn't a recognisable button: ask the navigator, then look at the screen
        const fallback: Outcome = { kind: "needs_you", reason: "login", note: "couldn't find where to create an account on this portal. Create it where the school says and add it under Portal logins; the agents sign in with it and carry on" };
        const o = await stuckStep(page, deps, s, state, "this is a sign-in page and there's no login on file yet: find how to create a new account (register, sign up, new applicant, create account, first-time user)", fallback);
        if (o) return { outcome: o, state, filled };
        continue;
      }
      // a saved password the site's own rules say it can't have (hkust: letters and numbers only): the account was
      // never made with it. a new password that fits, then create the account rather than sign in again
      const rules = passwordPolicy(`${(s.errors ?? []).join(" ")} ${s.body}`);
      if (rules && !fitsPolicy(login.password, rules) && (login.status ?? "created") === "created" && !state.signedIn && deps.rotatePassword && (state.policyRotations ?? 0) < 2) {
        state.policyRotations = (state.policyRotations ?? 0) + 1;
        login = await deps.rotatePassword(rules);
        state.navHistory = [...(state.navHistory ?? []), "the saved password breaks the site's password rules, so the account was never made with it: made one that fits"].slice(-12);
        const create = find(s, CREATE) ?? findCreate(s);
        if (create && !state.triedCreate) {
          state.triedCreate = true;
          state.accountAt = Date.now();
          await deps.progress("creating your account on the application site");
          await click(page, create.id);
          continue;
        }
      }
      const pw = s.allFields.find((f) => f.type === "password")!;
      const user = s.allFields.find((f) => f.type !== "password" && f.type !== "checkbox" && /(e-?mail|user|login|account)/i.test(`${f.label} ${f.autocomplete ?? ""}`)) ?? s.allFields.find((f) => f.type === "email" || f.type === "text");
      // "user id" boxes get the user id we registered with (the email's local part), email boxes get the email
      const isIdBox = /user\s*(id|name)|login\s*(id|name)|identifiant|oprid/i.test(`${user?.label ?? ""} ${user?.name ?? ""}`) && !/e-?mail/i.test(user?.label ?? "");
      if (user) await fillText(page, user.id, !login.login_email.includes("@") || !isIdBox ? login.login_email : login.login_email.split("@")[0].replace(/[^a-z0-9._-]/gi, "").slice(0, 30));
      await fillText(page, pw.id, login.password);
      const go = find(s, SIGNIN) ?? findBy(s, isSignIn);
      await deps.progress("signing in to the portal");
      // no recognisable button: pressing enter in the password box submits the sign-in form on almost every portal
      if (go) await click(page, go.id);
      else await frameOf(page).press(`[data-am-id="${pw.id}"]`, "Enter").catch(() => {});
      const after = await snap(page);
      if (classify(after) === "login" && LOGIN_REFUSED.test(`${after.body} ${(after.errors ?? []).join(" ")}`)) {
        // a login that has never worked on this application: the applicant hasn't created the account yet
        // the portal may have issued its own login by email (we pressed "create account" earlier, or you did)
        if (!state.triedMailLogin && deps.loginFromMail) {
          state.triedMailLogin = true;
          const issued = await deps.loginFromMail(Date.now() - 60 * 86_400_000);
          if (issued && (issued.password !== login.password || issued.login_email !== login.login_email)) {
            await deps.progress("found the login the portal emailed you; signing in");
            continue;
          }
        }
        // never signed in with it: the account may not exist yet. create it (same password) if the page offers that
        if (!state.signedIn && !state.triedCreate) {
          const create = find(after, CREATE) ?? findCreate(after);
          if (create) {
            state.triedCreate = true;
            state.accountAt = Date.now();
            await deps.progress("creating your account");
            await click(page, create.id);
            continue;
          }
          // the error page has no way to create one (hec montréal sends a refused sign-in to a bare peoplesoft
          // page): go back to the portal's front page, which has "Create account", and press that instead
          // slate (bu, auburn, brandeis, rochester…) sends a refused sign-in to /account/login, which has no way to
          // register: its registration page is /account/register on the same site. slate turns away a second account
          // for the same email itself, so this is safe even if one was started before
          const here = await page.url();
          // only for a login the agents made and never got to use ("created"): one that failed may have worked before
          if (/\/account\/login\b/i.test(here) && login.status === "created" && !state.wentBackToCreate) {
            state.wentBackToCreate = true;
            state.createNext = false;
            const u = new URL(here);
            const back = u.searchParams.get("r");
            state.navHistory = [...(state.navHistory ?? []), "the saved login has never worked here: opened the portal's account registration"].slice(-12);
            await page.goto(`${u.origin}/account/register${back ? `?r=${encodeURIComponent(back)}` : ""}`, { timeout: 45_000 }).catch(() => null);
            continue;
          }
          // never when an account may exist already: the login worked once, or the agents created one here before
          // (hec montréal emails its own user id and password on creation: that's a login to find, not a second account)
          if (deps.portalUrl && !state.wentBackToCreate && login.status === "created" && !state.accountAt && (await page.url()) !== deps.portalUrl) {
            state.createNext = true;
            state.wentBackToCreate = true;
            state.navHistory = [...(state.navHistory ?? []), "the saved login has never worked here: back to the portal's front page to create the account"].slice(-12);
            await page.goto(deps.portalUrl, { timeout: 45_000 }).catch(() => null);
            continue;
          }
        }
        // reset the password through the portal's own "forgot password", read the email, set a new one, save it
        const forgot = findForgot(after);
        const canReset = deps.canReadMail && deps.resetLink && deps.rotatePassword && (state.reset?.tries ?? 0) < 2;
        if (forgot && canReset) {
          state.reset = { stage: "requested", at: Date.now(), tries: (state.reset?.tries ?? 0) + 1 };
          await deps.progress("the portal rejected the saved password, so the agents are resetting it");
          await click(page, forgot.id);
          continue;
        }
        // no link the rules recognise ("Need help?", an icon, a link in a menu): look at the page for one
        if (!forgot && canReset && !state.lookedForReset) {
          state.lookedForReset = true;
          const reset = { stage: "requested" as const, at: Date.now(), tries: (state.reset?.tries ?? 0) + 1 };
          const o = await stuckStep(page, deps, after, state, "the portal rejected the saved password. find and press the link to reset or recover the password (it may be called forgot password, reset password, need help signing in, or trouble logging in). do not type anything", { kind: "needs_you", reason: "login", note: "" });
          if (!o) {
            state.reset = reset;
            await deps.progress("the portal rejected the saved password, so the agents are resetting it");
            continue;
          }
        }
        if (!state.signedIn) return { outcome: { kind: "needs_you", reason: "account", note: "waiting for you to create the portal account" }, state, filled };
        return { outcome: { kind: "needs_you", reason: "login", note: deps.canReadMail ? "the portal rejected the saved password and has no reset link the agents could use. Reset it on the portal, save the new one under Portal logins, and the agents sign in again by themselves" : "the portal rejected the saved password. Connect Gmail so the agents can reset it themselves, or reset it on the portal and save the new one under Portal logins" }, state, filled };
      }
      // only count it as signed in once the sign-in form has actually gone away
      if (classify(after) !== "login") state.signedIn = true;
      continue;
    }

    // the email address is checked on the sign-up page itself: "Send verification code", then a box for the code
    // (microsoft's sign-up pages: imperial)
    if ((kind === "signup" || kind === "form" || (kind === "verify_code" && state.codeAskedAt)) && !state.signedIn) {
      const c = await emailCodeStep(page, deps, s, state, end);
      if (c === "continue") continue;
      if (c) return { outcome: c, state, filled };
    }

    // a password change the portal requires (hec montréal on first sign-in with the login it emailed): current
    // password in its box, a new one everywhere else, saved first. a sign-up form has no "current password"
    const pwBoxes = s.allFields.filter((f) => f.type === "password");
    const currentBox = pwBoxes.find((f) => /\b(current|old|existing|temporary|present|actuel|ancien)\b/i.test(`${f.label} ${f.name ?? ""}`)) ?? (pwBoxes.length === 3 && CHANGE_PW.test(s.body.slice(0, 3000)) ? pwBoxes[0] : undefined);
    if ((kind === "signup" || kind === "form") && pwBoxes.length >= 2 && currentBox && deps.rotatePassword && (state.passwordChanges ?? 0) < 2) {
      const now = await deps.existingLogin();
      if (now) {
        state.passwordChanges = (state.passwordChanges ?? 0) + 1;
        await deps.progress("the portal asked for a new password: setting one and saving it under Portal logins");
        const fresh = await deps.rotatePassword();
        // hec's change form also asks for the user id: the login's own (not the email, when the portal issued one)
        const userBox = s.fields.find((f) => f.type !== "password" && /\b(user\s*(id|name)|login\s*(id|name)?|identifiant|matricule|e-?mail)\b/i.test(`${f.label} ${f.name ?? ""}`));
        if (userBox) await fillText(page, userBox.id, now.login_email);
        await fillText(page, currentBox.id, now.password);
        for (const p of pwBoxes) if (p.id !== currentBox.id) await fillText(page, p.id, fresh.password);
        state.navHistory = [...(state.navHistory ?? []), "changed the portal password as it asked, and saved the new one"].slice(-12);
        const go = s.buttons.find((x) => /^(change|save|submit|update|continue|confirm|ok|modifier|enregistrer|valider)( (my |the )?password)?$/i.test(clean(x.label))) ?? find(s, CREATE_SUBMIT);
        if (go) await click(page, go.id);
        else await page.pressEnter();
        continue;
      }
    }

    if (kind === "signup") {
      // the address goes in through its own "Add Address" page on some sign-ups (manchester): open it first, once
      // a run (it was in the sign-in branch by mistake, so manchester's sign-ups always went without an address)
      const addAddr = s.buttons.find((b) => /^(add|enter|update)( an?| your)?( home| mailing| permanent| contact)? address$/i.test(clean(b.label)));
      const addrKey = `${(s.url.match(/^https?:\/\/[^/]+/) ?? [""])[0]}|address`;
      if (addAddr && !(state.pressedAsked ?? []).includes(addrKey)) {
        state.pressedAsked = [...(state.pressedAsked ?? []), addrKey].slice(-30);
        state.navHistory = [...(state.navHistory ?? []), `opened "${clean(addAddr.label)}" before creating the account`].slice(-12);
        await click(page, addAddr.id);
        continue;
      }
      const said = (s.errors ?? []).join(" ").trim();
      // the site's password rules, from the page or the error it gave last time (hkust: "letters and numbers only,
      // 12-20 characters"). a login the agents made and never used that breaks them gets a new password that fits
      const policy = passwordPolicy(`${said} ${s.body}`);
      let login = (await deps.existingLogin()) ?? (await deps.createLogin(deps.accountEmail, policy ?? undefined));
      // a site that states its rules without asking for a symbol may refuse one (hkust lists "12-20 characters, at
      // least 1 upper case, 1 lower case & 1 number", then says "Password must be alphanumeric"): no symbol then
      const symbolRisk = !!policy && policy.symbols !== "required" && /[^A-Za-z0-9]/.test(login.password);
      if (policy && (!fitsPolicy(login.password, policy) || symbolRisk) && (login.status ?? "created") === "created" && !state.signedIn && deps.rotatePassword && (state.policyRotations ?? 0) < 2) {
        state.policyRotations = (state.policyRotations ?? 0) + 1;
        login = await deps.rotatePassword(policy);
        state.navHistory = [...(state.navHistory ?? []), `made a new password that meets the site's rules (${policy.min}-${policy.max} characters${policy.symbols === "none" ? ", letters and numbers only" : ""})`].slice(-12);
      }
      // the portal said why it didn't create the account. a username someone else has: try it with a number
      // ("samson2.ogunfuwa" keeps calgary's ".lastname" rule). anything else, after a few tries: show the applicant
      if (state.signupTries && USERNAME_TAKEN.test(said) && (state.usernameTries ?? 0) < 3) {
        state.usernameTries = (state.usernameTries ?? 0) + 1;
        const box = usernameBox(s);
        const now = box ? await valueOf(page, box.id) : "";
        if (box && now) {
          const next = withNumber(now, state.usernameTries + 1);
          await fillText(page, box.id, next);
          state.navHistory = [...(state.navHistory ?? []), `the portal said the username was taken: trying "${next}"`].slice(-12);
        }
      } else if ((state.signupTries ?? 0) >= 3) {
        return { outcome: { kind: "needs_you", reason: "account", note: said ? `the portal didn't create the account. It said: "${said.slice(0, 200)}"` : "the portal didn't create the account and showed no reason. Open the live view to see the sign-up page" }, state, filled };
      }
      state.signupTries = (state.signupTries ?? 0) + 1;
      await deps.progress("creating your account");
      // email (and confirm email) get the applicant's login email; everything else from the fill sheet
      const others = s.fields.filter((f) => f.type !== "password");
      for (const f of others.filter((f) => f.type === "email" || /e-?mail/i.test(f.label))) await fillText(page, f.id, login.login_email);
      let rest = [...others.filter((f) => !(f.type === "email" || /e-?mail/i.test(f.label))), ...dateRedo(s, others)];
      // security questions ("Question 2" / "Answer 2"): a different question each, answered with the login's own
      // made-up answers, never anything about the applicant
      const sec = await securityQuestions(page, rest, login);
      filled += sec.length;
      rest = rest.filter((f) => !sec.includes(f.id));
      filled += await applyFills(page, deps, rest, state);
      // the terms box from a fresh look: earlier choices may have reloaded the form, and on some portals
      // (manchester) ticking it is what makes the create button appear
      await sleep(1000);
      await acceptTerms(page, await snap(page));
      // passwords last: portals that reload the form on every choice (peoplesoft) wipe password boxes each time
      await sleep(1500);
      const ready = await snap(page);
      for (const p of ready.allFields.filter((f) => f.type === "password")) await fillText(page, p.id, login.password);
      state.navHistory = [...(state.navHistory ?? []), "filled the sign-up form"].slice(-12);
      // the button is called many things ("Create eID", "Register now", "Submit registration", "Sign up >")
      const go = find(ready, CREATE_SUBMIT) ?? find(s, CREATE_SUBMIT) ?? s.buttons.find((b) => CREATE_LOOSE.test(clean(b.label)) && !/(sign ?in|log ?in|cancel|back|clear|reset|forgot)/i.test(b.label));
      if (!go) {
        // no recognisable button: look at the page (and the screenshot) before handing it over
        const o = await stuckStep(page, deps, s, state, "the sign-up form is filled in; find and press the button that creates the account (it may be at the bottom, below the terms, or be an image or link)", { kind: "needs_you", reason: "stuck", note: "filled the sign-up form but couldn't find the button that creates the account" });
        if (o) return { outcome: o, state, filled };
        state.accountAt ??= Date.now();
        continue;
      }
      state.accountAt = Date.now();
      state.navHistory = [...(state.navHistory ?? []), `pressed "${clean(go.label)}" to create the account`].slice(-12);
      await click(page, go.id);
      continue;
    }

    if (kind === "verify_code" || kind === "check_email") {
      // no record of when the account was made (an earlier run, or the applicant made it): its email may be days old
      const since = state.accountAt ?? Date.now() - 14 * 86_400_000;
      state.verifyWaitSince ??= Date.now();
      if (!deps.canReadMail) {
        return { outcome: { kind: "needs_you", reason: "verification", note: `the portal sent a verification ${kind === "verify_code" ? "code" : "link"} to your email. open the live view and enter it (connect gmail so the agents can do this for you)` }, state, filled };
      }
      const v = await mailedCode(deps, since, end);
      if (!v || (!v.code && !v.link)) {
        if (Date.now() - state.verifyWaitSince > 20 * 60_000) return { outcome: { kind: "needs_you", reason: "verification", note: "the portal's verification email hasn't reached the agents after 20 minutes. Connect Gmail, or paste the email under Messages → Paste an email, and they carry on" }, state, filled };
        return { outcome: { kind: "wait", note: "waiting for the portal's verification email", seconds: 60 }, state, filled };
      }
      state.verifyWaitSince = undefined;
      if (kind === "verify_code" && v.code) {
        const box = s.allFields.find((f) => isCodeBox(f));
        if (!box) return { outcome: { kind: "needs_you", reason: "verification", note: "the portal asked for an emailed code but the agents couldn't find where to type it; open the live view" }, state, filled };
        await fillText(page, box.id, v.code);
        const go = find(s, VERIFY_BTN) ?? s.buttons.find((b) => CHECK_CODE.test(clean(b.label)));
        if (go) await click(page, go.id);
        else await page.pressEnter();
        continue;
      }
      if (v.link) {
        await deps.progress("confirming your email with the portal");
        await page.goto(v.link);
        continue;
      }
      return { outcome: { kind: "needs_you", reason: "verification", note: "found the verification email but couldn't use it; open the live view" }, state, filled };
    }

    // an ordinary form page
    // a document area with a "type of document" list, one file box and a Go/Upload button: one document at a time
    if (s.fields.length) {
      const up = await uploadByType(page, deps, s, state);
      if (up) {
        filled += up;
        continue;
      }
    }
    const redo = dateRedo(s, s.fields);
    if (s.fields.length || redo.length) {
      await deps.progress(`filling ${s.fields.length + redo.length} field${s.fields.length + redo.length > 1 ? "s" : ""}`);
      filled += await applyFills(page, deps, [...s.fields, ...redo], state);
      await acceptTerms(page, s);
      await sleep(1500);
      const tried = new Set(s.fields.map((f) => f.id));
      const fresh = (await snap(page)).fields.filter((f) => !tried.has(f.id) || (f.options?.length ?? 0) > (s.fields.find((x) => x.id === f.id)?.options?.length ?? 0));
      if (fresh.length) filled += await applyFills(page, deps, fresh, state);
    }
    let now = await snap(page);
    // questions in sections folded shut are part of the page too
    for (let i = 0; i < 12 && (s.fields.length || insideApplication(state)) && (await unfold(page, state, now)); i++) {
      const before = new Set(now.fields.map((f) => f.id));
      now = await snap(page);
      const shown = now.fields.filter((f) => !before.has(f.id));
      if (!shown.length) continue;
      filled += await applyFills(page, deps, shown, state);
      now = await snap(page);
    }
    if (now.fields.some((f) => f.required)) {
      const h = await fillHard(page, deps, state);
      filled += h.filled;
      if (h.outcome) return { outcome: h.outcome, state, filled };
      // only what the profile doesn't have is a question for the applicant. a box the profile has a value for that the
      // page didn't keep (ut dallas's birthdate) is the portal's doing: the loop guard deals with it, nobody is asked
      const unknown = h.empty.filter((f) => !hasAnswer(deps, state, f) && !notAQuestion(state, f));
      if (unknown.length) {
        for (const f of unknown) ask(state, f);
        return { outcome: { kind: "needs_you", reason: "question", note: questionNote(state).slice(0, 290) }, state, filled };
      }
      now = await snap(page);
    }

    if (state.missingDocs?.length) {
      return { outcome: { kind: "needs_you", reason: "documents", note: `the portal needs what your packet doesn't have yet: ${state.missingDocs.slice(0, 6).join("; ")}. Add documents under Documents in Ivyward (or shorten the essay), then choose Try again` }, state, filled };
    }
    const submit = deps.goal || insideApplication(state) ? (find(now, FINAL) ?? (deps.finalButton ? find(now, deps.finalButton) : undefined)) : undefined;
    if (submit) {
      state.reachedSubmit = true;
      const term = await termCheck(page, deps, state, `${now.title} ${now.body}`);
      if (term.restarted) continue;
      const d = await deps.canSubmit();
      if (!d.allowed) return { outcome: { kind: "needs_you", reason: "stuck", note: `ready to submit: ${d.reason}` }, state, filled };
      const held = await reviewBeforeSubmit(page, deps, state, term.problem ? [term.problem] : []);
      if (held) return { outcome: held, state, filled };
      await deps.progress("submitting your signed packet");
      state.submitClicked = true;
      await click(page, submit.id);
      continue;
    }
    // a repeating section with more of the applicant's entries to go ("Add another qualification"): add the next one
    const add = now.buttons.find((b) => ADD_ANOTHER.test(clean(b.label)));
    const addKind = add ? entryKind(clean(add.label)) : null;
    if (add && addKind && deps.fillFromKey) {
      const done = state.entries?.[addKind] ?? 0;
      const probe = await deps.fillFromKey({ id: "probe", label: addKind === "edu" ? "Institution" : "Employer", type: "text" } as PageField, `${addKind}${done + 2}_${addKind === "edu" ? "institution" : "employer"}`);
      const mark = `add|${addKind}|${done + 1}`;
      if (probe && probe.action === "fill" && done < 5 && !(state.pressedAsked ?? []).includes(mark)) {
        state.pressedAsked = [...(state.pressedAsked ?? []), mark].slice(-30);
        state.entries = { ...(state.entries ?? {}), [addKind]: done + 1 };
        await deps.progress(`adding your ${addKind === "edu" ? "education" : "work"} entry ${done + 2}`);
        await click(page, add.id);
        continue;
      }
    }
    // landing pages offer "log in" and "create an account": once there's a login on file, sign in
    const haveLogin = !s.fields.length && !!(await deps.existingLogin());
    const apply = !s.fields.length ? bestApply(now, state.visited) : undefined;
    let next =
      find(now, NEXT) ??
      (!s.fields.length && haveLogin ? find(now, LOGIN_LINK) ?? findBy(now, isSignIn) : undefined) ??
      (apply && (APPLY_STRONG.test(clean(apply.label)) || START.test(clean(apply.label))) ? apply : undefined) ??
      find(now, START) ??
      find(now, CREATE) ??
      // "Submit" under a newsletter or search box on an information page isn't a step of the application
      (s.fields.length && (insideApplication(state) || realFields(now) >= 2) ? find(now, CREATE_SUBMIT) : undefined) ??
      // a small sub-page (an address, a qualification) closes with OK / Done
      (s.fields.length ? find(now, /^(ok|okay|done|update)$/i) : undefined) ??
      apply;
    // "Start a new application" a second time makes a second application: let the navigator choose instead
    if (next && NEW_APP.test(clean(next.label)) && !markNewApp(state, clean(next.label))) {
      if (!state.newAppAllowedUsed && (await deps.allowNewApp?.())) state.newAppAllowedUsed = true;
      else {
        state.newAppBlocked = clean(next.label);
        next = undefined;
      }
    }
    if (next) {
      // a page of the form (filled now, or filled before): not a landing page with a search box
      const formPage = now.allFields.filter((f) => f.type !== "search" && f.type !== "hidden" && !/\bsearch\b/i.test(f.label)).length >= 2;
      if (formPage) await checkBeforeNext(page, state);
      if (formPage && deps.beforeNext && !(await deps.beforeNext({ label: clean(next.label), title: now.title, url: now.url }))) {
        return { outcome: { kind: "needs_you", reason: "review", note: "this page is filled in: check it, then approve it in the Ivyward side panel" }, state, filled };
      }
      if (next.href && next === apply) state.visited = [...(state.visited ?? []), here(next.href)].slice(-30);
      clicked(state, now, clean(next.label));
      await click(page, next.id);
      continue;
    }
    // the application's checklist page: open the first section still marked as not done
    const section = !s.fields.length ? nextSection(now, state.sectionsOpened) : null;
    if (section) {
      state.sectionsOpened = [...(state.sectionsOpened ?? []), section.label].slice(-40);
      state.navHistory = [...(state.navHistory ?? []), `opened "${section.label}", a section the portal shows as not done`].slice(-12);
      clicked(state, now, section.label);
      await click(page, section.id);
      continue;
    }
    // the way other applicants got off this page: the button they pressed, if it's here, once per page per run
    const known = deps.knownStep?.(pageKey(now.url, now.title));
    const knownBtn = known ? now.buttons.find((b) => clean(b.label).toLowerCase() === known.toLowerCase() && !risky(b.label) && !FINAL.test(clean(b.label))) : undefined;
    const knownMark = `route|${pageKey(now.url, now.title)}`;
    if (knownBtn && !(state.pressedAsked ?? []).includes(knownMark)) {
      state.pressedAsked = [...(state.pressedAsked ?? []), knownMark].slice(-30);
      state.navHistory = [...(state.navHistory ?? []), `pressed "${clean(knownBtn.label)}", the way through this page before`].slice(-12);
      clicked(state, now, clean(knownBtn.label));
      await click(page, knownBtn.id);
      continue;
    }
    if (kind === "confirmation") return { outcome: { kind: "needs_you", reason: "stuck", note: "the portal says the application is complete, but the runner didn't submit it. check it" }, state, filled };
    // not signed in, and none of the usual buttons here: on a system whose sign-in and create-account pages sit at a
    // fixed address (slate, salesforce sites), go straight there, once each per run
    if (!state.signedIn && !state.formPages?.length && !insideForm(now) && now.allFields.filter((f) => f.type !== "search" && f.type !== "hidden").length < 3) {
      const ways = accountUrls(now.url, now.body);
      const login = !!(await deps.existingLogin());
      const to = login || state.accountExists ? ways?.signIn : ways?.create;
      const mark = `acct|${to ?? ""}`;
      if (to && to !== now.url && !(state.pressedAsked ?? []).includes(mark)) {
        state.pressedAsked = [...(state.pressedAsked ?? []), mark].slice(-30);
        state.navHistory = [...(state.navHistory ?? []), login ? "went to the portal's sign-in page" : "went to the portal's create-account page"].slice(-12);
        await page.goto(to, { timeout: 45_000 }).catch(() => null);
        state.samePageCount = 0;
        continue;
      }
    }
    const o = await stuckStep(page, deps, now, state, "none of the usual buttons (next, continue, apply, start, sign in, create account) are on this page. if this is a school or program page, find the link that leads to the online application (it may be called apply online, how to apply, start application, or sit in a menu)", { kind: "needs_you", reason: "stuck", note: "can't find the next step on this page; open the portal and move to the next section" });
    if (o) return { outcome: o, state, filled };
  }
  return { outcome: { kind: "continue", note: "continuing" }, state, filled };
}

const EMAILED_LINK = /(received|sent you|we('ve| have) sent|check your) (an )?e-?mail (containing|with) a link|link to (allow you to )?(complete|continue|return to|resume|finish) (the|your) (form|application)|resume (your|the) application (from|using) the link/i;
