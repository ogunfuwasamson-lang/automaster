// no db and no network of its own: everything outside the page comes in through deps, so the same
// engine runs on vercel against browserbase and in tests against a local chromium.
import type { EnginePage as Page } from "@/lib/engine-page";
import type { Fill, PageField } from "@/lib/runner-map";
import { sameOption } from "@/lib/same-answer";
import { cleanLabel } from "@/lib/labels";
import { NEVER_FILL } from "@/lib/never-fill";
import { ABOUT_HELP } from "@/lib/fillsheet";
import { type EngineDeps, type EngineState, type Login, type PortalQuestion, type Snapshot } from "@/lib/engine-types";
import { clean, dateAs, fileWant, isSecAnswer, safeFileName, SEC_Q } from "@/lib/engine-words";
import { click, fillText, frameOf, settle, sleep, snap } from "@/lib/engine-acts";

// putting the answers on the page: text, lists, dates, tick boxes and files, then checking what the page shows

export const uploaded = (state: EngineState | undefined, key: string) => {
  if (state && key && !(state.uploads ?? []).includes(key)) state.uploads = [...(state.uploads ?? []), key].slice(-30);
};

export function ask(state: EngineState, f: PageField, key?: string) {
  const label = cleanLabel(f.label, f.options).slice(0, 200);
  if (!label) return;
  const list = state.questions ?? [];
  const i = list.findIndex((q) => q.label.toLowerCase() === label.toLowerCase());
  const q: PortalQuestion = { label, type: f.type, ...(f.options?.length ? { options: f.options.filter((o) => o && !/^(select|choose|please|--)/i.test(o.trim())).slice(0, 40) } : {}), ...(key ? { key } : {}) };
  if (i >= 0) list[i] = { ...list[i], ...q, key: key ?? list[i].key };
  else list.push(q);
  state.questions = list.slice(-12);
}
const TERMS = /(i (have read and )?(agree|accept)|i confirm (that )?i have read|accept to continue|terms (of use|and conditions|of service)|privacy (policy|notice)|data protection (statement|policy|notice))/i;

// before leaving a page: read back every answer typed on it. one the page dropped (a script cleared it, a redraw
// lost it) is typed again; one the page cut short or changed is kept for the applicant's review. the commonest
// cause of "the portal didn't accept this page" was a box that quietly lost what went in
export type FillCheck = { id: string; label: string; issue: "dropped" | "cut" | "changed"; want: string; got: string };
export function checkFills(items: { id: string; label: string; type: string; value: string }[], actual: Map<string, string>): FillCheck[] {
  const out: FillCheck[] = [];
  const an = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const it of items) {
    if (!actual.has(it.id)) continue; // gone from the page (a section that closed): nothing to compare
    const got = actual.get(it.id) ?? "";
    const want = it.value;
    if (!want.trim()) continue;
    if (!got.trim()) out.push({ id: it.id, label: it.label, issue: "dropped", want, got });
    else if (an(got) === an(want)) continue; // the page's own formatting ("+234 803..." -> "2348..."), same answer
    else if (want.startsWith(got) || an(want).startsWith(an(got))) out.push({ id: it.id, label: it.label, issue: "cut", want, got });
    // a phone or date the portal reformatted keeps the same digits
    else if (/\d/.test(want) && an(want).replace(/\D/g, "").includes(an(got).replace(/\D/g, "")) && an(got).replace(/\D/g, "").length >= 4) continue;
    else out.push({ id: it.id, label: it.label, issue: "changed", want, got });
  }
  return out;
}

export async function checkBeforeNext(page: Page, state: EngineState): Promise<void> {
  const pf = state.pageFills;
  if (!pf || pf.page !== (await page.url()) || !pf.items.length) return;
  const actual = new Map<string, string>();
  for (const it of pf.items) {
    const exists = await frameOf(page)
      .evaluate((i: string) => !!(window as unknown as { __am?: { byId?(x: string): Element | null } }).__am?.byId?.(i), it.id)
      .catch(() => false);
    if (exists) actual.set(it.id, await valueOf(page, it.id));
  }
  const issues = checkFills(pf.items, actual);
  let retyped = 0;
  for (const c of issues) {
    if (c.issue === "dropped") {
      await fillText(page, c.id, c.want).catch(() => {});
      if ((await valueOf(page, c.id)).trim()) retyped++;
    } else state.checks = [...new Set([...(state.checks ?? []), `${c.label}: the portal ${c.issue === "cut" ? "shortened" : "changed"} it to "${c.got.slice(0, 60)}"`])].slice(-20);
  }
  if (retyped) state.navHistory = [...(state.navHistory ?? []), `checked the page before moving on: typed ${retyped} answer${retyped === 1 ? "" : "s"} again that the page had dropped`].slice(-12);
  state.pageFills = undefined;
}

export async function valueOf(page: Page, id: string): Promise<string> {
  return frameOf(page)
    .evaluate((i: string) => String(((window as unknown as { __am?: { byId?(x: string): Element | null } }).__am?.byId?.(i) as HTMLInputElement | null)?.value ?? ""), id)
    .catch(() => "");
}

export async function securityQuestions(page: Page, fields: PageField[], login: Login): Promise<string[]> {
  const qs = fields.filter((f) => f.type === "select" && SEC_Q.test(f.label) && (f.options?.length ?? 0) > 1);
  const as = fields.filter((f) => (f.type === "text" || f.type === "password") && isSecAnswer(f.label));
  if ((!as.length && !qs.length) || !login.answers?.length) return [];
  const done: string[] = [];
  const used = new Set<string>();
  for (const [i, q] of qs.entries()) {
    // "Question 3" takes the third real option, so questions chosen on different passes (the form reloads after
    // each choice) never repeat one another
    const real = (q.options ?? []).filter((o) => o.trim() && !/^(select|choose|please|--|-)/i.test(o.trim()));
    const n = Number((q.label.match(/\d+/) ?? [])[0]);
    const want = Number.isFinite(n) && n > 0 ? n - 1 : i;
    const pick = [...real.slice(want % Math.max(real.length, 1)), ...real].find((o) => !used.has(o));
    if (!pick) continue;
    used.add(pick);
    if (await frameOf(page).evaluate((x) => (window as unknown as { __am: { apply(f: unknown): boolean } }).__am.apply(x), { id: q.id, action: "choose", option: pick, source: "security" }).catch(() => false)) done.push(q.id);
  }
  // choosing a question reloads the form on some portals (peoplesoft): find the answer boxes again once it settles
  if (done.length) {
    await sleep(2500);
    const again = (await snap(page)).fields.filter((f) => (f.type === "text" || f.type === "password") && isSecAnswer(f.label));
    as.splice(0, as.length, ...again);
  }
  for (const [i, a] of as.entries()) {
    // "Answer 3" gets the third answer whichever boxes are still empty, so the list under Your portal login matches
    const n = Number((a.label.match(/\d+/) ?? [])[0]);
    const k = Number.isFinite(n) && n > 0 ? n - 1 : i;
    // a box that disappears mid-fill (the page redrew again) is picked up on the next pass, not a failed run
    if (await fillText(page, a.id, login.answers[k % login.answers.length]).then(() => true, () => false)) done.push(a.id);
  }
  return done;
}

const DOC_TYPES: [RegExp, (key: string) => boolean][] = [
  [/\b(cv|curriculum vitae|r[eé]sum[eé])\b/i, (k) => k === "cv"],
  [/\btranscript|academic record|marks? sheet/i, (k) => k === "transcript"],
  [/\bdegree (certificate|award)|\bcertificate\b|\bdiploma\b/i, (k) => k === "degree_cert"],
  [/\b(english|ielts|toefl|pte|duolingo|test (score|result))/i, (k) => k === "test_score"],
  [/\b(personal statement|statement of purpose|supporting statement|motivation|research proposal)/i, (k) => k.startsWith("essay:")],
];
const UPLOAD_GO = /^(go|upload|add|attach|upload (file|document)|add (file|document)|save document)$/i;
// one document through a "choose the type, pick the file, press Go" area (stirling and many SITS portals).
// returns 1 when it uploaded one, 0 when the page has no such area or every document it can send went in
export async function uploadByType(page: Page, deps: EngineDeps, s: Snapshot, state: EngineState): Promise<number> {
  const box = s.allFields.find((f) => f.type === "file");
  const go = s.buttons.find((b) => UPLOAD_GO.test(clean(b.label)));
  const list = s.fields.find((f) => f.type === "select" && (f.options ?? []).filter((o) => DOC_TYPES.some(([re]) => re.test(o))).length >= 2);
  const keys = deps.files?.() ?? [];
  if (!box || !go || !list || !keys.length) return 0;
  const host = (() => {
    try {
      return new URL(s.url).hostname;
    } catch {
      return "";
    }
  })();
  const done = new Set(state.typedUploads ?? []);
  for (const [re, fits] of DOC_TYPES) {
    const key = keys.find((k) => fits(k) && !done.has(`${host}|${k}`));
    const option = (list.options ?? []).find((o) => re.test(o));
    if (!key || !option) continue;
    state.typedUploads = [...done, `${host}|${key}`].slice(-40);
    uploaded(state, key);
    await deps.progress(`uploading your ${option.toLowerCase()}`);
    await frameOf(page).evaluate((x) => (window as unknown as { __am: { apply(f: unknown): boolean } }).__am.apply(x), { id: list.id, action: "choose", option, source: key }).catch(() => false);
    await sleep(800);
    // choosing a type can redraw the area: look again for the file box and the button
    const after = await snap(page);
    const box2 = after.allFields.find((f) => f.type === "file") ?? box;
    const go2 = after.buttons.find((b) => UPLOAD_GO.test(clean(b.label))) ?? go;
    await frameOf(page).setInputFiles(`[data-am-id="${box2.id}"]`, await deps.file(key, fileWant(state, { text: `${box2.label} ${s.body.slice(0, 3000)}` })));
    await sleep(500);
    await click(page, go2.id);
    await sleep(2500);
    return 1;
  }
  return 0;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// the page says it couldn't read a date ("does not understand the date you entered. Example date: 12/31/2000"):
// the date boxes that already hold one get typed again, now that the page shows its format
const DATE_COMPLAINT = /(does not understand the date|invalid date|not a valid date|enter a valid date|date (is )?(invalid|in the wrong format)|date format)/i;
export function dateRedo(s: Snapshot, already: PageField[]): PageField[] {
  if (!DATE_COMPLAINT.test(`${s.body.slice(0, 4000)} ${(s.errors ?? []).join(" ")}`)) return [];
  const have = new Set(already.map((f) => f.id));
  return s.allFields.filter((f) => f.type === "text" && /\b(date|birth|dob)\b/i.test(f.label) && !have.has(f.id)) as PageField[];
}

// a button-dropdown (salesforce lightning) whose list isn't built until it's opened: open it, read the options,
// close it, so the choice is made from what's really there
async function readAriaOptions(page: Page, fields: PageField[]) {
  for (const f of fields.filter((x) => x.aria && !(x.options ?? []).length).slice(0, 12)) {
    try {
      await frameOf(page).click(`[data-am-id="${f.id}"]`, { timeout: 5_000 });
      await sleep(700);
      f.options = await frameOf(page)
        .evaluate((i: string) => (window as unknown as { __am: { openOptions(i: string): string[] } }).__am.openOptions(i), f.id)
        .catch(() => []);
      await page.pressKey?.("Escape").catch(() => {});
      await sleep(200);
    } catch {
      /* left without options: the mapper answers it as text, matched when chosen */
    }
  }
}

// choose in a button-dropdown: open it, click the option that matches
async function chooseAria(page: Page, id: string, option: string): Promise<boolean> {
  await frameOf(page).click(`[data-am-id="${id}"]`, { timeout: 8_000 });
  await sleep(700);
  const picked = await takeOffered(page, option);
  if (!picked) await page.pressKey?.("Escape").catch(() => {});
  return picked;
}

// an open list: click the choice that is this answer. when none of them is, nothing's clicked, however near one comes
async function takeOffered(page: Page, value: string): Promise<boolean> {
  type Lists = { __am: { offered(): string[]; pickOption(t: string): string | null } };
  const there = await frameOf(page).evaluate((_: null) => (window as unknown as Lists).__am.offered(), null).catch((): string[] => []);
  const hit = there.includes(value) ? value : sameOption(value, there);
  return !!hit && !!(await frameOf(page).evaluate((t: string) => (window as unknown as Lists).__am.pickOption(t), hit).catch(() => null));
}

const DATE_BOX = /\b(date|birth|birthdate|dob|d\.o\.b)\b/i;
const DATE_VALUE = /^(\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|[A-Za-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2} [A-Za-z]{3,9}\.? \d{4})$/;

export async function applyFills(page: Page, deps: EngineDeps, fields: PageField[], state?: EngineState): Promise<number> {
  const safe = fields.filter((f) => !NEVER_FILL.test(`${f.label} ${f.name ?? ""}`));
  if (!safe.length) return 0;
  await readAriaOptions(page, safe);
  return applyList(page, deps, safe, await deps.map(safe), state);
}

// put a list of decisions on the page. search-as-you-type boxes get typed into, then the match is picked.
export async function applyList(page: Page, deps: EngineDeps, safe: PageField[], fills: Fill[], state?: EngineState): Promise<number> {
  let n = 0;
  // a user id the page wants as first.last (calgary's eID): the name-built one instead of the email's first half
  if (fills.some((f) => f.action === "fill" && f.source === "username")) {
    const hint = await frameOf(page)
      .evaluate((n: number) => (document.body?.innerText ?? "").slice(0, n), 20000)
      .catch(() => "");
    if (/\bfirst(name)?\s*\.\s*last(name)?\b|first name\s*\.\s*last name|firstname\.lastname/i.test(hint)) {
      for (const f of fills) {
        const field = safe.find((x) => x.id === f.id);
        if (f.action !== "fill" || f.source !== "username" || !field) continue;
        const alt = deps.fillFromKey ? await deps.fillFromKey(field, "username_first_last") : null;
        if (alt && alt.action === "fill") f.value = alt.value;
      }
    }
  }
  // dates are kept as 2000-12-31; a text box on a page that shows its own format gets that format instead
  if (fills.some((f) => f.action === "fill" && ISO_DATE.test(f.value) && safe.find((x) => x.id === f.id)?.type !== "date")) {
    const hint = await frameOf(page)
      .evaluate((n: number) => (document.body?.innerText ?? "").slice(0, n), 20000)
      .catch(() => "");
    for (const f of fills) {
      const field = safe.find((x) => x.id === f.id);
      if (f.action === "fill" && ISO_DATE.test(f.value) && field?.type !== "date") f.value = dateAs(f.value, `${field?.label ?? ""} ${hint} ${await page.url()}`);
    }
  }
  // a repeating section's second, third… entry: the rules map its boxes to edu1_/work1_ every time; move them on to
  // the entry this one is (edu2_, edu3_…). nothing left to enter: those boxes are left alone
  for (const kind of ["edu", "work"] as const) {
    const done = state?.entries?.[kind] ?? 0;
    if (!done || !deps.fillFromKey) continue;
    for (const f of fills) {
      if (f.action === "skip" || !("source" in f) || !new RegExp(`^${kind}1_`).test(f.source)) continue;
      const field = safe.find((x) => x.id === f.id);
      const next = field ? await deps.fillFromKey(field, f.source.replace(`${kind}1_`, `${kind}${done + 1}_`)) : null;
      if (next) Object.assign(f, next);
      else Object.assign(f, { action: "skip", reason: `no ${kind} entry ${done + 1}` });
    }
  }
  // a box that takes fewer characters than the answer: cut short lines at a word; never an essay (it's flagged)
  for (const f of fills) {
    const field = safe.find((x) => x.id === f.id);
    if (f.action !== "fill" || !field?.maxLength || f.value.length <= field.maxLength) continue;
    if (f.source.startsWith("essay:")) {
      if (state) state.missingDocs = [...new Set([...(state.missingDocs ?? []), `a shorter "${cleanLabel(field.label, field.options).slice(0, 50)}" (the box takes ${field.maxLength} characters; yours has ${f.value.length})`])];
      Object.assign(f, { action: "skip", reason: "too long" });
      continue;
    }
    const cut = f.value.slice(0, field.maxLength);
    f.value = (cut.lastIndexOf(" ") > field.maxLength * 0.6 ? cut.slice(0, cut.lastIndexOf(" ")) : cut).trim();
  }
  for (const f of fills) {
    const n0 = n;
    try {
      if (f.action === "skip") {
        const field = safe.find((x) => x.id === f.id);
        // a required upload the packet has no file for: a document to add, not a question to answer
        if (state && field?.type === "file" && field.required) {
          state.missingDocs = [...new Set([...(state.missingDocs ?? []), cleanLabel(field.label, field.options).slice(0, 80) || "a required document"])];
          continue;
        }
        if (state && f.reason.startsWith("missing:") && field?.required) {
          state.missing = [...new Set([...(state.missing ?? []), f.reason.slice(8)])];
          ask(state, field, f.reason.slice(8));
        }
        continue;
      }
      if (f.action === "upload") {
        // PDF or a picture when the box (its accept list) or the page says so, and under the box's size limit: Word
        // files and photos are converted, big scans made smaller, on the way
        const box = await frameOf(page)
          .evaluate((id: string) => {
            const el = (window as unknown as { __am?: { byId?(i: string): Element | null } }).__am?.byId?.(id) as HTMLInputElement | null;
            // the words around the box: its label, hint and the section it sits in ("PDF, max 2 MB")
            const near = el?.closest("fieldset, .form-group, .field, li, tr, div")?.textContent ?? "";
            return { accept: String(el?.accept ?? ""), near: near.replace(/\s+/g, " ").slice(0, 600) };
          }, f.id)
          .catch(() => ({ accept: "", near: "" }));
        const field = safe.find((x) => x.id === f.id);
        const file = await deps.file(f.file, fileWant(state, { accept: box.accept, text: `${field?.label ?? ""} ${box.near}` }));
        await frameOf(page).setInputFiles(`[data-am-id="${f.id}"]`, { ...file, name: safeFileName(file.name) });
        uploaded(state, f.file);
        n++;
        // uploads often finish in the background (a progress bar): let it end before the next step
        await sleep(1500);
        await settle(page);
        continue;
      }
      const field = safe.find((x) => x.id === f.id);
      if (field?.aria && (f.action === "choose" || f.action === "fill")) {
        if (await chooseAria(page, f.id, f.action === "choose" ? f.option : f.value)) {
          n++;
          await settle(page);
        }
        continue;
      }
      if (field?.combo && f.action === "fill") {
        const sel = `[data-am-id="${f.id}"]`;
        await frameOf(page).fill(sel, f.value, { timeout: 8_000 });
        await sleep(900);
        if (await takeOffered(page, f.value)) n++;
        continue;
      }
      // a date in a plain text box: typed key by key and tabbed out of. salesforce lightning's date box ignores a value
      // set by script and says "Birthdate is required" on Next (ut dallas)
      const fr = frameOf(page);
      if (f.action === "fill" && fr.typeKeys && field && (field.type === "text" || field.type === "tel") && DATE_BOX.test(`${field.label} ${field.name ?? ""}`) && DATE_VALUE.test(f.value.trim())) {
        try {
          await fr.typeKeys(`[data-am-id="${f.id}"]`, f.value);
          n++;
          await settle(page);
          continue;
        } catch {
          /* the usual way below */
        }
      }
      const ok = await fr.evaluate((x) => (window as unknown as { __am: { apply(f: unknown): boolean } }).__am.apply(x), f);
      if (ok) n++;
      // a box that scrambled what went in ("Sams9lon" for Samson: an input mask or a script fighting the value):
      // read it back and, once, type it key by key instead
      if (ok && f.action === "fill" && fr.typeKeys && field && ["text", "email", "tel"].includes(field.type) && !field.combo) {
        const want = f.value.toLowerCase().replace(/[^a-z0-9]/g, "");
        const got = (await valueOf(page, f.id)).toLowerCase().replace(/[^a-z0-9]/g, "");
        if (want && got && got !== want && !want.startsWith(got) && /[0-9]/.test(got) !== /[0-9]/.test(want)) {
          await fr.typeKeys(`[data-am-id="${f.id}"]`, f.value).catch(() => {});
        }
      }
      // a list or tick box that sends the form to the server as soon as it changes (peoplesoft's
      // submitAction): wait for the reply, or it redraws the form over what gets typed next
      if (ok && (f.action === "choose" || f.action === "check")) await settle(page);
    } catch {
      /* a field we couldn't set stays empty and is reported as a question */
    } finally {
      if (n > n0 && state && f.action === "fill") {
        const fd = safe.find((x) => x.id === f.id);
        if (fd && ["text", "email", "tel", "textarea", "number", "url"].includes(fd.type) && !fd.combo) {
          const key = `${await page.url()}`;
          const cur = state.pageFills?.page === key ? state.pageFills.items : [];
          state.pageFills = { page: key, items: [...cur.filter((x) => x.id !== f.id), { id: f.id, label: cleanLabel(fd.label, fd.options).slice(0, 80), type: fd.type, value: f.value }].slice(-60) };
        }
      }
      if (n > n0 && deps.onFilled && f.action !== "skip") {
        const label = safe.find((x) => x.id === f.id)?.label ?? "";
        const value = f.action === "fill" ? f.value : f.action === "choose" ? f.option : f.action === "upload" ? f.file : "ticked";
        try {
          deps.onFilled({ id: f.id, label, action: f.action, value, source: f.source });
        } catch {
          /* display only */
        }
      }
    }
  }
  return n;
}

// account terms: covered by the applicant's signed authorization to create the account
export async function acceptTerms(page: Page, s: Snapshot) {
  for (const f of s.fields.filter((x) => x.type === "checkbox" && TERMS.test(x.label) && !ABOUT_HELP.test(x.label))) {
    await frameOf(page).evaluate((id) => (window as unknown as { __am: { apply(f: unknown): boolean } }).__am.apply({ id, action: "check" }), f.id).catch(() => {});
  }
}
