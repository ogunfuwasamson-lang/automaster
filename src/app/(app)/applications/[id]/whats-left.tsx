import Link from "next/link";
import { Check } from "lucide-react";
import type { PlanStep } from "@/lib/app-plan";
import { h2Class } from "@/components/ui/page";

const WHO: Record<PlanStep["who"], string> = { you: "You", agents: "Your agents", school: "The school" };

// every step of this application in one list, with who does it. the current one stands out
export function WhatsLeft({ steps }: { steps: PlanStep[] }) {
  const left = steps.filter((s) => s.state !== "done").length;
  return (
    <section aria-labelledby="whats-left" className="rounded-[26px] bg-soft px-5 pb-3 pt-3">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h2 id="whats-left" className={h2Class}>
          What&apos;s left
        </h2>
        <span className="text-[15px] text-muted">{left ? `${left} step${left === 1 ? "" : "s"}` : "All done"}</span>
      </div>
      <ol>
        {steps.map((s, n) => {
          const mine = s.who === "you" && s.state !== "done";
          const body = (
            <span className="flex items-stretch gap-3.5">
              <span aria-hidden className="relative flex w-7 shrink-0 flex-col items-center">
                <span className={`mt-3 grid size-7 shrink-0 place-items-center rounded-full ${s.state === "done" ? "bg-go text-white dark:text-neutral-950" : s.state === "now" ? (mine ? "bg-signal text-white dark:text-neutral-950" : "bg-[#ffc968] text-[#3b2600]") : "bg-soft-line text-muted"}`}>
                  {s.state === "done" ? <Check className="size-4" strokeWidth={2.8} /> : <span className={`size-2 rounded-full bg-current ${s.state === "now" && !mine ? "motion-safe:animate-pulse" : ""}`} />}
                </span>
                {n < steps.length - 1 && <span className={`-mb-3 mt-1 w-0.5 flex-1 rounded-full ${s.state === "done" ? "bg-go/45" : "bg-soft-line"}`} />}
              </span>
              <span className="min-w-0 flex-1 py-3">
                <span className={`block text-[16px] leading-[1.3] underline-offset-4 group-hover:underline ${s.state === "now" ? "font-semibold" : s.state === "next" ? "text-muted" : ""}`}>{s.label}</span>
                {s.state !== "done" && (
                  <span className="mt-0.5 block text-[14.5px] leading-[1.35] text-muted">
                    <span className={mine ? "font-semibold text-signal" : ""}>{WHO[s.who]}</span>
                    {/* a long note is already said at the top of the page */}
                    {s.detail && s.detail.length <= 44 ? `, ${s.detail}` : null}
                  </span>
                )}
              </span>
            </span>
          );
          return (
            <li key={s.key} aria-current={s.state === "now" ? "step" : undefined}>
              {s.href && mine && (s.state === "now" || s.key === "account") ? (
                <Link href={s.href} className="group block">
                  {body}
                </Link>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
