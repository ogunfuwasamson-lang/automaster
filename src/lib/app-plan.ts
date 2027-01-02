// one application's remaining steps, in order, with who does each: the applicant, the agents, or the school.
// built from what's already stored; nothing new is tracked for it.

import { waiverStep, type Way } from "@/lib/fee-waiver";

export type Who = "you" | "agents" | "school";
export type PlanStep = { key: string; label: string; who: Who; state: "done" | "now" | "next"; detail?: string; href?: string };

export type PlanInput = {
  status: string;
  essaysTotal: number;
  essaysApproved: number;
  essaysWorking: boolean;
  attested: boolean;
  runnerStatus: string | null;
  runnerNote: string | null;
  openQuestions: number;
  essayQuestions?: number; // what the agents need to know before they write (lib/essay-ask)
  account?: "open" | "made" | null; // their account on the school's site: theirs to make, or made (lib/open-door)
  fee: number | null;
  waiver: string | null;
  way?: Way; // the way the school's own rules give (lib/fee-waiver)
  deadline: string | null;
};

const ORDER = ["researching", "shortlisted", "preparing", "ready_for_review", "packet_approved", "submitted", "under_review", "interview", "waitlisted", "admitted", "accepted", "rejected", "declined", "withdrawn"];
const past = (status: string, than: string) => ORDER.indexOf(status) > ORDER.indexOf(than);

export function planFor(a: PlanInput): PlanStep[] {
  const steps: Omit<PlanStep, "state">[] = [];
  const done = new Set<string>();
  const submitted = a.status === "submitted" || past(a.status, "submitted");

  steps.push({ key: "research", label: "Check what the programme asks for, and when", who: "agents" });
  if (past(a.status, "shortlisted") || a.essaysTotal) done.add("research");

  // their account on the school's site, made while the essays are written. it holds nothing up until it's signed
  const waits = a.account === "open" && a.attested && !submitted;
  if (a.account && !submitted) steps.push({ key: "account", label: "Make your account on their site", who: "you", href: a.attested ? "#portal" : "#account" });
  if (a.account === "made") done.add("account");

  // a school that asks for no essays has nothing to write or read (lib/no-essays): it's ready with none
  const none = !a.essaysTotal && past(a.status, "preparing");
  if (a.essayQuestions && !submitted && !a.attested) steps.push({ key: "answers", label: `Answer ${a.essayQuestions} question${a.essayQuestions === 1 ? "" : "s"} for your essay`, who: "you", href: "#questions" });
  if (!none) steps.push({ key: "write", label: a.essaysTotal ? `Write and check ${a.essaysTotal} ${a.essaysTotal === 1 ? "essay" : "essays"}` : "Write and check the essays", who: "agents" });
  if (a.essaysTotal && !a.essaysWorking && !a.essayQuestions) done.add("write");

  if (!none) steps.push({ key: "approve", label: "Read and approve the essays", who: "you", detail: a.essaysTotal ? `${a.essaysApproved} of ${a.essaysTotal} approved` : undefined, href: "#essays" });
  if (a.attested || (a.essaysTotal > 0 && a.essaysApproved >= a.essaysTotal)) done.add("approve");

  steps.push({ key: "sign", label: "Sign the application", who: "you", href: "#sign" });
  if (a.attested) done.add("sign");

  // a waiver nobody asked for has nothing to save once the form is in
  const ask = a.fee && a.fee > 0 ? waiverStep(a.waiver ? "ask" : a.way, a.fee) : null;
  if (ask && (!submitted || a.waiver)) {
    steps.push({ key: "waiver", ...ask, detail: a.waiver === "granted" ? "waived" : a.waiver === "denied" ? "declined" : a.waiver === "requested" ? "asked, waiting for the school" : undefined });
    if (a.waiver) done.add("waiver");
  }

  if (a.openQuestions > 0 && !submitted) steps.push({ key: "questions", label: `Answer ${a.openQuestions} question${a.openQuestions === 1 ? "" : "s"} the form asks`, who: "you", href: "#questions" });

  const stuck = a.runnerStatus === "needs_you" && !submitted && !waits;
  steps.push({ key: "submit", label: "Fill in the form and send it", who: stuck ? "you" : "agents", detail: stuck ? (a.runnerNote ?? "your agents need you on the form") : a.runnerStatus === "running" ? "on the form now" : undefined, href: "#portal" });
  // sent, by the agents or by the applicant's own hand: nothing before the school's answer is left to do
  if (submitted) for (const k of ["research", "write", "approve", "sign", "submit"]) done.add(k);

  steps.push({ key: "decision", label: "The school decides", who: "school", detail: ["admitted", "accepted", "declined"].includes(a.status) ? "admitted" : a.status === "rejected" ? "not admitted" : a.status === "waitlisted" ? "waitlisted" : undefined });
  if (["admitted", "accepted", "declined", "rejected", "waitlisted", "withdrawn"].includes(a.status)) done.add("decision");

  // the first step not done is the one happening now. a fee waiver runs alongside, so it never holds the line
  const beside = (key: string) => key === "waiver" || (key === "account" && !waits);
  let nowGiven = false;
  return steps.map((st) => {
    if (done.has(st.key)) return { ...st, state: "done" as const };
    if (!nowGiven && !beside(st.key)) {
      nowGiven = true;
      return { ...st, state: "now" as const };
    }
    return { ...st, state: "next" as const };
  });
}
