// does a school's own rules give this person a way to have the application fee waived? a letter to a school that waives
// nothing is a letter to read, send and wait for, with no answer at the end of it. so one is written only when its pages
// say somebody like them may ask, and an event or a rule that does it without a letter is named instead. the notes are the
// research's (programs.fee_waiver). pure
import { schoolOnly } from "@/lib/school-notes";

// ask: a letter to the school. form: asked for in its own form, or on its payment page. event: going to one of its events.
// automatic: it does it by itself
export type Way = "ask" | "form" | "event" | "automatic" | "none" | "unknown";
export interface WayIn {
  way: Way;
  said: string | null; // the sentence it comes from
}

const asked = (s: string): Way => (IN_FORM.test(s) ? "form" : "ask");
const WAIVER = /\bwaiv\w*|\bfee exempt\w*|\bexempt\w* from (the )?(application )?fee|\bfee reduction/i;
const NOTHING_FOUND = /\b(not|none|nothing|never|no)\b[^.;]{0,50}\b(found|stated|mentioned|specified|listed|published|verified|confirmed|read|shown|checked|opened|retrieved|fetched|seen)\b|\bunknown\b|\bunverified\b|\bunclear\b|\bnot relied on\b/i;
const REFUSED =
  /\b(no|not|never|cannot|can['’]t|isn['’]t|aren['’]t|don['’]t|doesn['’]t|won['’]t)\b[-\s][^.;]{0,55}\bwaiv\w*|\bwaiv\w*\b[^.;]{0,45}\b(not|never|cannot|can['’]t|aren['’]t|isn['’]t)\b[^.;]{0,30}\b(available|offered|provided|given|granted|accepted|considered|possible|eligible|apply|applicable|allowed)\b|\bnon[- ]?waiv\w*|\bby invitation only\b|\b(not|in)[- ]?eligible\b[^.;]{0,40}\bwaiv\w*/i;
// groups a student from abroad isn't in, unless a wider door is open in the same sentence
const SOME_ONLY =
  /\b(only|limited to|restricted to|solely|exclusively)\b|\b(military|veterans?|armed forces|reservists?|alumni|alumnus|current (graduate |undergraduate |university )?students?|employees|staff|McNair|AmeriCorps|Peace Corps|Teach for (America|All)|GEM|Pell|City Year|TRIO|HEOP|EOP|permanent residents?|(US|U\.S\.|Canadian|Dutch|EU|South African) (citizens?|residents?|applicants?|students?)|citizens?|affiliated|pipeline programs?|preparation programs?|sponsored students|members?|scholars?)\b/i;
const NEED = /\b(hardship|financial(ly)? (need|difficult\w*|circumstances|limited|disadvantaged)|limited (financial )?(means|resources|funds)|low[- ]income|unable to (pay|afford)|cannot afford|can['’]t afford)\b/i;
const ASK = /\b(request\w*|apply for|applied for|ask for|appl(y|ication) for|form|case[- ]by[- ]case|may be (waived|granted|considered|eligible)|can be (waived|requested)|might be eligible|are available|is available|offers?( a)?( fee)? waivers?|no[- ]hassle|waiver page|eligible applicants)\b/i;
const EVENT = /\b(webinars?|info(rmation)?[- ]sessions?|virtual events?|open (day|house)s?|campus (visit|tour)s?|(admissions?|recruiting) (events?|workshops?)|fairs?)\b/i;
// the school does it by itself: for everybody, or for those who apply early or ask for aid
const ALONE = /\bwaived? (the (application )?fee )?(for|if) (all|every|any|international) (applicants?|students?)\b|\bwaived? (the (application )?fee )?(for|if) (applicants|students|those|you|anyone)( who)? (apply|submit|applying|submitting)\b/i;
const IN_FORM = /\b(payment page|common app\w*|coalition|quick pass|(in|inside|on|through|via|within) (the|its|their|your) (online |admission |common )?(application|portal)( form)?|application form|waiver (request )?form|request form|(by|through|via|using) an? (online )?form|form link)\b/i;
const ADVICE = /^(confirm|ask|check|verify|budget|plan|contact|note)\b/i;
// a window that has shut: every day it names has passed
const SHUT = (s: string, today: string) => {
  const days = s.match(/\b20\d\d-\d\d-\d\d\b/g) ?? [];
  return days.length > 0 && days.every((d) => d < today) && /\b(deadline|accepted|until|by|to|through|between|from|results|window|passed|closed)\b/i.test(s);
};
const POOREST = /\b(least[- ]developed|LDCs?|low[- ]income countr\w+|developing countr\w+|UN['’]?s? list)\b/i;

// the UN's least developed countries, with the three that left the list in november 2026: schools' own lists follow later
const LDC = new Set(
  "afghanistan angola bangladesh benin burkina-faso burundi cambodia central-african-republic chad comoros democratic-republic-of-the-congo djibouti eritrea ethiopia gambia guinea guinea-bissau haiti kiribati laos lao-pdr lesotho liberia madagascar malawi mali mauritania mozambique myanmar nepal niger rwanda senegal sierra-leone solomon-islands somalia south-sudan sudan tanzania timor-leste togo tuvalu uganda yemen zambia".split(" "),
);
const PEOPLE: Record<string, string> = { afghan: "afghanistan", angolan: "angola", bangladeshi: "bangladesh", beninese: "benin", burkinabe: "burkina-faso", burundian: "burundi", cambodian: "cambodia", chadian: "chad", congolese: "democratic-republic-of-the-congo", eritrean: "eritrea", ethiopian: "ethiopia", gambian: "gambia", guinean: "guinea", haitian: "haiti", laotian: "laos", liberian: "liberia", malagasy: "madagascar", malawian: "malawi", malian: "mali", mauritanian: "mauritania", mozambican: "mozambique", burmese: "myanmar", nepali: "nepal", nepalese: "nepal", rwandan: "rwanda", senegalese: "senegal", "sierra-leonean": "sierra-leone", somali: "somalia", "south-sudanese": "south-sudan", sudanese: "sudan", tanzanian: "tanzania", togolese: "togo", ugandan: "uganda", yemeni: "yemen", zambian: "zambia", "dr-congo": "democratic-republic-of-the-congo", drc: "democratic-republic-of-the-congo" };
export function leastDeveloped(citizenship: string | null | undefined): boolean {
  const c = (citizenship ?? "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/^the /, "").replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
  return LDC.has(c) || LDC.has(PEOPLE[c] ?? "");
}

export function wayIn(note: string | null | undefined, who: { citizenship?: string | null } = {}, today = new Date().toISOString().slice(0, 10)): WayIn {
  const said = schoolOnly(note);
  if (!said) return { way: "unknown", said: null };
  const lines = said.split(/(?<=[.!?;])\s+(?=[A-Z"'“(£$€0-9])/).map((s) => s.trim());
  const found: WayIn[] = [];
  let shut: WayIn | null = null; // turned away as somebody from abroad: that settles it, whatever others are offered
  for (const [i, line] of lines.entries()) {
    const s = line.replace(/\bnon[- ]?(refundable|transferable|deferrable)\b/gi, ""), before = lines[i - 1] ?? "";
    // "others can request one through a form" speaks of the sentence before it
    if (ADVICE.test(line) || (!WAIVER.test(s) && !(WAIVER.test(before) && (ASK.test(s) || EVENT.test(s))))) continue;
    const at = (way: Way) => found.push({ way, said: line });
    if (POOREST.test(s)) at(!leastDeveloped(who.citizenship) ? "none" : /\brequest|\bform\b|\bemail/i.test(s) ? asked(s) : "automatic");
    else if (NOTHING_FOUND.test(s) && !/\bwaiver page\b|\bpage exists\b|\bcan be requested\b|\bmay be\b/i.test(s)) continue;
    else if (SHUT(s, today)) at("none");
    else if (ALONE.test(s) && !REFUSED.test(s)) at("automatic");
    else if (EVENT.test(s) && !REFUSED.test(s)) at("event");
    else if (REFUSED.test(s)) {
      at("none");
      if (/\b(international|overseas|non[- ]?(US|U\.S\.|EU))\b/i.test(s)) shut ??= found.at(-1)!;
    } else if (NEED.test(s) && !/\b(US|U\.S\.|Canadian|South African|American) (citizens?|residents?|applicants?)\b|\bpermanent residents?\b/i.test(s)) at(asked(s));
    else if (SOME_ONLY.test(s) && !/\b(others?|anyone|all applicants|other applicants|international (applicants?|students?)|non-(US|U\.S\.) citizens) (can|may|who)\b/i.test(s)) at("none");
    else if (ASK.test(s)) at(asked(s));
  }
  if (shut) return shut;
  // the widest door first: a page can turn away one group and let another ask
  for (const way of ["automatic", "form", "ask", "event", "none"] as const) {
    const f = found.find((x) => x.way === way);
    if (f) return f;
  }
  return { way: "unknown", said: null };
}

// the step it makes on an application, and whose it is. null: there's nothing to do about the fee but pay it
export function waiverStep(way: Way | null | undefined, fee: number): { label: string; who: "you" | "agents" } | null {
  if (way === "ask") return { label: `Ask the school to waive the $${fee} fee`, who: "agents" };
  if (way === "form") return { label: `Ask for the $${fee} fee to be waived, on their form`, who: "you" };
  if (way === "event") return { label: `Go to one of their events to have the $${fee} fee waived`, who: "you" };
  return null;
}
// what the school says, for the line under its fee
export const waiverLine = (w: WayIn): string | null => (["ask", "form", "event", "automatic"].includes(w.way) ? w.said : null);
