// whose turn it is on an application, in one line for the applications list: the applicant, the agents, or the school.
// the list used to show a status word, and on a phone not even that. pure.
import { ourSide, yourTurn } from "@/lib/portal-progress";

export type Turn = { who: "you" | "agents" | "school" | "done"; text: string };

export type TurnApp = {
  status: string;
  runnerStatus: string | null;
  reason: string | null;
  note: string | null;
  paused?: boolean;
  essaysTotal: number;
  essaysApproved: number;
  essaysReady: number; // written, checked, waiting to be read (or with a line only they can settle)
  closed?: boolean; // the date it was for has passed
  asked?: number; // questions the agents need answered before they write its essays (lib/essay-ask)
};

const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

// the applicant's step on the school's form, by why the agents stopped
const STEP: Record<string, string> = {
  account: "create the account on the school's site",
  login: "sign in to the school's site",
  verification: "enter the code from your email",
  payment: "pay the application fee",
  unpaid: "pay the application fee",
  captcha: "finish one step in your own browser",
  blocked: "finish one step in your own browser",
  phone: "finish the form on your phone",
  credits: "add credits",
  question: "answer a question on the form",
  missing: "add a few details",
  documents: "add a document",
  personal: "fill in your identity details on the form",
  closed: "the school isn't taking applications now",
  review: "check it before it goes",
  byhand: "fill in this one yourself",
  test: "a test account: nothing is sent",
};

export function turnOf(a: TurnApp): Turn {
  const before = ["preparing", "ready_for_review", "packet_approved"].includes(a.status);
  if (before && a.closed) return { who: "you", text: a.status === "packet_approved" ? "the date has passed: check with the school" : "the date has passed: choose what to do" };
  switch (a.status) {
    case "preparing":
      // answers first: the agents can't write without them, and only wait so long. a written essay keeps
      if (a.asked) return { who: "you", text: `answer ${n(a.asked, "question")} for your essay` };
      if (a.essaysReady > 0) return { who: "you", text: `read ${n(a.essaysReady, "essay")}` };
      return { who: "agents", text: a.essaysTotal ? "writing your essays" : "finding out what it asks for" };
    case "ready_for_review": {
      const left = a.essaysTotal - a.essaysApproved;
      return { who: "you", text: left > 0 ? `read and approve ${n(left, "essay")}` : "sign it" };
    }
    case "packet_approved": {
      if (a.paused) return { who: "you", text: "paused: resume when you're ready" };
      const v = { status: a.status, runnerStatus: a.runnerStatus, reason: a.reason, note: a.note };
      if (ourSide(v)) return { who: "agents", text: "we're fixing a problem on our side" };
      if (yourTurn(v)) return { who: "you", text: STEP[a.reason ?? ""] ?? "one step on the school's form" };
      return { who: "agents", text: "filling in the application form" };
    }
    case "submitted":
    case "under_review":
      return { who: "school", text: "deciding" };
    case "waitlisted":
      return { who: "school", text: "you're on the waiting list" };
    case "interview":
      return { who: "you", text: "prepare for the interview" };
    case "admitted":
      return { who: "you", text: "answer the offer" };
    case "accepted":
      return { who: "agents", text: "planning your move" };
    default:
      return { who: "done", text: a.status === "rejected" ? "not admitted" : a.status === "declined" ? "you turned it down" : "closed" };
  }
}

export const WHO: Record<Turn["who"], string> = { you: "You", agents: "Agents", school: "The school", done: "" };
