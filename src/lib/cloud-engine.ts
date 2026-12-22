// the cloud runner's brain: looks at a portal page and decides the next move, then does it.
import { fitsPolicy, passwordPolicy, type PasswordPolicy } from "@/lib/password-policy";
import { wrongAudience, type Level } from "@/lib/portal-check";
import { accountUrls, pageKey, platformOf } from "@/lib/portal-platforms";
import { hostRoot } from "@/lib/verify-mail";
// no db and no network of its own: everything outside the page comes in through deps, so the same
// engine runs on vercel against browserbase and in tests against a local chromium.
import type { EngineFile, EngineFrame as Frame, EnginePage as Page } from "@/lib/engine-page";
import type { Fill, PageField } from "@/lib/runner-map";
import { cleanLabel } from "@/lib/labels";
import { imageOnly, nextLimit, sizeLimit, TOO_LARGE } from "@/lib/upload-limits";
import { NEVER_FILL } from "@/lib/never-fill";
import { keyForLabel } from "@/lib/fillsheet";
import { parseTerm, termLabel, termsIn, type Term } from "@/lib/intake";

export interface Snapshot {
  url: string;
  title: string;
  body: string;
  captcha: boolean;
  payment: boolean;
  confirmation: boolean;
  fingerprint: string;
  fields: (PageField & { autocomplete?: string })[];
  allFields: { id: string; label: string; type: string; name?: string; autocomplete?: string; required?: boolean }[];
  buttons: { id: string; label: string; link: boolean; href?: string; row?: string }[];
  errors?: string[];
}

// an AI call that failed because the AI can't be used (no credit, bad key) ends the run so the job waits for it;
// any other failure falls back as before. without this an outage read as "no answer": runs ended "stuck" (using up
// the page's retry budget) or went on without the AI's choices
const orOutage = <T>(fallback: T) => (e: unknown): T => {
  const msg = String((e as { message?: string })?.message ?? e);
  if ((e as { name?: string })?.name === "AiUnavailable" || /AI is paused until|credit balance is too low|insufficient.?credit|invalid x-api-key|authentication_error/i.test(msg)) throw e;
  return fallback;
};

export interface EngineState {
  steps: number;
  // what was typed on the page in view (key: the page), read back before leaving it
  pageFills?: { page: string; items: { id: string; label: string; type: string; value: string }[] };
  // answers a portal shortened or changed, kept for the applicant's review
  checks?: string[];
  reviewed?: boolean; // the page before Submit was read against the signed packet
  // the way through this portal, as it went on this run: on each page, the button that moved on
  route?: { page: string; button: string }[];
  lastClick?: { page: string; button: string };
  reviewHeld?: string; // the problems it was held for (the same ones again after Try again: submit)
  navCalls?: number;
  totalSteps?: number; // across every run on this application
  navHistory?: string[];
  triedMailLogin?: boolean;
  signedIn?: boolean; // a sign-in with the stored login has worked at least once
  missing?: string[]; // fill-sheet keys a portal asked for that the profile doesn't have
  // required portal questions nothing in the profile answers: the interviewer asks the applicant these
  questions?: PortalQuestion[];
  reachedSubmit?: boolean;
  submitClicked?: boolean;
  reviewFails?: number; // times the page before Submit couldn't be read against the signed packet (the AI call failed)
  codeAskedAt?: number; // when "Send verification code" was pressed beside an email box
  codeTries?: number; // codes asked for that way on this run
  submitEarlier?: boolean; // Submit was pressed on an earlier run, and no confirmation has been seen since (review A3)
  accountAt?: number; // when we created the portal account (verification emails come after this)
  verifyWaitSince?: number;
  lastFingerprint?: string;
  samePageCount?: number;
  decided?: string[]; // field labels the decide pass has already looked at (so it isn't asked twice)
  visionCalls?: number; // screenshot steps this run
  visionHistory?: string[];
  visited?: string[]; // "apply" links already followed, so a landing page can't send us round in circles
  triedCreate?: boolean;
  // buttons that start or create something (an application, an account), pressed once: never pressed twice
  createClicks?: string[];
  resumeLinkAt?: number; // when the emailed continue-link was last followed
  resumeLinkTries?: number; // emailed continue-links followed on this application (a few at most)
  lookedForReset?: boolean; // looked at the page for a password reset link once
  pressedAsked?: string[]; // buttons pressed because the page's text asked for them, by page
  typedUploads?: string[]; // documents sent through a choose-type-then-upload area, by site
  usernameTries?: number; // usernames the portal said were taken (calgary's eID): the next try adds a number
  signupTries?: number; // times the sign-up form was sent on this run
  restarts?: number; // times this run started again from the portal after the portal ended the session
  passwordChanges?: number; // times this run changed the portal password because the portal asked
  policyRotations?: number; // new passwords made because the site's stated rules refused the saved one
  idpBacks?: number; // times this run was sent to a third party's sign-in page and turned back
  hangs?: number;
  navClicks?: number; // clicks the navigator made this run // runs that hit a step which never returned (reset when a run finishes normally)
  createNext?: boolean; // back on the portal's front page to press "Create account" (the saved login never worked)
  wentBackToCreate?: boolean; // went back for that once already
  accountExists?: boolean; // the sign-up page said this email already has an account
  lookups?: number; // peoplesoft "Look Up …" searches done on this run
  newAppBlocked?: string; // a "Start a new application" the once-per-portal rule held back
  newAppAllowedUsed?: boolean; // the applicant said yes to a new one, and it was started
  pdfOnly?: boolean; // the portal said uploads must be PDF
  maxBytes?: number; // the portal refused a file for its size: what uploads are made to fit under now
  missingDocs?: string[]; // required uploads the packet has no file for
  lockWaits?: number; // times we waited out "temporarily locked / too many attempts"
  downWaits?: number; // times we waited out maintenance or an outage
  entries?: { edu?: number; work?: number }; // education / work entries already saved through "add another"
  leadBacks?: number; // times this run came back from an enquiry form
  // a rejected password being reset: asked for the email, waiting for it, on the new-password page, done
  reset?: { stage: "requested" | "sent" | "link"; at: number; tries: number };
  // the last pages arrived at, each with how many boxes were still empty, and those boxes: a round of a few pages
  // that keeps coming back unchanged (mcgill: three sections, one box each, for hours) ends in a question
  ring?: string[];
  ringFields?: Record<string, { label: string; type: string; options?: string[]; required?: boolean }[]>;
  roundsAsked?: string[];
  // milestones the applicant sees (lib/portal-progress): the portal reached, the application's own pages filled,
  // "step 3 of 7" when the portal says it, what was uploaded, the payment page reached
  portal?: { url?: string; ok?: boolean; at?: number; verdict?: string; platform?: string | null; how?: string };
  formPages?: string[];
  stepOf?: { at: number; of: number };
  uploads?: string[];
  paymentAt?: number;
  sectionsOpened?: string[]; // checklist sections opened this run, by label (each at most twice)
  offSite?: number; // times this run was taken off the portal to an unrelated site (student finance, visas) and went back
  strayHosts?: string[]; // sites not this application's that were reported this run (review A1)
  strayBacks?: number; // times this run went back from such a site (enforce mode)
}

// "Step 3 of 7", "Page 2 / 5", "Section 4 of 9": where the portal says the applicant is in the form
const STEP_OF = /\b(?:step|page|section|part|stage|étape)\s+(\d{1,2})\s*(?:of|\/|sur|de)\s*(\d{1,2})\b/i;
export function stepOf(body: string): { at: number; of: number } | null {
  const m = body.slice(0, 4000).match(STEP_OF);
  if (!m) return null;
  const at = Number(m[1]);
  const of = Number(m[2]);
  return of >= 2 && of <= 40 && at >= 1 && at <= of ? { at, of } : null;
}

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
export type FileWant = { pdf?: boolean; image?: boolean; maxBytes?: number | null };

// what a file must be for this upload box: PDF or a picture (its accept list, or the page said so), and under the
// smallest size limit the box's label, the page or an earlier refusal states
export function fileWant(state: EngineState | undefined, box?: { accept?: string; text?: string }): FileWant {
  const accept = box?.accept ?? "";
  const image = imageOnly(accept);
  const pdf = !image && (!!state?.pdfOnly || (/pdf/i.test(accept) && !/(doc|word|officedocument|\*)/i.test(accept)));
  const limits = [state?.maxBytes ?? null, sizeLimit(box?.text)].filter((x): x is number => !!x);
  return { pdf, image, maxBytes: limits.length ? Math.min(...limits) : null };
}

const uploaded = (state: EngineState | undefined, key: string) => {
  if (state && key && !(state.uploads ?? []).includes(key)) state.uploads = [...(state.uploads ?? []), key].slice(-30);
};

// sites a portal links to that are never the application (student finance, visa and immigration offices): tu delft's
// run followed studielink to the dutch student-finance office and stopped there
const OFF_SITE = /(^|\.)(duo\.nl|gov\.uk|canada\.ca|studentaid\.gov|fafsa\.gov|travel\.state\.gov|uscis\.gov|homeaffairs\.gov\.au|immigration\.govt\.nz|vfsglobal\.com|ind\.nl|nuffic\.nl|studyinholland\.nl|campusfrance\.org|daad\.de|ielts\.org|ets\.org|mba\.com|toefl\.org)$/i;
export const offSite = (url: string, portalUrl?: string | null) => {
  try {
    const h = new URL(url).hostname;
    const p = portalUrl ? new URL(portalUrl).hostname : "";
    return OFF_SITE.test(h) && h !== p;
  } catch {
    return false;
  }
};

// is this page on one of this application's sites (review A1)? the portal's own site (apply.ox.ac.uk counts all of
// ox.ac.uk), the portal the finder checked, a known application platform (slate, liaison, collegenet, ucas...), or a
// sign-in provider (turned back from separately). Pages with no web address (about:blank) have nothing to fill
export function onApplicationSite(url: string, portalUrl: string, state: Pick<EngineState, "portal">): boolean {
  let host: string;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return true;
    host = u.hostname.toLowerCase();
  } catch {
    return true;
  }
  const roots = [portalUrl, state.portal?.ok ? state.portal.url : null].flatMap((x) => {
    try {
      return x ? [hostRoot(new URL(x).hostname)] : [];
    } catch {
      return [];
    }
  });
  return roots.includes(hostRoot(host)) || platformOf(url) !== null || IDP_HOST.test(host);
}

// the application's checklist of sections (slate, liaison's quadrants, ellucian, dreamapply, the uk portals): the
// first one the page still marks as not done. a section once opened twice on a run isn't opened again
const NOT_DONE = /\b(in ?complete|not (yet )?(started|complete[d]?|submitted)|in progress|to do|required|missing|outstanding|0 ?%|action needed|non complété|à compléter)\b/i;
const DONE_MARK = /(^|\s)(complete[d]?|done|finished|submitted|✓|✔)(\s|$)/i;
const SECTION_SKIP = /\b(pay|payment|submit|sign ?out|log ?out|delete|withdraw|help|faq|contact|recommend(er|ation)s?|referees?|print|download|preview)\b/i;
export function nextSection(s: Pick<Snapshot, "buttons">, opened: string[] = []): { id: string; label: string } | null {
  for (const b of s.buttons) {
    const label = clean(b.label);
    const row = (b.row ?? "").replace(/\s+/g, " ").trim();
    if (!label || label.length > 70 || SECTION_SKIP.test(label) || FINAL.test(label)) continue;
    const ctx = row && row.length <= 160 ? row : label;
    if (!NOT_DONE.test(ctx)) continue;
    // "Incomplete" contains "complete": a row that also says done is a finished one only when it doesn't say incomplete
    if (DONE_MARK.test(ctx.replace(NOT_DONE, " "))) continue;
    if (opened.filter((x) => x === label).length >= 2) continue;
    return { id: b.id, label };
  }
  return null;
}

// two to four pages, each back three times in the last twelve arrivals with the same boxes still empty: the agents
// are going round, not getting anywhere. pure.
export function goingRound(ring: string[]): string[] | null {
  const last = ring.slice(-12);
  if (last.length < 9) return null;
  const count = new Map<string, number>();
  for (const k of last) count.set(k, (count.get(k) ?? 0) + 1);
  if (count.size < 2 || count.size > 4 || [...count.values()].some((n) => n < 3)) return null;
  return [...count.keys()].sort();
}

export interface PortalQuestion {
  label: string;
  type: string;
  options?: string[];
  key?: string; // the fill-sheet key it maps to, when we know it (country_of_birth, phone...)
}

function ask(state: EngineState, f: PageField, key?: string) {
  const label = cleanLabel(f.label, f.options).slice(0, 200);
  if (!label) return;
  const list = state.questions ?? [];
  const i = list.findIndex((q) => q.label.toLowerCase() === label.toLowerCase());
  const q: PortalQuestion = { label, type: f.type, ...(f.options?.length ? { options: f.options.filter((o) => o && !/^(select|choose|please|--)/i.test(o.trim())).slice(0, 40) } : {}), ...(key ? { key } : {}) };
  if (i >= 0) list[i] = { ...list[i], ...q, key: key ?? list[i].key };
  else list.push(q);
  state.questions = list.slice(-12);
}

// an upload box (a document to add) or an essay too long for its box: never a question the applicant can type into
// a portal account's security question or answer box ("Question 3" / "Answer 3", calgary's "Your answer: enter your
// answer to question 3"): the login's made-up answers go there, never a question for the applicant
export const SECURITY_QA = /^\W*(security\s+)?(question|answer)\s*#?\d\W*$|\byour answer\b.{0,40}\bquestion\s*#?\d|\bsecurity (question|answer)|\b(secret|challenge|recovery) (question|answer)/i;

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

export interface Login {
  login_email: string;
  password: string;
  status?: string; // "created" until a sign-in has worked once
  answers?: string[]; // made-up answers for the account's security questions
}

export interface EngineDeps {
  map(fields: PageField[]): Promise<Fill[]>;
  // pdf: the upload box only takes PDF (Word files and pictures are converted); image: it only takes pictures (a PDF's
  // first page); maxBytes: its size limit (pictures and PDFs are made smaller to fit)
  file(key: string, want?: FileWant): Promise<EngineFile>;
  canSubmit(): Promise<{ allowed: boolean; reason: string }>;
  existingLogin(): Promise<Login | null>;
  // policy: the site's password rules, when its page states them (lib/password-policy)
  createLogin(email: string, policy?: PasswordPolicy): Promise<Login>;
  accountEmail: string;
  // a verification code or link from the applicant's inbox that arrived after `since`; null if none yet
  verification(since: number): Promise<{ code: string | null; link: string | null } | null>;
  canReadMail: boolean;
  // how long a run keeps looking for an emailed code with the page still open. leaving and coming back loses a code box
  // that only appears after "Send code"; 0 (the default) looks once
  mailWaitMs?: number;
  // the general fallback: a model reads the page and picks one constrained next step
  navigate?(input: NavInput): Promise<NavAction | null>;
  // fill one field from a fill-sheet key (values never come from the model)
  fillFromKey?(field: PageField, key: string): Fill | null | Promise<Fill | null>;
  // a login this portal emailed to the applicant (peoplesoft-style systems issue their own); saved to the vault
  loginFromMail?(since: number): Promise<Login | null>;
  progress(note: string): Promise<void>;
  // the applicant took the wheel (live browser): stop after the current step
  shouldStop?(): boolean;
  // second opinion on required fields the rules left empty: the model reads the whole fill sheet and the page and
  // picks an option from the field's own list, or a sheet key. it can't type a value of its own.
  decide?(fields: PageField[], page: { url: string; title: string; body: string; errors?: string[] }): Promise<Fill[]>;
  // look at a screenshot and pick one mouse or keyboard step (custom dropdowns, widgets the DOM can't explain)
  see?(input: SeeInput): Promise<SeeAction | null>;
  // screenshot steps this run: VISION_BUDGET, or fewer once the agents have had several runs today (review A7)
  visionBudget?: number;
  // the value behind a fill-sheet key, for typing what the screenshot step chose
  sheetValue?(key: string): string | null;
  // password resets: the reset link the portal emailed after `since`, and a new password saved to the vault
  resetLink?(since: number): Promise<string | null>;
  // where the application itself starts (to come back to after a wrong turn)
  portalUrl?: string | null;
  // on a site that isn't this application's (review A1): "report" tells the operator and carries on (the default
  // while it's checked against real runs), "enforce" fills nothing there and goes back, "off" does neither
  siteGuard?: "off" | "report" | "enforce";
  strayed?(url: string): Promise<void>;
  // the link a portal emailed to continue an application it has started ("we've sent you a link to complete the form")
  resumeLink?(): Promise<string | null>;
  // the value behind a profile field, to tell "the profile doesn't have it" from "the portal wouldn't take it"
  hasValue?(label: string): boolean;
  rotatePassword?(policy?: PasswordPolicy): Promise<Login>;
  // for jobs other than a whole application (a webinar registration, a waiver form): what the job is, and how
  // to tell it's finished. the button that completes it counts as "submit" (still checked with canSubmit).
  goal?: string;
  // the degree level applied for: buttons for another level ("Apply for a PhD degree" on a master's application)
  // are kept from the navigator
  level?: Level;
  // the document keys that can be uploaded (for the screenshot steps)
  files?(): string[];
  isDone?(s: Snapshot): boolean;
  finalButton?: RegExp;
  // each answer put on the page (the applicant's own chrome shows them, and lists them for review before submit)
  onFilled?(f: { id: string; label: string; action: string; value: string; source?: string }): void;
  // before leaving a page of the form for the next one: false holds the run there ("ask before each page")
  beforeNext?(page: { label: string; title: string; url: string }): Promise<boolean>;
  // the applicant signs in themselves (their password manager fills it): an account that exists is never typed in
  signInYourself?(): boolean;
  // the applicant said yes to "start a new application for this program?" (the one started is for another)
  allowNewApp?(): Promise<boolean>;
  // the applicant answered no to a new application: the one on the portal is the one to submit
  keepThisApp?(): Promise<boolean>;
  // the last look before Submit: the page in view (usually the portal's review page) against the signed packet.
  // problems found hold the submission for the applicant. no answer (a failed call) is tried again, never taken as a yes
  reviewSubmit?(page: { url: string; title: string; body: string }): Promise<{ ok: boolean; problems: string[]; wrongPage?: string } | null>;
  // the button that moved on from this page for applicants before (by page key), when the usual ones aren't there
  knownStep?(pageKey: string): string | null;
  // what the portal's server said when it last refused a save (read from its replies, not the page)
  netErrors?(): Promise<string[]>;
}

// a click that may move to another page: remembered, and once the next look shows a different page, kept as a step
function clicked(state: EngineState, s: Snapshot, label: string) {
  const page = pageKey(s.url, s.title);
  if (page && label) state.lastClick = { page, button: label.slice(0, 80) };
}
function arrived(state: EngineState, s: Snapshot) {
  const lc = state.lastClick;
  if (!lc) return;
  const now = pageKey(s.url, s.title);
  if (now && now !== lc.page) state.route = [...(state.route ?? []).filter((x) => x.page !== lc.page), lc].slice(-80);
  state.lastClick = undefined;
}

// the one call before a submit button is pressed: once per application (state.reviewed), on the page in view
// review A3: Submit was pressed on an earlier run and no confirmation was seen since (time ran out, the browser went),
// so the application may already be in. Held once for the applicant to check; Try again submits it
export const EARLIER_SUBMIT = "Submit was already pressed on an earlier run, but no confirmation was seen: check the portal and your email for the school's receipt first";
export const pressedBefore = (state: Pick<EngineState, "submitEarlier">, goal?: string) => (state.submitEarlier && !goal ? [EARLIER_SUBMIT] : []);

async function reviewBeforeSubmit(page: Page, deps: EngineDeps, state: EngineState, extra: string[] = []): Promise<Outcome | null> {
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

export interface Mark {
  n: number;
  type: string; // button, a, text, email, select, checkbox, option, combobox...
  label: string;
  value: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface SeeInput {
  image: Uint8Array;
  goal: string;
  url: string;
  history: string[];
  empty: string[]; // required questions still blank
  marks: Mark[]; // numbered on the screenshot
  files: string[]; // document keys that can be uploaded
}
export interface SeeAction {
  action: "click" | "double_click" | "type" | "clear" | "key" | "scroll" | "hover" | "upload" | "back" | "wait" | "done" | "handoff";
  mark: number; // the numbered element to act on (0 when using x/y)
  x: number;
  y: number;
  sheet_key: string; // for type: the fill-sheet key whose value is typed
  text: string; // for type: a shorter part of that value (to search a long list), else ""
  key: string; // for key: Enter, Tab, Escape, ArrowDown, ArrowUp, Space, Backspace, PageDown, PageUp, Home, End
  file: string; // for upload: a document key
  direction: string; // for scroll: up or down
  note: string;
}

export interface NavInput {
  why: string;
  snapshot: Snapshot;
  history: string[];
  signedIn: boolean;
  haveLogin: boolean;
}
export interface NavAction {
  action: "click" | "fill" | "goto" | "wait_email" | "handoff" | "done";
  target_id: string;
  sheet_key: string;
  url: string;
  note: string;
}

export type Outcome =
  | { kind: "submitted"; note: string }
  | { kind: "needs_you"; note: string; reason: "captcha" | "payment" | "question" | "verification" | "stuck" | "login" | "account" | "blocked" | "review" | "stopped" | "documents" | "closed" | "personal" }
  | { kind: "wait"; note: string; seconds: number } // try again later (e.g. waiting for the verification email)
  | { kind: "continue"; note: string } // out of time in this run; pick up straight away
  | { kind: "failed"; note: string };

const FINAL = /^(submit( (my|the|your))?( application)?|submit (and|&) pay|sign (and|&) submit|submit now|final submit)$/i;
const NEXT = /^(save (and|&) (continue|next)|next( page| section| step)?|continue( to .{0,30})?|proceed|save (and|&) proceed|go to next|save and go to next|suivant|continuer)\b/i;
const START = /^(start|begin|continue|resume) (my |an |your |a new |new )?application\b.{0,20}$|^apply( now| online| today| here)?( for (this|the) program.{0,30})?$|^start( here| now)?$|^(how to )?apply to (this|the) program$/i;
const CREATE = /^((create|register|sign up)( for| an| a| new| my| your)*( account| profile| login| here| e-?id| user ?id| username| applicant account)?|new (user|applicant)s?|first.?time (user|applicant)s?.*|create (a )?login|(get|request) (an? )?(e-?id|account))[?!.]*$/i;
const SIGNIN = /^(sign in|log ?in|login|continue|next|submit)$/i;
const CREATE_SUBMIT = /^(create( (an |my )?account)?|register|sign up|continue|submit|next|(set|save|create|update|change|choose) (my |your |a )?password|save|activate( (my )?account)?|finish|complete( registration)?|confirm)$/i;
const LEAD_PAGE = /request[-_ ]?(more[-_ ])?info(rmation)?|\b(rfi|inquiry|enquiry|enquire|inquire|brochure|newsletter|subscribe|contact[-_ ]us|stay[-_ ]in[-_ ]touch|keep[-_ ]me[-_ ]informed)\b/i;
const CREATE_LOOSE = /^(create|register|sign ?up|submit|continue|next|proceed|save|activate|finish|complete|confirm|get started|join|request)\b.{0,40}$|\b(create|register)\b.{0,20}\b(account|e-?id|profile|login|user)\b/i;
const VERIFY_BTN = /^(verify|confirm|submit|continue|next|activate|log ?in|login|sign in)$/i;
// the navigator sometimes hands off a sign-up page by asking the applicant to "choose a password" or pick security
// questions. that is never theirs to do: the agents make the password and keep it with the login. such a handoff is
// treated as a sign-up the portal wouldn't take ("account"), which shows the applicant the login the agents made
export const asksForPassword = (note: string) => /\b(choose|pick|select|reply with|send( us| me)?|provide|tell (us|me)|decide on|set|enter)\b.{0,80}\bpass(word|code)\b|\bpassword (you|they)('d| would)? (want|like|prefer)\b|\b(pick|choose|select|answer)\b.{0,40}\b(security|recovery) questions?\b/i.test(note);
// a handoff for a code the site emailed: the agents read that from the inbox (or the applicant pastes it), it isn't a page
// they're lost on. imperial, 6 dec 2026: counted as "stuck", and the right site was thrown away for a made-up one
export const asksForCode = (note: string) => /\b(verification|security|confirmation|one[- ]time|access|activation)\s+(code|link|pin)\b/i.test(note) && /\b(e-?mail|inbox|sent|spam)\b/i.test(note);
// a handoff for something only the applicant has and the agents never type: a passport or identity number, a copy of an
// identity document. it was shown as "a problem on our side", so nobody knew the next step was theirs (cbs, 2 dec 2026)
export const asksForIdentity = (note: string) => /\b(passport|identity (card|document|number|check)|id card|national id|identification (number|document))\b/i.test(note);
export const handoffReason = (note: string, otherwise: "stuck" = "stuck") => (asksForPassword(note) ? "account" : asksForCode(note) ? "verification" : asksForIdentity(note) ? "personal" : otherwise);
const CHANGE_PW = /(change (your )?password|must change|password (has )?expired|choose a new password|changer (votre )?mot de passe|nouveau mot de passe)/i;
const SIGNUP_WORDS = /(create (an |your )?account|register|sign up|new user|confirm password|re-?enter password)/i;
const CHECK_EMAIL = /(check your (e-?mail|inbox)|verify your e-?mail|we('ve| have) sent (you )?(an? )?(e-?mail|code|link)|activation (link|e-?mail)|confirm your e-?mail)/i;
const CODE_LABEL = /(verification|security|confirmation|access|one.?time|activation)?\s*(code|pin|otp|passcode)\b/i;
const REGISTER_PAGE = /(regist|create.?(an.?)?account|sign.?up|new.?user)/i;
const LOGIN_LINK = /^(log ?in|login|sign ?in)( here| now)?$|^returning (users?|applicants?)/i;
const FORGOT = /(forgot|forgotten|reset|lost|recover|change)\b.{0,25}(password|login|details|credentials|pin)|(password|login) (reset|recovery|help)|trouble (signing|logging) in|can'?t (sign|log) ?in/i;
const RESET_BTN = /^(send|reset|submit|continue|next|request|email me|recover|go|ok|confirm)\b/i;
const NO_ACCOUNT = /(no (account|user|record)s? (was |were )?(found|exists?|matches|associated)|(not|isn'?t) (found|registered|recogni[sz]ed)|does(n'?t| not) (exist|match)|unknown (user|email|account))/i;
// links that start an application, strongest first. "how to apply" pages are worth opening when nothing better is there.
const APPLY_STRONG = /^(apply( now| online| today| here| directly)?( for (this|the) (program(me)?|course|degree))?|start (my |an |your |a new |new |the )?application|begin (my |an |your )?application|online application( form| portal| system)?|application (portal|form|system)|apply (via|through|using) .{2,30}|submit (an|your) application|apply to (this|the) (program(me)?|course)|(go to|access) (the )?(online )?application( portal)?)\b/i;
const APPLY_WEAK = /\b(how to apply|apply|applying|application process|admissions? process|ready to apply)\b/i;
const NOT_APPLY = /\b(news|events?|blog|podcast|webinars?|open days?|visit|tour|chat|faq|request (info|information|a prospectus)|brochure|prospectus|fees?|funding|accommodation|housing|jobs?|careers?|vacanc|staff|alumni|donate|giving|search|menu|cookies?|privacy)\b/i;

// sign-in buttons come in many wordings: "Graduate Applicant Login", "Applicant Log In", "Returning users",
// "Existing applicants", "Already have an account?", "Access your application", "Log on". anything that says
// sign in counts, unless it's somebody else's door (staff, faculty, recommenders, current students), a
// third-party account (Google, LinkedIn...), or the opposite action (sign up, log out, reset).
const SIGN_WORDS = /\b(log ?-?in|login|log ?on|logon|sign ?-?in)\b|^(returning|existing) (users?|applicants?|accounts?)\b|already (have|registered|created)( an)? account|access (my|your) (application|account|portal)/i;
const NOT_MINE = /\b(sign ?-?up|register|create|new (user|applicant)|log ?out|sign ?out|faculty|staff|employees?|recommend(er|ers|ation)|referees?|reviewers?|admin(istrator)?|current students?|alumni|partners?|agents?|counsell?ors?|google|facebook|linkedin|apple|microsoft|github|forgot|reset|help|trouble)\b/i;
export function isSignIn(label: string): boolean {
  const l = label.replace(/\s+/g, " ").trim();
  return l.length > 0 && l.length <= 48 && SIGN_WORDS.test(l) && !NOT_MINE.test(l);
}
export const CREATE_RE = CREATE;
const findBy = (s: Snapshot, ok: (label: string) => boolean) => s.buttons.find((b) => ok(clean(b.label)) && goesSomewhere(s, b));
// bot walls that stand in front of the whole site (cloudflare, imperva, akamai): a real browser usually gets
// through in a few seconds, a cloud browser often never does
const BLOCK_TITLE = /^(access denied|forbidden|403\b|request (blocked|rejected)|attention required|just a moment|pardon our interruption|are you a (robot|human)|you have been blocked|blocked)/i;
const BLOCK_BODY = /(unusual traffic from your|automated (requests|queries|access)|request (was|has been) (blocked|rejected)|verify (that )?you are (a )?human|checking (if the site connection is secure|your browser before)|enable javascript and cookies to continue|performing security verification|verif(y|ies) (that )?you are not a bot|security service to protect against malicious bots)/i;
export const isBlockPage = (s: Pick<Snapshot, "title" | "body">) => BLOCK_TITLE.test(s.title.trim()) || BLOCK_BODY.test(s.body.slice(0, 800));
const TERMS = /(i (have read and )?(agree|accept)|i confirm (that )?i have read|accept to continue|terms (of use|and conditions|of service)|privacy (policy|notice)|data protection (statement|policy|notice))/i;

// a box to type an emailed code into: a text box labelled as one. not a yes/no question ("do you have a quebec
// permanent code?" made mcgill's identification page look like a code page, and a code was nearly typed into it),
// and not the other codes forms ask for
export function isCodeBox(f: { type: string; label: string }) {
  return /^(text|tel|number|search|)$/.test(f.type) && CODE_LABEL.test(f.label) && !/zip|postal|area|country|permanent|course|program|programme|subject|school|institution|promo|discount|coupon|referral|invite|tax|sort|swift|bank|do you have|have you/i.test(f.label);
}

// pure: what kind of page is this?
export function classify(s: Snapshot): "confirmation" | "captcha" | "payment" | "login" | "signup" | "verify_code" | "check_email" | "form" {
  if (s.confirmation) return "confirmation";
  // slate's invisible recaptcha can't make a token in the cloud browser: "Error generating captcha token" (bu,
  // brandeis). that's a bot check, so the run moves to the applicant's chrome, where it passes
  if (s.captcha || /error generating captcha token|captcha (verification|validation) failed|recaptcha (verification )?failed/i.test(`${s.body.slice(0, 4000)} ${(s.errors ?? []).join(" ")}`)) return "captcha";
  if (s.payment) return "payment";
  const pw = s.allFields.filter((f) => f.type === "password");
  const code = s.allFields.find((f) => isCodeBox(f));
  if (pw.length >= 2 || (pw.length === 1 && SIGNUP_WORDS.test(s.body.slice(0, 3000)) && s.allFields.length >= 4)) return "signup";
  if (pw.length === 1) return "login";
  if (code && s.allFields.length <= 3) return "verify_code";
  if (CHECK_EMAIL.test(s.body) && s.fields.length <= 1) return "check_email";
  return "form";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// some portals (peoplesoft, older systems) put the form inside a frame: work in whichever frame holds it
const active = new WeakMap<Page, Frame>();
const frameOf = (page: Page): Frame => active.get(page) ?? page.mainFrame();

async function snapFrame(f: Frame): Promise<Snapshot | null> {
  try {
    await f.helper();
    return await f.evaluate(() => (window as unknown as { __am: { snapshot(): Snapshot } }).__am.snapshot(), undefined);
  } catch {
    return null; // cross-origin ad frames and the like
  }
}

// a page mid-navigation has no document to read: wait for it to settle, then treat it as blank
async function snapMain(page: Page): Promise<Snapshot> {
  for (let i = 0; i < 3; i++) {
    const s = await snapFrame(page.mainFrame());
    if (s) return s;
    await page.waitForLoadState("domcontentloaded", { timeout: 10_000 }).catch(() => {});
    await sleep(800);
  }
  const url = await page.url();
  return { url, title: "", body: "", captcha: false, payment: false, confirmation: false, fingerprint: `blank:${url}`, fields: [], allFields: [], buttons: [] };
}

// can a page that says "submitted" be about this application? only once its own Submit was pressed, its payment page was
// reached, or its last page was read for the final check. "a button called Submit was there" isn't enough: hkust's
// forgot-password form has one too, and the next page with a thank-you on it would have been recorded as a submission
export const couldBeSubmitted = (state: Pick<EngineState, "submitClicked" | "paymentAt" | "reviewHeld" | "signedIn" | "accountAt" | "formPages">) => !!state.submitClicked || (insideApplication(state) && !!(state.paymentAt || state.reviewHeld));

// the last alert-box messages per page, kept until the page moves on
const recentDialogs = new WeakMap<Page, string[]>();
async function snap(page: Page): Promise<Snapshot> {
  const main = await snapMain(page);
  let best: { f: Frame; s: Snapshot } = { f: page.mainFrame(), s: main };
  const score = (x: Snapshot) => x.allFields.length * 3 + x.buttons.length;
  let confirmation = main.confirmation;
  let captcha = main.captcha;
  for (const f of await page.frames()) {
    if (f.isMain || !f.url().startsWith("http")) continue;
    const s = await snapFrame(f);
    if (!s) continue;
    confirmation ||= s.confirmation;
    captcha ||= s.captcha;
    if ((s.allFields.length || s.buttons.length > main.buttons.length) && score(s) > score(best.s)) best = { f, s };
  }
  active.set(page, best.f);
  // a message in an alert box is the portal saying what's wrong: treat it as an error on the page
  const said = page.dialogs?.() ?? [];
  if (said.length) recentDialogs.set(page, said);
  const shown = recentDialogs.get(page) ?? [];
  // page-level signals (bot checks, confirmations) count from any frame
  return { ...best.s, captcha, confirmation, title: main.title || best.s.title, ...(shown.length ? { errors: [...(best.s.errors ?? []), ...shown], body: `${shown.join(" ")} ${best.s.body}` } : {}) };
}

// a peoplesoft lookup ("Look Up Country"): its own frame holds a search box and a Look Up button. type the profile's
// value for what's being looked up, search, and press the matching result. false when it can't
async function lookUp(page: Page, deps: EngineDeps, title: string): Promise<boolean> {
  const what = title.replace(/^\s*look ?up\s*/i, "").trim();
  const key = keyForLabel(what) ?? keyForLabel(`${what} *`);
  if (!what || !key) return false;
  for (const f of await page.frames()) {
    const s = await snapFrame(f);
    if (!s) continue;
    const box = s.allFields.find((x) => x.type === "text" && /\b(description|descr|search|name)\b/i.test(`${x.label} ${x.name ?? ""}`));
    const go = s.buttons.find((b) => /^(look ?up|search|find)$/i.test(clean(b.label)));
    if (!box || !go) continue;
    const fill = await deps.fillFromKey!({ ...box, label: what }, key);
    if (!fill || fill.action !== "fill") return false;
    active.set(page, f);
    await fillText(page, box.id, fill.value);
    await click(page, go.id);
    await settle(page);
    const after = await snapFrame(f);
    const want = fill.value.toLowerCase().replace(/\s+/g, " ").trim();
    const label = (b: { label: string }) => clean(b.label).toLowerCase();
    const hit = after?.buttons.find((b) => label(b) === want) ?? after?.buttons.find((b) => label(b).startsWith(want) && label(b).length <= want.length + 20);
    if (!hit) return false;
    await click(page, hit.id);
    await settle(page);
    return true;
  }
  return false;
}

async function click(page: Page, id: string) {
  const sel = `[data-am-id="${id}"]`;
  // "start your application" links often open a new tab: follow them here instead
  const href = await frameOf(page)
    .evaluate((q) => {
      const id = q.match(/data-am-id="([^"]+)"/)?.[1] ?? "";
      const a = ((window as unknown as { __am?: { byId?(i: string): Element | null } }).__am?.byId?.(id) ?? document.querySelector(q)) as HTMLAnchorElement | null;
      return a && a.tagName === "A" && a.target && a.target !== "_self" && /^https?:/.test(a.href) ? a.href : null;
    }, sel)
    .catch(() => null);
  if (href) {
    await page.goto(href, { timeout: 45_000 });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    await sleep(1200);
    return;
  }
  try {
    await Promise.all([page.waitForLoadState("domcontentloaded").catch(() => {}), frameOf(page).click(sel, { timeout: 8_000 })]);
  } catch {
    // something overlaps the button (peoplesoft's invisible layers, cookie bars): press it directly
    await frameOf(page).evaluate((i) => (((window as unknown as { __am?: { byId?(x: string): Element | null } }).__am?.byId?.(i) ?? document.querySelector(`[data-am-id="${i}"]`)) as HTMLElement | null)?.click(), id);
  }
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  await sleep(1200);
}

// a box the page redrew away while typing (peoplesoft, salesforce re-render on every change) isn't a failed run:
// the next pass finds it again. anything else is still an error
async function fillText(page: Page, id: string, value: string) {
  try {
    await frameOf(page).fill(`[data-am-id="${id}"]`, value, { timeout: 10_000 });
  } catch (e) {
    if (/detached|Timeout \d+ms exceeded|not attached|not visible/i.test(String((e as Error)?.message ?? e))) throw new Redrawn();
    throw e;
  }
}
// identity providers: their sign-in and recovery pages are never part of a school application here
export const IDP_HOST = /(^|\.)(login\.microsoftonline\.com|login\.live\.com|account\.live\.com|account\.microsoft\.com|accounts\.google\.com|myaccount\.google\.com|appleid\.apple\.com|idmsa\.apple\.com|login\.yahoo\.com|facebook\.com|linkedin\.com|okta\.com|auth0\.com)$/i;
const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.toLowerCase();
  } catch {
    return "";
  }
};

// the portal ended the session: the page is a dead end, not a step to work on
export const DEAD_END = /an error has occurred that has stopped this transaction|(your |the )?session (has )?(timed out|expired)|has timed out due to inactivity|this page has expired|page (is )?no longer (valid|available)/i;

// "this eID is already taken", "username not available" (not an email that's registered already: that account exists)
// a refused sign-in, in the words portals use ("Unknown user ID or password": hec montréal's peoplesoft)
export const LOGIN_REFUSED = /\b(invalid|incorrect|wrong|not recogni[sz]ed|unrecogni[sz]ed|unknown (user|login|e-?mail|account|username|id)|failed|does not exist|doesn't exist|no account|not match|identifiant (inconnu|invalide)|mot de passe (invalide|incorrect))/i;

// the sign-up said the email has an account already (not "Already have an account? Sign in", which every sign-up shows)
export const EMAIL_EXISTS = /\b(e-?mail|email address|courriel)\b[^.!?]{0,80}\b(is |has )?(already )(been )?(registered|in use|used|taken|assigned|associated|linked|on file|exists?)\b|\b(an )?account (with|for|using) (this|that|the) e-?mail( address)? (already )?exists|\b(e-?mail|courriel)\b[^.!?]{0,60}\bdéjà (utilisé|associé|enregistré)/i;

// "too many attempts, try again in 30 minutes", "account temporarily locked" (brandeis)
export const LOCKED = /\b(temporarily (blocked|locked|disabled|suspended)|too many (failed |unsuccessful |login |sign-?in )?(attempts|tries|requests)|account (has been |is )?(temporarily )?(locked|blocked)|try again (in|after) \d+\s*(min|hour)|rate limit(ed)?)\b/i;
export function lockMinutes(text: string): number {
  const m = text.match(/(?:in|after)\s+(\d+)\s*(min|minute|hour|hr)/i);
  if (!m) return 30;
  const n = Number(m[1]) * (/^h/i.test(m[2]) ? 60 : 1);
  return Math.min(Math.max(n + 2, 5), 24 * 60);
}
// the portal is down for maintenance or erroring for everyone: come back later
export const DOWN = /\b(scheduled maintenance|undergoing maintenance|down for maintenance|temporarily unavailable|service unavailable|503 service|502 bad gateway|504 gateway|site is currently (down|offline|unavailable)|system is (currently )?(unavailable|offline|down))\b/i;
// the intake is closed, or not open yet: nothing the agents can do on the portal until it opens
export const CLOSED = /\b(applications? (are|is) (now )?closed|(application )?deadline (has )?passed|no longer (accepting|taking) applications|not (currently |yet )?(accepting|open for) applications|applications? (will )?(open|opens) (on|in)\b|this (term|intake|program(me)?) is (closed|not available))/i;
// the portal says it already has this application
export const ALREADY_SUBMITTED = /\b(you have already submitted|application (has )?already been submitted|already submitted (an|this|your) application)\b/i;
// ...said of this application, not as advice: "If you have already submitted an application, log in to check it" is on
// the front page of many application sites, and stopped the run there
export function saysAlreadySubmitted(text: string): boolean {
  for (const m of text.matchAll(new RegExp(ALREADY_SUBMITTED.source, "gi"))) {
    const before = text.slice(Math.max(0, m.index - 90), m.index).split(/[.!?:\n]/).pop() ?? "";
    if (!/\b(if|once|when|after|unless|whether|should|in case|applicants who|those who|students who)\b/i.test(before)) return true;
  }
  return false;
}
// an upload box that only takes PDF, said in words
export const PDF_ONLY = /\b(only pdf|pdf (files? )?only|must be (in )?(a )?pdf|upload (a |your )?pdf|accepted (file )?(format|type)s?:? pdf\b(?!\s*,)|file type (is )?not (allowed|supported|accepted)|invalid file (type|format))/i;
// a name the portal's file check will take: plain letters, numbers, dots, dashes; at most 60 characters
export function safeFileName(name: string): string {
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot).toLowerCase().replace(/[^a-z0-9.]/g, "").slice(0, 6) : "";
  const base = (dot > 0 ? name.slice(0, dot) : name).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/_+/g, "_").replace(/^[_.]+|[_.]+$/g, "");
  return `${(base || "document").slice(0, 60 - ext.length)}${ext}`;
}
// "Add another qualification", "Save and add another job": a repeating section asks for its next entry
export const ADD_ANOTHER = /^(add|save and add|add (an)?other|add new|\+)\s*(another|more|new|an?)?\s*(education|qualification|school|institution|degree|academic|employment|work|job|experience|position|employer)\b|^add another$/i;
const entryKind = (label: string): "edu" | "work" | null => (/(education|qualification|school|institution|degree|academic)/i.test(label) ? "edu" : /(employment|work|job|experience|position|employer)/i.test(label) ? "work" : null);

export const USERNAME_TAKEN = /^(?!.*e-?mail).*((user ?name|e-?id|user ?id|login( ?id| ?name)?|account name)\b.{0,60}\b(already (been )?(taken|exists?|in use|registered|used)|(is )?(not available|unavailable|taken))|already (taken|in use))/i;

// the box that holds the username on a sign-up form
function usernameBox(s: Snapshot) {
  return s.allFields.find((f) => f.type !== "password" && f.type !== "email" && !/e-?mail/i.test(f.label) && /\b(user ?name|e-?id|user ?id|login ?(id|name))\b/i.test(`${f.label} ${f.name ?? ""}`));
}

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

async function checkBeforeNext(page: Page, state: EngineState): Promise<void> {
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

async function valueOf(page: Page, id: string): Promise<string> {
  return frameOf(page)
    .evaluate((i: string) => String(((window as unknown as { __am?: { byId?(x: string): Element | null } }).__am?.byId?.(i) as HTMLInputElement | null)?.value ?? ""), id)
    .catch(() => "");
}

// "samson.ogunfuwa" -> "samson2.ogunfuwa" (the number before the last name), "samsono" -> "samsono2"
export function withNumber(name: string, n: number): string {
  const dot = name.lastIndexOf(".");
  if (dot > 0) return `${name.slice(0, dot).replace(/\d+$/, "")}${n}${name.slice(dot)}`;
  return `${name.replace(/\d+$/, "")}${n}`;
}

class Redrawn extends Error {
  constructor() {
    super("the page redrew the box while it was being filled");
  }
}

// bilingual portals label buttons "Log in / Ouvrez une session": match on the first language
const clean = (l: string) => l.replace(/[\u2190-\u21ff\u2794-\u27bf›»<>←→]+/g, " ").split(/\s+\/\s+|\s+\|\s+/)[0].replace(/\s+/g, " ").trim();
// a link back to the page we're on ("Apply Now" in the menu of the apply page) goes nowhere: skip it
const here = (u: string) => u.replace(/#.*$/, "").replace(/\/$/, "");
const goesSomewhere = (s: Snapshot, b: { href?: string }) => !b.href || /^javascript:/i.test(b.href) ? true : here(b.href) !== here(s.url);
const find = (s: Snapshot, re: RegExp, linksOnly = false) => s.buttons.find((b) => re.test(clean(b.label)) && (!linksOnly || b.link) && goesSomewhere(s, b));

// "Create account" is often a tab or a link back to the same page (href="#", a javascript toggle): those count
// here, unlike in the general finder, which skips links that go nowhere
const findCreate = (s: Snapshot) => s.buttons.find((b) => CREATE.test(clean(b.label)));
const findForgot = (s: Snapshot) => s.buttons.find((b) => clean(b.label).length <= 60 && FORGOT.test(clean(b.label)));

// the best link toward starting an application on a school or program page, or nothing worth following
export function bestApply(s: Snapshot, visited: string[] = []): Snapshot["buttons"][number] | undefined {
  let best: { b: Snapshot["buttons"][number]; score: number } | undefined;
  for (const b of s.buttons) {
    const l = clean(b.label);
    if (!l || l.length > 70 || !goesSomewhere(s, b)) continue;
    if (b.href && visited.includes(here(b.href))) continue;
    let score = APPLY_STRONG.test(l) ? 10 : START.test(l) ? 9 : APPLY_WEAK.test(l) ? 3 : 0;
    if (!score) continue;
    if (NOT_APPLY.test(l)) score -= 8;
    if (b.href && /(^|[./])(apply|applygrad|gradapply|admissions?|application|portal|slate|ucas|enligne|register)[./-]/i.test(b.href.replace(/^https?:\/\//, ""))) score += 3;
    if (!best || score > best.score) best = { b, score };
  }
  return best && best.score >= 3 ? best.b : undefined;
}

// a button the page's own text tells the applicant to press ('Remember to "Save Education"', 'click "Add"'),
// visible and not pressed yet on this page
const ASKED_BUTTON = /\b(?:remember to|please|you must|make sure (?:you|to)|click|press|select|use)\s+(?:the\s+)?["“'‘]([^"”'’]{3,40})["”'’]/gi;
export function namedButton(s: Snapshot, state: EngineState): Snapshot["buttons"][number] | undefined {
  const text = s.body.slice(0, 8000) + " " + (s.errors ?? []).join(" ");
  const asked = [...text.matchAll(ASKED_BUTTON)].map((m) => m[1].trim().toLowerCase());
  // "ADDRESS1 is required" with an "Add Address" link on the page: the address is entered through that link
  for (const m of text.matchAll(/\b([a-z]+?)\d*\s+(?:is|are)\s+required\b/gi)) {
    const word = m[1].toLowerCase();
    if (word.length < 4) continue;
    const add = s.buttons.find((b) => new RegExp(`^(add|enter|update|edit)( an?| your| new)? ${word}`, "i").test(clean(b.label)));
    if (add) asked.push(clean(add.label).toLowerCase());
  }
  if (!asked.length) return undefined;
  // once per page, and again after something else was chosen on it: ut dallas asks for "Next" once an existing
  // application is picked, and "Next" pressed before the pick had used up the one press
  const key = `${(state.lastFingerprint ?? "").slice(0, 60)}#${state.navClicks ?? 0}`;
  const done = new Set(state.pressedAsked ?? []);
  const b = s.buttons.find((x) => asked.includes(clean(x.label).toLowerCase()) && !done.has(`${key}|${clean(x.label).toLowerCase()}`) && !DANGEROUS.test(x.label) && !FINAL.test(clean(x.label)));
  if (b) state.pressedAsked = [...done, `${key}|${clean(b.label).toLowerCase()}`].slice(-30);
  return b;
}

const SEC_Q = /\b(security|secret|memorable|challenge)?\s*question\b/i;
const SEC_A = /\b(security|secret|memorable|challenge)?\s*answer\b/i;
// fill a sign-up form's security questions: pick a different question in each list, type the made-up answers.
// returns the ids it filled
// a box for a security answer. "Your answer: Enter your answer to question 3" (calgary) names a question too: it's
// still an answer box, as long as "answer" comes before "question"
export const isSecAnswer = (label: string) => SEC_A.test(label) && (!SEC_Q.test(label) || /\banswer\b[\s\S]*\bquestion\b/i.test(label));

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
// "2000-12-31" in the format the page asks for: a format written out (dd/mm/yyyy, MM-DD-YYYY), or an example date
// whose first number can't be a month ("Example date: 12/31/2000" is month first; "31/12/2000" is day first)
export function dateAs(iso: string, context: string): string {
  const [y, m, d] = iso.split("-");
  const spelled = context.match(/\b(dd|mm|yyyy)([\/.\- ])(dd|mm)\2(yyyy|yy|dd)\b/i);
  if (spelled) {
    const parts = [spelled[1], spelled[3], spelled[4]].map((p) => p.toLowerCase());
    const val = (p: string) => (p === "dd" ? d : p === "mm" ? m : p === "yy" ? y.slice(2) : y);
    return parts.map(val).join(spelled[2]);
  }
  const ex = context.match(/\b(?:example|e\.g\.|eg|format|for example)[^0-9]{0,20}(\d{1,2})([\/.\-])(\d{1,2})\2(\d{4})\b/i);
  if (ex) {
    const first = Number(ex[1]);
    const second = Number(ex[3]);
    if (second > 12) return [m, d, y].join(ex[2]);
    if (first > 12) return [d, m, y].join(ex[2]);
  }
  // peoplesoft (urls with /psc/ or /psp/) reads dates as 12/31/2000 unless the page says otherwise, and checks
  // every box on each of its reloads, so a date in another format errors before the form is even sent
  if (/\/ps[cp]\//i.test(context)) return [m, d, y].join("/");
  return iso;
}

// the page says it couldn't read a date ("does not understand the date you entered. Example date: 12/31/2000"):
// the date boxes that already hold one get typed again, now that the page shows its format
const DATE_COMPLAINT = /(does not understand the date|invalid date|not a valid date|enter a valid date|date (is )?(invalid|in the wrong format)|date format)/i;
function dateRedo(s: Snapshot, already: PageField[]): PageField[] {
  if (!DATE_COMPLAINT.test(`${s.body.slice(0, 4000)} ${(s.errors ?? []).join(" ")}`)) return [];
  const have = new Set(already.map((f) => f.id));
  return s.allFields.filter((f) => f.type === "text" && /\b(date|birth|dob)\b/i.test(f.label) && !have.has(f.id)) as PageField[];
}

// true (and noted) the first time an application is started in this portal; false after that
function markNewApp(state: EngineState, label: string): boolean {
  if ((state.createClicks ?? []).some((c) => NEW_APP.test(c.split("|").pop() ?? ""))) return false;
  state.createClicks = [...(state.createClicks ?? []), `${(state.lastFingerprint ?? "").slice(0, 60)}|${label}`].slice(-30);
  return true;
}

export const VISION_BUDGET = 60; // screenshot steps per run
const VISION_KEYS = new Set(["Enter", "Tab", "Shift+Tab", "Escape", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Space", "Backspace", "Delete", "PageDown", "PageUp", "Home", "End"]);
type AM = { __am: { marks(draw: boolean): Mark[]; clearMarks(): void; sig(): string; at(x: number, y: number): { label: string; tag?: string } | null; selectAt(x: number, y: number, v: string): { chose?: string; options?: string[] } | null } };

// the eyes and hands: look at the page as a person would (with numbered marks on everything clickable) and take up
// to `max` small steps toward `goal`. what's typed comes from the fill sheet only; clicks are checked against what's
// under the pointer; after each step the engine notes whether the screen changed, so the next look can adapt.
async function visionLoop(page: Page, deps: EngineDeps, state: EngineState, goal: string, empty: string[], max = 10): Promise<{ acted: boolean; outcome?: Outcome }> {
  if (!deps.see || !page.screenshot || !page.mouseClick) return { acted: false };
  let acted = false;
  let idle = 0; // steps in a row that changed nothing
  const log = (t: string) => (state.visionHistory = [...(state.visionHistory ?? []), t].slice(-14));
  const main = page.mainFrame();
  const sig = () => main.evaluate(() => (window as unknown as AM).__am.sig(), undefined).catch(() => "");
  const budget = deps.visionBudget ?? VISION_BUDGET;
  for (let i = 0; i < max && (state.visionCalls ?? 0) < budget && idle < 3; i++) {
    if (deps.shouldStop?.()) break;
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
          const r = (await main.evaluate((p: { x: number; y: number; v: string }) => (window as unknown as AM).__am.selectAt(p.x, p.y, p.v), { x, y, v: v! }).catch(() => null)) as { chose?: string; options?: string[] } | null;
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
async function fillHard(page: Page, deps: EngineDeps, state: EngineState): Promise<{ filled: number; empty: PageField[]; outcome?: Outcome }> {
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

// stopped because the application already on the portal is for another program (ut dallas: an MS/MBA application,
// 480 stops). the agents never start a second one by themselves: they ask once, and a yes lets them start it
// (or for another term: mcgill's application was for fall 2027, the programme's intake is summer 2027)
export const WRONG_PROGRAM = /\b(is for|for the|belongs to)\b.{0,80}\b(not|rather than|instead of)\b|\b(wrong|different|another|other) (program|programme|degree|course|application|term|intake|cycle|semester|session)\b|\bnot (the|for) (right|correct|same) (program|programme|degree|course|term|intake|cycle)\b/i;
const NEW_APP_QUESTION = "The application already started on this portal looks like it's for a different program or term. Should the agents start a new application for the program and term you're applying to?";
function askAboutNewApp(r: { outcome: Outcome; state: EngineState; filled: number }) {
  const st = r.state;
  if (r.outcome.kind !== "needs_you" || r.outcome.reason === "question" || !st.newAppBlocked || st.newAppAllowedUsed) return r;
  if (!WRONG_PROGRAM.test(`${r.outcome.note} ${(st.navHistory ?? []).slice(-4).join(" ")}`)) return r;
  ask(st, { id: "new-application", label: NEW_APP_QUESTION, type: "radio", options: ["Yes", "No"] } as PageField, "start_new_application");
  return { ...r, outcome: { kind: "needs_you" as const, reason: "question" as const, note: "the application already on this portal seems to be for another program: answer whether the agents should start a new one" } };
}

// the page about to be submitted names another term than the one being applied for (mcgill's application was
// started for fall 2027; the programme admits for summer 2027): never submitted as it is. pure.
export function otherTerm(body: string, want: Term | null): Term | null {
  if (!want) return null;
  const near = termsIn(body.slice(0, 30_000)).filter((t) => Math.abs(t.year - want.year) <= 1);
  if (!near.length || near.some((t) => t.season === want.season && t.year === want.year)) return null;
  return near[0];
}

// the page about to be submitted names another term: a problem for the last look before Submit (held once; Try again
// submits it as it is). when the applicant said yes to a new application, back to the portal's front page to start it
async function termCheck(page: Page, deps: EngineDeps, state: EngineState, body: string): Promise<{ problem?: string; restarted?: boolean }> {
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

export async function runEngine(page: Page, deps: EngineDeps, state: EngineState, budgetMs: number): Promise<{ outcome: Outcome; state: EngineState; filled: number }> {
  const end = Date.now() + budgetMs;
  // a Submit pressed before this run, with no confirmation since (a confirmation ends the application's runs)
  state.submitEarlier = !!state.submitClicked;
  // a page that redraws a box mid-fill starts the pass again from a fresh look, a few times at most
  for (let i = 0; i < 8; i++) {
    try {
      const r = await runPass(page, deps, state, Math.max(0, end - Date.now()));
      // waiting (for a code, a reset email, a site that's down) comes back to the same page on purpose. counted as "the page
      // won't move on", three one-minute looks for an email ended the run as "the portal didn't accept this page", the
      // commonest stop of all (33 in the six weeks to 22 dec 2026)
      if (r.outcome.kind === "wait") {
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
    if (state.totalSteps > 1500) return { outcome: { kind: "needs_you", reason: "stuck", note: "the agents have been through this portal hundreds of pages without finishing; please check where it stands" }, state, filled };
    await page.waitForLoadState("domcontentloaded").catch(() => {});
    await sleep(800);
    let s = await snap(page);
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
    // going round a few pages with the same boxes empty each time: ask about those boxes (or hand over) instead
    if (s.fingerprint && state.samePageCount === 0) {
      const at = `${s.fingerprint.slice(0, 80)}#${s.fields.length}`;
      state.ring = [...(state.ring ?? []), at].slice(-12);
      const keep = new Set(state.ring);
      state.ringFields = Object.fromEntries(Object.entries({ ...(state.ringFields ?? {}), [at]: s.fields.slice(0, 8).map((f) => ({ label: f.label, type: f.type, options: f.options?.slice(0, 40), required: f.required })) }).filter(([k]) => keep.has(k)));
      const round = goingRound(state.ring);
      const mark = round?.join("|");
      if (round && mark && !(state.roundsAsked ?? []).includes(mark)) {
        state.roundsAsked = [...(state.roundsAsked ?? []), mark].slice(-6);
        state.ring = [];
        const left = round.flatMap((k) => state.ringFields?.[k] ?? []).filter((f) => !/\boptional\b|facultati/i.test(f.label));
        const unknown = left.filter((f) => !deps.hasValue?.(f.label) && !notAQuestion(state, f as PageField));
        if (unknown.length) {
          for (const f of unknown) ask(state, f as PageField);
          state.navHistory = [...(state.navHistory ?? []), `went round ${round.length} pages: asking about ${unknown.length} box${unknown.length === 1 ? "" : "es"}`].slice(-12);
          return { outcome: { kind: "needs_you", reason: "question", note: questionNote(state).slice(0, 290) }, state, filled };
        }
        const names = left.map((f) => cleanLabel(f.label, f.options).slice(0, 50)).filter(Boolean);
        return { outcome: { kind: "needs_you", reason: "stuck", note: `the portal keeps going round ${round.length} sections without finishing${names.length ? `; still empty there: ${[...new Set(names)].slice(0, 4).join("; ")}` : ""}. Open the portal, complete those, then choose Try again` }, state, filled };
      }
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
      const notTaken = stillEmpty.filter((f) => deps.hasValue?.(f.label));
      stillEmpty = stillEmpty.filter((f) => !notTaken.includes(f));
      if (notTaken.length && !stillEmpty.length && state.samePageCount < 6) {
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
      if (fix || state.samePageCount >= 6) return { outcome: stop, state, filled };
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
    // sign-in provider. A page there can ask for anything. Reported to the operator for now; with RUNNER_SITE_GUARD
    // set to enforce, nothing is filled there: back to the portal, and stop if it keeps happening
    if (!deps.goal && deps.portalUrl && (deps.siteGuard ?? "report") !== "off" && !onApplicationSite(s.url, deps.portalUrl, state)) {
      const host = hostOf(s.url);
      if (!(state.strayHosts ?? []).includes(host)) {
        state.strayHosts = [...(state.strayHosts ?? []), host].slice(-10);
        await deps.strayed?.(s.url).catch(() => {});
      }
      if (deps.siteGuard === "enforce") {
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

    if (deps.isDone?.(s) && (state.submitClicked || (deps.goal && state.reachedSubmit))) return { outcome: { kind: "submitted", note: "done: the page confirmed it" }, state, filled };

    const kind = classify(s);

    if (kind === "confirmation") {
      if (couldBeSubmitted(state)) return { outcome: { kind: "submitted", note: "portal showed a confirmation" }, state, filled };
      // an "application complete" page we didn't cause: don't claim it
    }
    if (kind === "captcha") return { outcome: { kind: "needs_you", reason: "captcha", note: "the portal is showing a bot check. open the live view and complete it; the runner continues on its own" }, state, filled };
    if (kind === "payment") {
      state.reachedSubmit = true;
      return { outcome: { kind: "needs_you", reason: "payment", note: "payment page: open the live view and pay the fee; the runner confirms the submission after" }, state, filled };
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
          await deps.progress("creating your portal account");
          await click(page, create.id);
          continue;
        }
      }
      let login = await deps.existingLogin();
      if (login && deps.signInYourself?.()) return { outcome: { kind: "needs_you", reason: "login", note: "sign in to the portal yourself (your password manager can fill it in); the agents carry on once you're in" }, state, filled };
      // never create a second account: first look for a login this portal already emailed
      if (!login && deps.loginFromMail) login = await deps.loginFromMail(Date.now() - 60 * 86_400_000);
      if (!login) {
        const create = find(s, CREATE) ?? findCreate(s);
        if (create && !state.triedCreate) {
          await deps.progress("creating your portal account");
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
            await deps.progress("creating your portal account");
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
      await deps.progress("creating your portal account");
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
    if (now.fields.some((f) => f.required)) {
      const h = await fillHard(page, deps, state);
      filled += h.filled;
      if (h.outcome) return { outcome: h.outcome, state, filled };
      // only what the profile doesn't have is a question for the applicant. a box the profile has a value for that the
      // page didn't keep (ut dallas's birthdate) is the portal's doing: the loop guard deals with it, nobody is asked
      const unknown = h.empty.filter((f) => !deps.hasValue?.(f.label) && !notAQuestion(state, f));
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
    const knownBtn = known ? now.buttons.find((b) => clean(b.label).toLowerCase() === known.toLowerCase() && !DANGEROUS.test(b.label) && !FINAL.test(clean(b.label))) : undefined;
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

const DETAIL: Record<string, string> = {
  date_of_birth: "date of birth", dob_month: "date of birth", dob_day: "date of birth", dob_year: "date of birth",
  phone: "phone", address_line1: "address", address_line2: "address", city: "city", state: "state/province",
  postal_code: "postal code", country: "country", gender: "gender", citizenship: "citizenship",
};
export function missingNote(keys: string[]): string {
  const labels = [...new Set(keys.map((k) => DETAIL[k] ?? (k.startsWith("rec") ? "recommenders" : k.startsWith("edu") ? "education history" : k.startsWith("work") ? "work history" : k.replace(/_/g, " "))))];
  return labels.length ? `add your ${labels.slice(0, 4).join(", ")} in Profile, under Details for application forms, then choose Try again` : "";
}

const EMAILED_LINK = /(received|sent you|we('ve| have) sent|check your) (an )?e-?mail (containing|with) a link|link to (allow you to )?(complete|continue|return to|resume|finish) (the|your) (form|application)|resume (your|the) application (from|using) the link/i;
// inside the application: signed in, an account made, or a page of its questions filled. before that a "Submit"
// is something else's (a newsletter box, a search, a feedback form on an information page): ku leuven, nov 2026,
// held a master's applicant at the doctoral instructions page as if it were the review before submitting
export const insideApplication = (state: Pick<EngineState, "signedIn" | "accountAt" | "formPages">) => !!(state.signedIn || state.accountAt || (state.formPages?.length ?? 0) > 0);
// boxes that belong to a form someone fills in, not a newsletter sign-up or a site search
export const realFields = (s: Pick<Snapshot, "allFields">) => s.allFields.filter((f) => f.type !== "search" && f.type !== "hidden" && f.type !== "checkbox" && !/\b(search|newsletter|subscribe|stay (informed|in touch|updated)|updates|keep me posted)\b/i.test(f.label)).length;
// buttons for another kind of applicant, kept from the navigator. pure, so it's tested
export const forThisLevel = <B extends { label: string }>(buttons: B[], level?: Level) => (!level || level === "other" ? buttons : buttons.filter((b) => !wrongAudience(b.label.replace(/\s+/g, " ").trim(), level)));
// nothing on the page yet: no words to speak of, no boxes, no buttons (a site still drawing itself)
export const isBlank = (s: Pick<Snapshot, "body" | "allFields" | "buttons">) => {
  const text = s.body.replace(/\s+/g, " ").trim();
  return !s.allFields.length && !s.buttons.length && (text.length < 3 || /^(loading|please wait|one moment|just a moment)\W*$/i.test(text));
};
// a page of the application itself (several real questions), not a landing or "resend my link" page
export const insideForm = (s: Pick<Snapshot, "fields">) => s.fields.filter((f) => f.type !== "search" && !/\bsearch\b/i.test(f.label)).length >= 3;
export const NAV_BUDGET = 30; // model-driven steps per run
const NEW_APP = /\b(start|create|begin) (a )?new application\b|\bnew application\b/i;
const DANGEROUS = /\b(pay|payment|checkout|delete|remove|withdraw|cancel (my |the )?application|deactivate|unsubscribe|sign out|log ?out)\b/i;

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
      return hostRoot(new URL(u).hostname);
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
async function stuckStep(page: Page, deps: EngineDeps, s: Snapshot, state: EngineState, why: string, fallback: Outcome): Promise<Outcome | null> {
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
async function mailedCode(deps: EngineDeps, since: number, end: number) {
  const until = Math.min(Date.now() + (deps.mailWaitMs ?? 0), end - 30_000);
  for (;;) {
    const v = await deps.verification(since);
    if ((v && (v.code || v.link)) || Date.now() + 10_000 > until || deps.shouldStop?.()) return v;
    await sleep(10_000);
  }
}

const SEND_CODE = /^(send|get|request|email me)( me)?( a| an| the| my)?( new)?( e-?mail)?( verification| security| one[- ]time| access| confirmation)? code$/i;
const CHECK_CODE = /^(verify|confirm|check|submit)( (my|the|this))?( e-?mail)?( verification)?( code)?$/i;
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
async function resetStep(page: Page, deps: EngineDeps, s: Snapshot, state: EngineState): Promise<Outcome | "continue" | null> {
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
  const picked = await frameOf(page)
    .evaluate((v: string) => (window as unknown as { __am: { pickOption(v: string): string | null } }).__am.pickOption(v), option)
    .catch(() => null);
  if (!picked) await page.pressKey?.("Escape").catch(() => {});
  return !!picked;
}

const DATE_BOX = /\b(date|birth|birthdate|dob|d\.o\.b)\b/i;
const DATE_VALUE = /^(\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|[A-Za-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2} [A-Za-z]{3,9}\.? \d{4})$/;

async function applyFills(page: Page, deps: EngineDeps, fields: PageField[], state?: EngineState): Promise<number> {
  const safe = fields.filter((f) => !NEVER_FILL.test(`${f.label} ${f.name ?? ""}`));
  if (!safe.length) return 0;
  await readAriaOptions(page, safe);
  return applyList(page, deps, safe, await deps.map(safe), state);
}

// put a list of decisions on the page. search-as-you-type boxes get typed into, then the match is picked.
async function applyList(page: Page, deps: EngineDeps, safe: PageField[], fills: Fill[], state?: EngineState): Promise<number> {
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
        const picked = await frameOf(page).evaluate((v: string) => (window as unknown as { __am: { pickOption(v: string): string | null } }).__am.pickOption(v), f.value).catch(() => null);
        if (picked) n++;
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

// wait until the page stops changing: no DOM changes for 700ms (5s at most). a form that posts back on every
// choice redraws itself a moment later, and typing before that is lost
async function settle(page: Page) {
  await sleep(300);
  await frameOf(page)
    .evaluate(
      (max: number) =>
        new Promise<boolean>((done) => {
          let last = Date.now();
          const start = last;
          const mo = new MutationObserver(() => (last = Date.now()));
          mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
          const t = setInterval(() => {
            if (Date.now() - last > 700 || Date.now() - start > max) {
              clearInterval(t);
              mo.disconnect();
              done(true);
            }
          }, 100);
        }),
      5000,
    )
    .catch(() => {});
  await page.waitForLoadState("domcontentloaded").catch(() => {});
}

// account terms: covered by the applicant's signed authorization to create the account
async function acceptTerms(page: Page, s: Snapshot) {
  for (const f of s.fields.filter((x) => x.type === "checkbox" && TERMS.test(x.label))) {
    await frameOf(page).evaluate((id) => (window as unknown as { __am: { apply(f: unknown): boolean } }).__am.apply({ id, action: "check" }), f.id).catch(() => {});
  }
}
