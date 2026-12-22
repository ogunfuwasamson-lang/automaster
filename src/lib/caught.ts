import "server-only";
import { admin } from "@/lib/supabase/admin";
import { alert } from "@/lib/alerts";
import { redact } from "@/lib/redact";

// review R6: the worker's scheduled passes (digests, sweeps, nudges) used to swallow their errors with
// `.catch(() => 0)`, so a broken one showed up only when someone noticed missing emails. Now a failure is logged with
// the pass's name, counted per pass and hour in task_failures (Agents and system shows the counts), and the operator
// gets an email about the first one each day. The pass still gets its fallback value, so one broken pass doesn't stop
// the others.
export function caught<T>(task: string, fallback: T): (e: unknown) => Promise<T> {
  return async (e) => {
    await noteFailure(task, e);
    return fallback;
  };
}

// the same for a step inside someone's work (reading a school's notes, a message sent beside the main one): counted and
// logged, no email. each used to vanish in a `.catch(() => null)`, so a table that stopped accepting rows looked fine
export function counted<T>(task: string, fallback: T): (e: unknown) => Promise<T> {
  return async (e) => {
    await noteFailure(task, e, false);
    return fallback;
  };
}

export async function noteFailure(task: string, e: unknown, tell = true): Promise<void> {
  console.error(`[${task}] failed`, e);
  try {
    const message = redact(errorText(e)).slice(0, 500);
    const { data: today, error } = await admin().rpc("note_task_failure", { p_task: task.slice(0, 80), p_message: message });
    if (error) return;
    if (tell && Number(today) === 1) await alert(`task-failed:${task}`, `A scheduled pass failed: ${task}`, { pass: task, error: message, where: "Agents and system › All failures" });
  } catch {
    // counting must never break the pass it counts
  }
}

// the text of anything thrown: an Error, a Supabase error object ({ message, code }), a string
export function errorText(e: unknown): string {
  if (e instanceof Error) return `${e.name === "Error" ? "" : `${e.name}: `}${e.message}`;
  if (typeof e === "string") return e;
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  try {
    return JSON.stringify(e) ?? String(e);
  } catch {
    return String(e);
  }
}
