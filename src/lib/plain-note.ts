// the agents' own note about a stop ("the portal rejected the saved password. Reset it on the portal and save the new one
// under Portal logins"), in the words the rest of the app uses. The engine writes "portal" everywhere and its rules read
// those notes back, so the words change where a person reads them, not where they're kept. pure, so it's tested.

const SWAPS: [RegExp, string][] = [
  [/\bPortal logins\b/g, "School logins"],
  [/\bportal logins\b/g, "school logins"],
  [/\b(Your|your) portal login\b/g, "$1 login"],
  [/\bportal accounts?\b/gi, "account on the school's site"],
  [/\b([Tt])he (online )?application portal\b/g, "$1he application form"],
  [/\bapplication portal\b/g, "application form"],
  [/\b([Tt])he portal tab\b/g, "$1he school's tab"],
  [/\bportal tab\b/g, "school's tab"],
  [/\b([Tt])he portal's\b/g, "$1he school's site's"],
  [/\b([Tt])he portal\b/g, "$1he school's site"],
  [/\b([Tt])his portal('s)?\b/g, "$1his school's site"],
  [/\bthat portal\b/g, "that site"],
  [/\bportals\b/g, "schools' sites"],
  [/\bportal\b/g, "school's site"],
  [/\bcloud browsers?\b/g, "our browser"],
  [/\bautomated browser\b/g, "browser run by a program"],
  [/\b([Tt])he runner\b/g, "$1he agents"],
  [/\bfill sheet\b/g, "profile"],
  [/\bprogram\b(?! page is)/g, "programme"],
];

export function plainNote(note: string): string;
export function plainNote(note: string | null | undefined): string | null;
export function plainNote(note: string | null | undefined): string | null {
  if (!note) return null;
  let t = note.replace(/["}\\]+(extra)?["':}\\]*$/g, "").trim();
  for (const [re, to] of SWAPS) t = t.replace(re, to);
  return t.replace(/\bthe school's school's\b/g, "the school's").replace(/site's site\b/g, "site");
}
