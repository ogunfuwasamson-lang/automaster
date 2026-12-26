// the fill sheet: everything a school's portal asks, answered from the applicant's own data.
// pure (no db) so the runner's mapping is testable. the runner fills ONLY from this sheet:
// anything not here is left for the applicant. government id numbers are never here.
import type { Profile } from "@/lib/profile";
import { levelOf, LEVEL_LABEL } from "@/lib/profile";

import { PORTAL_DETAIL_FIELDS, type PortalDetails, type RecommenderRow } from "@/lib/portal-fields";
import { birthdayProblem } from "@/lib/form-basics";
import { termForDate, isTermAnswer, termLabel } from "@/lib/intake";
import { countryIso, needsVisa, sameCountry } from "@/lib/visa-need";
export { PORTAL_DETAIL_FIELDS, type PortalDetails, type RecommenderRow } from "@/lib/portal-fields";

export interface SheetEssay {
  artifact_id: string;
  title: string;
  prompt: string | null;
  kind: string;
  text: string;
}

export interface SheetFile {
  key: string; // cv, transcript, degree_cert, test_score, essay:<artifact id>
  label: string;
  url: string; // runner api path that serves it
  filename: string;
}

export interface FillSheet {
  application_id: string;
  school: string;
  program: string;
  portal_url: string | null;
  attested: boolean;
  fields: Record<string, string>;
  essays: SheetEssay[];
  files: SheetFile[];
  missing: string[]; // things portals usually need that we don't have
  // answers the applicant gave to portal questions (key "answer:<n>" in fields), matched to fields by question
  answers?: { key: string; question: string }[];
}

const norm = (x: string) => x.toLowerCase().replace(/[^a-z]/g, "");

function splitName(full: string | null | undefined) {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { first: "", middle: "", last: "" };
  if (parts.length === 1) return { first: parts[0], middle: "", last: "" };
  return { first: parts[0], middle: parts.slice(1, -1).join(" "), last: parts[parts.length - 1] };
}

// the study permit or visa a student holds in each country, as portals list it
function studentStatus(country: string): string {
  return ({ CA: "Study Permit", US: "F-1 student visa", GB: "Student visa", AU: "Student visa (subclass 500)", IE: "Student visa (Stamp 2)" } as Record<string, string>)[countryIso(country) ?? ""] ?? "Student visa";
}

const year = (d: string | null) => (d ? d.slice(0, 4) : "");
const month = (d: string | null) => (d && /^\d{4}-\d{2}/.test(d) ? d.slice(5, 7) : "");

export function buildSheet(a: {
  applicationId: string;
  school: string;
  program: string;
  degree: string | null;
  portalUrl: string | null;
  attested: boolean;
  accountEmail: string | null;
  schoolCountry?: string | null;
  profile: Profile;
  details: PortalDetails;
  recommenders: RecommenderRow[];
  essays: SheetEssay[];
  documents: { id: string; kind: string; filename: string }[];
  // the programme's deadline rounds: the term they admit for decides the term applied for (lib/intake)
  deadlines?: { round?: string | null; date?: string | null; notes?: string | null; intake?: string | null }[] | null;
  deadline?: string | null; // the date this application is working to
  // answers to this application's own portal questions that hold only for it (its term or intake)
  appAnswers?: { question: string; answer: string }[];
}): FillSheet {
  const p = a.profile;
  const d = a.details;
  const name = splitName(p.identity.full_name);
  const f: Record<string, string> = {};
  const set = (k: string, v: string | number | null | undefined) => {
    if (v !== null && v !== undefined && String(v).trim() !== "") f[k] = String(v).trim();
  };

  // a detail the applicant confirmed in conversation counts as much as one typed into the form details
  const fact = (re: RegExp) => p.confirmed_facts.find((x) => re.test(x.topic))?.value ?? null;

  // personal
  set("full_name", p.identity.full_name);
  // the legal name as the applicant gave it (exactly as on the passport) beats one split from the full name
  const legal = !!(d.legal_first_name || d.legal_last_name);
  // a name with a digit in it is a typo: left blank, so the agents ask instead of typing it into an account
  const okName = (v: string | null | undefined) => (v && /\d/.test(v) ? null : v);
  set("first_name", okName(legal ? d.legal_first_name : name.first));
  set("middle_name", okName(legal ? d.legal_middle_name : name.middle));
  set("last_name", okName(legal ? d.legal_last_name : name.last));
  set("preferred_name", d.preferred_name || name.first);
  set("email", d.email || a.accountEmail);
  // portals that want a user id as well as an email: the email's local part
  set("username", (d.email || a.accountEmail || "").split("@")[0].replace(/[^a-z0-9._-]/gi, "").slice(0, 30));
  // portals that want the user id built from the name ("eID: first.last", "firstname.lastname")
  const ascii = (v?: string | null) => (v ?? "").normalize("NFKD").replace(/[^a-zA-Z]/g, "").toLowerCase();
  if (f.first_name && f.last_name) {
    set("username_first_last", `${ascii(f.first_name)}.${ascii(f.last_name)}`.slice(0, 30));
    set("username_firstlast", `${ascii(f.first_name)}${ascii(f.last_name)}`.slice(0, 30));
  }
  const phone = d.phone || fact(/\b(phone|mobile)\b/i);
  set("phone", phone);
  // split for portals with a separate dialling-code box: "+234 803 123 4567" -> "+234" and "8031234567"
  const pm = (phone ?? "").replace(/[^\d+]/g, "").match(/^\+(\d{1,3})(\d{6,12})$/);
  if (pm) {
    const cc = DIAL.find((c) => pm[1].startsWith(c)) ?? pm[1].slice(0, 3);
    set("phone_country_code", `+${cc}`);
    set("phone_number", (pm[1] + pm[2]).slice(cc.length).replace(/^0/, ""));
    set("phone_local", `0${(pm[1] + pm[2]).slice(cc.length).replace(/^0/, "")}`);
  }
  // one that can't be right is left out, so the applicant is asked, rather than typed into a school's form
  const dob = (d.date_of_birth && !birthdayProblem(d.date_of_birth) && d.date_of_birth) || fact(/date of birth|birth ?date|\bdob\b/i);
  set("date_of_birth", dob);
  if (dob && /^\d{4}-\d{2}-\d{2}$/.test(dob)) {
    set("dob_year", dob.slice(0, 4));
    set("dob_month", dob.slice(5, 7));
    set("dob_day", dob.slice(8, 10));
  }
  set("gender", d.gender || fact(/\b(gender|sex)\b/i));
  // the passport they named on a card is their citizenship when the profile itself doesn't say
  const citizen = p.identity.citizenship || d.passport_country || null;
  set("citizenship", citizen);
  set("country_of_birth", d.country_of_birth || fact(/(country|place) of birth|birth ?(country|place)|born in/i));
  set("country_of_residence", p.identity.country_of_residence);
  set("address_line1", d.address_line1);
  set("address_line2", d.address_line2);
  set("city", d.city || p.identity.city);
  set("state", d.state);
  set("postal_code", d.postal_code);
  set("country", d.country || p.identity.country_of_residence);
  set("linkedin", d.linkedin);
  set("website", d.website);
  set("nationality", citizen);
  // plain facts that follow from where they live and what they speak, for the yes/no questions forms ask
  const lives = (d.country || p.identity.country_of_residence || "").trim();
  if (lives) set("lives_in", lives);
  const firstLang = d.first_language || fact(/(first|native|mother).{0,10}(language|tongue)/i);
  if (firstLang) set("english_first_language", /^english\b/i.test(firstLang.trim()) ? "Yes" : "No");
  // "language spoken most often at home" when they only gave a first language
  set("home_language", d.home_language || firstLang);
  // "do you hold an English language qualification?": yes with a score on file, no when they're going by a
  // medium-of-instruction letter and have no test; otherwise unknown and the form's question goes to them
  const engTest = p.tests.find((t) => /^(TOEFL|IELTS|Duolingo)$/.test(t.name) && t.status === "taken" && t.score);
  if (engTest) set("has_english_test", "Yes");
  else if (p.english.route === "waiver" && !p.tests.some((t) => /^(TOEFL|IELTS|Duolingo)$/.test(t.name) && t.status !== "not_planned")) set("has_english_test", "No");
  // everything else on the profile details (languages, background, family, activities, the yes/no questions):
  // offered under its own key, so a form question about it is filled without asking
  for (const fd of PORTAL_DETAIL_FIELDS) if (!(fd.key in f) && fd.key !== "date_of_birth") set(fd.key, /^(legal_.*_name|preferred_name)$/.test(fd.key) ? okName(d[fd.key]) : d[fd.key]);

  // the application itself
  set("program", a.program);
  set("degree", a.degree);
  set("level", LEVEL_LABEL[levelOf(p)]);
  // the term applied for: the applicant's, unless the programme only starts in another one (mcgill's summer MMA)
  const intake = termForDate(a.deadlines, p.goals.target_term, a.deadline);
  set("entry_term", intake.term ? termLabel(intake.term) : p.goals.target_term);
  if (intake.term) {
    set("entry_season", intake.term.season);
    set("entry_year", intake.term.year);
  }
  set("field_of_interest", p.goals.fields?.join(", "));
  // "are you applying yourself or using an agent?" is theirs to answer (applying_as, in their details): schools don't
  // agree on whether help like Ivyward's counts
  // one address on file: "is your mailing address different from your permanent one?" is No, "the same?" is Yes
  set("mailing_differs", "No");
  set("mailing_same", "Yes");
  // "do you have a mcgill id number / student number?": only if they studied there before
  const studiedHere = (p.education ?? []).some((e) => e.institution && a.school && norm(e.institution).includes(norm(a.school).split(" ").filter((w) => w.length > 3)[0] ?? "\u0000"));
  set("has_school_id", studiedHere ? "" : "No");
  // quebec's permanent code (code permanent) is issued to people who studied in quebec
  set("has_quebec_code", /quebec|québec/i.test(`${(p.education ?? []).map((e) => `${e.institution ?? ""} ${e.country ?? ""}`).join(" ")} ${p.identity.country_of_residence ?? ""}`) ? "" : "No");
  // "application type" / "admit type": graduate or undergraduate, from the level they're applying at
  set("application_type", levelOf(p) === "undergraduate" ? "Undergraduate" : "Graduate");
  set("study_mode", /part.?time|online|executive/i.test(`${a.program} ${a.degree ?? ""}`) ? (/online/i.test(a.program) ? "Online" : "Part-time") : "Full-time");
  // a student visa: "Yes" or "No" only when it's certain (lib/visa-need), otherwise they're asked
  const visa = needsVisa({ citizenship: citizen, otherCitizenship: p.identity.other_citizenship, residence: p.identity.country_of_residence }, a.schoolCountry);
  if (visa) set("visa_required", visa);
  if (visa === "Yes" && a.schoolCountry) {
    // "what immigration document will you study on?": the student permit of the country, for someone who is neither
    // its citizen nor living there (someone already there may hold another status: they're asked)
    set("immigration_status", studentStatus(a.schoolCountry));
    // uk fee status: "will you be ordinarily resident in the uk for three years before the course begins?" (stirling,
    // and every uk portal). someone who neither holds the country's citizenship nor lives there is not
    if (sameCountry(p.identity.country_of_residence, a.schoolCountry) === false) set("ordinarily_resident_3y", "No");
  }
  if (intake.term) set("entry_start", `${({ Fall: "September", Spring: "January", Winter: "January", Summer: "May" } as Record<string, string>)[intake.term.season]} ${intake.term.year}`);
  // parents (quebec's permanent code needs both names, at every level): first and last from the full names given
  for (const n of [1, 2] as const) {
    const full = String(d[`parent${n}_name` as keyof PortalDetails] ?? "").trim();
    if (!full) continue;
    const pn = splitName(full);
    set(`parent${n}_first_name`, pn.first);
    set(`parent${n}_last_name`, pn.last);
    set(`parent${n}_full_name`, full);
    // "mother's first name" / "father's": from whichever parent the applicant said is which
    const rel = String(d[`parent${n}_relationship` as keyof PortalDetails] ?? "");
    const who = rel === "Mother" ? "mother" : rel === "Father" ? "father" : null;
    if (who) {
      set(`${who}_first_name`, pn.first);
      set(`${who}_last_name`, pn.last);
      set(`${who}_full_name`, full);
    }
  }
  if (d.parent2_relationship === "None") set("no_second_parent", "Yes");
  else if (d.parent2_name || (d.parent2_relationship && d.parent2_relationship !== "None")) set("no_second_parent", "No");
  set("research_interests", p.goals.research_interests?.join(", "));
  set("short_term_goal", p.goals.short_term_goal);
  set("long_term_goal", p.goals.long_term_goal);

  // education: most recent first
  const edu = [...p.education].sort((x, y) => (y.end ?? "9999").localeCompare(x.end ?? "9999"));
  edu.slice(0, 6).forEach((e, i) => {
    const n = i + 1;
    set(`edu${n}_institution`, e.institution);
    set(`edu${n}_degree`, e.degree);
    set(`edu${n}_major`, e.field);
    set(`edu${n}_country`, e.country);
    set(`edu${n}_start_year`, year(e.start));
    set(`edu${n}_start_month`, month(e.start));
    set(`edu${n}_end_year`, year(e.end));
    set(`edu${n}_end_month`, month(e.end));
    set(`edu${n}_grade`, e.grade);
    // "was this course taken in the uk or overseas?": overseas when it was in another country than the school's
    if (sameCountry(e.country, a.schoolCountry) === false) set(`edu${n}_abroad`, "Overseas");
    // "not finished yet?" / "currently studying here": only when the course hasn't ended
    set(`edu${n}_in_progress`, !e.end || e.end > new Date().toISOString().slice(0, 10) ? "Yes" : "No");
    set(`edu${n}_gpa`, e.gpa);
    set(`edu${n}_gpa_scale`, e.gpa_scale);
  });

  // work: current first
  const work = [...p.work].sort((x, y) => (y.end ?? "9999").localeCompare(x.end ?? "9999") || (y.start ?? "").localeCompare(x.start ?? ""));
  work.slice(0, 6).forEach((w, i) => {
    const n = i + 1;
    set(`work${n}_employer`, w.company);
    set(`work${n}_title`, w.role);
    set(`work${n}_location`, w.location);
    set(`work${n}_start_year`, year(w.start));
    set(`work${n}_start_month`, month(w.start));
    set(`work${n}_end_year`, w.end ? year(w.end) : "");
    set(`work${n}_end_month`, w.end ? month(w.end) : "");
    set(`work${n}_current`, w.end ? "no" : "yes");
    set(`work${n}_description`, w.highlights.slice(0, 4).join("; "));
  });
  const months = work.reduce((sum, w) => {
    const s = Date.parse((w.start ?? "").length === 4 ? `${w.start}-01` : `${w.start}`);
    const e = w.end ? Date.parse(w.end.length === 4 ? `${w.end}-12` : w.end) : Date.now();
    return Number.isFinite(s) && Number.isFinite(e) && e > s ? sum + (e - s) / (30.44 * 86_400_000) : sum;
  }, 0);
  if (months > 0) set("years_of_experience", Math.floor(months / 12));

  // tests
  for (const t of p.tests) {
    if (t.status !== "taken") continue;
    const k = t.name.toLowerCase();
    set(`${k}_score`, t.score);
    set(`${k}_date`, t.date);
  }
  set("english_route", p.english.route === "waiver" ? "medium of instruction was English" : p.english.route === "test" ? "test" : null);
  // "other evidence of proficiency (e.g. prior study in english)": the degree taught in english, in a sentence
  if (p.english.route === "waiver" && edu[0]?.institution) set("english_evidence", `My ${edu[0].degree ?? "degree"}${edu[0].field ? ` in ${edu[0].field}` : ""} at ${edu[0].institution}${edu[0].country ? `, ${edu[0].country}` : ""} was taught and assessed entirely in English.`);

  // recommenders
  a.recommenders.slice(0, 4).forEach((r, i) => {
    const n = i + 1;
    const rn = splitName(r.name);
    set(`rec${n}_name`, r.name);
    set(`rec${n}_first_name`, rn.first);
    set(`rec${n}_last_name`, rn.last);
    set(`rec${n}_email`, r.email);
    set(`rec${n}_title`, r.title);
    set(`rec${n}_organization`, r.organization);
    set(`rec${n}_relationship`, r.relationship);
    set(`rec${n}_phone`, r.phone);
  });

  const files: SheetFile[] = [];
  const latest = (kind: string) => a.documents.filter((x) => x.kind === kind || (kind === "degree_cert" && x.kind === "degree_certificate")).at(-1);
  for (const [kind, label] of [["cv", "resume / CV"], ["transcript", "transcript"], ["degree_cert", "degree certificate"], ["test_score", "test score report"]] as const) {
    const doc = latest(kind);
    if (doc) files.push({ key: kind, label, url: `/api/runner/file?application=${a.applicationId}&document=${doc.id}`, filename: doc.filename });
  }
  for (const e of a.essays) {
    files.push({ key: `essay:${e.artifact_id}`, label: e.title, url: `/api/runner/file?application=${a.applicationId}&artifact=${e.artifact_id}`, filename: `${e.title.replace(/[^\w\- ]+/g, "").slice(0, 60) || "essay"}.pdf` });
  }

  const missing: string[] = [];
  for (const k of PORTAL_DETAIL_FIELDS.filter((x) => x.required)) if (!f[k.key === "country" ? "country" : k.key]) missing.push(k.label);
  if (!files.some((x) => x.key === "cv")) missing.push("CV (upload it on documents)");
  if (!files.some((x) => x.key === "transcript")) missing.push("transcript (upload it on documents)");
  if (!a.recommenders.length) missing.push("recommenders' names and emails");

  // everything the applicant confirmed in conversation, including answers to portal questions. a term or intake
  // answer given at one school never carries to another; this application's own ones do
  const facts = [...p.confirmed_facts.filter((x) => !isTermAnswer(x.topic, x.value)), ...(a.appAnswers ?? []).map((x) => ({ topic: x.question, value: x.answer }))];
  const answers = facts.map((x, i) => ({ key: `answer:${i}`, question: x.topic }));
  facts.forEach((x, i) => set(`answer:${i}`, x.value));

  return { application_id: a.applicationId, school: a.school, program: a.program, portal_url: a.portalUrl, attested: a.attested, fields: f, essays: a.essays, files, missing, answers };
}

// ---------------------------------------------------------------------------
// label -> sheet key. the runner tries these before asking the model.
// order matters: more specific patterns first.
// ---------------------------------------------------------------------------
// the start of international dialling codes, longest first ("+234" not "+23")
const DIAL = ["1", "7", "20", "27", "30", "31", "32", "33", "34", "36", "39", "40", "41", "43", "44", "45", "46", "47", "48", "49", "51", "52", "53", "54", "55", "56", "57", "58", "60", "61", "62", "63", "64", "65", "66", "81", "82", "84", "86", "90", "91", "92", "93", "94", "95", "98", "211", "212", "213", "216", "218", "220", "221", "222", "223", "224", "225", "226", "227", "228", "229", "230", "231", "232", "233", "234", "235", "236", "237", "238", "239", "240", "241", "242", "243", "244", "245", "246", "248", "249", "250", "251", "252", "253", "254", "255", "256", "257", "258", "260", "261", "262", "263", "264", "265", "266", "267", "268", "269", "290", "291", "297", "298", "299", "350", "351", "352", "353", "354", "355", "356", "357", "358", "359", "370", "371", "372", "373", "374", "375", "376", "377", "378", "380", "381", "382", "383", "385", "386", "387", "389", "420", "421", "423", "852", "853", "855", "856", "880", "886", "960", "961", "962", "963", "964", "965", "966", "967", "968", "970", "971", "972", "973", "974", "975", "976", "977", "992", "993", "994", "995", "996", "998"].sort((a, b) => b.length - a.length);

export const LABEL_RULES: [RegExp, string][] = [
  // yes/no: is the mailing address another one (before the address-part rules below)
  [/\b(mailing|postal|correspondence|current)\s+address\b.{0,40}\b(different|differ)\b|\bdifferent\s+(mailing|postal|correspondence)\s+address\b|\b(living|live|residing|reside|staying)\b.{0,30}\bdifferent address\b/i, "mailing_differs"],
  // before the address rules: a language question that mentions an address ("language spoken most frequently at
  // your permanent address", mcgill) is about the language
  [/\blanguage\b.{0,20}\b(spoken|used|speak)\b.{0,40}\b(home|address|household|family)\b|\b(spoken|speak)\b.{0,20}\bat home\b/i, "home_language"],
  // a bare "Term" / "Intake" / "Semester" box on an application is the term applied for
  [/^\*?\s*(term|intake|semester|session)(\s+\1)?\s*\*?\s*$/i, "entry_term"],
  [/\b(ever|previously|before|already)\b.{0,25}\bstud(y|ied|ying)\b.{0,25}\b(in|at)\b|\bprevious(ly)? stud(y|ied) in\b/i, "studied_in_country_before"],
  // from run history (stirling, every uk portal): fee status, where a course was taken, a course still running
  [/\bordinarily resident\b.{0,80}\b(three|3) years\b|\b(three|3) years\b.{0,60}\bordinarily resident\b/i, "ordinarily_resident_3y"],
  [/\b(taken|studied|completed|taught)\b.{0,30}\b(in the (uk|united kingdom|us|usa|united states|canada|ireland|australia)|in-country)\b.{0,15}\bor\b.{0,10}\b(overseas|abroad|outside)\b/i, "edu1_abroad"],
  [/\bnot (finished|completed|graduated)( yet)?\b|\bstill (studying|enrolled)\b|\bcurrently (studying|enrolled) (here|at this)\b|\b(course|degree|programme|program) (is )?(still )?in progress\b/i, "edu1_in_progress"],
  [/\b(other )?evidence of (english )?(language )?proficiency\b|\bprior study in english\b/i, "english_evidence"],
  [/\b(taught|instruction|delivered|conducted|studied)\b.{0,25}\b(in|through|entirely in)\s+english\b|\benglish[- ]medium\b|\bmedium of instruction\b/i, "english_medium_education"],
  [/\b(hold|have|taken|possess|completed)\b.{0,30}\benglish (language )?(qualification|test|proficiency test|exam)/i, "has_english_test"],
  [/\b(mailing|postal|correspondence)\s+address\b.{0,40}\bsame as\b|\bsame as (my |your )?(permanent|home|current|residential) address\b/i, "mailing_same"],
  // first, before the name rules: its label says "last name". a user id the portal wants built from the name: calgary's "eID first.last"
  [/\bfirst(\s*name)?\s*\.\s*last(\s*name)?\b|\bfirstname\.lastname\b/i, "username_first_last"],
  // words forms use for the same thing: tried before the general rules below. most specific first.
  [/\bemergency\s*contact.*\b(phone|number|tel|mobile)\b/i, "emergency_contact_phone"],
  [/\bemergency\s*contact.*\be-?mail\b/i, "emergency_contact_email"],
  [/\bemergency\s*contact.*\brelation/i, "emergency_contact_relationship"],
  [/\bemergency\s*contact/i, "emergency_contact_name"],
  [/\b(country|dial(l?ing)?|international|area)\s*(phone\s*)?code\b|\bphone\s*prefix\b|\bcalling code\b/i, "phone_country_code"],
  [/\b(fore\s*names?|given\s*names?|christian\s*name)\b/i, "first_name"],
  [/\b(family\s*name|last\s*names?|surname)\b/i, "last_name"],
  [/^(?!.*\b(job|position|course|programme|program|thesis|dissertation)\b).*\b(salutation|honorific|title)\s*\*?\s*$|^\s*(salutation|title)\b(?!.*\b(job|course)\b)/i, "title"],
  [/^(?!.*\b(number|no\.|expir|date|issued|uci|client|valid|was|were|previous|prior|past|history|held|refus\w*|when you (studied|were|lived))\b).*(\bimmigration\s*(status|documents?)\b|\bstudy\s*permit\b|\b(visa|immigration)\s*(status|type|category)\b|\bstatus\s*(in|au)\s*canada\b|\bstatut\s*(d.immigration|au canada)\b)/i, "immigration_status"],
  [/\b(nationality|citizen(ship)?|passport\s*country|country\s*of\s*citizenship)\b/i, "citizenship"],
  [/\b(sex|gender|gender identity|legal sex|sex at birth)\b/i, "gender"],
  [/\bis english your (first|native|main)\b|english.*\b(first|native|mother|main)\b.{0,10}(language|tongue)/i, "english_first_language"],
  [/\b(first|native|mother|home|main)\s*(language|tongue)\b|\blanguage\s*(spoken\s*)?(most\s*)?(at\s*home|often)\b/i, "first_language"],
  [/^(?!.*\b(no|none|don.?t have|do not have)\b).*\b(mobile|cell(ular)?|telephone|phone|contact\s*number|tel\.?|whats\s*app)\b/i, "phone"],
  [/\bmarital\s*status|civil\s*status\b/i, "marital_status"],
  [/\b(ethnic|ethnicity|race)\b/i, "race_ethnicity"],
  [/\breligio|\bfaith\b/i, "religion"],
  [/\bdisabilit|special\s*(needs|requirements)|learning\s*difficult/i, "disability"],
  [/\b(city|town|place)\s*of\s*birth\b/i, "city_of_birth"],
  [/\bhow\s*did\s*you\s*(hear|find|learn)|where\s*did\s*you\s*hear|source\s*of\s*(information|referral)/i, "how_heard"],
  [/\bpronoun/i, "pronouns"],
  [/\b(post\s*code|postcode|zip(\s*code)?|postal\s*code)\b/i, "postal_code"],
  [/^\s*(country|country\s*\/\s*region|country or region|country of (residence|domicile))\s*\*?\s*$/i, "country"],
  [/^(?!.*\bcountry\b).*\b(county|state|province|region)\s*(\/\s*(state|province|county))?\s*\*?\s*$/i, "state"],
  [/\b(re-?enter|confirm|verify)\b.*e-?mail/i, "email"],
  [/\b(first|given)\s*name/i, "first_name"],
  [/\bmiddle\s*name/i, "middle_name"],
  [/\b(last|family|sur)\s*name|surname/i, "last_name"],
  [/\bpreferred\s*(first\s*)?name|nick\s*name/i, "preferred_name"],
  [/^\s*(full\s*)?(legal\s*)?name\s*\*?\s*$/i, "full_name"],
  [/e-?mail/i, "email"],
  [/\b(birth|dob)\w*\b.*\b(month|mm|m)\s*\*?$|\bbirth\s*month\b/i, "dob_month"],
  [/\b(birth|dob)\w*\b.*\b(day|dd|d)\s*\*?$|\bbirth\s*day\b/i, "dob_day"],
  [/\b(birth|dob)\w*\b.*\b(year|yyyy|y)\s*\*?$|\bbirth\s*year\b/i, "dob_year"],
  [/\b(date\s*of\s*birth|birth\s*date|birthdate|dob)\b/i, "date_of_birth"],
  [/\b(user\s*(id|name)|login\s*(id|name)|choose a (user|login)|identifiant|nom d.utilisateur|e-?id)\b/i, "username"],
  [/\bcitizenship|nationality\b/i, "citizenship"],
  [/\b(country|region)\s*(\/\s*region\s*)?of\s*birth|birth\s*(country|place)|place of birth/i, "country_of_birth"],
  [/\bpermanent\s*residen|country\s*of\s*domicile|domicile/i, "country_of_residence"],
  [/\b(application|applicant|admission|admit)\s+(sub\s*)?type\b|type of (application|applicant|admission)/i, "application_type"],
  // in an education history: the result, and when it finished
  [/^\*?\s*(overall |final )?grade\s*\*?\s*$/i, "edu1_grade"],
  [/\b(graduation|graduated)\b.{0,30}\bmonth\b/i, "edu1_end_month"],
  [/\b(graduation|graduated)\b.{0,30}\byear\b/i, "edu1_end_year"],
  [/applying (for myself|using an (education )?agent|through an agent)|education agent|use an agent|who are you applying for/i, "applying_as"],
  [/\b(permanent code|code permanent)\b/i, "has_quebec_code"],
  [/\bdo you (have|hold) (a|an|your)?\s*[\w .'&-]{0,40}\b(student|id|identification|matriculation)\s*(number|no\.?|#)/i, "has_school_id"],
  [/\b(mode of study|study mode|attendance mode|full.?time or part.?time|part.?time or full.?time)\b|^\s*full.?time\s+part.?time\s*$|^\s*part.?time\s+full.?time\s*$/i, "study_mode"],
  [/\b(do you|will you) (require|need) a (student )?visa|\bvisa (required|needed)|require a visa/i, "visa_required"],
  [/\b(start date|intake|entry (date|point|month)|course start|commenc|when (do|would) you (like|want|intend) to start)/i, "entry_start"],
  [/\bcountry\s*of\s*(permanent\s*)?residen/i, "country_of_residence"],
  // "Mailing Address Country", "Mailing Address City" (ut dallas): the part named at the end wins over "address"
  [/\b(address|mailing|home|current|permanent|residential|contact|postal)\b.*\bcountry\s*\*?\s*$/i, "country"],
  [/\b(address|mailing|home|current|permanent|residential|contact)\b.*\b(city|town)\s*\*?\s*$/i, "city"],
  [/\b(address|mailing|home|current|permanent|residential|contact)\b.*\b(state|province|county|region)\s*\*?\s*$/i, "state"],
  [/\b(address|mailing|home|current|permanent|residential|contact)\b.*\b(zip|postal|post)\s*code\s*\*?\s*$/i, "postal_code"],
  [/\b(address|street)\b.*\b(2|two|line\s*2)\b/i, "address_line2"],
  [/\b(street|address)(\s*line\s*1)?\b/i, "address_line1"],
  [/\b(city|town)\b/i, "city"],
  [/^(?!.*\bcountry\b).*\b(state|province|region)\b/i, "state"],
  [/\b(zip|postal|post)\s*code\b/i, "postal_code"],
  [/^\s*country\s*\*?\s*$/i, "country"],
  [/linkedin/i, "linkedin"],
  [/\b(personal\s*)?(website|portfolio)\b/i, "website"],
  [/\b(entry|start|intended)\s*(term|semester|session)\b/i, "entry_term"],
  [/\bentry\s*year|start\s*year\s*of\s*study/i, "entry_year"],
  [/\b(program|programme)\s*(of\s*interest|name)?\b/i, "program"],
  [/\b(institution|university|college|school)\s*(name|attended)?\b/i, "edu1_institution"],
  [/\b(major|field\s*of\s*study|concentration|discipline)\b/i, "edu1_major"],
  [/\b(degree\s*(earned|awarded|obtained|type)?)\b/i, "edu1_degree"],
  [/\bgpa\s*scale|out\s*of\b/i, "edu1_gpa_scale"],
  [/\b(gpa|cgpa|grade\s*point)\b/i, "edu1_gpa"],
  [/\b(class\s*of\s*degree|classification|final\s*grade)\b/i, "edu1_grade"],
  [/\b(graduation|completion)\s*(date|year)\b/i, "edu1_end_year"],
  [/\b(employer|company|organi[sz]ation)\b/i, "work1_employer"],
  [/\b(job\s*title|position|role)\b/i, "work1_title"],
  [/\byears\s*of\s*(full[-\s]*time\s*)?(work\s*)?experience\b/i, "years_of_experience"],
  [/\bgre\b.*\bscore|\bgre\b/i, "gre_score"],
  [/\bgmat\b/i, "gmat_score"],
  [/\btoefl\b/i, "toefl_score"],
  [/\bielts\b/i, "ielts_score"],
  [/\bduolingo\b/i, "duolingo_score"],
];

// recommender blocks: "recommender 2 email", "reference #1 name"
const REC = /\b(recommender|referee|reference|recommendation)\s*#?\s*(\d)\b/i;

// a box about someone other than the applicant (a parent, a guardian, an emergency contact, a spouse): the page reader
// puts the section's heading in front of its label ("Biological or adoptive parents: First name"). it gets that
// person's key, or none: never the applicant's own name, email or phone
export const OTHER_PERSON = /\b(parents?|guardians?|mother|father|step-?(mother|father)|emergency|next of kin|spouse|partner|sponsor|sibling|brother|sister|family members?|contact person|m[eè]re|p[eè]re|tuteur|tutrice|conjoint)\b/i;
export const ABOUT_SELF = /\b(your (own )?(first|last|given|family|full)? ?name|applicant'?s?)\b/i;

export function otherPersonKey(label: string): string | null {
  const l = label.replace(/\s+/g, " ").trim();
  const part = /\b(first|given|pr[eé]nom)\b/i.test(l) ? "first_name" : /\b(last|family|sur)\s*name\b|\bsurname\b|\bnom de famille\b/i.test(l) ? "last_name" : /\bname\b|\bnom\b/i.test(l) ? "full_name" : /e-?mail|courriel/i.test(l) ? "email" : /phone|t[eé]l[eé]phone|mobile/i.test(l) ? "phone" : /occupation|profession|job/i.test(l) ? "occupation" : /education|schooling|studies|scolarit/i.test(l) ? "education" : /relationship|lien|relation/i.test(l) ? "relationship" : null;
  if (!part) return null;
  if (/\b(emergency|next of kin)\b/i.test(l)) return { first_name: null, last_name: null, full_name: "emergency_contact_name", email: "emergency_contact_email", phone: "emergency_contact_phone", relationship: "emergency_contact_relationship", occupation: null, education: null }[part];
  if (/\b(mother|m[eè]re)\b/i.test(l) && !/\b(father|p[eè]re)\b/i.test(l)) return /name/.test(part) ? `mother_${part}` : null;
  if (/\b(father|p[eè]re)\b/i.test(l) && !/\b(mother|m[eè]re)\b/i.test(l)) return /name/.test(part) ? `father_${part}` : null;
  if (/\b(parents?|guardians?|tuteur|tutrice)\b/i.test(l)) {
    const n = /\b(2|two|second|deuxi[eè]me)\b|#\s*2\b|\(2\)\s*$/i.test(l) ? 2 : 1;
    if (part === "phone") return null;
    return part === "full_name" ? `parent${n}_full_name` : `parent${n}_${part}`;
  }
  return null; // a spouse, a sponsor, a sibling: nothing on file for them
}

export function keyForLabel(label: string): string | null {
  const l = label.replace(/\s+/g, " ").trim();
  if (!l) return null;
  if (/\b(do not|don.?t) have a second (parent|guardian)\b|\bno second (parent|guardian)\b|\bonly one (parent|guardian)\b/i.test(l)) return "no_second_parent";
  if (OTHER_PERSON.test(l) && !ABOUT_SELF.test(l) && /\b(name|nom|pr[eé]nom|e-?mail|courriel|phone|t[eé]l[eé]phone|mobile|occupation|profession|education|relationship|lien)\b/i.test(l)) return otherPersonKey(l);
  const rec = l.match(REC);
  if (rec) {
    const n = rec[2];
    if (/e-?mail/i.test(l)) return `rec${n}_email`;
    if (/first/i.test(l)) return `rec${n}_first_name`;
    if (/last|sur/i.test(l)) return `rec${n}_last_name`;
    if (/title|position/i.test(l)) return `rec${n}_title`;
    if (/organi|institution|company|employer/i.test(l)) return `rec${n}_organization`;
    if (/relationship/i.test(l)) return `rec${n}_relationship`;
    if (/phone/i.test(l)) return `rec${n}_phone`;
    if (/name/i.test(l)) return `rec${n}_name`;
    return null;
  }
  // a yes/no question is never answered with a piece of contact text: "Are you currently living at a different
  // address?" once got the street address typed into it
  const asksYesNo = YES_NO_QUESTION.test(l);
  for (const [re, key] of LABEL_RULES) if (re.test(l) && !(asksYesNo && TEXT_ONLY_KEY.test(key))) return key;
  return null;
}

const YES_NO_QUESTION = /^\*?\s*(are|is|do|does|did|have|has|had|will|would|was|were|can|could|should)\b.*\?\s*\*?$/i;
const TEXT_ONLY_KEY = /^(address_line[12]|city|state|postal_code|country|phone|phone_.*|email|first_name|last_name|middle_name|full_name|preferred_name|linkedin|website|username.*|program|edu\d_(institution|major|degree)|work\d_(employer|title))$/;

// fields the runner must never fill, whatever the label matching says
export { NEVER_FILL } from "@/lib/never-fill";

// a statement about AI, or about who helped or wrote it: theirs to read and answer, never ticked for them
export const ABOUT_HELP = /\bartificial intelligence\b|\bA\.?I\.?(?![\w-])(?=.*\b(tool|generat|us(e|ed|ing)|assist|help|writ|content|software|work)|\W*$)|\bchat ?gpt\b|\bgenerative\b|\blanguage models?\b|\bghost.?writ|\bwithout (any |the )?(outside |external )?(help|assistance|aid)\b|\b(help|assistance|aid) (from|of) (another|any other|a third|anyone)|\b(consultant|education agent|third.?party)\b/i;

// the certification box on a submit page
export const CERTIFY = /\b(certify|attest|i\s*confirm|i\s*declare|i\s*affirm|i\s*agree\s*that\s*(the|all)\s*information|true\s*and\s*(complete|accurate)|my\s*own\s*work)\b/i;
