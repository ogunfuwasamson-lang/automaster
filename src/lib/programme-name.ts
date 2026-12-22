// is this a name someone could apply to? research that found no name used to be saved anyway: a programme called
// "unknown", a scholarship from "Not stated in notes", and a degree at a school with no name at all, which then went on
// eight new students' free shortlists. four oxford master's shared one record because each came back named just "MSc"
// (audit, 22 dec 2026). pure.

const EMPTY = /^(unknown|not (stated|specified|found|named|confirmed|given|provided|available)|no (name|programme|program)|n\/?a|none|null|tbc|tbd|unspecified|unnamed|programme? (not|unknown))\b/i;
// a degree with no subject: a type, not a programme ("MBA", "LLB" and "LLM" are names in their own right)
const BARE = /^(m\.?sc|m\.?a|m\.?s|m\.?phil|m\.?eng|m\.?res|ph\.?d|b\.?sc|b\.?a|b\.?s|b\.?eng|masters?|master'?s( degree| programme| program)?|bachelors?|bachelor'?s( degree| programme| program)?|doctorate|undergraduate|postgraduate|degree)\.?$/i;
const NOTE = /\b(not (yet )?(verified|confirmed|checked|reached|stated)|unverified|unconfirmed|to be confirmed|not named|not specified)\b/i;

// the name without the researcher's remarks: "Computer Science (BA), page not verified; Swarthmore admits to the
// college" is "Computer Science (BA)"
export function tidyName(raw: string | null | undefined): string {
  let s = (raw ?? "").replace(/\s+/g, " ").trim();
  s = s.replace(/\s*\(([^()]*)\)/g, (all, inside: string) => (NOTE.test(inside) ? "" : all));
  const parts = s.split(/;\s*|,\s*(?=[^,]*\b(?:page|name|status|details?)\b[^,]*\bnot\b)/i);
  s = parts.filter((p, i) => i === 0 || !NOTE.test(p)).slice(0, 1).join("").trim();
  return s.replace(/[\s,;:.-]+$/, "").trim();
}

export const isName = (s: string | null | undefined): boolean => {
  const t = tidyName(s);
  return t.length >= 2 && !EMPTY.test(t) && !BARE.test(t);
};
// a school's name is never a degree, and "UM" or "unknown" says nothing
export const isSchoolName = (s: string | null | undefined): boolean => {
  const t = tidyName(s);
  return t.length >= 3 && !EMPTY.test(t) && !/\b(in|from) (the )?notes\b/i.test(t);
};

// the names to save: what the research found, else what it was asked to look up. null when neither is a name
export function namesFor(found: { school: string | null | undefined; program: string | null | undefined }, asked: { school?: string | null; program?: string | null } = {}): { school: string; program: string } | null {
  const program = [found.program, asked.program].find(isName);
  const school = [found.school, asked.school].find(isSchoolName);
  return program && school ? { school: tidyName(school), program: tidyName(program) } : null;
}
