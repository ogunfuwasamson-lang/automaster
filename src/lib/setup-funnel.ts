// setup's screens as a funnel for People › Growth (review P5/G7): which screens each new account saw, and the last
// one before it stopped. WhatsApp is required in setup (founder, 26 nov 2026); this shows what that step costs, it
// doesn't change it. app/onboarding records each screen once (api/onboarding/seen). pure, so it's tested
import { SETUP } from "@/lib/setup-steps";

export const SETUP_STEPS = [
  { key: "what", label: "What you're applying for", action: "setup.what" },
  { key: "where", label: "Where to study", action: "setup.where" },
  { key: "matches", label: "Your first matches", action: "setup.matches" },
  { key: "whatsapp", label: "WhatsApp screen", action: "setup.whatsapp" },
  { key: "linked", label: "WhatsApp linked", action: "whatsapp.linked" },
  { key: "connect", label: "Gmail and calendar", action: "setup.connect" },
  { key: "cards", label: "Question cards", action: "setup.cards" },
  { key: "done", label: "Finished setup", action: "setup.done" },
] as const;
export const SETUP_SKIPPED = "setup.skipped";
export const SETUP_ACTIONS: string[] = [...SETUP_STEPS.map((s) => s.action), SETUP_SKIPPED];

// the wizard's screen number (lib/setup-steps' SETUP), or "done" / "skipped", as the event recorded for it
export function setupAction(step: unknown): string | null {
  if (step === "done") return "setup.done";
  if (step === "skipped") return SETUP_SKIPPED;
  const byScreen: Record<number, string> = { 1: "setup.what", 2: "setup.where", [SETUP.matches]: "setup.matches", [SETUP.whatsapp]: "setup.whatsapp", [SETUP.connect]: "setup.connect", [SETUP.cards]: "setup.cards" };
  return typeof step === "number" ? (byScreen[step] ?? null) : null;
}

export interface SetupRow {
  key: string;
  label: string;
  saw: number; // accounts with this screen (or this step) recorded
  stoppedHere: number; // accounts whose furthest step is this one (none for "done")
}
export interface SetupFunnel {
  accounts: number; // the accounts counted
  opened: number; // of them, how many opened setup at all
  skipped: number; // pressed Skip setup at some point
  rows: SetupRow[];
}

export function setupFunnel(userIds: readonly string[], events: readonly { user_id: string; action: string }[]): SetupFunnel {
  const want = new Set(userIds);
  const did = new Map<string, Set<string>>();
  for (const e of events) {
    if (!want.has(e.user_id)) continue;
    const s = did.get(e.user_id) ?? new Set<string>();
    s.add(e.action);
    did.set(e.user_id, s);
  }
  const rows: SetupRow[] = SETUP_STEPS.map((s) => ({ key: s.key, label: s.label, saw: 0, stoppedHere: 0 }));
  let opened = 0;
  let skipped = 0;
  for (const id of want) {
    const s = did.get(id);
    if (!s) continue;
    if (s.has(SETUP_SKIPPED)) skipped++;
    let furthest = -1;
    SETUP_STEPS.forEach((step, i) => {
      if (!s.has(step.action)) return;
      rows[i].saw++;
      furthest = i;
    });
    if (furthest < 0) continue;
    opened++;
    if (SETUP_STEPS[furthest].key !== "done") rows[furthest].stoppedHere++;
  }
  return { accounts: want.size, opened, skipped, rows };
}
