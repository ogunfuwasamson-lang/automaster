// most universities run their application on one of a handful of systems. each has its own way of moving through:
// a short playbook per system, given to the navigator when the page is one of them. dependency-free: the chrome
// extension bundles the engine, and this goes with it.

export type Platform =
  | "slate" | "peoplesoft" | "liaison_cas" | "collegenet" | "salesforce" | "ellucian" | "applyyourself" | "ucas" | "dreamapply" | "kira" | "sits" | "studielink" | "uni_assist"
  | "hisinone" | "campusonline" | "etudes_en_france" | "ecandidat" | "studyinfo" | "osiris" | "ouac" | "common_app" | "universityadmissions" | "workday" | "sm_apply";

// one site that many schools take applications through: its address never has a school's name in it
export const SHARED: Platform[] = ["liaison_cas", "studielink", "uni_assist", "ucas", "dreamapply", "kira", "etudes_en_france", "studyinfo", "ouac", "common_app", "universityadmissions"];

const SIGNS: [Platform, RegExp, RegExp?][] = [
  // [platform, url, page text]
  ["liaison_cas", /liaisoncas\.com|\.liaisonedu\.com|cas\.liaison|cas\.myliaison\.com/i, /\b(gradcas|businesscas|liaison international)\b/i],
  ["studielink", /studielink\.nl/i, /\bstudielink\b.*\b(enrol|inschrijving|verzoek tot inschrijving)/i],
  ["uni_assist", /uni-assist\.de|my\.uni-assist/i, /\bmy ?assist\b/i],
  ["sits", /sits\.urd|\/urd\/sits|siw_(ipp|lgn|portal|sso)|e-?vision/i, /\b(e:vision|tribal sits)\b/i],
  // not "/admissions/apply": that is any school's how-to-apply page (bu.edu, umass.edu, vt.edu), and it made an
  // information page with a sign-in link in its menu count as an ellucian portal. before slate: an ellucian recruit
  // address (/Apply/Account/Login) would otherwise read as slate's
  ["ellucian", /bwskalog|bwskwpro|elluciancrmrecruit|ellucian/i, /\bellucian\b/i],
  ["slate", /\/apply\/(\?|frm|portal|status|login|account|page)|\/register\/|technolutions|\/account\/(login|register|reset)\?r=/i, /\b(powered by slate|technolutions)\b/i],
  ["peoplesoft", /\/ps[cp]\/|\/psp\/|peoplesoft|\/EMPLOYEE\/|\/CAMPUS\/HRMS|psc\/.*\/c\//i, /\b(peoplesoft|oracle)\b.*\b(campus|self service)\b/i],
  ["collegenet", /collegenet\.com|applyweb\.com|\/cgi-bin\/WebObjects/i, /\bcollegenet\b/i],
  ["salesforce", /\.my\.site\.com|\.force\.com|salesforce-sites|\/s\/(application|login)/i, /\blightning\b/i],
  ["applyyourself", /applyyourself\.com|hobsons|radius\.hobsons|apply\.\w+\.edu\/ayapp/i, /\bapply ?yourself\b/i],
  ["ucas", /ucas\.com/i],
  ["dreamapply", /dreamapply\.com/i, /\bdreamapply\b/i],
  ["kira", /kiratalent\.com/i],
  // known by their address alone: their names turn up on schools' information pages too
  ["etudes_en_france", /pastel\.diplomatie\.gouv\.fr\/etudesenfrance/i],
  ["ecandidat", /\/\/ecandidat[.-]|\/ecandidat(\/|$|\?|#)/i],
  ["studyinfo", /\/\/(www\.)?(opintopolku|studyinfo|studieinfo)\.fi\/(hakemus|oma-opintopolku)/i],
  ["ouac", /\.ouac\.on\.ca\/(?!guide|planning|docs|help|videos|statistics)/i],
  ["common_app", /\/\/(apply|login)\.commonapp\.org/i],
  ["universityadmissions", /\/\/(www\.)?(universityadmissions|antagning)\.se\/(intl|se)\//i],
  ["hisinone", /\/qisserver\/|\/\/hisinone[.-]|\/pages\/(cs\/sys\/portal|startflow)/i],
  ["campusonline", /\/ee\/ui\/ca2\/|\/pl\/ui\/\$ctx|\/wbOnlineApplication/i],
  ["osiris", /\/\/osiris[.-]|\/osiris_(student|aanmeld)|osiris(student|aanmeld)/i],
  ["workday", /\.myworkday(site)?\.com/i],
  ["sm_apply", /\.(smapply\.(io|org)|fluidreview\.com)/i],
];

export function platformOf(url: string, text = ""): Platform | null {
  for (const [p, u, t] of SIGNS) if (u.test(url) || (t && t.test(text.slice(0, 6000)))) return p;
  return null;
}

export const PLAYBOOK: Record<Platform, string> = {
  slate: `this portal runs on Slate. accounts: "Create an account" takes email, name and birthdate, then emails a temporary PIN or link (wait for the email). the first page after signing in lists applications: "Start New Application", then pick the application type, then the term, then "Create Application". the form is several pages; each ends with "Continue" (or "Save and Continue"); the left or top menu lists the pages. required questions show a red asterisk; the page won't move on until they're answered. "Review" or "Submit Application" is the last page, and the submit button is on it.`,
  peoplesoft: `this portal runs on PeopleSoft (Campus Solutions). code fields (country, state, school, program) have a magnifying-glass "Look up" link next to them: open it, search, and pick from the list. pages move with "Next" or "Save" at the bottom, sometimes a numbered step list at the top. dates are MM/DD/YYYY. after many changes the page reloads itself: wait for it. pop-up messages need "OK". the last step is usually "Application Summary" or "Submit Application" with a submit button.`,
  liaison_cas: `this portal is a Liaison CAS (GradCAS, BusinessCAS...). the order matters: first "Add Program" and choose the program and term, then fill the four quadrants (Personal Information, Academic History, Supporting Information, Program Materials). each section has its own "Save and Continue". transcripts are often entered course by course. submit from the "Submit Application" tab at the top once every quadrant shows complete.`,
  collegenet: `this portal runs on CollegeNET. the application's pages are listed in a side panel; each page ends with "Save and Continue" or "Next Page". the last page has a "Submit" button after a certification checkbox.`,
  salesforce: `this portal runs on Salesforce (Lightning). dropdowns are buttons that open a list: click, then click the option. dates are typed key by key in the format shown. sections are tabs or accordions: open each one. "Next" or "Save & Next" moves on; the submit button is on the last tab.`,
  ellucian: `this portal runs on Ellucian (Banner or Recruit). sign up with "Create Account", then "Start a new application" or "Fill Out Application", choose the application type and term. a checklist of sections follows; open each one, complete it, "Continue". "Application is complete" or "Submit" on the checklist finishes it.`,
  applyyourself: `this portal runs on ApplyYourself (Hobsons). after signing in, open the application; the "Navigation Menu" lists sections. complete each section and "Save and Continue". the last section is "Review & Submit" with the submit button.`,
  ucas: `this is UCAS. undergraduate applications to UK universities go through the UCAS Hub, not a school portal, and the agents don't submit through it. hand off with a note that this program applies through UCAS.`,
  dreamapply: `this portal runs on DreamApply. sections are in the left menu (Profile, Contacts, Education, Languages, Courses, Documents, Submit); fill each and "Save". choose the program under "Courses". "Submit" is the last menu item.`,
  kira: `this is a Kira Talent video or written assessment. it is timed and recorded: never start it. hand off: the applicant takes it themselves.`,
  sits: `this portal runs on SITS e:Vision (many UK and Irish universities). new applicants "Register" or "Create an account" with email, name and date of birth; an activation link is emailed. after signing in, "Apply" or "Start a new application", search the course, and pick the entry year and mode (full-time). the application is a list of sections with a status each (Incomplete, Complete): open each incomplete one, fill it, "Save and continue" or "Next". "Submit" appears once every section shows complete.`,
  studielink: `this is Studielink, the Dutch national enrolment system. Dutch universities ask for a Studielink enrolment first: create a Studielink account (email, name, date of birth, nationality), confirm the email, then "Add enrolment" and choose the university, the programme and the start date. after that the university emails a link to its own portal, where the documents go. never leave Studielink for DUO (student finance) or other government sites: they are not part of the application.`,
  uni_assist: `this is uni-assist (My assist), which checks international applications for many German universities. "Register" with email and password, confirm the email, fill in personal details, then "Search for a programme", pick the university and programme and "Add to applications". upload the documents under each application, then "Submit". uni-assist charges its own fee at the end: stop there.`,
  // from here on, each says only what the system's own or a university's applicant guide says (the source is above it)
  // haw-hamburg.de "Bewerbung Schritt für Schritt", htwg-konstanz.de "Instructions Registration Application Portal", hawk.de
  hisinone: `this portal runs on HISinOne (many German universities). new applicants register ("Jetzt registrieren" / "Applicants"), then type the code from the email or open its link to activate the account; the email also gives the username. after signing in, choose the semester, then "Bewerbung starten" (start application). at the end check the entries, tick the box and press "Antrag abgeben": that submits the application. some programmes first need an applicant number from hochschulstart.de: hand off for that one.`,
  // tum.de "Online Application Bachelor or Master"
  campusonline: `this portal runs on CAMPUSonline (TUM and many Austrian universities). one account per person; a wizard leads through the application page by page. each degree programme is a separate application. documents go up as PDF, a translation in the same file as its original. the last page is a preview: ticking its box and pressing "Send" submits the application, "Cancel" doesn't.`,
  // campusfrance.org (Nigeria) "Applying with the EEF Procedure"
  etudes_en_france: `this is Études en France, the French government's site for students from countries with a Campus France office. the account is activated from an emailed link. the application is one file for up to seven programmes: "Fill out the application" (personal details, photo, passport, each year of study with its documents, languages), then "Fill out the program cart" to search and add programmes, with a motivation for each. the passport is the applicant's own to upload. "Submit" on the home page sends the file to Campus France, who check it, then ask for their fee and an interview: stop after submitting.`,
  // umontpellier.fr eCandidat "documentation candidat"
  ecandidat: `this portal runs on eCandidat (French universities). "Créer un compte", then open the emailed link to confirm it within a few days or the account is deleted. fill the profile tabs, "Enregistrer" then "Suivant" on each (someone without a French baccalauréat ticks that they have none, or picks "titre étranger admis en équivalence"). then "Candidature", "Nouvelle candidature", choose the programme and confirm. add each required document, then "Transmettre ma candidature": that submits it.`,
  // opintopolku.fi "How to fill in the application form"
  studyinfo: `this is Studyinfo (Opintopolku), Finland's national application site. no account is needed, but the form can't be saved half done: answer every required question, then send it. attachments are asked for from the answers given, each with its own deadline, and can be added later. a confirmation email has a link to edit the application. non-EU applicants pay a fee within seven days of sending: stop there.`,
  // uu.nl "Application procedure", ru.nl "Admission and application"
  osiris: `this portal runs on OSIRIS (Dutch universities). the sign-in arrives by email a day or two after enrolling in Studielink: without one, the Studielink enrolment comes first. fill in the questions and upload each document as a PDF, which may have to be under 2 MB. the application fee, or asking to be excused from it, comes at the end: stop there.`,
  // ouac.on.ca "Undergraduate: how to apply", "Review and payment"
  ouac: `this is OUAC, Ontario's application centre. "Log In | Apply", then "Create My Account", and verify the email: nothing can be submitted before that. choose "Undergraduate", complete every section, add programmes under the choices (at most three at one university). the review page lists errors to fix and the total to pay. "I Verify and Agree" after the applicant's declaration, then "Pay Now", submits it: stop before "I Verify and Agree" for the final check, and at the payment.`,
  // commonapp.org "Application guide for first-year students", appsupport.commonapp.org
  common_app: `this is the Common App. each college has its own questions besides the shared ones. "Review and Submit" makes a PDF of the whole application to check, then sends the applicant to pay (international applicants through Flywire), then back to sign, date and press "Submit". paying isn't submitting: it's only in after that last Submit.`,
  // su.se, lunduniversity.lu.se, umu.se "How to apply"
  universityadmissions: `this is universityadmissions.se, Sweden's national application site. create an account with the login icon at the top right, search for each programme and add it, put them in order of preference (at most four master's programmes), and submit. documents are uploaded to the account as scans of the originals. non-EU applicants pay an application fee: stop there.`,
  // uaptc.edu "Student Workday setup"
  workday: `this portal runs on Workday. dropdowns are buttons that open a list, and search boxes only search on Enter. a new application is a series of pages; the last has a terms box to tick and "Submit". afterwards it shows under "Your Applications" with anything still needed.`,
  // help.surveymonkey.com "Completing an Application FAQ"
  sm_apply: `this portal runs on SurveyMonkey Apply (scholarships and some schools). verify the email first: a banner has the link. an application is a list of tasks: on the last page of each, "Mark as Complete" (it can be opened again until the application is submitted). then "Review & Submit" and "Submit Your Application".`,
};

// how each system's accounts work: where the create-account and sign-in pages are, and what the portal sends to
// confirm the email. used when the usual buttons aren't on the page (slate hides "create an account" behind a
// link on its login page; salesforce sites keep it at /s/login/SelfRegister)
export type AccountWay = { create: string; signIn: string; confirm: "pin" | "link" | "code" | "none" | "varies" };
export const ACCOUNT: Partial<Record<Platform, AccountWay>> = {
  slate: { create: "Create an account", signIn: "Log in", confirm: "pin" },
  peoplesoft: { create: "Create Account / New User", signIn: "Sign In", confirm: "varies" },
  liaison_cas: { create: "Create an Account", signIn: "Sign In", confirm: "none" },
  salesforce: { create: "Register / Sign Up", signIn: "Log In", confirm: "link" },
  ellucian: { create: "Create Account", signIn: "Log In", confirm: "link" },
  sits: { create: "Register / Create an account", signIn: "Log in", confirm: "link" },
  dreamapply: { create: "Register", signIn: "Log in", confirm: "link" },
  studielink: { create: "Create account", signIn: "Log in", confirm: "code" },
  uni_assist: { create: "Register", signIn: "Log in", confirm: "link" },
  hisinone: { create: "Jetzt registrieren", signIn: "Anmelden", confirm: "code" },
  etudes_en_france: { create: "Create an account", signIn: "Log in", confirm: "link" },
  ecandidat: { create: "Créer un compte", signIn: "Connexion candidat", confirm: "link" },
  ouac: { create: "Create My Account", signIn: "Log In", confirm: "link" },
  // antagning.se "Create an account": a code to the address given finishes it
  universityadmissions: { create: "Create account", signIn: "Log in", confirm: "code" },
};

// the create-account and sign-in pages, worked out from any page of the portal. null when the system has no
// fixed address for them. known: the system, when its page has been read before (slate's front door is a bare "/apply/")
export function accountUrls(url: string, text = "", known: string | null = null): { create?: string; signIn?: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const p = known ?? platformOf(url, text);
  if (p === "slate") {
    // the page to come back to after signing in: the one slate itself names (?r=), else the application's start
    const back = u.searchParams.get("r") ?? `${u.origin}${/\/portal\//.test(u.pathname) ? u.pathname.replace(/(\/portal\/[^/]+).*/, "$1") : "/apply/"}`;
    const r = encodeURIComponent(back);
    return { create: `${u.origin}/account/register?r=${r}`, signIn: `${u.origin}/account/login?r=${r}&cookie=1` };
  }
  if (p === "salesforce") {
    const at = u.pathname.indexOf("/s/");
    const base = `${u.origin}${at > 0 ? u.pathname.slice(0, at) : ""}`;
    return { create: `${base}/s/login/SelfRegister`, signIn: `${base}/s/login/` };
  }
  // one front door for every college and course, as their own guides link to it (commonapp.org; ucas.com "Your guide to the
  // UCAS Hub")
  if (p === "common_app") return { create: "https://apply.commonapp.org/createaccount", signIn: "https://apply.commonapp.org/login" };
  if (p === "ucas") {
    const hub = "https://accounts.ucas.com/account/login?returnUrl=https%3A//www.ucas.com/dashboard%23/";
    return { create: hub, signIn: hub };
  }
  return null;
}

const CONFIRM: Record<AccountWay["confirm"], string> = {
  pin: "it emails a temporary PIN or link to confirm the email; the agents read it from the inbox",
  link: "it emails a link to activate the account; the agents open it from the inbox",
  code: "it emails a code to type in",
  none: "no email confirmation is usually needed",
  varies: "some send an activation email",
};

export function playbookFor(url: string, text = ""): string {
  const p = platformOf(url, text);
  if (!p) return "";
  const a = ACCOUNT[p];
  return a ? `${PLAYBOOK[p]} accounts here: new applicants use "${a.create}", returning ones "${a.signIn}"; ${CONFIRM[a.confirm]}.` : PLAYBOOK[p];
}

// a page, as the same page on every run and for every applicant: host and path with ids and numbers taken out,
// and the page's title. two applicants on the same step of the same portal get the same key
export function pageKey(url: string, title: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "";
  }
  const path = u.pathname
    .toLowerCase()
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g, ":id")
    .replace(/\/\d+(?=\/|$)/g, "/:n")
    .replace(/[^a-z0-9/:._-]+/g, "")
    .slice(0, 120);
  // peoplesoft and slate keep the page in the query (?page=, ?cmd=, PAGE=)
  const q = ["page", "cmd", "PAGE", "tab", "section", "step", "frm"].map((k) => u.searchParams.get(k)).filter(Boolean).join(",").toLowerCase().slice(0, 60);
  const t = title.toLowerCase().replace(/\s+/g, " ").replace(/[^a-z /&-]+/g, "").trim().slice(0, 60);
  return `${u.hostname.replace(/^www\./, "")}${path}${q ? `?${q}` : ""}#${t}`;
}
