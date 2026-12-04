"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import type { MoveTask } from "@/lib/move-plan";
import { TRACK_TAB, dueLabel } from "@/lib/move-ui";
import { Button, buttonClass } from "@/components/ui/button";

// "This week" on the Move page (redesign, 4 dec 2026): the applicant's next few things, each with the one button that
// does it (the plan's cta) instead of a checkbox, and a quieter "Mark done" for what they did elsewhere. the
// passport check takes its date right here

export type WeekTask = MoveTask & { go: { href: string; external?: boolean } | null };

const inDays = (today: string, due: string) => Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);

export function ThisWeek({ applicationId, tasks, today }: { applicationId: string; tasks: WeekTask[]; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function done(t: MoveTask) {
    setBusy(t.key);
    const res = await fetch("/api/journey", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ applicationId, stage: t.stage, step: t.step, done: true }) });
    setBusy(null);
    if (!res.ok) return toast.error("Couldn't save that");
    toast.success("Ticked off");
    router.refresh();
  }
  async function savePassport() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return toast.error("Pick the date on your passport");
    setBusy("passport");
    const res = await fetch("/api/move", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "passport", expiry }) });
    setBusy(null);
    if (!res.ok) return toast.error("Couldn't save that");
    toast.success("Saved. Your agents checked it against your programme.");
    setOpen(null);
    router.refresh();
  }

  if (!tasks.length) return <p className="rounded-2xl border border-line bg-surface p-5 text-[14px] text-muted shadow-card">Nothing needs you right now. Your agents tell you the moment something does.</p>;

  return (
    <ul className="space-y-3">
      {tasks.map((t) => {
        const days = t.due ? inDays(today, t.due) : null;
        const late = t.state === "late";
        const inline = t.cta === "Add the expiry date";
        return (
          <li key={t.key} className="space-y-2.5 rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
              <span className="inline-flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
                <span className="size-2 rounded-full bg-brand" aria-hidden />
                You
              </span>
              {t.due && <span className={`font-semibold ${late ? "text-stop" : days != null && days <= 7 ? "text-signal" : "text-neutral-600 dark:text-neutral-400"}`}>{late ? `Overdue since ${dueLabel(t.due)}` : days === 0 ? "Today" : `By ${dueLabel(t.due)}`}</span>}
              <span className="text-muted">{TRACK_TAB[t.track]}</span>
            </p>
            <h3 className="text-[17px] leading-snug font-semibold">{t.title}</h3>
            {t.detail && <p className="text-[14px] leading-relaxed text-muted">{t.detail}</p>}
            {inline && open === t.key ? (
              <form
                className="flex flex-wrap items-end gap-2.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  savePassport();
                }}
              >
                <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-[13px] font-semibold">
                  Passport expiry date
                  <input type="date" required value={expiry} onChange={(e) => setExpiry(e.target.value)} className="h-11 rounded-lg border border-line bg-surface px-3 text-[14px] font-normal" />
                </label>
                <Button className="h-11" disabled={busy === "passport"}>
                  {busy === "passport" ? "Saving…" : "Save"}
                </Button>
                <Button type="button" variant="ghost" className="h-11" onClick={() => setOpen(null)}>
                  Cancel
                </Button>
                <span className="basis-full text-[12px] text-muted">Only the date. The number stays with you.</span>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {inline ? (
                  <Button className="h-11" onClick={() => setOpen(t.key)}>
                    {t.cta}
                  </Button>
                ) : t.go?.external ? (
                  <a href={t.go.href} target="_blank" rel="noreferrer" className={buttonClass("primary", "md", "h-11")}>
                    {t.cta ?? "Open"} <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                ) : t.go?.href.startsWith("#") ? (
                  <a href={t.go.href} className={buttonClass("primary", "md", "h-11")}>
                    {t.cta ?? "Open"}
                  </a>
                ) : t.go ? (
                  <Link href={t.go.href} className={buttonClass("primary", "md", "h-11")}>
                    {t.cta ?? "Open"}
                  </Link>
                ) : null}
                <Button variant="ghost" className="h-11" disabled={busy === t.key} onClick={() => done(t)}>
                  <Check className="size-4" aria-hidden /> Mark done
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
