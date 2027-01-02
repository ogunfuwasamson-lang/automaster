"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import type { MoveTask } from "@/lib/move-plan";
import { TRACK_TAB, TRACK_THING, dueLabel } from "@/lib/move-ui";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { DayTile, softClass, ThingPic } from "@/components/ui/soft";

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
    toast.success("Saved, and checked against your programme");
    setOpen(null);
    router.refresh();
  }

  if (!tasks.length) return <p className="text-[16px] leading-[1.45] text-muted">Nothing today. Your agents have the rest in hand, and tell you the moment that changes.</p>;

  return (
    <ul className={`${softClass} px-4 md:px-5`}>
      {tasks.map((t, n) => {
        const days = t.due ? inDays(today, t.due) : null;
        const late = t.state === "late", soon = days != null && days <= 7;
        const inline = t.cta === "Add the expiry date";
        return (
          <li key={t.key} className={`flex gap-4 py-4 md:py-5 ${n ? "border-t border-soft-line" : ""}`}>
            {t.due ? <DayTile day={t.due} /> : <ThingPic thing={TRACK_THING[t.track]} size={46} />}
            <div className="min-w-0 flex-1">
              <h3 className="text-[17.5px] font-[650] leading-[1.25]">{t.title}</h3>
              <p className={`mt-0.5 text-[15.5px] leading-[1.35] ${late ? "font-semibold text-stop" : soon ? "font-semibold text-signal" : "text-muted"}`}>
                {!t.due ? TRACK_TAB[t.track] : late ? `Late since ${dueLabel(t.due)}` : days === 0 ? "Today" : days === 1 ? "Tomorrow" : days! <= 7 ? `${days} days left` : `By ${dueLabel(t.due)}`}
              </p>
              {t.detail && <p className="mt-1.5 max-w-[60ch] text-[16px] leading-[1.45]">{t.detail}</p>}
              {inline && open === t.key ? (
                <form
                  className="mt-3.5 space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    savePassport();
                  }}
                >
                  <Field label="The day your passport expires" hint="Only the date. The number stays with you.">
                    <Input type="date" required value={expiry} onChange={(e) => setExpiry(e.target.value)} className="max-w-xs" />
                  </Field>
                  <div className="flex gap-2">
                    <Button disabled={busy === "passport"}>{busy === "passport" ? "Saving…" : "Save"}</Button>
                    <Button type="button" variant="ghost" onClick={() => setOpen(null)}>
                      Cancel
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  {inline ? (
                    <Button onClick={() => setOpen(t.key)}>{t.cta}</Button>
                  ) : t.go?.external ? (
                    <a href={t.go.href} target="_blank" rel="noreferrer" className={buttonClass()}>
                      {t.cta ?? "Open"} <ExternalLink className="size-4" aria-hidden />
                    </a>
                  ) : t.go?.href.startsWith("#") ? (
                    <a href={t.go.href} className={buttonClass()}>
                      {t.cta ?? "Open"}
                    </a>
                  ) : t.go ? (
                    <Link href={t.go.href} className={buttonClass()}>
                      {t.cta ?? "Open"}
                    </Link>
                  ) : null}
                  <Button variant="secondary" disabled={busy === t.key} onClick={() => done(t)}>
                    <Check className="size-[18px]" aria-hidden /> It&apos;s done
                  </Button>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
