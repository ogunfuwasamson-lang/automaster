// what a school asked for in an email, while it still waits for the applicant: not once they've written back, once its date
// has passed, or once they've said it's done (api/messages "done"). one rule for the website and the phone apps. pure
export type AskMail = { direction: string; status: string; action_needed?: string | null; due_date?: string | null; sent_at: string | null; created_at: string };

const at = (m: AskMail) => m.sent_at ?? m.created_at;

// the newest one still open. a letter they've sent since answers everything before it
export function openAsk<T extends AskMail>(messages: readonly T[], today = new Date().toISOString().slice(0, 10)): T | null {
  const replied = messages.filter((m) => m.direction === "out" && ["sent", "scheduled"].includes(m.status)).map(at).sort().at(-1) ?? "";
  return messages.filter((m) => m.direction === "in" && m.action_needed && at(m) > replied && !(m.due_date && m.due_date < today)).sort((a, b) => at(b).localeCompare(at(a)))[0] ?? null;
}
