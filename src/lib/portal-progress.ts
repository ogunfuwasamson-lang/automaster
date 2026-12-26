// what an applicant sees of the agents' work on one school's portal: a line of milestones and one plain sentence.
// the raw runner note is written for the operator (what the page said, what the agents tried); the applicant gets
// it only when the next step is theirs. pure, so the application page, the dashboard and the tests agree.
import { appStoreUrl } from "@/lib/app-store";

export type StageKey = "portal" | "account" | "signin" | "form" | "documents" | "pay" | "submitted";
export type Stage = { key: StageKey; label: string; state: "done" | "now" | "next"; detail?: string };

// the stops where the next step is the applicant's. every other stop (stuck on a page, a run that failed, a hang,
// a portal we couldn't find) is ours: the operator is told and the applicant isn't asked to debug it
export const YOURS = new Set(["account", "login", "verification", "payment", "unpaid", "captcha", "blocked", "question", "missing", "documents", "personal", "closed", "review", "credits", "phone", "byhand", "test"]);

// the form is being filled in on the applicant's own device, not in our cloud browser: no cloud job runs it
export const onTheirDevice = (mode: string | null | undefined) => mode === "extension" || mode === "phone";

export type RunView = {
  portal?: { url?: string; ok?: boolean; at?: number } | null;
  signedIn?: boolean;
  accountAt?: number;
  route?: unknown[];
  formPages?: string[];
  stepOf?: { at: number; of: number } | null;
  uploads?: string[];
  reachedSubmit?: boolean;
  paymentAt?: number;
  resting?: string | null; // the day's effort cap was reached: carries on at this time (iso)
  wait?: { until: string | null; why: string } | null; // parked by the credit rules (lib/jobs noteRunnerWait)
  phoneRefused?: boolean; // the school's site turns phones away as well
  oursSince?: number; // when it stopped on our side (agents/runner stallAlert): cleared when a run gets going again
};

// how long a stop on our side has lasted, in words ("40 minutes", "3 hours", "2 days"); null without a time
export function stoppedFor(since: number | null | undefined, now = Date.now()): string | null {
  if (!since || !Number.isFinite(since) || since > now) return null;
  const mins = Math.max(1, Math.round((now - since) / 60_000));
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"}`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"}`;
  return `${Math.round(hours / 24)} days`;
}

export type PortalInput = {
  status: string; // the application's status
  runnerStatus: string | null;
  reason?: string | null;
  note?: string | null;
  paused?: boolean;
  pausedAll?: boolean;
  school: string;
  fee?: number | null;
  st?: RunView | null;
};

const SUBMITTED = new Set(["submitted", "under_review", "interview", "waitlisted", "admitted", "rejected"]);
const stuckish = (s: string | null) => s === "needs_you" || s === "failed";

// a review hold the agents made on a page that wasn't the application's own review page (ku leuven's doctoral
// instructions page): that's a wrong turn, not something for the applicant to check
const WRONG_PAGE = /\bnot (a|the|an) (pre-?submit(ting)? )?(review|summary|application) page\b|\bgeneral (instructions|information) page\b|\bnot (a|the) .{0,40}application portal\b/i;

export function ourSide(v: Pick<PortalInput, "runnerStatus" | "reason" | "note" | "status">): boolean {
  if (SUBMITTED.has(v.status)) return false;
  if (!stuckish(v.runnerStatus)) return false;
  if (v.runnerStatus === "failed") return true;
  if (v.reason === "review" && WRONG_PAGE.test(v.note ?? "")) return true;
  return !YOURS.has(v.reason ?? "");
}

// the applicant's turn: a stop whose next step is theirs
export const yourTurn = (v: Pick<PortalInput, "runnerStatus" | "reason" | "note" | "status">) => v.runnerStatus === "needs_you" && !ourSide(v) && !SUBMITTED.has(v.status);

export function portalStages(v: PortalInput): Stage[] {
  const st = v.st ?? {};
  const sent = SUBMITTED.has(v.status);
  const pages = st.formPages?.length ?? 0;
  const inForm = pages > 0 || !!st.reachedSubmit;
  const done: Record<StageKey, boolean> = {
    portal: sent || inForm || !!st.signedIn || !!st.accountAt || !!st.portal?.ok || (st.route?.length ?? 0) > 2,
    account: sent || inForm || !!st.signedIn || !!st.accountAt,
    signin: sent || inForm || !!st.signedIn,
    form: sent || !!st.reachedSubmit,
    documents: sent || !!st.reachedSubmit,
    pay: sent,
    submitted: sent,
  };
  const fee = v.fee ?? null;
  const step = st.stepOf && st.stepOf.of > 1 && st.stepOf.at <= st.stepOf.of ? st.stepOf : null;
  const ups = st.uploads?.length ?? 0;
  const list: Omit<Stage, "state">[] = [
    { key: "portal", label: "Found" },
    { key: "account", label: "Account" },
    { key: "signin", label: "Signed in" },
    { key: "form", label: "Form", detail: step ? `section ${step.at} of ${step.of}` : pages ? `${pages} page${pages === 1 ? "" : "s"} done` : undefined },
    { key: "documents", label: "Documents", detail: ups ? `${ups} uploaded` : undefined },
    { key: "pay", label: fee ? "Ready to pay" : "Final check" },
    { key: "submitted", label: "Submitted" },
  ];
  let nowGiven = false;
  const started = v.runnerStatus !== "idle" || inForm || !!st.signedIn || sent;
  return list.map((s) => {
    if (done[s.key]) return { ...s, state: "done" as const };
    if (!nowGiven && started) {
      nowGiven = true;
      return { ...s, state: "now" as const };
    }
    return { ...s, state: "next" as const };
  });
}

// the same milestones as lines a person reads in the phone apps: [done, going on now, still to come]
const LINES: Record<StageKey, [string, string, string]> = {
  portal: ["Found their form", "Finding their form", "Find their form"],
  account: ["Your account on their site", "Making your account on their site", "Your account on their site"],
  signin: ["Signed in", "Signing in", "Sign in"],
  form: ["Your answers are in", "Putting your answers in", "Your answers"],
  documents: ["Your documents are in", "Adding your documents", "Your documents"],
  pay: ["Checked once more", "Checking it once more", "A last check"],
  submitted: ["Sent, with your signature", "Sending it, with your signature", "Sent, with your signature"],
};
const FEE: [string, string, string] = ["The fee is settled", "Their fee", "Their fee"];
export const portalLines = (v: PortalInput): Stage[] =>
  portalStages(v).map((s) => ({ ...s, label: (s.key === "pay" && v.fee ? FEE : LINES[s.key])[s.state === "done" ? 0 : s.state === "now" ? 1 : 2] }));

const money = (fee: number | null | undefined) => (fee ? `$${fee} ` : "");

// one plain sentence: where this application stands on the portal, and whether anything is the applicant's to do
export function portalSentence(v: PortalInput): string {
  const school = v.school || "the school";
  if (SUBMITTED.has(v.status)) return `Submitted. ${school} has your application.`;
  if (v.pausedAll) return "You paused all agents, so nothing on this application moves. When you resume, they pick up on the same page.";
  if (v.paused) return "Paused. The agents kept their place; Resume carries on from the same page.";
  if (v.st?.resting && v.runnerStatus !== "needs_you") return "Resting for today after a long session on this application form. The agents carry on tomorrow by themselves.";
  if (v.st?.wait && v.runnerStatus !== "needs_you") {
    const day = v.st.wait.until ? new Date(v.st.wait.until).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }) : null;
    return `Waiting${day ? ` until ${day}` : ""}: ${v.st.wait.why}. The agents carry on by themselves${day ? " then" : ""}.`;
  }
  // review P6: the applicant sees how long it has been and knows they'll be told when it moves (no promised time:
  // nothing measures how long these take yet)
  if (ourSide(v)) {
    const f = stoppedFor(v.st?.oursSince);
    return `Ivyward is working on ${school}'s application site${f ? `; it stopped ${f} ago` : ""}. Nothing for you to do: we'll tell you when it's moving again, and ask if we need you.`;
  }
  if (v.runnerStatus === "needs_you") {
    switch (v.reason) {
      case "account":
        return `Create your ${school} account with the email and password below. The agents sign in and carry on once it's made.`;
      case "login":
        return `${school}'s site won't take the saved login. Sign in or reset the password on the site, and the agents carry on.`;
      case "verification":
        return `${school} sent a code or link to your email. Connect Gmail, or enter it on the site, and the agents carry on.`;
      case "payment":
      case "unpaid":
        return `Everything is filled in. Pay the ${money(v.fee)}application fee and it's submitted.`;
      case "phone":
        return v.st?.formPages?.length || v.st?.signedIn
          ? `Your place in ${school}'s form is kept. Carry on in the Ivyward app on your phone: the agents fill it in, and you press Submit.`
          : `${school}'s site only trusts your own device, so the agents finish the form in the Ivyward app on your phone. You press Submit.`;
      case "captcha":
      case "blocked":
        return appStoreUrl() && !v.st?.phoneRefused
          ? `${school}'s application site only trusts your own device. Get the free Ivyward app and the agents finish it on your phone.`
          : `${school}'s application site only lets your own browser in. Add Ivyward to Chrome (free) and the agents finish it there.`;
      case "credits":
        return `The agents are waiting for credits to carry on with ${school}. Add credits and they start again within minutes.`;
      case "question":
        return `${school}'s form asks something your profile doesn't answer. Answer it and the agents carry on.`;
      case "missing":
        return "The application form asks for details your profile doesn't have yet. Add them and the agents carry on.";
      case "documents":
        return "The application needs a document your packet doesn't have yet. Add it and the agents carry on.";
      case "personal":
        return `${school}'s form asks for an identity number or document, which the agents never type for you. Fill in that part on the site, and the agents carry on.`;
      case "closed":
        return `${school}'s site says applications aren't open for this intake.`;
      case "review":
        return "Check one thing before it's submitted.";
      case "byhand":
        return `${school} asks applicants to fill in its form without an agent. Open its site, copy your answers across, then tell us it's sent.`;
      case "test":
        return `This is a test account, so nothing is sent to ${school}. To see a form being filled in, open Help, then "Watch agents fill in a form".`;
    }
  }
  if (v.runnerStatus === "ready" || v.runnerStatus === "running") {
    const now = portalStages(v).find((s) => s.state === "now");
    switch (now?.key) {
      case "portal":
        return `Finding ${school}'s application form.`;
      case "account":
        return `Creating your ${school} account.`;
      case "signin":
        return `Signing in to ${school}'s site.`;
      case "form":
        return `Filling in the form${now.detail ? `: ${now.detail}` : ""}.`;
      case "documents":
        return "Uploading your documents.";
      case "pay":
        return "Getting it ready to submit.";
      default:
        return `Working on ${school}'s application.`;
    }
  }
  return "Ready. Press Submit it for me and the agents take it from here.";
}

// why a portal job is parked, from the credit rules' reason, in the applicant's words (lib/jobs noteRunnerWait)
export function runnerWaitWhy(msg: string): { credits: boolean; text: string } {
  const reason = msg.replace(/^(budget|hold):\s*/i, "").trim();
  if (/monthly( \w+)? limit reached/i.test(reason)) return { credits: false, text: "this month's allowance for agent work is used up" };
  if (/unlock|out of credits|starter|free allowance|buy|credits/i.test(reason)) return { credits: true, text: reason.charAt(0).toUpperCase() + reason.slice(1) };
  return { credits: false, text: reason || "the agents are waiting their turn" };
}
