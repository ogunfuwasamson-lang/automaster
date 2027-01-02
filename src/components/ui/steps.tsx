import type { ReactNode } from "react";
import { Check } from "lucide-react";

// two or three things to do in order. done: a tick in place of the number
export function NumberedSteps({ steps }: { steps: { title: string; body: ReactNode; done?: boolean }[] }) {
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => (
        <li key={s.title} className="flex gap-4 rounded-[26px] bg-soft p-5 [--quiet:var(--surface)] md:gap-6 md:p-7">
          <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-full ${s.done ? "bg-go text-white dark:text-neutral-950" : "bg-[var(--quiet)] font-serif text-[22px] leading-none"}`}>
            {s.done ? <Check className="size-5" strokeWidth={3} /> : i + 1}
          </span>
          <div className="min-w-0 flex-1 pt-1">
            <p className="text-[19px] font-[650] leading-[1.25]">{s.title}</p>
            <div className="mt-2 space-y-3.5 text-[16.5px] leading-[1.45]">{s.body}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}
