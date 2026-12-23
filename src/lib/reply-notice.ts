import { shortName } from "@/lib/app/shared";

// a school has written: what the bell and the applicant's phone say about it. who wrote and what kind of email it is,
// never what's in it, because it shows on a locked phone. null when there's nothing they'd want to be told, or when
// another notice already says it (a waived fee, a visa document, a sponsor's answer). pure
export type Reply = { kind: string; waiver?: string | null; due_date?: string | null };
export type ReplyNotice = { title: string; body: string; action: string; urgent: boolean };

export function replyNotice(c: Reply, school: string, proved: boolean): ReplyNotice | null {
  const s = shortName(school);
  const say = (title: string, body: string, action = "See it", urgent = false): ReplyNotice => ({ title, body, action, urgent });
  const n = (() => {
    switch (c.kind) {
      // the same words for a yes and a no: nobody should read a rejection off their lock screen
      case "decision_admit":
      case "decision_reject":
      case "decision_waitlist":
        return say(`${s} has decided`, "Open it when you're ready.", "Open it", true);
      case "interview_invite":
        return say(`${s} wants to meet you`, "See when, and get ready with your agents.", "See it", true);
      case "document_request":
        return say(`${s} asks for a document`, "See what they need.", "See it", !!c.due_date);
      case "action_required":
        return say(`${s} needs something from you`, "See what they ask.", "See it", !!c.due_date);
      case "aid_offer":
        return say(`${s} wrote about money for you`, "Open it to see what they offer.", "Open it");
      case "fee_waiver_reply":
        return c.waiver === "granted" && proved ? null : say(`${s} answered about its fee`, "See what they said.");
      case "offer_accepted":
        return say(`${s} says you've accepted`, "Is that right?", "Answer", true);
      case "housing":
        return say(`${s} wrote about housing`, "See the dates.", "Read it");
      case "orientation":
        return say(`${s} wrote about your first days`, "See the dates.", "Read it");
      default:
        return null;
    }
  })();
  if (!n || proved) return n;
  return { title: `An email says it's from ${s}`, body: "We couldn't confirm that. Check it before you act on it.", action: "Read it", urgent: false };
}
