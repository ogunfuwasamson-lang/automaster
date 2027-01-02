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
export function TaskList({ applicationId, tasks, today, numbered = false }: { applicationId: string; tasks: MoveTask[]; today: string; numbered?: boolean }) {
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
  const round = "grid size-9 shrink-0 place-items-center rounded-full text-[16px] font-bold transition-colors";
  return (
    <ul>
      {tasks.map((t, n) => {
        const done = ticks[t.key] ?? t.state === "done";
        const own = t.owner === "you", later = t.state === "waiting" && !done, last = n === tasks.length - 1;
        const O = OWNER[t.owner];
        const soon = !done && own && t.due && t.due >= today && t.due <= new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
        const mark = done ? <Check className="size-[18px]" strokeWidth={3} aria-hidden /> : numbered ? n + 1 : own ? null : <O.icon className={`size-[17px] ${t.state === "doing" ? "animate-pulse" : ""}`} aria-hidden />;
        const who = own ? null : `${O.label}${t.state === "doing" && t.owner === "agents" ? ", on it now" : ""}`;
        const when = t.due && !done ? (t.state === "late" ? `Late since ${shortDate(t.due)}` : t.owner === "embassy" ? `About ${shortDate(t.due)}` : `By ${shortDate(t.due)}`) : null;
        return (
          <li key={t.key} className="flex items-stretch gap-4">
            <span className="flex flex-col items-center">
              {own ? (
                <button type="button" role="checkbox" aria-checked={done} aria-label={`${done ? "Done" : "Mark as done"}: ${t.title}`} onClick={() => tick(t, !done)} className={`${round} ${done ? "bg-go text-white dark:text-neutral-950" : later || !numbered ? "border-2 border-muted/40 bg-[var(--quiet)] hover:border-go" : "bg-ink text-on-ink hover:opacity-85"}`}>
                  {mark}
                </button>
              ) : (
                <span aria-hidden className={`${round} ${done ? "bg-go text-white dark:text-neutral-950" : "bg-soft-line/60 text-muted"}`}>
                  {mark}
                </span>
              )}
              {!last && <span aria-hidden className={`my-1 w-[3px] flex-1 rounded-full ${done ? "bg-go" : "bg-soft-line"}`} />}
            </span>
            <span className={`min-w-0 flex-1 pt-1 ${last ? "pb-1" : "pb-6"} ${later ? "opacity-65" : ""}`}>
              <span className={`block text-[17px] font-semibold leading-[1.3] ${done ? "text-muted" : ""}`}>
                {t.href && !t.href.startsWith("/move") ? (
                  <Link href={t.href} className="underline-offset-4 hover:underline">
                    {t.title}
                  </Link>
                ) : (
                  t.title
                )}
              </span>
              {t.detail && !done && <span className="mt-0.5 block max-w-[62ch] text-[15.5px] leading-[1.4] text-muted">{t.detail}</span>}
              {(who || when || t.official) && (
                <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[15px] text-muted">
                  {when && <span className={t.state === "late" ? "font-semibold text-stop" : soon ? "font-semibold text-signal" : ""}>{when}</span>}
                  {who && <span>{who}</span>}
                  {t.official && !done && (
                    <a href={t.official} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1 font-semibold text-foreground underline-offset-4 hover:underline">
                      Official page <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  )}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
