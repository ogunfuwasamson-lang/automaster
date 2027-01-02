import type { Stage } from "@/lib/portal-progress";

// what a signed application's page says about the school's form: the heading at the top of the page, the line under it,
// and the caption on the stop it's at. pure, so the top of the page and the box with the button say the same thing

export type FormState = {
  runnerStatus: string;
  reason: string | null;
  school: string;
  fee: number | null;
  sentence: string; // lib/portal-progress
  stages: Stage[];
  ours: boolean; // stopped on our side
  paused: boolean;
  pausedAll: boolean;
  resting: boolean;
};

// the step that is the applicant's, named as what to do
function yours(reason: string | null, school: string, fee: number | null): string {
  switch (reason) {
    case "account":
      return `Create your ${school} account`;
    case "login":
      return `Sign in to ${school}'s site`;
    case "verification":
      return "Enter the code from your email";
    case "payment":
    case "unpaid":
      return fee ? `Pay the $${fee} application fee` : "Pay the application fee";
    case "captcha":
    case "blocked":
      return "Finish one step in your own browser";
    case "phone":
      return "Finish it on your phone";
    case "credits":
      return "Add credits to carry on";
    case "question":
      return "Answer a question on the form";
    case "missing":
      return "Add a few details to your profile";
    case "documents":
      return "Add a document";
    case "personal":
      return "Fill in your identity details on the form";
    case "closed":
      return "Applications aren't open for this intake";
    case "review":
      return "Check one thing before it's submitted";
    case "byhand":
      return "Fill in this one yourself";
    case "test":
      return "This is a test account";
    default:
      return "One step needs you";
  }
}
const CAPTION: Record<string, string> = {
  account: "Your step",
  login: "Sign-in",
  verification: "Email code",
  payment: "Fee",
  unpaid: "Fee",
  captcha: "Bot check",
  blocked: "Bot check",
  phone: "On your phone",
  credits: "Credits",
  question: "A question",
  missing: "Details",
  documents: "A document",
  personal: "Only you",
  closed: "Closed",
  review: "Your check",
  byhand: "Only you",
  test: "Test",
};
// what the agents are doing, by the stop they're on
const WORKING: Record<string, string> = {
  portal: "Finding the application form",
  account: "Creating your account",
  signin: "Signing in",
  form: "Filling in the application form",
  documents: "Uploading your documents",
  pay: "Final check before submitting",
  submitted: "Submitting",
};
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function formWords(f: FormState) {
  const working = f.runnerStatus === "ready" || f.runnerStatus === "running";
  const theirs = f.runnerStatus === "needs_you" && !f.ours;
  const stopped = f.pausedAll || f.paused;
  const now = f.stages.find((s) => s.state === "now");
  const heading = f.pausedAll
    ? "Your agents are paused"
    : f.paused
      ? "This application is paused"
      : f.resting
        ? "Resting until tomorrow"
        : f.ours
          ? "Ivyward is on it"
          : theirs
            ? yours(f.reason, f.school, f.fee)
            : working
              ? (WORKING[now?.key ?? "portal"] ?? "Working on the application")
              : "Ready to submit";
  const caption = stopped ? "Stopped here" : theirs ? (CAPTION[f.reason ?? ""] ?? "Your step") : f.ours ? "We're on it" : f.resting ? "Carries on tomorrow" : now?.detail ? capital(now.detail) : null;
  // the two blocks where the applicant acts outside Ivyward get a line of their own
  const line =
    !stopped && theirs && f.reason === "account"
      ? `${f.school}'s site needs you to make the account yourself. Use exactly this email and password, then the agents sign in and finish the application.`
      : !stopped && theirs && (f.reason === "captcha" || f.reason === "blocked")
        ? `${f.school}'s site turns away automated browsers. Open it in your own browser and the agents carry on from there.`
        : f.sentence;
  return { heading, line, caption, working, theirs, stopped, notStarted: f.runnerStatus === "idle" && !stopped };
}
