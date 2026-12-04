"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot, Building2, Check, ExternalLink, Landmark, UserRound } from "lucide-react";
import { toast } from "sonner";
import type { MoveTask, Owner } from "@/lib/move-plan";

// the move's tasks (lib/move-plan), each with who's doing it, when it's due, and a tick for the applicant's own.
// ticks are the journey's (api/journey), so the dashboard's map and this page agree

const OWNER: Record<Owner, { label: string; icon: typeof Bot }> = {
  agents: { label: "Your agents", icon: Bot },
  you: { label: "You", icon: UserRound },
  school: { label: "The school", icon: Building2 },
  embassy: { label: "The embassy", icon: Landmark },
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const shortDate = (d: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : d;
};

// numbered: steps in order (the visa), each number turning into a tick when it's done
export function TaskList({ applicationId, tasks, today, compact = false, numbered = false }: { applicationId: string; tasks: MoveTask[]; today: string; compact?: boolean; numbered?: boolean }) {
  const router = useRouter();
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  async function tick(t: MoveTask, done: boolean) {
    setTicks((x) => ({ ...x, [t.key]: done }));
    const res = await fetch("/api/journey", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ applicationId, stage: t.stage, step: t.step, done }) });
    if (!res.ok) {
      setTicks((x) => ({ ...x, [t.key]: !done }));
      toast.error("Couldn't save that");
      return;
    }
    toast.success(done ? "Ticked off" : "Back on your list");
    router.refresh();
  }
  return (
    <ul className="divide-y divide-dashed divide-line">
      {tasks.map((t, n) => {
        const done = ticks[t.key] ?? t.state === "done";
        const own = t.owner === "you";
        const O = OWNER[t.owner];
        const soon = !done && t.owner === "you" && t.due && t.due >= today && t.due <= new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
        return (
          <li key={t.key} className={`flex items-start gap-3 py-3 ${t.state === "waiting" && !done ? "opacity-60" : ""}`}>
            {own ? (
              <button type="button" role="checkbox" aria-checked={done} aria-label={`${done ? "Done" : "Mark done"}: ${t.title}`} onClick={() => tick(t, !done)} className={`grid shrink-0 place-items-center border transition-colors ${numbered ? "size-7 rounded-full text-[13px] font-bold" : "mt-0.5 size-5 rounded-md"} ${done ? "border-go bg-go text-white" : numbered && (t.state === "todo" || t.state === "late") ? "border-foreground bg-foreground text-background hover:opacity-85" : "border-neutral-300 bg-surface hover:border-neutral-500 dark:border-neutral-600"}`}>
                {done ? <Check className={numbered ? "size-4" : "size-3.5"} aria-hidden /> : numbered ? n + 1 : null}
              </button>
            ) : (
              <span className={`grid shrink-0 place-items-center ${numbered ? "size-7 rounded-full border border-line text-[13px] font-bold" : "mt-0.5 size-5 rounded-md"} ${done ? "border-go bg-go text-white" : t.state === "doing" ? "bg-neutral-100 text-foreground dark:bg-neutral-800" : "bg-neutral-100 text-muted dark:bg-neutral-800"}`} aria-hidden>
                {done ? <Check className={numbered ? "size-4" : "size-3.5"} /> : numbered ? n + 1 : <O.icon className={`size-3 ${t.state === "doing" ? "animate-pulse" : ""}`} />}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className={`block text-[14px] font-medium leading-snug ${done ? "text-muted line-through decoration-neutral-300" : ""}`}>
                {t.href && !t.href.startsWith("/move") ? (
                  <Link href={t.href} className="hover:underline">
                    {t.title}
                  </Link>
                ) : (
                  t.title
                )}
              </span>
              {!compact && t.detail && !done && <span className="mt-0.5 block text-[13px] leading-snug text-muted">{t.detail}</span>}
              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
                <span className="inline-flex items-center gap-1">
                  <O.icon className="size-3" aria-hidden />
                  {O.label}
                  {t.state === "doing" && t.owner === "agents" ? ": on it now" : t.state === "waiting" ? ": later" : ""}
                </span>
                {t.due && !done && <span className={t.state === "late" ? "font-semibold text-stop" : soon ? "font-medium text-signal" : ""}>{t.state === "late" ? `Overdue since ${shortDate(t.due)}` : t.owner === "embassy" ? `About ${shortDate(t.due)}` : `By ${shortDate(t.due)}`}</span>}
                {t.official && (
                  <a href={t.official} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground">
                    Official page <ExternalLink className="size-3" aria-hidden />
                  </a>
                )}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
