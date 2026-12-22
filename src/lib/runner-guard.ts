import { NAV_BUDGET } from "@/lib/engine-nav";
import { VISION_BUDGET } from "@/lib/engine-look";

// guards against a run that keeps stopping on the same page. before these, one portal was restarted 475 times in
// nine days, each run spending up to 30 navigator and 60 screenshot model calls on a page it could never pass.

export interface GuardState {
  lastFingerprint?: string;
  stopFingerprint?: string; // the page the last "stuck" stop happened on
  stuckRepeats?: number; // stuck stops in a row on that same page
  navCalls?: number;
  visionCalls?: number;
}

export const REPEAT_NOTE =
  "the agents stopped on the same page of this portal several times. Open the portal, get past that page (or tell Ivyward AI what it needs), then choose Try again";

// how much of the model budget this run gets: all of it, a small look (the last stop was on this page), or none
export function stuckBudget(state: GuardState, vision = VISION_BUDGET): "full" | "small" | "stop" {
  const n = state.stuckRepeats ?? 0;
  if (n >= 2) return "stop";
  if (n === 1) {
    // a quick second look: a few navigator steps and a few screenshots, then hand over
    state.navCalls = Math.max(state.navCalls ?? 0, NAV_BUDGET - 6);
    state.visionCalls = Math.max(state.visionCalls ?? 0, vision - Math.min(12, vision));
    return "small";
  }
  return "full";
}

// what to remember after a stop: a "stuck" on the same page as the previous one counts up; anything else resets
export function stuckMark(before: GuardState, after: GuardState, reason: string | null | undefined): Pick<GuardState, "stopFingerprint" | "stuckRepeats"> {
  if (reason !== "stuck") return { stopFingerprint: undefined, stuckRepeats: 0 };
  const page = after.lastFingerprint ?? "";
  const same = !!page && page === before.stopFingerprint;
  return { stopFingerprint: page || undefined, stuckRepeats: same ? (before.stuckRepeats ?? 0) + 1 : 1 };
}

// rechecks while the applicant does a step (pays, enters a code, makes the account): each opens a browser on the
// portal. Every 5 minutes, 16 times (72 for an account), about 20 applications waiting took all three browsers
// (review A4). Now 5, 10, 20, then every 40 minutes, over about the same time: 4 checks in 75 minutes, 11 in 6 hours
// for an account. Paying or "I've made it" restarts the agents at once, so a slower background check costs little
export const recheckDelay = (done: number) => Math.min(40, 5 * 2 ** Math.max(0, done)); // minutes, after `done` rechecks
export const recheckLimit = (reason: string) => (reason === "account" ? 11 : 4);

// review A7: one hard portal could take 36 runs a day, each with up to 30 navigator and 60 screenshot model calls.
// After the agents' own third run on an application today, each run looks with 15 screenshots and without the
// strongest navigator: enough to get through a page that's moving, little spent on one that isn't. A person
// pressing Try again or Resume, or paying, starts the count again (`since`, set by carryOver).
export const LEAN_AFTER = 3;
export const LEAN_VISION = 15;
// `effort` as stored once this run has started: its runs include this one
export const leanRun = (effort: { runs: number; since?: number } | null | undefined) => !!effort && effort.runs - (effort.since ?? 0) > LEAN_AFTER;
