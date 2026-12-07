// what a student says about an award they were matched to (the shortlist's Funding tab, review P2), and how it's
// stored in user_funding.status, so funded admissions can be counted from their own updates. Pure, so it's tested.

export const STATUSES = {
  applying: "preparing",
  applied: "applied",
  awarded: "awarded",
  not_awarded: "lost",
  not_for_me: "declined",
} as const;
export type StudentStatus = keyof typeof STATUSES | "undo";

const LABEL: Record<string, string> = { preparing: "Applying", applied: "Applied", awarded: "Awarded", lost: "Not awarded", declined: "Not for me" };
export const statusLabel = (s: string | null | undefined) => LABEL[s ?? ""] ?? "Matched";

export function studentStatusOf(s: string | null | undefined): keyof typeof STATUSES | null {
  const hit = Object.entries(STATUSES).find(([, v]) => v === s);
  return hit ? (hit[0] as keyof typeof STATUSES) : null;
}

// the stored value for a choice; "undo" goes back to matched, or to applying when the agents are preparing it
export function storedStatus(choice: StudentStatus, hasApplication: boolean): string {
  if (choice === "undo") return hasApplication ? "preparing" : "identified";
  return STATUSES[choice];
}

const SENT = new Set(["submitted", "under_review", "interview", "admitted", "waitlisted", "rejected", "accepted", "declined"]);

export interface Tracked {
  status: string | null;
  amount_awarded_usd: number | null;
  applications?: { status: string | null } | null;
}

// the line at the top of the tab: how many they've applied for, and what they've won
export function tally(rows: Tracked[]): { applied: number; awarded: number; awardedUsd: number } {
  let applied = 0;
  let awarded = 0;
  let awardedUsd = 0;
  for (const r of rows) {
    const sent = ["applied", "awarded", "lost"].includes(r.status ?? "") || SENT.has(r.applications?.status ?? "");
    if (sent) applied++;
    if (r.status === "awarded") {
      awarded++;
      awardedUsd += Math.max(0, Number(r.amount_awarded_usd) || 0);
    }
  }
  return { applied, awarded, awardedUsd };
}

// the tab's order: still to act on first (soonest open deadline, then no date, then passed), then what's settled
// (awarded, not awarded), then what they set aside
export function matchRank(r: { status: string | null; deadline: string | null; fit: string | null }, today: string): string {
  const group = r.status === "declined" ? "3" : r.status === "awarded" || r.status === "lost" ? "2" : "1";
  const when = r.deadline && r.deadline >= today ? `0${r.deadline}` : r.deadline ? `2${r.deadline}` : "1";
  const fit = { strong: "0", possible: "1", long_shot: "2" }[r.fit ?? ""] ?? "3";
  return `${group}${when}${fit}`;
}
