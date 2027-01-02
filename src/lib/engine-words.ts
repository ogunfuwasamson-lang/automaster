import { wrongAudience, type Level } from "@/lib/portal-check";
import { applicationPlatform, hostOfUrl, hostRoot, openHosting, sameSite } from "@/lib/site-trust";
// no db and no network of its own: everything outside the page comes in through deps, so the same
// engine runs on vercel against browserbase and in tests against a local chromium.
import { inEnglish } from "@/lib/other-languages";
import { imageOnly, sizeLimit } from "@/lib/upload-limits";
import { termsIn, type Term } from "@/lib/intake";
import { type EngineState, type FileWant, type Snapshot } from "@/lib/engine-types";

// what the words on an application page mean: which kind of page it is, which button does what, what a refusal says.
// Pure: page text in, an answer out, so every rule is tested without a browser

// "Step 3 of 7", "Page 2 / 5", "Section 4 of 9": where the portal says the applicant is in the form
const STEP_OF = /(?:\b(?:step|page|section|part|stage|schritt|seite|abschnitt|partie|paso|p[aá]gina|secci[oó]n|passo|passaggio|fase|sezione|stap|pagina|steg|sida|trin|side|vaihe|krok|strona)|étape)\s+(\d{1,2})\s*(?:of|\/|von|sur|de|di|van|av|af|z|ze)\s*(\d{1,2})\b/i;
export function stepOf(body: string): { at: number; of: number } | null {
  const m = body.slice(0, 4000).match(STEP_OF);
  if (!m) return null;
  const at = Number(m[1]);
  const of = Number(m[2]);
  return of >= 2 && of <= 40 && at >= 1 && at <= of ? { at, of } : null;
}

// what a file must be for this upload box: PDF or a picture (its accept list, or the page said so), and under the
// smallest size limit the box's label, the page or an earlier refusal states
export function fileWant(state: EngineState | undefined, box?: { accept?: string; text?: string }): FileWant {
  const accept = box?.accept ?? "";
  const image = imageOnly(accept);
  const pdf = !image && (!!state?.pdfOnly || (/pdf/i.test(accept) && !/(doc|word|officedocument|\*)/i.test(accept)));
  const limits = [state?.maxBytes ?? null, sizeLimit(box?.text)].filter((x): x is number => !!x);
  return { pdf, image, maxBytes: limits.length ? Math.min(...limits) : null };
}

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
// ox.ac.uk), the portal the finder checked, an application system only schools can use (slate, liaison, collegenet,
// ucas...: by whose address it is, never by what the address looks like: anyone can have a "/register/" page), a
// school's own corner of salesforce or power pages, when it carries the school's name, or a sign-in provider (turned
// back from separately). Pages with no web address (about:blank) have nothing to fill
export function onApplicationSite(url: string, portalUrl: string, state: Pick<EngineState, "portal">): boolean {
  const host = hostOfUrl(url);
  if (!host) return true;
  const own = [portalUrl, state.portal?.ok ? state.portal.url : null].map((x) => hostOfUrl(x)).filter(Boolean);
  if (own.some((h) => sameSite(h, host)) || applicationPlatform(host) || IDP_HOST.test(host)) return true;
  // texas tech's "ttugradschool.my.site.com" from ttu.edu: the first word of the school's own address in the name
  const names = own.filter((h) => !openHosting(h)).map((h) => hostRoot(h).split(".")[0]).filter((n) => n.length >= 3);
  return openHosting(host) && names.some((n) => host.split(".")[0].includes(n));
}

// the application's checklist of sections (slate, liaison's quadrants, ellucian, dreamapply, the uk portals): the
// first one the page still marks as not done. a section once opened twice on a run isn't opened again
const NOT_DONE = /\b(in ?complete|not (yet )?(started|complete[d]?|submitted)|in progress|to do|required|missing|outstanding|0 ?%|action needed|non complété|à compléter|unvollständig|nicht (begonnen|ausgefüllt|vollständig)|in bearbeitung|ausstehend|incomplet|à faire|en cours|incomplet[oa]|pendiente|sin completar|da completare|pendente|onvolledig|niet (ingevuld|gestart)|ofullständig|ikke (påbegyndt|udfyldt|utfylt)|niekompletne|neúplné)(?![\p{L}])/iu;
const DONE_MARK = /(^|\s)(complete[d]?|done|finished|submitted|vollständig|erledigt|abgeschlossen|terminée?|complété|complet|completad[oa]|completo|completat[oa]|voltooid|volledig|klar|udfyldt|utfylt|✓|✔)(\s|$)/i;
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

// three failed tries on one page, and the run ends (founder, 31 dec 2026: an application had gone round a site's news pages
// for three days). a try fails when a page comes back and nothing has moved since it was last in view: no page that's new on
// this run, nobody signed in, nothing uploaded, no step taken that is only ever taken once. pure
export const TRIES = 3;
export function movedBy(st: EngineState): string {
  const n = (x: unknown) => (Array.isArray(x) ? x.length : typeof x === "boolean" ? Number(x) : (x ?? 0));
  return [st.seen, st.signedIn, st.accountAt, st.accountExists, st.triedCreate, st.wentBackToCreate, st.createNext, st.triedMailLogin, st.reset?.stage, st.reset?.tries, st.passwordChanges, st.policyRotations, st.usernameTries, st.signupTries, st.codeTries, st.resumeLinkTries, st.restarts, st.leadBacks, st.offSite, st.strayBacks, st.idpBacks, st.englishTried, st.lookups, st.uploads, st.typedUploads, st.entries?.edu, st.entries?.work, st.sectionsOpened, st.unfolded, st.pressedAsked, st.createClicks, st.questions, st.waits].map(n).join(".");
}
export function failedTries(tries: NonNullable<EngineState["tries"]>, page: string, moved: string): NonNullable<EngineState["tries"]> {
  const was = tries[page];
  return { ...tries, [page]: { n: was && was.at === moved ? was.n + 1 : 0, at: moved } };
}

// an upload box (a document to add) or an essay too long for its box: never a question the applicant can type into
// a portal account's security question or answer box ("Question 3" / "Answer 3", calgary's "Your answer: enter your
// answer to question 3"): the login's made-up answers go there, never a question for the applicant
export const SECURITY_QA = /^\W*(security\s+)?(question|answer)\s*#?\d\W*$|\byour answer\b.{0,40}\bquestion\s*#?\d|\bsecurity (question|answer)|\b(secret|challenge|recovery) (question|answer)/i;

// the one call before a submit button is pressed: once per application (state.reviewed), on the page in view
// review A3: Submit was pressed on an earlier run and no confirmation was seen since (time ran out, the browser went),
// so the application may already be in. Held once for the applicant to check; Try again submits it
export const EARLIER_SUBMIT = "Submit was already pressed on an earlier run, but no confirmation was seen: check the portal and your email for the school's receipt first";
export const pressedBefore = (state: Pick<EngineState, "submitEarlier">, goal?: string) => (state.submitEarlier && !goal ? [EARLIER_SUBMIT] : []);

export const FINAL = /^(submit( (my|the|your))?( application)?|submit (and|&) pay|sign (and|&) submit|submit now|final submit)$/i;
export const NEXT = /^(save (and|&) (continue|next)|next( page| section| step)?|continue( to .{0,30})?|proceed|save (and|&) proceed|go to next|save and go to next|suivant|continuer)\b/i;
export const START = /^(start|begin|continue|resume) (my |an |your |a new |new )?application\b.{0,20}$|^apply( now| online| today| here)?( for (this|the) program.{0,30})?$|^start( here| now)?$|^(how to )?apply to (this|the) program$/i;
export const CREATE = /^((create|register|sign up)( for| an| a| new| my| your)*( account| profile| login| here| e-?id| user ?id| username| applicant account)?|new (user|applicant)s?|first.?time (user|applicant)s?.*|create (a )?login|(get|request) (an? )?(e-?id|account))[?!.]*$/i;
export const SIGNIN = /^(sign in|log ?in|login|continue|next|submit)$/i;
export const CREATE_SUBMIT = /^(create( (an |my )?account)?|register|sign up|continue|submit|next|(set|save|create|update|change|choose) (my |your |a )?password|save|activate( (my )?account)?|finish|complete( registration)?|confirm)$/i;
export const LEAD_PAGE = /request[-_ ]?(more[-_ ])?info(rmation)?|\b(rfi|inquiry|enquiry|enquire|inquire|brochure|newsletter|subscribe|contact[-_ ]us|stay[-_ ]in[-_ ]touch|keep[-_ ]me[-_ ]informed)\b/i;
export const CREATE_LOOSE = /^(create|register|sign ?up|submit|continue|next|proceed|save|activate|finish|complete|confirm|get started|join|request)\b.{0,40}$|\b(create|register)\b.{0,20}\b(account|e-?id|profile|login|user)\b/i;
export const VERIFY_BTN = /^(verify|confirm|submit|continue|next|activate|log ?in|login|sign in)$/i;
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
export const CHANGE_PW = /(change (your )?password|must change|password (has )?expired|choose a new password|changer (votre )?mot de passe|nouveau mot de passe)/i;
const SIGNUP_WORDS = /(create (an |your )?account|register|sign up|new user|confirm password|re-?enter password)/i;
const CHECK_EMAIL = /(check your (e-?mail|inbox)|verify your e-?mail|we('ve| have) sent (you )?(an? )?(e-?mail|code|link)|activation (link|e-?mail)|confirm your e-?mail)/i;
const CODE_LABEL = /(verification|security|confirmation|access|one.?time|activation)?\s*(code|pin|otp|passcode)\b/i;
export const REGISTER_PAGE = /(regist|create.?(an.?)?account|sign.?up|new.?user)/i;
export const LOGIN_LINK = /^(log ?in|login|sign ?in)( here| now)?$|^returning (users?|applicants?)/i;
export const FORGOT = /(forgot|forgotten|reset|lost|recover|change)\b.{0,25}(password|login|details|credentials|pin)|(password|login) (reset|recovery|help)|trouble (signing|logging) in|can'?t (sign|log) ?in/i;
export const RESET_BTN = /^(send|reset|submit|continue|next|request|email me|recover|go|ok|confirm)\b/i;
export const NO_ACCOUNT = /(no (account|user|record)s? (was |were )?(found|exists?|matches|associated)|(not|isn'?t) (found|registered|recogni[sz]ed)|does(n'?t| not) (exist|match)|unknown (user|email|account))/i;
// links that start an application, strongest first. "how to apply" pages are worth opening when nothing better is there.
export const APPLY_STRONG = /^(apply( now| online| today| here| directly)?( for (this|the) (program(me)?|course|degree))?|start (my |an |your |a new |new |the )?application|begin (my |an |your )?application|online application( form| portal| system)?|application (portal|form|system)|apply (via|through|using) .{2,30}|submit (an|your) application|apply to (this|the) (program(me)?|course)|(go to|access) (the )?(online )?application( portal)?)\b/i;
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
// bot walls that stand in front of the whole site (cloudflare, imperva, akamai): a real browser usually gets
// through in a few seconds, a cloud browser often never does
const BLOCK_TITLE = /^(access denied|forbidden|403\b|request (blocked|rejected)|attention required|just a moment|pardon our interruption|are you a (robot|human)|you have been blocked|blocked)/i;
const BLOCK_BODY = /(unusual traffic from your|automated (requests|queries|access)|request (was|has been) (blocked|rejected)|verify (that )?you are (a )?human|checking (if the site connection is secure|your browser before)|enable javascript and cookies to continue|performing security verification|verif(y|ies) (that )?you are not a bot|security service to protect against malicious bots)/i;
export const isBlockPage = (s: Pick<Snapshot, "title" | "body">) => BLOCK_TITLE.test(s.title.trim()) || BLOCK_BODY.test(s.body.slice(0, 800));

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

// can a page that says "submitted" be about this application? only once its own Submit was pressed, its payment page was
// reached, or its last page was read for the final check. "a button called Submit was there" isn't enough: hkust's
// forgot-password form has one too, and the next page with a thank-you on it would have been recorded as a submission
export const couldBeSubmitted = (state: Pick<EngineState, "submitClicked" | "paymentAt" | "reviewHeld" | "signedIn" | "accountAt" | "formPages">) => !!state.submitClicked || (insideApplication(state) && !!(state.paymentAt || state.reviewHeld));
// the number a school gives an application, read from the page that says it's in. never guessed: only what stands right
// after "confirmation number", "your reference is" and the like, with a digit in it, and never a date, a time or a price
const GIVEN = /\b(?:(?:confirmation|reference|application|submission|tracking|applicant|candidate|receipt|registration)\s*(?:number|no\b\.?|id\b|code|ref\b\.?|#)|(?:reference|ref))\s*(?:is\b)?\s*[:#=]?\s*([A-Z0-9](?:[A-Z0-9]|[-_/.](?=[A-Z0-9])){3,27})(?![A-Z0-9])/gi;
export function confirmationNumber(body: string): string | null {
  for (const m of body.matchAll(GIVEN)) {
    const n = m[1];
    const after = body.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 4);
    if (!/\d/.test(n) || /^[a-z]+$/.test(n)) continue;
    if (/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(n) || /^\s*(am|pm|%)\b/i.test(after) || /^(19|20)\d\d$/.test(n)) continue;
    return n;
  }
  return null;
}
// identity providers: their sign-in and recovery pages are never part of a school application here
export const IDP_HOST = /(^|\.)(login\.microsoftonline\.com|login\.live\.com|account\.live\.com|account\.microsoft\.com|accounts\.google\.com|myaccount\.google\.com|appleid\.apple\.com|idmsa\.apple\.com|login\.yahoo\.com|facebook\.com|linkedin\.com|okta\.com|auth0\.com)$/i;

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

export const USERNAME_TAKEN = /^(?!.*e-?mail).*((user ?name|e-?id|user ?id|login( ?id| ?name)?|account name)\b.{0,60}\b(already (been )?(taken|exists?|in use|registered|used)|(is )?(not available|unavailable|taken))|already (taken|in use))/i;

// "samson.ogunfuwa" -> "samson2.ogunfuwa" (the number before the last name), "samsono" -> "samsono2"
export function withNumber(name: string, n: number): string {
  const dot = name.lastIndexOf(".");
  if (dot > 0) return `${name.slice(0, dot).replace(/\d+$/, "")}${n}${name.slice(dot)}`;
  return `${name.replace(/\d+$/, "")}${n}`;
}

// bilingual portals label buttons "Log in / Ouvrez une session": match on the first language. a button in another
// language is read as what it means in English ("Weiter" is "next", "Antrag abgeben" is "submit application")
export const clean = (l: string) => { const t = asWritten(l); return inEnglish(t) ?? t; };
const asWritten = (l: string) => l.replace(/[\u2190-\u21ff\u2794-\u27bf›»<>←→]+/g, " ").split(/\s+\/\s+|\s+\|\s+/)[0].replace(/\s+/g, " ").trim();
// a link back to the page we're on ("Apply Now" in the menu of the apply page) goes nowhere: skip it
export const here = (u: string) => u.replace(/#.*$/, "").replace(/\/$/, "");
export const goesSomewhere = (s: Snapshot, b: { href?: string }) => !b.href || /^javascript:/i.test(b.href) ? true : here(b.href) !== here(s.url);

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
  const b = s.buttons.find((x) => asked.includes(clean(x.label).toLowerCase()) && !done.has(`${key}|${clean(x.label).toLowerCase()}`) && !risky(x.label) && !FINAL.test(clean(x.label)));
  if (b) state.pressedAsked = [...done, `${key}|${clean(b.label).toLowerCase()}`].slice(-30);
  return b;
}

// a page saying it couldn't read a date
export const DATE_COMPLAINT = /(does not understand the date|invalid date|not a valid date|enter a valid date|date (is )?(invalid|in the wrong format)|date format)/i;

export const SEC_Q = /\b(security|secret|memorable|challenge)?\s*question\b/i;
export const SEC_A = /\b(security|secret|memorable|challenge)?\s*answer\b/i;
// fill a sign-up form's security questions: pick a different question in each list, type the made-up answers.
// returns the ids it filled
// a box for a security answer. "Your answer: Enter your answer to question 3" (calgary) names a question too: it's
// still an answer box, as long as "answer" comes before "question"
export const isSecAnswer = (label: string) => SEC_A.test(label) && (!SEC_Q.test(label) || /\banswer\b[\s\S]*\bquestion\b/i.test(label));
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

// stopped because the application already on the portal is for another program (ut dallas: an MS/MBA application,
// 480 stops). the agents never start a second one by themselves: they ask once, and a yes lets them start it
// (or for another term: mcgill's application was for fall 2027, the programme's intake is summer 2027)
export const WRONG_PROGRAM = /\b(is for|for the|belongs to)\b.{0,80}\b(not|rather than|instead of)\b|\b(wrong|different|another|other) (program|programme|degree|course|application|term|intake|cycle|semester|session)\b|\bnot (the|for) (right|correct|same) (program|programme|degree|course|term|intake|cycle)\b/i;

// the page about to be submitted names another term than the one being applied for (mcgill's application was
// started for fall 2027; the programme admits for summer 2027): never submitted as it is. pure.
export function otherTerm(body: string, want: Term | null): Term | null {
  if (!want) return null;
  const near = termsIn(body.slice(0, 30_000)).filter((t) => Math.abs(t.year - want.year) <= 1);
  if (!near.length || near.some((t) => t.season === want.season && t.year === want.year)) return null;
  return near[0];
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
export const DANGEROUS = /\b(pay|payment|checkout|delete|remove|withdraw|cancel (my |the )?application|deactivate|unsubscribe|sign out|log ?out)\b/i;
export const risky = (label: string) => DANGEROUS.test(label) || DANGEROUS.test(clean(label)); // whatever language it's in
