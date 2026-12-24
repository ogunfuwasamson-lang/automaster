import type { WirePatch } from "@/lib/profile";

// what a document said, as the short lines a person checks: "Degree: BSc Economics", "Average: 4.21 out of 5". the
// intake agent has already pulled these out for the profile (agents/intake); this keeps them with the document too, so
// its page can say what was read in it, and mark the words on it

export type DocFact = { label: string; value: string };
const MOST = 16;
const said = (...x: (string | null | undefined)[]) => x.map((s) => (s ?? "").trim()).filter(Boolean);
const year = (s: string) => s.match(/(19|20)\d{2}/)?.[0] ?? "";
// newest first; one with no end is still going
const newest = <T extends { start: string; end: string }>(rows: T[]) => [...rows].sort((a, b) => (year(b.end) || "9999").localeCompare(year(a.end) || "9999") || year(b.start).localeCompare(year(a.start)));

const degreeOf = (e: { degree: string; field: string }) => {
  const [d, f] = [e.degree.trim(), e.field.trim()];
  return !f || d.toLowerCase().includes(f.toLowerCase()) ? d || f : [d, f].filter(Boolean).join(" ");
};
const averageOf = (e: { grade: string; gpa: string; gpa_scale: string }) => (e.gpa.trim() && e.gpa_scale.trim() ? `${e.gpa.trim()} out of ${e.gpa_scale.trim().replace(/\.0+$/, "")}` : e.grade.trim());

export function readIn(w: WirePatch): DocFact[] {
  const out: DocFact[] = [];
  const add = (label: string, value: string) => value && out.length < MOST && !out.some((f) => f.label === label && f.value === value) && out.push({ label, value: value.slice(0, 200) });
  const jobs = newest(w.work).map((j) => ({ ...j, when: year(j.start) ? `${year(j.start)} to ${year(j.end) || "now"}` : "" }));
  jobs.slice(0, 4).forEach((j, i) => add(i ? "Before that" : "Work", said(j.role, j.company, j.when).join(", ")));
  newest(w.education).slice(0, 3).forEach((e, i) => {
    if (i) return add("Also", said(degreeOf(e), e.institution, year(e.end)).join(", "));
    add("Degree", degreeOf(e));
    add("Average", averageOf(e));
    add("Finished", e.end.trim());
    add("From", e.institution.trim());
  });
  for (const t of w.tests) add(t.name === "Other" ? "Test" : t.name, said(t.score, t.status === "taken" ? t.date : t.status.replace("_", " ")).join(", "));
  const fact = (f: string) => w.facts.find((x) => x.field === f)?.value.trim() ?? "";
  add("Name", fact("identity.full_name"));
  add("Citizenship", fact("identity.citizenship"));
  const skills = w.lists.find((l) => l.field === "skills")?.values.map((s) => s.trim()).filter(Boolean) ?? [];
  add("Skills", skills.slice(0, 8).join(", "));
  return out;
}

const COUNT = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
// up to three things worth seeing the moment it's read. the agent words its own; these stand in when it didn't
export function foundIn(own: string[], w: WirePatch, now = new Date()): string[] {
  const good = own.map((s) => s.replace(/\s+/g, " ").replace(/[.\s]+$/, "").trim()).filter((s) => s.length > 3 && s.length <= 48);
  if (good.length) return good.slice(0, 3);
  const first = Math.min(...w.work.map((j) => +year(j.start)).filter(Boolean));
  const last = w.work.some((j) => !j.end.trim()) ? now.getUTCFullYear() : Math.max(...w.work.map((j) => +year(j.end)).filter(Boolean), 0);
  const years = Number.isFinite(first) && last > first ? last - first : 0;
  const top = newest(w.education)[0];
  const story = w.stories[0]?.title.trim() ?? "";
  return said(
    years ? (years === 1 ? "A year of work" : `${COUNT[years] ?? years} years of work`) : "",
    story.length <= 48 ? story.charAt(0).toUpperCase() + story.slice(1) : "",
    top ? said(degreeOf(top), averageOf(top)).join(", ") : "",
  ).slice(0, 3);
}
