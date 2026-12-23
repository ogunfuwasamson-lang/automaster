// in the apps every school has a landmark and a colour of its own. real schools don't come with one, so it's chosen
// from the school's id, and two of an applicant's schools don't share one until all ten are taken. schools are taken
// in the order they were added, so each keeps its look as others arrive. pure; the pictures ship inside the apps
export const LOOKS = ["clocktower", "blocks", "spire", "temple", "gothic", "dome", "observatory", "lighthouse", "waterfront", "bellhouse"] as const;
export type Look = (typeof LOOKS)[number];

// FNV-1a: small, and the same everywhere
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export const lookOf = (id: string): Look => LOOKS[hash(id) % LOOKS.length];

export function looksFor(schools: { id: string; at: string }[]): Map<string, Look> {
  const out = new Map<string, Look>();
  const used = LOOKS.map(() => 0);
  for (const s of [...schools].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))) {
    if (out.has(s.id)) continue;
    const least = Math.min(...used);
    let i = hash(s.id) % LOOKS.length;
    while (used[i] !== least) i = (i + 1) % LOOKS.length;
    used[i]++;
    out.set(s.id, LOOKS[i]);
  }
  return out;
}
