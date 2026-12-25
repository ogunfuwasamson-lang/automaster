// somebody says an answer from the agents was offensive, unsafe or wrong. the words are the same on the website and in the
// apps, and the operator reads every one (admin > Agents and system). pure, so it's tested
export const REPORT_WHY = [
  { id: "offensive", label: "It's offensive or upsetting" },
  { id: "unsafe", label: "Following it could harm someone" },
  { id: "wrong", label: "It's wrong or made up" },
  { id: "other", label: "Something else" },
] as const;
export type ReportWhy = (typeof REPORT_WHY)[number]["id"];

// where they read it
export const REPORT_WHERE = { ask: "Ask Ivyward", practice: "Interview practice", essay: "An essay", letter: "A letter", other: "Somewhere else" } as const;
export type ReportWhere = keyof typeof REPORT_WHERE;

// an event as the operator reads it
export type AnswerReport = { id: string; at: string; person: string; why: string; where: string; text: string; note: string | null };
export function answerReport(e: { id: string; created_at: string; user_id: string; context: unknown }): AnswerReport {
  const c = (e.context ?? {}) as { why?: string; where?: string; text?: string; note?: string | null };
  return {
    id: e.id,
    at: e.created_at,
    person: e.user_id,
    why: REPORT_WHY.find((w) => w.id === c.why)?.label ?? "Something else",
    where: REPORT_WHERE[(c.where ?? "other") as ReportWhere] ?? REPORT_WHERE.other,
    text: c.text ?? "",
    note: c.note?.trim() || null,
  };
}
