// no db and no network of its own: everything outside the page comes in through deps, so the same
// engine runs on vercel against browserbase and in tests against a local chromium.
import type { EnginePage as Page } from "@/lib/engine-page";
import type { Fill, PageField } from "@/lib/runner-map";
import { sameOption } from "@/lib/same-answer";
import { cleanLabel } from "@/lib/labels";
import { NEVER_FILL } from "@/lib/never-fill";
import { parseTerm, termLabel } from "@/lib/intake";
import { type EngineDeps, type EngineState, type Mark, type Outcome, type Snapshot } from "@/lib/engine-types";
import { clean, DANGEROUS, fileWant, FINAL, goesSomewhere, handoffReason, insideApplication, NEXT, otherTerm, pressedBefore } from "@/lib/engine-words";
import { click, sleep, snap } from "@/lib/engine-acts";
import { applyList } from "@/lib/engine-fill";

// when the page can't be read as text: steps chosen from a screenshot. And the check before anything is submitted

// an AI call that failed because the AI can't be used (no credit, bad key) ends the run so the job waits for it;
// any other failure falls back as before. without this an outage read as "no answer": runs ended "stuck" (using up
// the page's retry budget) or went on without the AI's choices
export const orOutage = <T>(fallback: T) => (e: unknown): T => {
  const msg = String((e as { message?: string })?.message ?? e);
  if ((e as { name?: string })?.name === "AiUnavailable" || /AI is paused until|credit balance is too low|insufficient.?credit|invalid x-api-key|authentication_error/i.test(msg)) throw e;
  return fallback;
};

export async function reviewBeforeSubmit(page: Page, deps: EngineDeps, state: EngineState, extra: string[] = []): Promise<Outcome | null> {
  extra = [...extra, ...pressedBefore(state, deps.goal)];
  if ((!deps.reviewSubmit || state.reviewed) && !extra.length) return null;
  const s = await snap(page).catch(() => null);
  if (!s) return null;
  const problems = [...extra];
  if (deps.reviewSubmit && !state.reviewed) {
    const page0 = { url: s.url, title: s.title, body: s.body.slice(0, 12000) };
    const r = (await deps.reviewSubmit(page0).catch(orOutage(null))) ?? (await deps.reviewSubmit(page0).catch(orOutage(null)));
    // the check couldn't be made (it used to count as "nothing wrong", and the application went in unread): come back
    // for it, and after three goes ask the applicant to read the page
    if (!r) {
      state.reviewFails = (state.reviewFails ?? 0) + 1;
      if (state.reviewFails <= 3) return { kind: "wait", seconds: 300, note: "checking the last page against your signed packet: trying again in 5 minutes" };
      problems.push("the agents couldn't check this page against your signed packet, so read your answers on it first");
    }
    // not this application's page: a wrong turn, ours to back out of (the runner looks for the right way in again)
    if (r?.wrongPage) {
      state.reachedSubmit = false;
      return { kind: "needs_you", reason: "stuck", note: `went the wrong way: ${r.wrongPage}. Not the application's own page, so nothing was submitted` };
    }
    if (r) {
      state.reviewed = true;
      state.reviewFails = 0;
      if (!r.ok) problems.push(...r.problems);
    }
  }
  if (!problems.length) {
    if (state.reviewed) state.navHistory = [...(state.navHistory ?? []), "read the review page against your signed packet: it matches"].slice(-12);
    return null;
  }
  // the same problems as last time, after the applicant chose Try again: they've looked and want it submitted
  const sig = problems.map((p) => p.slice(0, 60)).sort().join("|");
  if (state.reviewHeld === sig) {
    state.navHistory = [...(state.navHistory ?? []), "you chose to submit after the review flagged something: submitting"].slice(-12);
    return null;
  }
  state.reviewed = false; // looked at again after the applicant fixes it
  state.reviewHeld = sig;
  return { kind: "needs_you", reason: "review", note: `held before submitting: ${problems.slice(0, 2).join("; ")}. Fix it on the portal, or choose Try again to submit it as it is`.slice(0, 390) };
}
export const find = (s: Snapshot, re: RegExp, linksOnly = false) => s.buttons.find((b) => re.test(clean(b.label)) && (!linksOnly || b.link) && goesSomewhere(s, b));

export const VISION_BUDGET = 60; // screenshot steps per run
const VISION_KEYS = new Set(["Enter", "Tab", "Shift+Tab", "Escape", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Space", "Backspace", "Delete", "PageDown", "PageUp", "Home", "End"]);
type AM = { __am: { marks(draw: boolean): Mark[]; clearMarks(): void; sig(): string; at(x: number, y: number): { label: string; tag?: string } | null; selectAt(x: number, y: number, v: string): { chose?: string; options?: string[] } | null } };

// the eyes and hands: look at the page as a person would (with numbered marks on everything clickable) and take up
// to `max` small steps toward `goal`. what's typed comes from the fill sheet only; clicks are checked against what's
// under the pointer; after each step the engine notes whether the screen changed, so the next look can adapt.
export async function visionLoop(page: Page, deps: EngineDeps, state: EngineState, goal: string, empty: string[], max = 10): Promise<{ acted: boolean; outcome?: Outcome }> {
  if (!deps.see || !page.screenshot || !page.mouseClick) return { acted: false };
  let acted = false;
  let idle = 0; // steps in a row that changed nothing
  const log = (t: string) => (state.visionHistory = [...(state.visionHistory ?? []), t].slice(-14));
  const main = page.mainFrame();
  const sig = () => main.evaluate(() => (window as unknown as AM).__am.sig(), undefined).catch(() => "");
  const budget = deps.visionBudget ?? VISION_BUDGET;
  for (let i = 0; i < max && (state.visionCalls ?? 0) < budget && idle < 3; i++) {
    if (deps.shouldStop?.() || (deps.allowedSite && !deps.allowedSite(await page.url()))) break;
    state.visionCalls = (state.visionCalls ?? 0) + 1;
    await main.helper().catch(() => {});
    const marks = await main.evaluate(() => (window as unknown as AM).__am.marks(true), undefined).catch(() => [] as Mark[]);
    const image = await page.screenshot().catch(() => null);
    await main.evaluate(() => (window as unknown as AM).__am.clearMarks(), undefined).catch(() => {});
    if (!image) break;
    const a = await deps.see({ image, goal, url: await page.url(), history: (state.visionHistory ?? []).slice(-10), empty, marks, files: deps.files?.() ?? [] }).catch(orOutage(null));
    if (!a || a.action === "done") break;
    if (a.action === "handoff") {
      log(`handoff: ${a.note}`);
      const reason = /cloudflare|just a moment|security (check|verification)/i.test(a.note) ? "blocked" : /captcha|robot|human|bot check/i.test(a.note) ? "captcha" : /\b(pay|payment|fee|(credit|debit|bank) card)\b/i.test(a.note) ? "payment" : handoffReason(a.note);
      return { acted, outcome: { kind: "needs_you", reason, note: a.note.slice(0, 280) } };
    }
    const m = a.mark ? marks.find((x) => x.n === a.mark) : undefined;
    const x = m ? m.x : a.x;
    const y = m ? m.y : a.y;
    const what = m ? `${m.type} "${m.label.slice(0, 40)}"` : `${Math.round(x)},${Math.round(y)}`;
    const before = await sig();
    if (["click", "double_click", "type", "clear", "upload", "hover"].includes(a.action)) {
      if (!m && !(x > 0 && y > 0)) {
        log(`no target for ${a.action}`);
        idle++;
        continue;
      }
      const under = await main.evaluate((p: { x: number; y: number }) => (window as unknown as AM).__am.at(p.x, p.y), { x, y }).catch(() => null);
      const label = clean(under?.label || m?.label || "");
      if ((a.action === "click" || a.action === "double_click") && DANGEROUS.test(label)) {
        log(`refused "${label}"`);
        return { acted, outcome: { kind: "needs_you", reason: /pay|checkout/i.test(label) ? "payment" : "stuck", note: /pay|checkout/i.test(label) ? "payment step: pay the application fee yourself; the agents confirm the submission after" : `the next step is "${label}", which the agents never press for you` } };
      }
      if ((a.action === "click" || a.action === "double_click") && (FINAL.test(label) || /^submit\b/i.test(label)) && !deps.goal && !insideApplication(state)) {
        state.visionHistory = [...(state.visionHistory ?? []), `passed over "${label}": not inside the application yet`].slice(-12);
        continue;
      }
      if ((a.action === "click" || a.action === "double_click") && (FINAL.test(label) || /^submit\b/i.test(label) || (deps.finalButton?.test(label) ?? false))) {
        state.reachedSubmit = true;
        const d = await deps.canSubmit();
        if (!d.allowed) return { acted, outcome: { kind: "needs_you", reason: "stuck", note: `ready to submit: ${d.reason}` } };
        // follow-up jobs (a webinar form, a waiver request) have no packet to compare with
        if (!deps.goal) {
          const now = await snap(page).catch(() => null);
          const term = now ? await termCheck(page, deps, state, `${now.title} ${now.body}`) : {};
          if (term.restarted) return { acted: true };
          const held = await reviewBeforeSubmit(page, deps, state, term.problem ? [term.problem] : []);
          if (held) return { acted, outcome: held };
        }
        state.submitClicked = true;
      }
      // a button that starts or creates something (or an unlabelled submit) is pressed once per page: pressing
      // "Start application" twice creates two applications
      if ((a.action === "click" || a.action === "double_click") && (/\b(start|create|begin|register|sign ?up|new application)\b/i.test(label) || (!label && /submit/i.test(m?.type ?? "")))) {
        // the same page (by its title and first heading), whatever the button is called this time
        const pageKey = (state.lastFingerprint ?? "").slice(0, 60);
        const k = `${pageKey}|${label || m?.type}`;
        if ((state.createClicks ?? []).some((c) => c.startsWith(`${pageKey}|`))) {
          log(`didn't press "${label || "submit"}" again: it was pressed already`);
          idle++;
          continue;
        }
        state.createClicks = [...(state.createClicks ?? []), k].slice(-30);
      }
      if (a.action === "click") await page.mouseClick(x, y);
      else if (a.action === "double_click") await (page.doubleClick ?? page.mouseClick)(x, y);
      else if (a.action === "hover") await page.hover?.(x, y);
      else if (a.action === "clear") {
        await page.mouseClick(x, y);
        await page.pressKey?.("Control+A");
        await page.pressKey?.("Backspace");
      } else if (a.action === "upload") {
        if (!a.file || !(deps.files?.() ?? []).includes(a.file) || !page.uploadAt) {
          log(`can't upload ${a.file || "?"}`);
          idle++;
          continue;
        }
        const ok = await page.uploadAt(x, y, await deps.file(a.file, fileWant(state))).catch(() => false);
        log(ok ? `uploaded ${a.file} at ${what}` : `upload of ${a.file} didn't take`);
      } else {
        // type: the value of a fill-sheet key, or a shorter piece of it to search a long list. nothing else.
        const v = deps.sheetValue?.(a.sheet_key) ?? null;
        const piece = a.text.trim();
        const typed = v && piece && v.toLowerCase().includes(piece.toLowerCase()) ? piece : v;
        if (!typed || NEVER_FILL.test(label) || m?.type === "password") {
          log(`nothing to type for ${a.sheet_key || "?"}`);
          idle++;
          continue;
        }
        // a native dropdown: pick the matching option directly (its list never appears in a screenshot)
        if (/select/i.test(m?.type ?? "") || under?.tag === "select") {
          const take = async (t: string) => (await main.evaluate((p: { x: number; y: number; v: string }) => (window as unknown as AM).__am.selectAt(p.x, p.y, p.v), { x, y, v: t }).catch(() => null)) as { chose?: string; options?: string[] } | null;
          let r = await take(v!);
          const same = r && !r.chose ? sameOption(v!, r.options ?? []) : null;
          if (same) r = await take(same);
          if (r?.chose) {
            log(`chose "${r.chose.slice(0, 40)}" for ${a.sheet_key} in ${what}`);
            continue;
          }
        }
        await page.mouseClick(x, y);
        await page.pressKey?.("Control+A");
        await page.typeText?.(typed);
        log(`typed ${a.sheet_key}${typed !== v ? ` ("${typed}")` : ""} into ${what}`);
      }
      if (a.action === "click" || a.action === "double_click" || a.action === "hover") log(`${a.action.replace("_", " ")} ${what}${a.note ? ` (${a.note.slice(0, 50)})` : ""}`);
    } else if (a.action === "key") {
      if (!VISION_KEYS.has(a.key)) {
        log(`key ${a.key} not allowed`);
        idle++;
        continue;
      }
      await page.pressKey?.(a.key === "Space" ? " " : a.key);
      log(`pressed ${a.key}`);
    } else if (a.action === "scroll") {
      const dy = /up/i.test(a.direction) ? -650 : 650;
      await page.scrollBy?.(dy, m?.x, m?.y);
      log(`scrolled ${dy < 0 ? "up" : "down"}${m ? ` in ${what}` : ""}`);
    } else if (a.action === "back") {
      await page.goBack?.();
      log("went back");
    } else if (a.action === "wait") {
      await sleep(2500);
      log("waited");
    }
    acted = true;
    await page.waitForLoadState("domcontentloaded", { timeout: 8000 }).catch(() => {});
    await sleep(900);
    const after = await sig();
    if (after && after === before && a.action !== "wait") {
      idle++;
      state.visionHistory = [...(state.visionHistory ?? []).slice(0, -1), `${(state.visionHistory ?? []).at(-1) ?? a.action} → nothing changed`].slice(-14);
    } else idle = 0;
  }
  return { acted };
}

// required fields the rules couldn't answer: one considered look by the model before asking the applicant
async function decidePass(page: Page, deps: EngineDeps, s: Snapshot, fields: PageField[], state: EngineState): Promise<number> {
  if (!deps.decide) return 0;
  const key = (f: PageField) => cleanLabel(f.label, f.options).toLowerCase().slice(0, 80);
  // the portal complaining is new information: everything gets another look
  const seen = new Set((s.errors ?? []).length ? [] : (state.decided ?? []));
  const todo = fields.filter((f) => !seen.has(key(f)) && !NEVER_FILL.test(`${f.label} ${f.name ?? ""}`) && f.type !== "password");
  if (!todo.length) return 0;
  state.decided = [...seen, ...todo.map(key)].slice(-120);
  const fills = await deps.decide(todo, { url: s.url, title: s.title, body: s.body.slice(0, 2000), errors: s.errors ?? [] }).catch(orOutage([] as Fill[]));
  return applyList(page, deps, todo, fills, state);
}

// everything a form page gets before the applicant is asked: rules, a model's second look, then the screen
export async function fillHard(page: Page, deps: EngineDeps, state: EngineState): Promise<{ filled: number; empty: PageField[]; outcome?: Outcome }> {
  let filled = 0;
  let now = await snap(page);
  // with the portal showing errors, a field it complains about may not be marked required: look at every blank one
  const blank = (x: Snapshot) => x.fields.filter((f) => (f.required || ((x.errors ?? []).length > 0 && f.type !== "checkbox" && f.type !== "file")) && !NEVER_FILL.test(`${f.label} ${f.name ?? ""}`));
  let empty = blank(now);
  if (empty.length) {
    filled += await decidePass(page, deps, now, empty, state);
    now = await snap(page);
    empty = blank(now);
  }
  if (empty.length && deps.see && page.screenshot) {
    const labels = empty.map((f) => cleanLabel(f.label, f.options).slice(0, 80));
    const v = await visionLoop(page, deps, state, `fill in these required questions with the applicant's information, opening dropdowns and choosing the matching option: ${labels.join("; ")}`, labels);
    if (v.outcome) return { filled, empty, outcome: v.outcome };
    if (v.acted) filled += 1;
    if (v.acted) {
      now = await snap(page);
      empty = now.fields.filter((f) => f.required && !NEVER_FILL.test(`${f.label} ${f.name ?? ""}`));
    }
  }
  // the portal's error messages only refresh when the section is saved again: press its save/continue button once
  // after fixing what it complained about, so a stale "X is required" doesn't look like a field that won't fill
  if (filled > 0 && (now.errors ?? []).length) {
    const save = now.buttons.find((b) => SECTION_SAVE.test(clean(b.label))) ?? find(now, NEXT);
    if (save) {
      await click(page, save.id);
      await sleep(1200);
      now = await snap(page);
      empty = now.fields.filter((f) => f.required && !NEVER_FILL.test(`${f.label} ${f.name ?? ""}`));
    }
  }
  return { filled, empty };
}

const SECTION_SAVE = /^save( (my|this|the))?( [a-z]+){0,3}$|^(update|save changes|save section)$/i;

// the page about to be submitted names another term: a problem for the last look before Submit (held once; Try again
// submits it as it is). when the applicant said yes to a new application, back to the portal's front page to start it
export async function termCheck(page: Page, deps: EngineDeps, state: EngineState, body: string): Promise<{ problem?: string; restarted?: boolean }> {
  const f = await deps.fillFromKey?.({ id: "term", label: "Entry term", type: "text" } as PageField, "entry_term");
  const want = f && f.action === "fill" ? parseTerm(f.value) : null;
  const wrong = otherTerm(body, want);
  if (!wrong || !want || (await deps.keepThisApp?.())) return {};
  if (!state.newAppAllowedUsed && deps.portalUrl && (await deps.allowNewApp?.())) {
    state.navHistory = [...(state.navHistory ?? []), `the application here is for ${termLabel(wrong)}: back to the portal to start the ${termLabel(want)} one you asked for`].slice(-12);
    await page.goto(deps.portalUrl, { timeout: 45_000 }).catch(() => {});
    return { restarted: true };
  }
  return { problem: `this application on the portal is for ${termLabel(wrong)}, another term than the programme's ${termLabel(want)} intake (start a new one on the portal for ${termLabel(want)})` };
}
