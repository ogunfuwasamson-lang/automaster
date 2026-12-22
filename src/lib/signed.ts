// a signed application's essays don't change under the signature. editing one after signing used to add a version nobody
// had approved, and the form filler, which sends only approved versions, left the essay out without a word (audit,
// 22 dec 2026). now a signed application is reopened to edit it, and signed again. pure, so it's tested

const SIGNED = ["packet_approved"];
const BEFORE = ["researching", "shortlisted", "preparing", "ready_for_review"];

// open: edit freely. signed: reopen first. sent: it's with the school (or closed), so what's here is the record of it
export type EssayLock = "open" | "signed" | "sent";
export const essayLock = (status: string): EssayLock => (BEFORE.includes(status) ? "open" : SIGNED.includes(status) ? "signed" : "sent");

export const LOCK_SAYS: Record<Exclude<EssayLock, "open">, string> = {
  signed: "You've signed this application. Reopen it to change an essay, then sign again",
  sent: "This is the version that went to the school, so it can't be changed here",
};

type Piece = { artifact_id: string; title?: string; version: number };
type Art = { id: string; title?: string; current_version: number };

// signed pieces whose current version isn't the one that was signed. nothing is submitted while there are any
export function changedSinceSigning(snapshot: { pieces?: Piece[] } | null | undefined, arts: Art[]): string[] {
  const now = new Map(arts.map((a) => [a.id, a]));
  return (snapshot?.pieces ?? []).filter((p) => now.get(p.artifact_id)?.current_version !== p.version).map((p) => p.title ?? "an essay");
}
