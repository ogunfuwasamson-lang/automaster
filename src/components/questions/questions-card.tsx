"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import type { Ask } from "@/lib/ask";
import { AskControls } from "./ask-controls";

// every question the portals are waiting on, answerable here with a tap. answers go into the profile (so the next
// school doesn't ask), and the paused application carries on once its last question is answered. the ones the agents ask
// before they write an essay come the same way (lib/essay-ask): `under` says which essay each is for
// one: they all come from the school this page is about, so its name isn't said again
export function QuestionsCard({ questions, title = "Your schools are asking", note = "Answer once. It's saved to your profile, so no school asks again.", one = false, under }: { questions: Ask[]; title?: string; note?: string; one?: boolean; under?: Record<string, string | null> }) {
  const router = useRouter();
  const [left, setLeft] = useState(questions);
  const [busy, setBusy] = useState<string | null>(null);
  const [at, setAt] = useState<string | null>(null); // the one that's open, when each needs a few lines
  if (!left.length) return null;
  const long = left.length > 1 && left.every((q) => q.essay);
  const openId = long ? (left.some((q) => q.id === at) ? at : left[0].id) : null;

  async function answer(q: Ask, value: string | null) {
    setBusy(q.id);
    try {
      const r = await fetch("/api/questions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: q.id, answer: value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok && r.status !== 409) throw new Error(j.error ?? "Couldn't save that");
      const rest = left.filter((x) => x.id !== q.id);
      setLeft(rest);
      const sameSchool = rest.some((x) => x.applicationId && x.applicationId === q.applicationId);
      toast.success(value ? (sameSchool ? "Saved to your profile" : q.essay ? "Saved. Your agents write it next." : `Saved. ${q.school ?? "The application"} carries on now.`) : "Skipped");
      if (!rest.length) router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save that");
    }
    setBusy(null);
  }

  return (
    <section id="questions" aria-labelledby="questions-h" className="scroll-mt-24 rounded-[26px] bg-[color-mix(in_oklab,var(--signal)_9%,var(--background))] p-5 [--quiet:var(--surface)] md:p-6">
      <h2 id="questions-h" className="font-serif text-[27px] leading-[1.08] md:text-[32px]">
        {title}
      </h2>
      <p className="mt-1.5 text-[15.5px] leading-[1.4] text-muted">{note}</p>
      <ol className="mt-3">
        {left.map((q, n) => (
          <li key={q.id} className={`py-5 last:pb-0 ${n ? "border-t border-signal/15" : ""}`}>
            {(under ? under[q.id ?? ""] : !one) && <p className="text-[15px] font-medium text-muted">{under ? under[q.id ?? ""] : (q.school ?? "A school")}</p>}
            {long && q.id !== openId ? (
              <button type="button" onClick={() => setAt(q.id)} className="flex min-h-11 w-full items-center justify-between gap-4 text-left text-[17.5px] font-semibold leading-[1.3]">
                {q.question}
                <ChevronDown className="size-5 shrink-0 text-muted" aria-hidden />
              </button>
            ) : (
              <>
                <p className="text-[17.5px] font-semibold leading-[1.3]">{q.question}</p>
                <div className="mt-3">
                  <AskControls ask={q} busy={busy === q.id} onAnswer={(v) => void answer(q, v)} compact />
                </div>
              </>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
