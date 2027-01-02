import { DETAIL_GROUPS } from "@/lib/portal-fields";
import type { FillSheet } from "@/lib/fillsheet";

// everything a school's form asks, in the order forms ask it, for an applicant who sends the application themselves: one
// value for each box, ready to copy (plan for the agents, step 3). it comes from the sheet the agents fill forms from
// (lib/fillsheet), so a form filled by hand and one filled by the agents say the same. pure

export type PackRow = { key: string; label: string; value: string };
export type PackCard = { key: string; title: string | null; rows: PackRow[] };
export type PackPart = { id: "programme" | "you" | "address" | "studies" | "tests" | "work" | "people" | "asked" | "more"; title: string; note?: string; cards: PackCard[] };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// "1994-03-14" the way a person writes it. anything else stays as it is
export const saidDate = (v: string): string => {
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m && +m[2] >= 1 && +m[2] <= 12 ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : v;
};
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// the details with a place of their own above: what's left of each group comes at the end, under the group's name
const TITLES: Record<string, string> = { contact: "About you", address: "Where you live", citizenship: "Citizenship and travel", languages: "Languages", study_plans: "How you'll study", school_record: "Your school record", money: "Paying for it", support: "Support at university", background: "Background", family: "Family", interests: "Interests and activities", application: "Near the end of most forms" };
const PLACED = new Set(["legal_first_name", "legal_middle_name", "legal_last_name", "preferred_name", "email", "phone", "date_of_birth", "gender", "title", "address_line1", "address_line2", "city", "state", "postal_code", "country", "country_of_birth", "study_mode"]);

export function packOf(sheet: Pick<FillSheet, "fields" | "answers">): PackPart[] {
  const f = sheet.fields;
  const row = (key: string, label: string, value: string | null | undefined = f[key]): PackRow[] => (value?.trim() ? [{ key, label, value: saidDate(value.trim()) }] : []);
  const when = (k: string, end: "start" | "end") => [MONTHS[+(f[`${k}_${end}_month`] ?? 0) - 1], f[`${k}_${end}_year`]].filter(Boolean).join(" ");
  const card = (key: string, title: string | null, ...rows: PackRow[][]): PackCard[] => (rows.flat().length ? [{ key, title, rows: rows.flat() }] : []);
  const upTo = (n: number, each: (i: number) => PackCard[]) => Array.from({ length: n }, (_, i) => each(i + 1)).flat();

  const parts: PackPart[] = [
    { id: "programme", title: "The programme", cards: card("programme", null, row("program", "Programme"), row("degree", "Degree"), row("entry_start", "Starting", f.entry_start || f.entry_term), row("application_type", "Kind of application"), row("study_mode", "How you'll study")) },
    {
      id: "you",
      title: "About you",
      note: "Names exactly as on your passport.",
      cards: card("you", null, row("title", "Title", f.title === "None" ? null : f.title), row("first_name", "First name"), row("middle_name", "Middle name"), row("last_name", "Last name"), row("preferred_name", "Name you go by", f.preferred_name === f.first_name ? null : f.preferred_name), row("date_of_birth", "Date of birth"), row("gender", "Gender"), row("citizenship", "Citizenship"), row("country_of_birth", "Country of birth"), row("email", "Email"), row("phone", "Phone"), row("phone_number", "Phone, without the country code"), row("visa_required", "Do you need a student visa?")),
    },
    { id: "address", title: "Where you live", cards: card("address", null, row("address_line1", "Address, first line"), row("address_line2", "Address, second line"), row("city", "City"), row("state", "State or province"), row("postal_code", "Postal code"), row("country", "Country")) },
    {
      id: "studies",
      title: "Your studies",
      note: "Newest first.",
      cards: upTo(6, (i) => {
        const k = `edu${i}`;
        if (!f[`${k}_institution`]) return [];
        return card(k, f[`${k}_institution`], row(`${k}_institution`, "School or university"), row(`${k}_degree`, "Degree"), row(`${k}_major`, "Subject"), row(`${k}_country`, "Country"), row(`${k}_start`, "Started", when(k, "start")), row(`${k}_end`, f[`${k}_in_progress`] === "Yes" && f[`${k}_end_year`] ? "Finishes" : "Finished", f[`${k}_end_year`] ? when(k, "end") : "Still studying"), row(`${k}_grade`, "Result"), row(`${k}_gpa`, "Average (GPA)"), row(`${k}_gpa_scale`, "Out of"));
      }),
    },
    {
      id: "tests",
      title: "English and tests",
      cards: card("tests", null, row("english_evidence", "Proof of English"), ...([["ielts", "IELTS"], ["toefl", "TOEFL"], ["duolingo", "Duolingo"], ["pte", "PTE"], ["gre", "GRE"], ["gmat", "GMAT"], ["sat", "SAT"], ["act", "ACT"]] as const).flatMap(([k, name]) => [row(`${k}_score`, `${name} score`), row(`${k}_date`, `${name} date`, f[`${k}_score`] ? f[`${k}_date`] : null)])),
    },
    {
      id: "work",
      title: "Work",
      note: "Newest first.",
      cards: [
        ...upTo(6, (i) => {
          const k = `work${i}`;
          if (!f[`${k}_employer`]) return [];
          return card(k, f[`${k}_employer`], row(`${k}_employer`, "Employer"), row(`${k}_title`, "Job title"), row(`${k}_location`, "Where"), row(`${k}_start`, "Started", when(k, "start")), row(`${k}_end`, "Finished", f[`${k}_current`] === "yes" ? "Still there" : when(k, "end")), row(`${k}_description`, "What you did"));
        }),
        ...card("work_years", null, row("years_of_experience", "Years of full-time work")),
      ],
    },
    {
      id: "people",
      title: "Your referees",
      note: "Most schools email them as soon as you send the form, so tell them it's coming.",
      cards: upTo(4, (i) => {
        const k = `rec${i}`;
        if (!f[`${k}_name`]) return [];
        return card(k, f[`${k}_name`], row(`${k}_name`, "Name"), row(`${k}_email`, "Email"), row(`${k}_title`, "Job title"), row(`${k}_organization`, "Where they work"), row(`${k}_phone`, "Phone"), row(`${k}_relationship`, "How they know you", f[`${k}_relationship`] ? sentence(f[`${k}_relationship`].replace(/_/g, " ")) : null));
      }),
    },
    { id: "asked", title: "Questions you've answered", note: "Schools' own questions, in your words.", cards: card("asked", null, ...(sheet.answers ?? []).map((a) => row(a.key, a.question))) },
    {
      id: "more",
      title: "If they ask",
      note: "Not every form does.",
      cards: DETAIL_GROUPS.filter((g) => g.id !== "story").flatMap((g) => card(g.id, TITLES[g.id] ?? g.title, ...g.fields.filter((d) => !PLACED.has(d.key)).map((d) => row(d.key, d.label)))),
    },
  ];
  return parts.filter((p) => p.cards.length);
}

// an essay beside the school's limit: most boxes count words, some count letters, so both are said
export const sizeOf = (text: string) => ({ words: (text.match(/\S+/g) ?? []).length, letters: text.length });

// the papers almost every form asks for that they haven't added
const PAPERS: [string, string][] = [["cv", "your CV"], ["transcript", "your transcript"], ["degree_cert", "your degree certificate"]];
export const missingPapers = (files: { key: string }[]): string[] => PAPERS.filter(([k]) => !files.some((f) => f.key === k)).map(([, name]) => name);
