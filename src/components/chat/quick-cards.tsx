"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, LoaderCircle } from "lucide-react";
import { AskControls } from "@/components/questions/ask-controls";
import { softClass } from "@/components/ui/soft";
import type { Ask } from "@/lib/ask";

// the questions with a fixed form, one card at a time inside the chat panel (lib/cards). each tap is saved straight
// to the profile and the next card comes at once: no AI call, no waiting for a reply.
type Card = Ask & { source: "portal" | "essay" | "sharpen" | "detail"; why: string | null; topic: string | null };
type State = { card: Card | null; left: number; essays?: number; readiness: number; storiesOpen: number };

export function QuickCards({ onAnswered, onState }: { onAnswered?: () => void; onState?: (s: State) => void }) {
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(0);
  const reduce = useReducedMotion();

  const load = useCallback(async () => {
    const r = await fetch("/api/questions/next", { cache: "no-store" }).catch(() => null);
    const j = r?.ok ? ((await r.json()) as State) : null;
    if (j) {
      setS(j);
      onState?.(j);
    }
  }, [onState]);

  useEffect(() => {
    void load();
  }, [load]);

  async function answer(card: Card, value: string | null) {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/questions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: card.id, answer: value }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) {
      setErr((j as { error?: string }).error ?? "Couldn't save that. Try again.");
      setBusy(false);
      return;
    }
    setDone((n) => n + 1);
    onAnswered?.();
    await load();
    setBusy(false);
  }

  if (!s)
    return (
      <div className={`flex items-center gap-3 p-5 text-[16px] text-muted ${softClass}`} role="status">
        <LoaderCircle className="size-5 animate-spin" aria-hidden /> Loading your questions
      </div>
    );

  if (!s.card)
    return (
      <div className={`flex items-center gap-3.5 p-5 ${softClass}`}>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-go text-white dark:text-neutral-950">
          <Check className="size-5" strokeWidth={3} aria-hidden />
        </span>
        <p className="text-[16.5px] font-semibold leading-[1.3]">{done ? "That's all of them. Every form fills in from your answers." : "You've answered everything the forms ask."}</p>
      </div>
    );

  const c = s.card;
  return (
    <section className={`p-5 ${softClass}`} aria-label="Quick question">
      <div className="flex items-baseline justify-between gap-3 text-[15px]">
        <span className={`min-w-0 truncate font-semibold ${c.source === "portal" ? "text-signal" : "text-muted"}`}>{c.source === "portal" ? `${c.topic ?? "A school"} is waiting` : c.topic}</span>
        <span className="shrink-0 tabular text-muted">{c.source === "essay" ? (s.essays ?? 1) : s.left} left</span>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={c.id ?? c.question} initial={reduce ? false : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -16 }} transition={{ duration: 0.16 }}>
          <p className="mt-2 font-serif text-[24px] leading-[1.12]">{c.question}</p>
          {c.why ? <p className="mt-1.5 text-[15.5px] leading-[1.4] text-muted">{c.why}</p> : null}
          <div className="mt-4">
            <AskControls key={c.id ?? c.question} ask={c} busy={busy} onAnswer={(v) => void answer(c, v)} compact />
          </div>
        </motion.div>
      </AnimatePresence>
      {err ? (
        <p className="mt-3 text-[15.5px] text-stop" role="alert">
          {err.charAt(0).toUpperCase() + err.slice(1)}
        </p>
      ) : null}
      {done ? (
        <p className="mt-3 flex items-center gap-2 text-[15px] font-semibold text-go" role="status">
          <Check className="size-4" strokeWidth={3} aria-hidden />
          {done} saved
        </p>
      ) : null}
    </section>
  );
}
