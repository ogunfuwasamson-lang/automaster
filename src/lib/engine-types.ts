import { type PasswordPolicy } from "@/lib/password-policy";
import { type Level } from "@/lib/portal-check";
// no db and no network of its own: everything outside the page comes in through deps, so the same
// engine runs on vercel against browserbase and in tests against a local chromium.
import type { EngineFile } from "@/lib/engine-page";
import type { Fill, PageField } from "@/lib/runner-map";

// the form engine's shapes: what it reads from a page, what it remembers between pages, what it may ask for, and how
// a run can end. Types only

export interface Snapshot {
  url: string;
  title: string;
  lang?: string; // the language the page says it's in
  body: string;
  captcha: boolean;
  payment: boolean;
  confirmation: boolean;
  fingerprint: string;
  fields: (PageField & { autocomplete?: string })[];
  allFields: { id: string; label: string; type: string; name?: string; autocomplete?: string; required?: boolean }[];
  buttons: { id: string; label: string; link: boolean; href?: string; row?: string }[];
  errors?: string[];
  // sections folded shut with empty questions inside
  folded?: { id: string; label: string }[];
}

export interface EngineState {
  // questions whose list was read and has no choice matching the applicant's answer: theirs to settle, from the choices
  unfit?: string[];
  // folded sections opened already (page|heading), so one that won't stay open isn't pressed for ever
  unfolded?: string[];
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
  redraws?: boolean; // this school's forms are drawn again after an answer
  triedMailLogin?: boolean;
  signedIn?: boolean; // a sign-in with the stored login has worked at least once
  missing?: string[]; // fill-sheet keys a portal asked for that the profile doesn't have
  // required portal questions nothing in the profile answers: the interviewer asks the applicant these
  questions?: PortalQuestion[];
  reachedSubmit?: boolean;
  submitClicked?: boolean;
  confirmed?: string; // the number the school's own page gave the application once it was in
  reviewFails?: number; // times the page before Submit couldn't be read against the signed packet (the AI call failed)
  codeAskedAt?: number; // when "Send verification code" was pressed beside an email box
  codeTries?: number; // codes asked for that way on this run
  submitEarlier?: boolean; // Submit was pressed on an earlier run, and no confirmation has been seen since (review A3)
  accountAt?: number; // when the account was created, by the agents or by the applicant (verification emails come after this)
  accountBy?: "them"; // the applicant made it (lib/school-account): sign in, and never make another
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
  englishTried?: string[]; // sites whose English version was asked for, once each
  englishFrom?: string; // the page that was open when it was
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
  // three failed tries on one page end a run (lib/engine-words failedTries). this run's: pages met, how often each came back
  // with nothing moved, and how often in a row the page in view looked exactly the same
  seen?: string[];
  tries?: Record<string, { n: number; at: string }>;
  still?: number;
  lastLook?: string;
  waits?: number; // times a run stopped to wait for something (a code, a site that's down): coming back to the page after that is no failed try
  // milestones the applicant sees (lib/portal-progress): the portal reached, the application's own pages filled,
  // "step 3 of 7" when the portal says it, what was uploaded, the payment page reached
  // join: a new applicant can make an account there; rules: what its sign-up page says about passwords (lib/open-door)
  portal?: { url?: string; ok?: boolean; at?: number; verdict?: string; platform?: string | null; how?: string; join?: boolean; rules?: PasswordPolicy | null };
  formPages?: string[];
  stepOf?: { at: number; of: number };
  uploads?: string[];
  paymentAt?: number;
  sectionsOpened?: string[]; // checklist sections opened this run, by label (each at most twice)
  offSite?: number; // times this run was taken off the portal to an unrelated site (student finance, visas) and went back
  strayHosts?: string[]; // sites not this application's that were reported this run (review A1)
  strayBacks?: number; // times this run went back from such a site (enforce mode)
}
export type FileWant = { pdf?: boolean; image?: boolean; maxBytes?: number | null };

export interface PortalQuestion {
  label: string;
  type: string;
  options?: string[];
  key?: string; // the fill-sheet key it maps to, when we know it (country_of_birth, phone...)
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
  // on a site that isn't this application's (review A1): "enforce" fills nothing there and goes back (the default since
  // the audit of 23 dec 2026: one stray in six weeks of reports), "report" only tells the operator, "off" does neither
  siteGuard?: "off" | "report" | "enforce";
  strayed?(url: string): Promise<void>;
  // is this another site the application may use: the programme's or school's own, or another university's (a joint
  // programme that enrols through a partner)?
  schoolSite?(url: string): Promise<boolean>;
  // the link a portal emailed to continue an application it has started ("we've sent you a link to complete the form")
  resumeLink?(): Promise<string | null>;
  // the value behind a profile field, to tell "the profile doesn't have it" from "the portal wouldn't take it"
  hasValue?(label: string): boolean;
  rotatePassword?(policy?: PasswordPolicy): Promise<Login>;
  // for jobs other than a whole application (a webinar registration, a waiver form): what the job is, and how
  // to tell it's finished. the button that completes it counts as "submit" (still checked with canSubmit).
  goal?: string;
  // the only addresses this job may read or fill (a form from an email: the site the student said yes to)
  allowedSite?(url: string): boolean;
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
