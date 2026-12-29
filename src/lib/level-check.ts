import type { Profile } from "@/lib/profile";

// someone who asked for an undergraduate place though their profile shows a finished degree. some do want a second
// bachelor's, but many read "what do you want to study?" as "what have you studied?", and the level decides every
// school and scholarship they're shown. so we ask, and never change it for them. pure, so it's tested.
const MASTERS = /\b(master'?s?|m\.?\s?sc|m\.?\s?a|m\.?\s?b\.?\s?a|m\.?\s?p\.?\s?h|m\.?\s?eng|m\.?\s?phil|m\.?\s?ed|ll\.?\s?m)\b/i;
const BACHELORS = /\b(bachelor'?s?|b\.?\s?sc|b\.?\s?a|b\.?\s?b\.?\s?a|b\.?\s?eng|b\.?\s?tech|b\.?\s?ed|ll\.?\s?b|mbbs|doctor of medicine)\b/i;
const NOT_DONE = /in progress|ongoing|expected|pending|present/i;

type Study = Pick<Profile["education"][number], "degree" | "end" | "grade">;

// a degree counts once its end date has passed. no date, or one still to come: it may not be finished, so it doesn't
function finished(e: Study, today: string): boolean {
  const end = (e.end ?? "").trim();
  if (!/^\d{4}(-\d{2}){0,2}$/.test(end) || NOT_DONE.test(e.grade ?? "")) return false;
  return end.length === 4 ? end < today.slice(0, 4) || (end === today.slice(0, 4) && !!e.grade) : end.slice(0, 7) <= today.slice(0, 7);
}

export function degreeHeld(education: Study[], today: string): "bachelor's" | "master's" | null {
  const done = education.filter((e) => e.degree && finished(e, today));
  return done.some((e) => MASTERS.test(e.degree!) && !BACHELORS.test(e.degree!)) ? "master's" : done.some((e) => BACHELORS.test(e.degree!)) ? "bachelor's" : null;
}

// what to say to someone whose level and degree don't fit together, or null
export function levelDoubt(p: Pick<Profile, "education" | "goals">, today: string): { title: string; text: string } | null {
  if (p.goals.study_level !== "undergraduate") return null;
  const held = degreeHeld(p.education, today);
  if (!held) return null;
  const next = held === "master's" ? "a PhD or another master's" : "a master's";
  return { title: "Is an undergraduate place what you want?", text: `Your profile shows you already hold a ${held} degree. If you're looking for ${next}, change the level in your profile and your matches change straight away.` };
}
