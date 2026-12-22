// what every school's application form asks for on its first page. asked once, before the first signature, instead of the
// form filler stopping on each school's form to ask (audit, 22 dec 2026: 22 of 39 students with a finished or signed
// application had no date of birth on file). pure, so the page, the server and tests agree.
import { DETAIL_GROUPS, type DetailField, type PortalDetails } from "@/lib/portal-fields";

const fields = new Map(DETAIL_GROUPS.flatMap((g) => g.fields).map((f) => [f.key, f] as const));

// say: how it reads in a sentence ("the school's form also asks for your date of birth and phone number")
export const BASICS: { key: string; say: string; needed: boolean }[] = [
  { key: "legal_first_name", say: "legal first name", needed: true },
  { key: "legal_last_name", say: "legal last name", needed: true },
  { key: "date_of_birth", say: "date of birth", needed: true },
  { key: "phone", say: "phone number", needed: true },
  { key: "address_line1", say: "address", needed: true },
  { key: "city", say: "city", needed: true },
  { key: "country", say: "country", needed: true },
  { key: "gender", say: "gender", needed: false }, // most forms ask; "Prefer not to say" is an answer
];

export const basicField = (key: string): DetailField | undefined => fields.get(key);

const has = (d: PortalDetails, key: string) => typeof d[key] === "string" && !!(d[key] as string).trim();
// what stops a signature
export const basicsMissing = (d: PortalDetails): string[] => BASICS.filter((b) => b.needed && !has(d, b.key)).map((b) => b.key);
// what the step shows: the needed ones, and gender when it isn't answered either
export const basicsToAsk = (d: PortalDetails): string[] => (basicsMissing(d).length ? BASICS.filter((b) => !has(d, b.key)).map((b) => b.key) : []);
